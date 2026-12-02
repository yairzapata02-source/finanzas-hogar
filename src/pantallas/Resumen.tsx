import { useMemo, useState } from 'react'
import { Barra, CampoPesos, Hoja } from '../componentes'
import { resumenMes, useIndices } from '../lib/calculos'
import { datos, guardar } from '../lib/store'
import { mes, nombreMes, pesos } from '../lib/formato'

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
        const p = datos.productos.get(g.producto_id)
        if ((p?.categoria_id ?? '-') !== abierta) continue
        t.set(g.producto_id, (t.get(g.producto_id) ?? 0) + (g.total ?? 0))
      }
    }
    return [...t.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)
  }, [abierta, ix, m])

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
                    {detalle.map(([pid, v]) => (
                      <div key={pid} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: '0.9rem' }}>
                        <span>{datos.productos.get(pid)?.nombre}</span><span>{pesos(v)}</span>
                      </div>
                    ))}
                    {f.categoria_id && (
                      <button className="btn sec chico" style={{ marginTop: 6 }} onClick={() => setPresupuesto(f.categoria_id)}>
                        {f.presupuesto ? 'Cambiar presupuesto' : 'Poner presupuesto mensual'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )
          })}
          {!r.filas.length && <div className="vacio">Sin gastos en este mes</div>}
        </div>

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
