import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Barra, BotonFoto, Foto, SelectorProducto } from '../componentes'
import { datos, eliminar, guardarVarios } from '../lib/store'
import { DIFICULTAD, ingredientesDe, pasosDe, TIPOS_RECETA } from '../lib/recetas'
import { leerCantidad } from '../lib/formato'
import type { Receta } from '../lib/tipos'

interface Ing { id?: string; clave: string; producto_id: string | null; nombre_libre: string; cantidad: string; cantidad_compra: string; nota: string }
interface Paso { id?: string; clave: string; texto: string; minutos: string }

const UNIDAD_TXT: Record<string, string> = { und: 'unidades (paquetes) del producto', kg: 'kg', lb: 'libras', l: 'litros' }

export default function RecetaForm() {
  const { id } = useParams()
  const nav = useNavigate()
  const r = id ? datos.recetas.get(id) : undefined
  const [f, setF] = useState<Partial<Receta>>(() => r ? { ...r } : { nombre: '', tipo: 'Almuerzo', favorita: false })
  const [ings, setIngs] = useState<Ing[]>(() => (r ? ingredientesDe(r.id) : []).map((i) => ({
    id: i.id, clave: i.id, producto_id: i.producto_id ?? null, nombre_libre: i.nombre_libre ?? '', cantidad: i.cantidad ?? '',
    cantidad_compra: i.cantidad_compra != null ? String(i.cantidad_compra).replace('.', ',') : '', nota: i.nota ?? '',
  })))
  const [pasos, setPasos] = useState<Paso[]>(() => (r ? pasosDe(r.id) : []).map((p) => ({
    id: p.id, clave: p.id, texto: p.texto, minutos: p.temporizador_seg ? String(Math.round(p.temporizador_seg / 60)) : '',
  })))
  const [borrados, setBorrados] = useState<{ ing: string[]; paso: string[] }>({ ing: [], paso: [] })
  const [elegir, setElegir] = useState(false)
  const [libre, setLibre] = useState('')
  const [error, setError] = useState<string | null>(null)

  const nuevoIng = (producto_id: string | null, nombre_libre = ''): Ing =>
    ({ clave: crypto.randomUUID(), producto_id, nombre_libre, cantidad: '', cantidad_compra: '', nota: '' })
  const editIng = (k: string, c: Partial<Ing>) => setIngs(ings.map((i) => (i.clave === k ? { ...i, ...c } : i)))
  const editPaso = (k: string, c: Partial<Paso>) => setPasos(pasos.map((p) => (p.clave === k ? { ...p, ...c } : p)))
  function mover<T>(lista: T[], k: number, d: number) {
    const n = [...lista]
    const j = k + d
    if (j < 0 || j >= n.length) return lista
    ;[n[k], n[j]] = [n[j], n[k]]
    return n
  }

  const enviar = async () => {
    if (!f.nombre?.trim()) return setError('Escribe el nombre de la receta.')
    const rid = r?.id ?? crypto.randomUUID()
    const ahora = new Date().toISOString()
    await guardarVarios([
      { tabla: 'recetas', fila: { id: rid, nombre: f.nombre.trim(), tipo: f.tipo || null, porciones: f.porciones || null, tiempo_min: f.tiempo_min || null, dificultad: f.dificultad || null, imagen: f.imagen ?? null, favorita: !!f.favorita } },
      ...ings.map((i, k) => ({ tabla: 'receta_ingredientes' as const, fila: {
        id: i.id, receta_id: rid, producto_id: i.producto_id, nombre_libre: i.producto_id ? null : i.nombre_libre.trim(),
        cantidad: i.cantidad.trim() || null, cantidad_compra: leerCantidad(i.cantidad_compra) || null, nota: i.nota.trim() || null, orden: k,
      } })),
      ...pasos.filter((p) => p.texto.trim()).map((p, k) => ({ tabla: 'receta_pasos' as const, fila: {
        id: p.id, receta_id: rid, orden: k, texto: p.texto.trim(), temporizador_seg: Number(p.minutos) > 0 ? Math.round(Number(p.minutos) * 60) : null,
      } })),
      ...borrados.ing.map((x) => ({ tabla: 'receta_ingredientes' as const, fila: { id: x, eliminado_en: ahora } })),
      ...borrados.paso.map((x) => ({ tabla: 'receta_pasos' as const, fila: { id: x, eliminado_en: ahora } })),
    ])
    nav(`/recetas/${rid}`, { replace: true })
  }

  const borrarReceta = async () => {
    if (!r || !confirm('¿Eliminar esta receta?')) return
    await eliminar('recetas', [r.id])
    nav('/recetas', { replace: true })
  }

  return (
    <>
      <Barra titulo={r ? 'Editar receta' : 'Nueva receta'} atras>
        {r && <button className="icono-btn" aria-label="Eliminar" onClick={borrarReceta}>🗑</button>}
      </Barra>
      <div className="contenido">
        <div className="tarjeta">
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12 }}>
            <Foto ruta={f.imagen} tam={72} emoji="🍲" />
            <BotonFoto carpeta="recetas" texto="📷 Foto del plato" alListo={(x) => setF({ ...f, imagen: x })} />
          </div>
          <label className="campo"><span>Nombre</span><input value={f.nombre ?? ''} onChange={(e) => setF({ ...f, nombre: e.target.value })} /></label>
          <div className="dos">
            <label className="campo"><span>Comida</span>
              <select value={f.tipo ?? ''} onChange={(e) => setF({ ...f, tipo: e.target.value })}>
                <option value="">—</option>
                {TIPOS_RECETA.map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
            <label className="campo"><span>Dificultad</span>
              <select value={f.dificultad ?? ''} onChange={(e) => setF({ ...f, dificultad: (e.target.value || null) as Receta['dificultad'] })}>
                <option value="">—</option>
                {Object.entries(DIFICULTAD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className="campo"><span>Porciones</span><input inputMode="numeric" value={f.porciones ?? ''} onChange={(e) => setF({ ...f, porciones: Number(e.target.value) || null })} /></label>
            <label className="campo"><span>Tiempo (min)</span><input inputMode="numeric" value={f.tiempo_min ?? ''} onChange={(e) => setF({ ...f, tiempo_min: Number(e.target.value) || null })} /></label>
          </div>
        </div>

        <div className="seccion"><span>Ingredientes ({ings.length})</span></div>
        <div className="lista">
          {ings.map((i, k) => {
            const p = i.producto_id ? datos.productos.get(i.producto_id) : undefined
            return (
              <div key={i.clave} style={{ padding: '10px 14px', borderBottom: '1px solid var(--borde)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <b style={{ flex: 1 }}>{p ? p.nombre : <input className="entrada" value={i.nombre_libre} onChange={(e) => editIng(i.clave, { nombre_libre: e.target.value })} />}</b>
                  <button className="icono-btn" aria-label="Subir" onClick={() => setIngs(mover(ings, k, -1))}>↑</button>
                  <button className="icono-btn" aria-label="Quitar" onClick={() => { if (i.id) setBorrados({ ...borrados, ing: [...borrados.ing, i.id] }); setIngs(ings.filter((x) => x.clave !== i.clave)) }}>✕</button>
                </div>
                <div className="dos" style={{ marginTop: 6 }}>
                  <input className="entrada" placeholder="Cantidad (ej. 2 tazas)" value={i.cantidad} onChange={(e) => editIng(i.clave, { cantidad: e.target.value })} />
                  <input className="entrada" placeholder="Nota (ej. picada)" value={i.nota} onChange={(e) => editIng(i.clave, { nota: e.target.value })} />
                </div>
                {p && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, fontSize: '0.85rem' }} className="suave">
                    Para el costo, usa
                    <input className="entrada" style={{ width: 80, minHeight: 36, padding: 6 }} inputMode="decimal" placeholder="0,5" value={i.cantidad_compra} onChange={(e) => editIng(i.clave, { cantidad_compra: e.target.value })} />
                    {UNIDAD_TXT[p.unidad]}
                  </label>
                )}
              </div>
            )
          })}
        </div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
          <button className="btn sec" style={{ flex: 1 }} onClick={() => setElegir(true)}>＋ Del catálogo</button>
          <input className="entrada" style={{ flex: 1 }} placeholder="Otro (sal, agua…)" value={libre} onChange={(e) => setLibre(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && libre.trim()) { setIngs([...ings, nuevoIng(null, libre.trim())]); setLibre('') } }} />
          {libre.trim() && <button className="btn sec" onClick={() => { setIngs([...ings, nuevoIng(null, libre.trim())]); setLibre('') }}>＋</button>}
        </div>

        <div className="seccion"><span>Pasos ({pasos.length})</span></div>
        <div className="lista">
          {pasos.map((p, k) => (
            <div key={p.clave} style={{ padding: '10px 14px', borderBottom: '1px solid var(--borde)' }}>
              <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                <b style={{ color: 'var(--verde)', paddingTop: 12 }}>{k + 1}</b>
                <textarea className="entrada" rows={2} value={p.texto} onChange={(e) => editPaso(p.clave, { texto: e.target.value })} />
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <button className="icono-btn" aria-label="Subir" onClick={() => setPasos(mover(pasos, k, -1))}>↑</button>
                  <button className="icono-btn" aria-label="Quitar" onClick={() => { if (p.id) setBorrados({ ...borrados, paso: [...borrados.paso, p.id] }); setPasos(pasos.filter((x) => x.clave !== p.clave)) }}>✕</button>
                </div>
              </div>
              <label className="suave" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', marginTop: 4 }}>
                ⏱ Temporizador <input className="entrada" style={{ width: 70, minHeight: 36, padding: 6 }} inputMode="numeric" value={p.minutos} onChange={(e) => editPaso(p.clave, { minutos: e.target.value.replace(/\D/g, '') })} /> min
              </label>
            </div>
          ))}
        </div>
        <button className="btn sec bloque" style={{ marginBottom: 14 }} onClick={() => setPasos([...pasos, { clave: crypto.randomUUID(), texto: '', minutos: '' }])}>＋ Agregar paso</button>

        {error && <div className="aviso mal">{error}</div>}
        <button className="btn bloque" onClick={enviar}>Guardar receta</button>
      </div>
      {elegir && <SelectorProducto titulo="Ingrediente" onElegir={(p) => { setIngs([...ings, nuevoIng(p.id)]); setElegir(false) }} onCerrar={() => setElegir(false)} />}
    </>
  )
}
