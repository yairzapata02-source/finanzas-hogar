import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Barra, CampoPesos, Hoja, OpcionesCategoria } from '../componentes'
import { estaEn } from '../lib/categorias'
import { resumenMes, useIndices } from '../lib/calculos'
import { datos, guardar } from '../lib/store'
import { dia, fechaLarga, hora, mes, nombreMes, pesos } from '../lib/formato'

const FUENTE: Record<string, string> = { salario: 'Salario', reembolso: 'Reembolsos', venta: 'Ventas', ajuste: 'Ajustes', otro: 'Otros' }

function mover(m: string, d: number) {
  const [a, b] = m.split('-').map(Number)
  const x = new Date(a, b - 1 + d, 15)
  return mes(x.toISOString())
}

export default function Resumen() {
  const ix = useIndices()
  const [m, setM] = useState(() => mes(new Date().toISOString()))
  const [abierta, setAbierta] = useState<string | null>(null)
  const [presupuesto, setPresupuesto] = useState<string | null>(null)
  const [vista, setVista] = useState<'categorias' | 'dias'>('categorias')
  const [filtroCat, setFiltroCat] = useState('')
  const [diaAbierto, setDiaAbierto] = useState<string | null>(null)
  const r = useMemo(() => resumenMes(ix, m), [ix, m])
  const ant = useMemo(() => resumenMes(ix, mover(m, -1)), [ix, m])
  const esActual = m === mes(new Date().toISOString())

  // Productos más gastados de una categoría en el mes
  const detalle = useMemo(() => {
    if (!abierta) return []
    const t = new Map<string, number>()
    for (const c of ix.compras) {
      if (mes(c.fecha) !== m) continue
      for (const g of ix.gastosPorCompra.get(c.id) ?? []) {
        const cid = datos.productos.get(g.producto_id)?.categoria_id
        if (abierta === '-' ? cid && datos.categorias.has(cid) : !estaEn(cid, abierta)) continue
        t.set(g.producto_id, (t.get(g.producto_id) ?? 0) + (g.total ?? 0))
      }
    }
    return [...t.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)
  }, [abierta, ix, m])

  // Vista por día: qué días se compró (opcionalmente de una sola categoría)
  const diasDelMes = useMemo(() => {
    const m2 = new Map<string, { total: number; compras: { id: string; tienda: string; total: number; hora: string }[] }>()
    for (const c of ix.compras) {
      if (mes(c.fecha) !== m) continue
      let t = 0
      for (const g of ix.gastosPorCompra.get(c.id) ?? []) {
        if (!filtroCat || estaEn(datos.productos.get(g.producto_id)?.categoria_id, filtroCat)) t += g.total ?? 0
      }
      if (!t) continue
      const k = dia(c.fecha)
      const d = m2.get(k) ?? { total: 0, compras: [] }
      d.total += t
      d.compras.push({ id: c.id, tienda: datos.tiendas.get(c.tienda_id)?.nombre ?? 'Compra', total: t, hora: hora(c.fecha) })
      m2.set(k, d)
    }
    return [...m2.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [ix, m, filtroCat])
  const totalDias = diasDelMes.reduce((s, [, d]) => s + d.total, 0)

  const variacion = ant.neto ? Math.round(((r.neto - ant.neto) / ant.neto) * 100) : null
  const balance = r.ingresos - r.neto

  return (
    <>
      <Barra titulo="Resumen" />
      <div className="contenido">
        <div className="tarjeta" style={{ display: 'flex', alignItems: 'center', padding: 8 }}>
          <button className="icono-btn" aria-label="Mes anterior" onClick={() => setM(mover(m, -1))}>‹</button>
          <b style={{ flex: 1, textAlign: 'center' }}>{nombreMes(m)}</b>
          <button className="icono-btn" aria-label="Mes siguiente" disabled={esActual} onClick={() => setM(mover(m, 1))}>›</button>
        </div>
        <div className="cifras">
          <div className="cifra"><div className="et">Gastos del hogar</div><div className="val">{pesos(r.neto)}</div>
            {variacion !== null && <div className={`ayuda ${variacion > 0 ? 'neg' : 'pos'}`}>{variacion > 0 ? '▲' : '▼'} {Math.abs(variacion)}% vs. mes anterior</div>}
          </div>
          <div className="cifra"><div className="et">Ingresos</div><div className="val">{pesos(r.ingresos)}</div></div>
          <div className="cifra"><div className="et">Balance</div><div className={`val ${balance < 0 ? 'neg' : 'pos'}`}>{pesos(balance)}</div></div>
          <div className="cifra"><div className="et">Cobrado a terceros</div><div className="val">{pesos(r.cobrado)}</div>
            <div className="ayuda">Gasto bruto {pesos(r.bruto)}</div>
          </div>
        </div>

        <div className="segmentos">
          <button className={vista === 'categorias' ? 'activo' : ''} onClick={() => setVista('categorias')}>Por categoría</button>
          <button className={vista === 'dias' ? 'activo' : ''} onClick={() => setVista('dias')}>Por día</button>
        </div>

        {vista === 'dias' && (
          <>
            <select className="entrada" style={{ marginBottom: 10 }} value={filtroCat} onChange={(e) => { setFiltroCat(e.target.value); setDiaAbierto(null) }}>
              <option value="">Todas las categorías</option>
              <OpcionesCategoria />
            </select>
            <div className="seccion">
              <span>{diasDelMes.length} {diasDelMes.length === 1 ? 'día' : 'días'} con compras</span>
              <span>{pesos(totalDias)}</span>
            </div>
            <div className="lista">
              {diasDelMes.map(([d, info]) => (
                <div key={d}>
                  <button className="fila" onClick={() => setDiaAbierto(diaAbierto === d ? null : d)}>
                    <div className="cuerpo">
                      <div className="titulo">{fechaLarga(d + 'T12:00:00')}</div>
                      <div className="sub">{[...new Set(info.compras.map((c) => c.tienda))].join(', ')}</div>
                    </div>
                    <div className="monto">{pesos(info.total)}</div>
                  </button>
                  {diaAbierto === d && (
                    <div style={{ background: 'var(--fondo)', padding: '4px 14px 10px' }}>
                      {info.compras.map((c) => (
                        <Link key={c.id} to={`/compras/${c.id}`} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', color: 'inherit', textDecoration: 'none', fontSize: '0.9rem' }}>
                          <span>{c.hora} · {c.tienda}</span><span>{pesos(c.total)} ›</span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {!diasDelMes.length && <div className="vacio">Sin compras {filtroCat ? 'de esta categoría ' : ''}en este mes</div>}
            </div>
            {filtroCat && <p className="ayuda">Los montos muestran solo los productos de la categoría elegida.</p>}
          </>
        )}

        {vista === 'categorias' && <>
        <div className="seccion"><span>Por categoría</span><span>neto</span></div>
        <div className="lista">
          {r.filas.map((f) => {
            const k = f.categoria_id ?? '-'
            const pct = f.presupuesto ? f.neto / f.presupuesto : null
            return (
              <div key={k}>
                <button className="fila" onClick={() => setAbierta(abierta === k ? null : k)}>
                  <div className="cuerpo">
                    <div className="titulo">{f.nombre}</div>
                    <div className="sub">
                      {r.neto ? Math.round((f.neto / r.neto) * 100) : 0}% del gasto
                      {f.cobrado ? ` · cobrado ${pesos(f.cobrado)}` : ''}
                      {f.presupuesto ? ` · presupuesto ${pesos(f.presupuesto)}` : ''}
                    </div>
                    {pct !== null && (
                      <div className={`barra-prog ${pct > 1 ? 'mal' : pct > 0.85 ? 'alerta' : ''}`}><div style={{ width: `${Math.min(100, pct * 100)}%` }} /></div>
                    )}
                  </div>
                  <div className={`monto ${pct !== null && pct > 1 ? 'neg' : ''}`}>{pesos(f.neto)}</div>
                </button>
                {abierta === k && (
                  <div style={{ background: 'var(--fondo)', padding: '6px 14px 10px' }}>
                    {f.subs && f.subs.length > 0 && <>
                      {f.subs.map((s) => (
                        <button key={s.categoria_id ?? '-'} className="sub-fila" onClick={() => { setFiltroCat(s.categoria_id!); setDiaAbierto(null); setVista('dias') }}>
                          <span>{s.nombre}</span>
                          <span className="barra-prog"><span style={{ width: `${f.neto ? Math.max(0, (s.neto / f.neto) * 100) : 0}%` }} /></span>
                          <span>{pesos(s.neto)}</span>
                        </button>
                      ))}
                      <div className="ayuda" style={{ margin: '8px 0 4px' }}>Productos con más gasto</div>
                    </>}
                    {detalle.map(([pid, v]) => (
                      <div key={pid} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: '0.9rem' }}>
                        <span>{datos.productos.get(pid)?.nombre}</span><span>{pesos(v)}</span>
                      </div>
                    ))}
                    {f.categoria_id && (
                      <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                        <button className="btn sec chico" onClick={() => { setFiltroCat(f.categoria_id!); setDiaAbierto(null); setVista('dias') }}>📅 Ver por días</button>
                        <button className="btn sec chico" onClick={() => setPresupuesto(f.categoria_id)}>
                          {f.presupuesto ? 'Cambiar presupuesto' : 'Poner presupuesto mensual'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
          {!r.filas.length && <div className="vacio">Sin gastos en este mes</div>}
        </div>
        </>}

        {r.ingresosPorFuente.size > 0 && (
          <>
            <div className="seccion"><span>Ingresos</span></div>
            <div className="lista">
              {[...r.ingresosPorFuente.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => (
                <div key={k} className="fila"><div className="cuerpo">{FUENTE[k] ?? k}</div><div className="monto pos">{pesos(v)}</div></div>
              ))}
            </div>
          </>
        )}
      </div>
      {presupuesto && <EditarPresupuesto categoriaId={presupuesto} onCerrar={() => setPresupuesto(null)} />}
    </>
  )
}

function EditarPresupuesto({ categoriaId, onCerrar }: { categoriaId: string; onCerrar: () => void }) {
  const c = datos.categorias.get(categoriaId)!
  const [v, setV] = useState<number | null>(c.presupuesto_mensual ?? null)
  return (
    <Hoja titulo={`Presupuesto · ${c.nombre}`} onCerrar={onCerrar}>
      <CampoPesos etiqueta="Máximo al mes (vacío = sin presupuesto)" valor={v} onCambio={setV} autoFocus />
      <button className="btn bloque" onClick={async () => { await guardar('categorias', { id: c.id, presupuesto_mensual: v && v > 0 ? v : null }); onCerrar() }}>Guardar</button>
    </Hoja>
  )
}
