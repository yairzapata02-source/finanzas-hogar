import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { datos, esRutaImagen, subirImagen, urlImagen, useEstadoSync, vivos } from './lib/store'
import { useIndices } from './lib/calculos'
import { leerPesos, normal, pesos } from './lib/formato'
import { arbol, nombreCategoria } from './lib/categorias'
import type { Producto } from './lib/tipos'
import { FormProducto } from './FormProducto'

// ------------------------------------------------------------------ Encabezado
export function Barra({ titulo, atras, children }: { titulo: string; atras?: boolean; children?: ReactNode }) {
  const nav = useNavigate()
  return (
    <header className="barra">
      {atras && <button className="icono-btn" aria-label="Atrás" onClick={() => nav(-1)}>←</button>}
      <h1>{titulo}</h1>
      <IndicadorSync />
      {children}
    </header>
  )
}

function IndicadorSync() {
  const e = useEstadoSync()
  const nav = useNavigate()
  let txt = ''
  let cls = 'chip'
  if (e.error) { txt = '⚠ Error'; cls += ' mal' }
  else if (!e.enLinea) { txt = e.pendientes ? `Sin conexión · ${e.pendientes}` : 'Sin conexión'; cls += ' alerta' }
  else if (e.pendientes || e.sincronizando) { txt = '↻'; cls += ' ok' }
  if (!txt) return null
  return <button className={cls} style={{ border: 0 }} onClick={() => nav('/mas')}>{txt}</button>
}

// ------------------------------------------------------------------ Foto
const COLORES = ['#1f6f5c', '#2c6fbb', '#8e44ad', '#c0392b', '#b7791f', '#16a085', '#d35400', '#34495e', '#7f8c8d', '#27ae60']

/** Círculo con iniciales y un color fijo según el nombre (cuando no hay foto). */
function Iniciales({ texto, tam }: { texto: string; tam: number }) {
  const palabras = texto.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean)
  const ini = (palabras.length > 1 ? palabras[0][0] + palabras[1][0] : (palabras[0] ?? '?').slice(0, 2)).toUpperCase()
  let h = 0
  for (const c of texto) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return (
    <div className="foto" style={{ width: tam, height: tam, background: COLORES[h % COLORES.length], color: '#fff', fontWeight: 700, fontSize: tam * 0.36 }}>
      {ini}
    </div>
  )
}

export function Foto({ ruta, tam = 48, alt = '', emoji = '🧾', iniciales }: { ruta?: string | null; tam?: number; alt?: string; emoji?: string; iniciales?: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    setUrl(null)
    if (esRutaImagen(ruta)) void urlImagen(ruta).then((u) => vivo && setUrl(u))
    return () => { vivo = false }
  }, [ruta])
  if (!url && iniciales) return <Iniciales texto={iniciales} tam={tam} />
  return (
    <div className="foto" style={{ width: tam, height: tam, fontSize: tam * 0.5 }}>
      {url ? <img src={url} alt={alt} loading="lazy" /> : emoji}
    </div>
  )
}

/** Botón para tomar o elegir una foto; devuelve la ruta en el almacenamiento. */
/** Dos botones: tomar la foto con la cámara o elegirla de la galería. */
export function BotonFoto({ carpeta, alListo, texto = '📷 Foto' }: { carpeta: string; alListo: (ruta: string) => void; texto?: string }) {
  const camara = useRef<HTMLInputElement>(null)
  const galeria = useRef<HTMLInputElement>(null)
  const [ocupado, setOcupado] = useState(false)
  const alElegir = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    setOcupado(true)
    try { alListo(await subirImagen(carpeta, f)) } finally { setOcupado(false); e.target.value = '' }
  }
  if (ocupado) return <button type="button" className="btn sec chico" disabled>Procesando…</button>
  return (
    <span style={{ display: 'inline-flex', gap: 8, flexWrap: 'wrap' }}>
      <button type="button" className="btn sec chico" onClick={() => camara.current?.click()}>{texto}</button>
      <button type="button" className="btn sec chico" onClick={() => galeria.current?.click()}>🖼️ Galería</button>
      <input ref={camara} type="file" accept="image/*" capture="environment" hidden onChange={alElegir} />
      <input ref={galeria} type="file" accept="image/*" hidden onChange={alElegir} />
    </span>
  )
}

