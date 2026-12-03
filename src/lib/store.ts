// Almacén local primero: todo vive en IndexedDB y en memoria; los cambios se
// encolan y se suben cuando hay internet. Lo que cambia en el servidor se trae
// de forma incremental (por actualizado_en) y en vivo (Realtime).
import { openDB, type IDBPDatabase } from 'idb'
import { useSyncExternalStore } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { TABLAS, SOLO_SERVIDOR, type NombreTabla, type Tablas } from './tipos'

export type Datos = { [K in NombreTabla]: Map<string, Tablas[K]> }

type Pendiente =
  | { n?: number; tipo: 'fila'; tabla: NombreTabla; fila: Record<string, unknown>; error?: string }
  | { n?: number; tipo: 'imagen'; ruta: string; error?: string }

export interface EstadoSync {
  enLinea: boolean
  sincronizando: boolean
  pendientes: number
  error: string | null
  ultima: string | null
}

const SOLAPE_MS = 5 * 60 * 1000 // vuelve a pedir 5 min hacia atrás por seguridad

// ------------------------------------------------------------------ IndexedDB
let _idb: Promise<IDBPDatabase> | null = null
function idb() {
  _idb ??= openDB('finanzas-hogar', 3, {
    upgrade(db) {
      for (const t of TABLAS) if (!db.objectStoreNames.contains(t)) db.createObjectStore(t, { keyPath: 'id' })
      for (const s of ['meta', 'imagenes'])
        if (!db.objectStoreNames.contains(s)) db.createObjectStore(s)
      if (!db.objectStoreNames.contains('pendientes'))
        db.createObjectStore('pendientes', { keyPath: 'n', autoIncrement: true })
    },
  })
  return _idb
}

// ------------------------------------------------------------------ Estado en memoria
export const datos = Object.fromEntries(TABLAS.map((t) => [t, new Map()])) as Datos
let version = 0
let estado: EstadoSync = { enLinea: navigator.onLine, sincronizando: false, pendientes: 0, error: null, ultima: null }
const oyentes = new Set<() => void>()
const suscribir = (f: () => void) => (oyentes.add(f), () => oyentes.delete(f))
function avisar() {
  version++
  oyentes.forEach((f) => f())
}
function fijarEstado(cambios: Partial<EstadoSync>) {
  estado = { ...estado, ...cambios }
  avisar()
}

/** Versión de los datos: úsala como dependencia de useMemo. */
export function useVersion() {
  return useSyncExternalStore(suscribir, () => version)
}
export function useEstadoSync() {
  return useSyncExternalStore(suscribir, () => estado)
}

/** Filas no eliminadas de una tabla. */
export function vivos<K extends NombreTabla>(t: K): Tablas[K][] {
  const r: Tablas[K][] = []
  for (const f of datos[t].values()) if (!f.eliminado_en) r.push(f)
  return r
}

const redondear2 = (n: number) => Math.round(n * 100) / 100

// ------------------------------------------------------------------ Escritura local + cola
type Cambio = { [K in NombreTabla]: { tabla: K; fila: Partial<Tablas[K]> & { id?: string } } }[NombreTabla]

/** Guarda varias filas de una vez (una sola actualización de pantalla). Devuelve los ids. */
export async function guardarVarios(cambios: Cambio[]): Promise<string[]> {
  const db = await idb()
  const tx = db.transaction([...new Set(cambios.map((c) => c.tabla)), 'pendientes'], 'readwrite')
  const ids: string[] = []
  for (const { tabla, fila } of cambios) {
    const id = fila.id ?? crypto.randomUUID()
    const prev = datos[tabla].get(id) as Record<string, unknown> | undefined
    const completa: Record<string, unknown> = { ...prev, ...fila, id, actualizado_en: new Date().toISOString() }
    if (!prev) completa.creado_en = completa.actualizado_en
    if (tabla === 'gastos') completa.total = redondear2(Number(completa.cantidad) * Number(completa.precio_unitario))
    ;(datos[tabla] as Map<string, unknown>).set(id, completa)
    const envio: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(completa))
      if (v !== undefined && !(SOLO_SERVIDOR as readonly string[]).includes(k)) envio[k] = v
    void tx.objectStore(tabla).put(completa)
    void tx.objectStore('pendientes').add({ tipo: 'fila', tabla, fila: envio } satisfies Pendiente)
    ids.push(id)
  }
  await tx.done
  avisar()
  await contarPendientes()
  void enviarPendientes()
  return ids
}

