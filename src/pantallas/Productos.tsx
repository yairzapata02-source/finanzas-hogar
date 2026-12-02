import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Barra, Escaner, Foto } from '../componentes'
import { FormProducto } from '../FormProducto'
import { useIndices } from '../lib/calculos'
import { datos, guardar, vivos } from '../lib/store'
import { fechaCorta, haceDias, normal, numero, pesos } from '../lib/formato'

export default function Productos() {
  const ix = useIndices()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [escanear, setEscanear] = useState(false)
  const cats = vivos('categorias').sort((a, b) => a.orden - b.orden)
  const lista = useMemo(() => {
    const t = normal(q.trim())
    return vivos('productos')
      .filter((p) => (!cat || p.categoria_id === cat) && (!t || normal(p.nombre).includes(t) || p.codigo_barras?.includes(t)))
      .sort((a, b) => (ix.vecesProducto.get(b.id) ?? 0) - (ix.vecesProducto.get(a.id) ?? 0))
      .slice(0, 150)
  }, [q, cat, ix])

  return (
    <>
      <Barra titulo="Productos" atras>
        <button className="icono-btn" aria-label="Escanear" onClick={() => setEscanear(true)}>▥</button>
      </Barra>
      <div className="contenido">
        <div className="buscar"><input className="entrada" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select className="entrada" style={{ marginBottom: 10 }} value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">Todas las categorías</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
        <div className="lista">
          {lista.map((p) => {
            const u = ix.ultimoPrecio.get(p.id)
            return (
              <Link key={p.id} to={`/productos/${p.id}`} className="fila" style={{ opacity: p.activo ? 1 : 0.5 }}>
                <Foto ruta={p.imagen} tam={44} emoji="📦" />
                <div className="cuerpo">
                  <div className="titulo">{p.nombre}</div>
                  <div className="sub">{datos.categorias.get(p.categoria_id)?.nombre} · {ix.vecesProducto.get(p.id) ?? 0} compras</div>
                </div>
                {u && <div className="monto">{pesos(u.precio)}</div>}
              </Link>
            )
          })}
          {!lista.length && <div className="vacio">Sin resultados</div>}
        </div>
      </div>
      <button className="fab" aria-label="Nuevo producto" onClick={() => nav('/productos/nuevo')}>＋</button>
      {escanear && (
        <Escaner onCerrar={() => setEscanear(false)} onCodigo={(c) => {
          setEscanear(false)
          const p = vivos('productos').find((x) => x.codigo_barras === c)
          nav(p ? `/productos/${p.id}` : `/productos/nuevo?codigo=${c}`)
        }} />
      )}
    </>
  )
}

export function ProductoPagina() {
  const { id } = useParams()
  const nav = useNavigate()
  const ix = useIndices()
  const nuevo = id === 'nuevo'
  const p = !nuevo && id ? datos.productos.get(id) : undefined
  const [qs] = useSearchParams()

  const historial = useMemo(() => {
    if (!p) return []
    const r: { fecha: string; tienda: string; cantidad: number; precio: number; compra: string }[] = []
    for (const c of ix.compras) for (const g of ix.gastosPorCompra.get(c.id) ?? [])
      if (g.producto_id === p.id) r.push({ fecha: c.fecha, tienda: datos.tiendas.get(c.tienda_id)?.nombre ?? '', cantidad: g.cantidad, precio: g.precio_unitario, compra: c.id })
    return r
  }, [p, ix])

  if (!nuevo && !p) return <><Barra titulo="Producto" atras /><div className="vacio">No encontrado</div></>
  const precios = historial.map((h) => h.precio)

  return (
    <>
      <Barra titulo={nuevo ? 'Nuevo producto' : p!.nombre} atras />
      <div className="contenido">
        <div className="tarjeta">
          <FormProducto key={id} producto={p} codigo={qs.get('codigo') ?? undefined} nombre={qs.get('nombre') ?? undefined}
            onGuardado={() => nav(-1)} />
        </div>
        {p && (
          <>
            {historial.length > 0 && (
              <div className="cifras">
                <div className="cifra"><div className="et">Último precio</div><div className="val">{pesos(precios[0])}</div><div className="ayuda">{haceDias(historial[0].fecha)} · {historial[0].tienda}</div></div>
                <div className="cifra"><div className="et">Más barato</div><div className="val">{pesos(Math.min(...precios))}</div>
                  <div className="ayuda">{historial.find((h) => h.precio === Math.min(...precios))?.tienda}</div></div>
              </div>
            )}
            <div className="seccion"><span>Historial ({historial.length})</span></div>
            <div className="lista">
              {historial.slice(0, 50).map((h, i) => (
                <Link key={i} to={`/compras/${h.compra}`} className="fila">
                  <div className="cuerpo"><div className="titulo">{h.tienda}</div><div className="sub">{fechaCorta(h.fecha)} · {numero(h.cantidad)} {p.unidad}</div></div>
                  <div className="monto">{pesos(h.precio)}</div>
                </Link>
              ))}
              {!historial.length && <div className="vacio">Aún no se ha comprado</div>}
            </div>
            <button className="btn sec bloque" onClick={async () => { await guardar('productos', { id: p.id, activo: !p.activo }); nav(-1) }}>
              {p.activo ? 'Ocultar producto (ya no se compra)' : 'Volver a mostrar producto'}
            </button>
          </>
        )}
      </div>
    </>
  )
}