/** Billetera de cuero café con tarjetas asomando (reemplaza al monedero 👛). */
export function IconoBilletera({ tam = '1em' }: { tam?: number | string }) {
  return (
    <svg width={tam} height={tam} viewBox="0 0 32 32" aria-hidden="true" style={{ display: 'inline-block', verticalAlign: 'middle' }}>
      <rect x="6" y="3.5" width="15" height="11" rx="1.6" fill="#2f6fd6" transform="rotate(-12 13.5 9)" />
      <rect x="6.5" y="6.2" width="15" height="2" fill="#1d4f9e" transform="rotate(-12 13.5 9)" />
      <rect x="11" y="4" width="15" height="11" rx="1.6" fill="#e8b93a" transform="rotate(8 18.5 9.5)" />
      <rect x="13" y="7" width="4" height="3" rx="0.6" fill="#b98a1c" transform="rotate(8 18.5 9.5)" />
      <rect x="2.5" y="11" width="27" height="17.5" rx="3" fill="#7a4a24" />
      <rect x="4" y="12.5" width="24" height="14.5" rx="2" fill="none" stroke="#c99566" strokeWidth="0.8" strokeDasharray="1.6 1.2" />
      <path d="M2.5 14 h27" stroke="#5c3517" strokeWidth="1.2" />
      <rect x="19" y="16.5" width="10.5" height="7" rx="2" fill="#5c3517" />
      <circle cx="22.5" cy="20" r="1.4" fill="#d9a441" />
    </svg>
  )
}