export async function guardar<K extends NombreTabla>(tabla: K, fila: Partial<Tablas[K]> & { id?: string }) {
  const [id] = await guardarVarios([{ tabla, fila } as Cambio])
  return id
}

/** Borrado lógico (se sincroniza como cualquier cambio). */
export function eliminar(tabla: NombreTabla, ids: string[]) {
  const ahora = new Date().toISOString()
  return guardarVarios(ids.map((id) => ({ tabla, fila: { id, eliminado_en: ahora } }) as Cambio))
}

async function contarPendientes() {
  const db = await idb()
  const todos = (await db.getAll('pendientes')) as Pendiente[]
  fijarEstado({ pendientes: todos.length, error: todos.find((p) => p.error)?.error ?? null })
}

// ------------------------------------------------------------------ Subida de la cola
let enviando = false
const esErrorDeRed = (e: { code?: string; message?: string }) =>
  !e.code || /fetch|network|Failed/i.test(e.message ?? '')

export async function enviarPendientes(): Promise<void> {
  if (enviando || !navigator.onLine) return
  enviando = true
  try {
    const db = await idb()
    for (;;) {
      const cola = (await db.getAll('pendientes')) as Pendiente[]
      if (!cola.length) break
      const p = cola[0]
      if (p.tipo === 'imagen') {
        const blob = (await db.get('imagenes', p.ruta)) as Blob | undefined
        if (blob) {
          const { error } = await supabase.storage.from('imagenes')
            .upload(p.ruta, blob, { upsert: true, contentType: blob.type || 'image/webp' })
          if (error) { await marcarError(p, error.message, /fetch|network/i.test(error.message)); break }
        }
        await db.delete('pendientes', p.n!)
        continue
      }
      // Agrupa filas seguidas de la misma tabla y con las mismas columnas (menos peticiones)
      const firma = (x: Pendiente) => x.tipo === 'fila' ? x.tabla + '|' + Object.keys(x.fila).sort().join(',') : ''
      const grupo: Pendiente[] = []
      for (const x of cola) {
        if (x.tipo !== 'fila' || firma(x) !== firma(p) || grupo.length >= 200) break
        // Si la misma fila aparece dos veces, se manda en otra tanda (upsert no admite repetidos)
        if (grupo.some((g) => g.tipo === 'fila' && g.fila.id === x.fila.id)) break
        grupo.push(x)
      }
      const filas = grupo.map((g) => (g as Extract<Pendiente, { tipo: 'fila' }>).fila)
      const { error } = await supabase.from(p.tabla).upsert(filas)
      if (error) { await marcarError(p, error.message, esErrorDeRed(error)); break }
      const tx = db.transaction('pendientes', 'readwrite')
      for (const g of grupo) void tx.store.delete(g.n!)
      await tx.done
    }
  } finally {
    enviando = false
    await contarPendientes()
  }
}

async function marcarError(p: Pendiente, mensaje: string, deRed: boolean) {
  if (deRed) return // se reintenta cuando vuelva la conexión
  const db = await idb()
  await db.put('pendientes', { ...p, error: mensaje })
}

/** Descarta los cambios con error (se recupera la versión del servidor). */
export async function descartarConError() {
  const db = await idb()
  for (const p of (await db.getAll('pendientes')) as Pendiente[]) if (p.error) await db.delete('pendientes', p.n!)
  await db.delete('meta', 'desde')
  await contarPendientes()
  await sincronizar()
}

// ------------------------------------------------------------------ Bajada incremental
async function traer() {
  const db = await idb()
  const desde = ((await db.get('meta', 'desde')) ?? {}) as Partial<Record<NombreTabla, string>>
  const cola = (await db.getAll('pendientes')) as Pendiente[]
  const idsPendientes = new Set(cola.flatMap((p) => (p.tipo === 'fila' ? [String(p.fila.id)] : [])))
  let hubo = false
  for (const t of TABLAS) {
    let maximo = desde[t] ?? ''
    for (let i = 0; ; i += 1000) {
      let q = supabase.from(t).select('*').order('actualizado_en').order('id').range(i, i + 999)
      if (desde[t]) q = q.gt('actualizado_en', new Date(Date.parse(desde[t]!) - SOLAPE_MS).toISOString())
      const { data, error } = await q
      if (error) throw error
      if (!data.length) break
      const tx = db.transaction(t, 'readwrite')
      for (const fila of data as Tablas[typeof t][]) {
        if (fila.actualizado_en! > maximo) maximo = fila.actualizado_en!
        if (idsPendientes.has(fila.id)) continue // mi cambio local aún no sube: manda el mío
        ;(datos[t] as Map<string, unknown>).set(fila.id, fila)
        void tx.store.put(fila)
        hubo = true
      }
      await tx.done
      if (data.length < 1000) break
    }
    desde[t] = maximo || undefined
  }
  await db.put('meta', desde, 'desde')
  if (hubo) avisar()
}

