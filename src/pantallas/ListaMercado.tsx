import { useMemo, useState } from 'react'
import { Barra, Foto, SelectorProducto } from '../componentes'
import { useIndices } from '../lib/calculos'
import { raizDe } from '../lib/categorias'
import { datos, eliminar, guardar, guardarVarios, vivos } from '../lib/store'
import { haceDias, numero, pesos } from '../lib/formato'

/** Productos que se compran con regularidad y ya "les toca" según su frecuencia. */
function useSugerencias(enLista: Set<string>) {
  const ix = useIndices()
  return useMemo(() => {
    const fechas = new Map<string, number[]>()
    for (const c of ix.compras) for (const g of ix.gastosPorCompra.get(c.id) ?? []) {
      const p = datos.productos.get(g.producto_id)
      if (!p?.activo || datos.categorias.get(raizDe(p.categoria_id) ?? '')?.nombre !== 'Mercado') continue
      const l = fechas.get(g.producto_id) ?? []
      const t = new Date(c.fecha).getTime()
      if (!l.length || l[l.length - 1] - t > 86400000) l.push(t) // una vez por día
      fechas.set(g.producto_id, l)
    }
    const hoy = Date.now()
    const r: { id: string; cada: number; dias: number }[] = []
    for (const [id, l] of fechas) {
      if (l.length < 4 || enLista.has(id)) continue
      const recientes = l.slice(0, 8)
      const cada = (recientes[0] - recientes[recientes.length - 1]) / (recientes.length - 1) / 86400000
      const dias = (hoy - recientes[0]) / 86400000
      if (cada <= 60 && dias >= cada * 0.9 && dias <= cada * 3) r.push({ id, cada, dias })
    }
    return r.sort((a, b) => b.dias / b.cada - a.dias / a.cada).slice(0, 15)
  }, [ix, enLista])
}

export default function ListaMercado() {
  const ix = useIndices()
  const [elegir, setElegir] = useState(false)
  const items = vivos('lista_mercado')
  const pendientes = items.filter((i) => !i.comprado).sort((a, b) => (a.creado_en ?? '').localeCompare(b.creado_en ?? ''))
  const comprados = items.filter((i) => i.comprado).sort((a, b) => (b.actualizado_en ?? '').localeCompare(a.actualizado_en ?? '')).slice(0, 15)
  const enLista = useMemo(() => new Set(pendientes.map((i) => i.producto_id)), [pendientes.map((i) => i.producto_id).join()])
  const sugerencias = useSugerencias(enLista)
  const estimado = pendientes.reduce((s, i) => s + (ix.ultimoPrecio.get(i.producto_id)?.precio ?? 0) * i.cantidad, 0)

  const agregar = (producto_id: string) => {
    if (!enLista.has(producto_id)) void guardar('lista_mercado', { producto_id, cantidad: 1, comprado: false })
  }
  const compartir = async () => {
    const txt = '🛒 Lista de mercado\n' + pendientes.map((i) => `• ${datos.productos.get(i.producto_id)?.nombre}${i.cantidad !== 1 ? ` x${numero(i.cantidad)}` : ''}`).join('\n')
    if (navigator.share) await navigator.share({ text: txt }).catch(() => {})
    else { await navigator.clipboard.writeText(txt); alert('Lista copiada') }
  }

  return (
    <>
      <Barra titulo="Lista de mercado" atras>
        {pendientes.length > 0 && <button className="icono-btn" aria-label="Compartir" onClick={compartir}>📤</button>}
      </Barra>
      <div className="contenido">
        <button className="btn bloque" style={{ marginBottom: 10 }} onClick={() => setElegir(true)}>＋ Agregar a la lista</button>
        {pendientes.length > 0 && (
          <>
            <div className="seccion"><span>Por comprar ({pendientes.length})</span><span>≈ {pesos(estimado)}</span></div>
            <div className="lista">
              {pendientes.map((i) => {
                const p = datos.productos.get(i.producto_id)
                return (
                  <div key={i.id} className="fila">
                    <input type="checkbox" style={{ width: 24, height: 24 }} aria-label="Comprado" onChange={() => void guardar('lista_mercado', { id: i.id, comprado: true })} />
                    <Foto ruta={p?.imagen} tam={36} emoji="📦" />
                    <div className="cuerpo"><div className="titulo">{p?.nombre}</div></div>
                    <button className="btn sec chico" onClick={() => void guardar('lista_mercado', { id: i.id, cantidad: Math.max(1, i.cantidad - 1) })}>−</button>
                    <b>{numero(i.cantidad)}</b>
                    <button className="btn sec chico" onClick={() => void guardar('lista_mercado', { id: i.id, cantidad: i.cantidad + 1 })}>＋</button>
                    <button className="icono-btn" aria-label="Quitar" onClick={() => void eliminar('lista_mercado', [i.id])}>✕</button>
                  </div>
                )
              })}
            </div>
            <p className="ayuda">Al registrar una compra con estos productos, se marcan solos como comprados.</p>
          </>
        )}
        {sugerencias.length > 0 && (
          <>
            <div className="seccion"><span>Sugeridos: ya les toca</span>
              <button className="chip ok" style={{ border: 0 }} onClick={() => void guardarVarios(sugerencias.map((s) => ({ tabla: 'lista_mercado' as const, fila: { producto_id: s.id, cantidad: 1, comprado: false } })))}>Agregar todos</button>
            </div>
            <div className="lista">
              {sugerencias.map((s) => {
                const p = datos.productos.get(s.id)
                return (
                  <button key={s.id} className="fila" onClick={() => agregar(s.id)}>
                    <Foto ruta={p?.imagen} tam={36} emoji="📦" />
                    <div className="cuerpo"><div className="titulo">{p?.nombre}</div><div className="sub">Lo compran cada ~{Math.round(s.cada)} días · último {haceDias(ix.ultimaCompraProducto.get(s.id)!)}</div></div>
                    <span className="chip ok">＋</span>
                  </button>
                )
              })}
            </div>
          </>
        )}
        {comprados.length > 0 && (
          <>
            <div className="seccion"><span>Comprados recientemente</span></div>
            <div className="lista">
              {comprados.map((i) => (
                <div key={i.id} className="fila" style={{ opacity: 0.6 }}>
                  <input type="checkbox" checked style={{ width: 24, height: 24 }} aria-label="Volver a pendiente" onChange={() => void guardar('lista_mercado', { id: i.id, comprado: false, compra_id: null })} />
                  <div className="cuerpo"><div className="titulo" style={{ textDecoration: 'line-through' }}>{datos.productos.get(i.producto_id)?.nombre}</div></div>
                </div>
              ))}
            </div>
          </>
        )}
        {!pendientes.length && !sugerencias.length && !comprados.length && <div className="vacio">La lista está vacía</div>}
      </div>
      {elegir && <SelectorProducto titulo="Agregar a la lista" onElegir={(p) => { agregar(p.id); setElegir(false) }} onCerrar={() => setElegir(false)} />}
    </>
  )
}