// ------------------------------------------------------------------ Hoja inferior
/** Hoja inferior. arriba: ocupa la pantalla con el contenido arriba (buscadores: el teclado no tapa los resultados). */
export function Hoja({ titulo, onCerrar, children, acciones, arriba }: { titulo: string; onCerrar: () => void; children: ReactNode; acciones?: ReactNode; arriba?: boolean }) {
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])
  return (
    <div className={`velo${arriba ? ' arriba' : ''}`} onClick={onCerrar}>
      <div className="hoja" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={titulo}>
        <div className="hoja-cab">
          <h2>{titulo}</h2>
          {acciones}
          <button className="icono-btn" aria-label="Cerrar" onClick={onCerrar}>✕</button>
        </div>
        <div className="hoja-cuerpo">{children}</div>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ Campo de dinero
export function CampoPesos({ etiqueta, valor, onCambio, autoFocus }: { etiqueta: string; valor: number | null; onCambio: (n: number | null) => void; autoFocus?: boolean }) {
  const [txt, setTxt] = useState(valor == null ? '' : String(valor).replace('.', ','))
  return (
    <label className="campo">
      <span>{etiqueta}</span>
      <input inputMode="decimal" value={txt} autoFocus={autoFocus} placeholder="0"
        onChange={(e) => { setTxt(e.target.value); onCambio(leerPesos(e.target.value)) }} />
      {valor != null && <div className="ayuda">{pesos(valor)}</div>}
    </label>
  )
}

// ------------------------------------------------------------------ Escáner de código de barras
type Detector = { detect(src: CanvasImageSource): Promise<{ rawValue: string }[]> }
/** Bip corto al leer un código (WebAudio, sin archivos). */
let audio: AudioContext | null = null
export function prepararBip() {
  try {
    audio ??= new AudioContext()
    if (audio.state === "suspended") void audio.resume()
  } catch { /* sin audio */ }
}
export function bip() {
  try {
    prepararBip()
    const a = audio!
    const o = a.createOscillator()
    const g = a.createGain()
    o.type = "square"
    o.frequency.value = 1760
    g.gain.setValueAtTime(0.0001, a.currentTime)
    g.gain.exponentialRampToValueAtTime(0.25, a.currentTime + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.14)
    o.connect(g).connect(a.destination)
    o.start()
    o.stop(a.currentTime + 0.15)
  } catch { /* sin audio */ }
}

const FORMATOS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code']

async function crearDetector(): Promise<Detector> {
  const nativo = (globalThis as unknown as { BarcodeDetector?: new (o: object) => Detector }).BarcodeDetector
  if (nativo) return new nativo({ formats: FORMATOS })
  const { BarcodeDetector } = await import('barcode-detector/ponyfill')
  return new BarcodeDetector({ formats: FORMATOS as never }) as unknown as Detector
}

/**
 * Cámara para leer códigos de barras.
 * continuo: no se cierra al leer; sigue leyendo (ignora el mismo código por 2,5 s).
 * pausado: deja de leer mientras se resuelve algo (p. ej. crear un producto).
 * panel: contenido extra sobre la cámara (p. ej. el precio del último producto leído).
 */
export function Escaner({ onCodigo, onCerrar, continuo = false, pausado = false, mensaje, conteo, panel }: {
  onCodigo: (c: string) => void; onCerrar: () => void; continuo?: boolean; pausado?: boolean; mensaje?: string | null; conteo?: number; panel?: ReactNode
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const alCodigo = useRef(onCodigo)
  alCodigo.current = onCodigo
  const pausa = useRef(pausado)
  pausa.current = pausado
  useEffect(() => {
    let stream: MediaStream | null = null
    let activo = true
    let t: number | undefined
    prepararBip()
    ;(async () => {
      try {
        const det = await crearDetector()
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false })
        if (!activo) return
        video.current!.srcObject = stream
        await video.current!.play()
        let ultimo = ''
        let ultimoT = 0
        const ciclo = async () => {
          if (!activo) return
          try {
            const r = pausa.current ? [] : await det.detect(video.current!)
            const c = r[0]?.rawValue?.trim()
            if (c && activo && !(continuo && c === ultimo && Date.now() - ultimoT < 2500)) {
              bip()
              navigator.vibrate?.(80)
              ultimo = c
              ultimoT = Date.now()
              if (!continuo) activo = false
              alCodigo.current(c)
              if (!continuo) return
              t = window.setTimeout(ciclo, 900) // pausa corta para mover el siguiente producto
              return
            }
          } catch { /* cuadro sin imagen todavía */ }
          t = window.setTimeout(ciclo, 200)
        }
        void ciclo()
      } catch (e) {
        setError((e as Error).name === 'NotAllowedError' ? 'Permite el uso de la cámara para escanear.' : 'No se pudo abrir la cámara.')
      }
    })()
    return () => { activo = false; clearTimeout(t); stream?.getTracks().forEach((x) => x.stop()) }
  }, [])
  return (
    <div className="escaner">
      <video ref={video} playsInline muted />
      <div className="marco" />
      <button className="icono-btn" style={{ position: 'absolute', top: 'calc(env(safe-area-inset-top) + 12px)', right: 12, color: '#fff', background: 'rgb(0 0 0 / .4)' }} onClick={onCerrar} aria-label="Cerrar">✕</button>
      <div className="pie">
        {panel}
        {error ?? (!panel && mensaje ? <div style={{ background: 'rgb(0 0 0 / .55)', display: 'inline-block', padding: '8px 14px', borderRadius: 10, marginBottom: 12, maxWidth: '90%' }}>{mensaje}</div> : null)}
        {!error && !panel && <div>{continuo ? 'Pasa los productos uno por uno' : 'Apunta al código de barras'}</div>}
        {continuo && (
          <button className="btn" style={{ marginTop: 14, minWidth: 200 }} onClick={onCerrar}>
            Listo{conteo ? ` · ${conteo} productos` : ''}
          </button>
        )}
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ Selector de producto
export function SelectorProducto({ onElegir, onCerrar, titulo = 'Agregar producto' }: { onElegir: (p: Producto) => void; onCerrar: () => void; titulo?: string }) {
  const ix = useIndices()
  const [q, setQ] = useState('')
  const [escanear, setEscanear] = useState(false)
  const [noEncontrado, setNoEncontrado] = useState<string | null>(null)
  const [crear, setCrear] = useState<{ codigo?: string; nombre?: string } | null>(null)
  const productos = useMemo(() => vivos('productos').filter((p) => p.activo), [ix])
  const resultado = useMemo(() => {
    const t = normal(q.trim())
    const lista = t
      ? productos.filter((p) => normal(p.nombre).includes(t) || p.codigo_barras?.includes(t))
      : productos
    return lista.sort((a, b) => (ix.vecesProducto.get(b.id) ?? 0) - (ix.vecesProducto.get(a.id) ?? 0)).slice(0, 60)
  }, [q, productos, ix])

  const alCodigo = (c: string) => {
    setEscanear(false)
    const p = productos.find((x) => x.codigo_barras === c)
    if (p) onElegir(p)
    else setNoEncontrado(c)
  }

  return (
    <Hoja titulo={titulo} onCerrar={onCerrar} arriba>
      <div style={{ display: 'flex', gap: 8 }}>
        <div className="buscar" style={{ flex: 1 }}>
          <input className="entrada" placeholder="Buscar por nombre o código" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        </div>
        <button className="btn" aria-label="Escanear" onClick={() => setEscanear(true)}>▥</button>
      </div>
      {noEncontrado && (
        <div className="aviso alerta">
          El código {noEncontrado} no está en tus productos.{' '}
          <button className="btn chico" onClick={() => setCrear({ codigo: noEncontrado })}>Crear producto</button>
        </div>
      )}
      <div className="lista">
        {resultado.map((p) => {
          const u = ix.ultimoPrecio.get(p.id)
          return (
            <button key={p.id} className="fila" onClick={() => onElegir(p)}>
              <Foto ruta={p.imagen} tam={40} emoji="📦" />
              <div className="cuerpo">
                <div className="titulo">{p.nombre}</div>
                <div className="sub">{nombreCategoria(p.categoria_id)}{u ? ` · último ${pesos(u.precio)}${p.unidad !== 'und' ? '/' + p.unidad : ''}` : ''}</div>
              </div>
            </button>
          )
        })}
        {!resultado.length && <div className="vacio">Sin resultados</div>}
      </div>
      <button className="btn sec bloque" onClick={() => setCrear({ nombre: q })}>＋ Crear producto nuevo</button>
      {escanear && <Escaner onCodigo={alCodigo} onCerrar={() => setEscanear(false)} />}
      {crear && (
        <Hoja titulo="Nuevo producto" onCerrar={() => setCrear(null)}>
          <FormProducto codigo={crear.codigo} nombre={crear.nombre}
            onGuardado={(id) => { setCrear(null); const p = datos.productos.get(id); if (p) onElegir(p) }} />
        </Hoja>
      )}
    </Hoja>
  )
}

/** <option> de categorías agrupadas por la principal.
 *  hojas: solo lo que puede tener productos (subcategorías y principales sin hijas).
 *  Si no, cada principal con hijas se puede elegir entera ("Todo Mercado"). */
export function OpcionesCategoria({ hojas }: { hojas?: boolean }) {
  return <>
    {arbol().map(({ madre, hijas }) => hijas.length ? (
      <optgroup key={madre.id} label={madre.nombre}>
        {!hojas && <option value={madre.id}>Todo {madre.nombre}</option>}
        {hijas.map((h) => <option key={h.id} value={h.id}>{h.nombre}</option>)}
      </optgroup>
    ) : <option key={madre.id} value={madre.id}>{madre.nombre}</option>)}
  </>
}

export const EMOJI_TIPO: Record<string, string> = {
  banco: '🏦', efectivo: '💵', ahorro: '🐷', tarjeta_credito: '💳', por_cobrar: '🤝',
}