let sincronizando: Promise<void> | null = null
export function sincronizar(): Promise<void> {
  if (!navigator.onLine) return Promise.resolve()
  sincronizando ??= (async () => {
    fijarEstado({ sincronizando: true })
    try {
      await enviarPendientes()
      await traer()
      fijarEstado({ ultima: new Date().toISOString() })
    } catch (e) {
      const m = (e as Error).message ?? String(e)
      if (!/fetch|network/i.test(m)) fijarEstado({ error: m })
    } finally {
      fijarEstado({ sincronizando: false })
      sincronizando = null
    }
  })()
  return sincronizando
}

// ------------------------------------------------------------------ Arranque y cierre
let canal: RealtimeChannel | null = null
let temporizador: number | undefined
let iniciado = false

export async function iniciar() {
  if (iniciado) return
  iniciado = true
  const db = await idb()
  for (const t of TABLAS) {
    const filas = (await db.getAll(t)) as Tablas[typeof t][]
    for (const f of filas) (datos[t] as Map<string, unknown>).set(f.id, f)
  }
  avisar()
  await contarPendientes()
  window.addEventListener('online', alVolverEnLinea)
  window.addEventListener('offline', () => fijarEstado({ enLinea: false }))
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void sincronizar())
  let espera: number | undefined
  canal = supabase
    .channel('cambios-hogar')
    .on('postgres_changes', { event: '*', schema: 'public' }, () => {
      clearTimeout(espera)
      espera = window.setTimeout(() => void sincronizar(), 800)
    })
    .subscribe()
  temporizador = window.setInterval(() => void sincronizar(), 5 * 60 * 1000)
  void sincronizar()
}

function alVolverEnLinea() {
  fijarEstado({ enLinea: true })
  void sincronizar()
}

export async function hayPendientes() {
  return ((await (await idb()).count('pendientes')) as number) > 0
}

/** Cierra sesión y borra los datos de este dispositivo. */
export async function cerrarSesion() {
  if (canal) await supabase.removeChannel(canal)
  clearInterval(temporizador)
  window.removeEventListener('online', alVolverEnLinea)
  const db = await idb()
  for (const s of [...TABLAS, 'meta', 'imagenes', 'pendientes']) await db.clear(s)
  for (const t of TABLAS) datos[t].clear()
  iniciado = false
  await supabase.auth.signOut()
  avisar()
}

// ------------------------------------------------------------------ Imágenes
const urls = new Map<string, string>()

/** Ruta válida en el almacenamiento (las rutas viejas de AppSheet no existen). */
export const esRutaImagen = (r?: string | null): r is string => !!r && !r.includes('_Images/')

export async function urlImagen(ruta: string): Promise<string | null> {
  if (urls.has(ruta)) return urls.get(ruta)!
  const db = await idb()
  let blob = (await db.get('imagenes', ruta)) as Blob | undefined
  if (!blob && navigator.onLine) {
    const { data } = await supabase.storage.from('imagenes').download(ruta)
    if (data) {
      blob = data
      await db.put('imagenes', data, ruta)
    }
  }
  if (!blob) return null
  const u = URL.createObjectURL(blob)
  urls.set(ruta, u)
  return u
}

/** Reduce una foto a WebP de máx. 600 px, la guarda local y la encola para subir. */
export async function subirImagen(carpeta: string, archivo: Blob): Promise<string> {
  const bmp = await createImageBitmap(archivo)
  const k = Math.min(1, 600 / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * k)
  canvas.height = Math.round(bmp.height * k)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob>((ok) => canvas.toBlob((b) => ok(b!), 'image/webp', 0.8))
  const ruta = `${carpeta}/${crypto.randomUUID()}.webp`
  const db = await idb()
  await db.put('imagenes', blob, ruta)
  await db.add('pendientes', { tipo: 'imagen', ruta } satisfies Pendiente)
  await contarPendientes()
  void enviarPendientes()
  return ruta
}
