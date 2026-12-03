import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Barra, EMOJI_TIPO, Foto, Hoja } from '../componentes'
import { useIndices } from '../lib/calculos'
import { datos } from '../lib/store'
import { dia, fechaLarga, hora, normal, numero, pesos } from '../lib/formato'

const PAGINA = 40

export default function Compras() {
  const ix = useIndices()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [cuantas, setCuantas] = useState(PAGINA)
  const [abierta, setAbierta] = useState<string | null>(null)

  const filtradas = useMemo(() => {
    const t = normal(q.trim())
    if (!t) return ix.compras
    return ix.compras.filter((c) => {
      if (normal(datos.tiendas.get(c.tienda_id)?.nombre ?? '').includes(t)) return true
      if (c.nota && normal(c.nota).includes(t)) return true
      return (ix.gastosPorCompra.get(c.id) ?? []).some((g) =>
        normal(datos.productos.get(g.producto_id)?.nombre ?? '').includes(t) || (g.nota && normal(g.nota).includes(t)))
    })
  }, [q, ix])

  const grupos = useMemo(() => {
    const m = new Map<string, typeof filtradas>()
    for (const c of filtradas.slice(0, cuantas)) {
      const k = dia(c.fecha)
      m.set(k, [...(m.get(k) ?? []), c])
    }
    return [...m.entries()]
  }, [filtradas, cuantas])

  return (
    <>
      <Barra titulo="Compras">
        <Link to="/lista" className="icono-btn" aria-label="Lista de mercado">📝</Link>
      </Barra>
      <div className="contenido">
        <div className="buscar">
          <input className="entrada" placeholder="Buscar tienda o producto" value={q} onChange={(e) => { setQ(e.target.value); setCuantas(PAGINA) }} />
        </div>
        {grupos.map(([d, compras]) => (
          <div key={d}>
            <div className="seccion">
              <span>{fechaLarga(compras[0].fecha)}</span>
              <span>{pesos(compras.reduce((s, c) => s + (ix.totalCompra.get(c.id) ?? 0), 0))}</span>
            </div>
            <div className="lista">
              {compras.map((c) => {
                const t = datos.tiendas.get(c.tienda_id)
                const b = datos.billeteras.get(c.billetera_id)
                const lineas = ix.gastosPorCompra.get(c.id) ?? []
                const total = ix.totalCompra.get(c.id) ?? 0
                const dif = c.total_factura != null ? Math.round((c.total_factura - total) * 100) / 100 : null
                const resumen = lineas.length === 1
                  ? datos.productos.get(lineas[0].producto_id)?.nombre
                  : `${lineas.length} productos`
                return (
                  <div key={c.id} className="fila" role="button" tabIndex={0} style={{ cursor: 'pointer' }} onClick={() => setAbierta(c.id)}>
                    <Foto ruta={t?.imagen} tam={44} iniciales={t?.nombre ?? '?'} />
                    <div className="cuerpo">
                      <div className="titulo">{t?.nombre ?? 'Tienda'}</div>
                      <div className="sub" style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        {lineas.length === 1 && <Foto ruta={datos.productos.get(lineas[0].producto_id)?.imagen} tam={20} emoji="📦" />}
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{resumen}</span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 3 }}>
                      {b && <Foto ruta={b.imagen} tam={26} emoji={EMOJI_TIPO[b.tipo]} alt={b.nombre} />}
                      <div className="monto">{pesos(total)}</div>
                      {dif !== null && (
                        <div style={{ textAlign: 'right' }}>
                          <span className={`chip ${dif === 0 ? 'ok' : 'alerta'}`}>{dif === 0 ? '✓ cuadra' : `Dif. ${pesos(dif)}`}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ))}
        {!filtradas.length && <div className="vacio">{q ? 'Sin resultados' : 'Aún no hay compras'}</div>}
        {filtradas.length > cuantas && (
          <button className="btn sec bloque" onClick={() => setCuantas(cuantas + PAGINA * 2)}>Ver más</button>
        )}
      </div>
      {abierta && <DetalleCompra id={abierta} onCerrar={() => setAbierta(null)} />}
      <button className="fab" aria-label="Nueva compra" onClick={() => nav('/compras/nueva')}>＋</button>
    </>
  )
}

/** Drill down de una compra: sus productos en el orden en que se registraron. */
function DetalleCompra({ id, onCerrar }: { id: string; onCerrar: () => void }) {
  const ix = useIndices()
  const nav = useNavigate()
  const c = datos.compras.get(id)
  if (!c) return null
  const t = datos.tiendas.get(c.tienda_id)
  const b = datos.billeteras.get(c.billetera_id)
  const lineas = ix.gastosPorCompra.get(c.id) ?? []
  const total = ix.totalCompra.get(c.id) ?? 0
  const dif = c.total_factura != null ? Math.round((c.total_factura - total) * 100) / 100 : null
  return (
    <Hoja titulo={t?.nombre ?? 'Compra'} onCerrar={onCerrar}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12 }}>
        <Foto ruta={t?.imagen} tam={52} iniciales={t?.nombre ?? '?'} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700 }}>{fechaLarga(c.fecha)} · {hora(c.fecha)}</div>
          <div className="suave" style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
            {b && <Foto ruta={b.imagen} tam={22} emoji={EMOJI_TIPO[b.tipo]} alt={b.nombre} />}
            <span>{b?.nombre ?? '—'}</span>
          </div>
        </div>
      </div>
      <div className="lista">
        {lineas.map((g, i) => {
          const p = datos.productos.get(g.producto_id)
          return (
            <div key={g.id} className="fila">
              <span className="suave" style={{ fontSize: '0.75rem', minWidth: 16 }}>{i + 1}</span>
              <Foto ruta={p?.imagen} tam={36} emoji="📦" />
              <div className="cuerpo">
                <div className="titulo">{p?.nombre ?? '—'}</div>
                <div className="sub">{numero(g.cantidad)} {p?.unidad ?? 'und'} × {pesos(g.precio_unitario)}{g.nota ? ` · ${g.nota}` : ''}</div>
              </div>
              <div className="monto">{pesos(g.total ?? g.cantidad * g.precio_unitario)}</div>
            </div>
          )
        })}
        {!lineas.length && <div className="vacio">Sin productos</div>}
      </div>
      <div className="tarjeta" style={{ marginTop: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.15rem' }}><b>Total</b><b>{pesos(total)}</b></div>
        {dif !== null && (
          <div className={dif === 0 ? 'pos' : 'neg'} style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
            <span>{dif === 0 ? '✓ Cuadra con la factura' : `Factura ${pesos(c.total_factura!)}`}</span>
            {dif !== 0 && <b>Dif. {pesos(dif)}</b>}
          </div>
        )}
        {c.nota && <div className="suave" style={{ marginTop: 6 }}>📝 {c.nota}</div>}
      </div>
      <button className="btn bloque" style={{ marginTop: 12 }} onClick={() => nav(`/compras/${c.id}`)}>✎ Editar compra</button>
    </Hoja>
  )
}
