import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Barra, EMOJI_TIPO, Foto, Hoja } from '../componentes'
import { useIndices } from '../lib/calculos'
import { datos, guardarVarios, vivos } from '../lib/store'
import { fechaCorta, leerPesos, mes, nombreMes, pesos } from '../lib/formato'

type Concepto = 'gasto' | 'ingreso' | 'transferencia' | 'cobro'
interface Mov { tipo: Concepto; id: string; fecha: string; titulo: string; sub: string; monto: number; enlace: string; emoji: string }

export default function BilleteraDetalle() {
  const { id } = useParams()
  const nav = useNavigate()
  const ix = useIndices()
  const b = id ? datos.billeteras.get(id) : undefined
  const [cuantos, setCuantos] = useState(60)
  const [cobrarMes, setCobrarMes] = useState(false)
  const [filtro, setFiltro] = useState<Concepto | null>(null)

  const movs = useMemo<Mov[]>(() => {
    if (!b) return []
    const r: Mov[] = []
    const nb = (x: string) => datos.billeteras.get(x)?.nombre ?? '—'
    for (const c of ix.compras) if (c.billetera_id === b.id) {
      const l = ix.gastosPorCompra.get(c.id) ?? []
      r.push({ tipo: 'gasto', id: c.id, fecha: c.fecha, titulo: datos.tiendas.get(c.tienda_id)?.nombre ?? 'Compra', sub: l.length === 1 ? datos.productos.get(l[0].producto_id)?.nombre ?? '' : `${l.length} productos`, monto: -(ix.totalCompra.get(c.id) ?? 0), enlace: `/compras/${c.id}`, emoji: '🛒' })
    }
    for (const i of vivos('ingresos')) if (i.billetera_id === b.id)
      r.push({ tipo: 'ingreso', id: i.id, fecha: i.fecha, titulo: i.nota || 'Ingreso', sub: i.fuente, monto: i.monto, enlace: `/movimiento/ingreso/${i.id}`, emoji: '💰' })
    for (const t of vivos('transferencias')) {
      if (t.origen_id === b.id) r.push({ tipo: 'transferencia', id: t.id, fecha: t.fecha, titulo: `A ${nb(t.destino_id)}`, sub: t.nota ?? 'Transferencia', monto: -t.monto, enlace: `/movimiento/transferencia/${t.id}`, emoji: '🔁' })
      if (t.destino_id === b.id) r.push({ tipo: 'transferencia', id: t.id + 'd', fecha: t.fecha, titulo: `De ${nb(t.origen_id)}`, sub: t.nota ?? 'Transferencia', monto: t.monto, enlace: `/movimiento/transferencia/${t.id}`, emoji: '🔁' })
    }
    for (const x of vivos('cobros')) if (x.billetera_id === b.id)
      r.push({ tipo: 'cobro', id: x.id, fecha: x.fecha, titulo: x.producto_id ? datos.productos.get(x.producto_id)?.nombre ?? 'Cobro' : x.nota || 'Cobro', sub: 'Cobro', monto: x.monto, enlace: `/movimiento/cobro/${x.id}`, emoji: '🤝' })
    return r.sort((a2, b2) => b2.fecha.localeCompare(a2.fecha))
  }, [b, ix])

  const filtrados = useMemo(() => (filtro ? movs.filter((x) => x.tipo === filtro) : movs), [movs, filtro])
  const conceptos = useMemo(() => {
    const hay = new Set(movs.map((x) => x.tipo))
    return ([['gasto', 'Gastos'], ['ingreso', 'Ingresos'], ['transferencia', 'Transfer.'], ['cobro', 'Cobros']] as [Concepto, string][])
      .filter(([k]) => hay.has(k))
  }, [movs])

  const meses = useMemo(() => {
    const m = new Map<string, Mov[]>()
    for (const x of filtrados.slice(0, cuantos)) m.set(mes(x.fecha), [...(m.get(mes(x.fecha)) ?? []), x])
    return [...m.entries()]
  }, [filtrados, cuantos])

  if (!b) return <><Barra titulo="Billetera" atras /><div className="vacio">No encontrada</div></>
  const saldo = ix.saldo.get(b.id) ?? 0
  const persona = b.tipo === 'por_cobrar'

  return (
    <>
      <Barra titulo={b.nombre} atras>
        <Link className="icono-btn" to={`/movimiento/billetera/${b.id}`} aria-label="Editar">✎</Link>
      </Barra>
      <div className="contenido">
        <div className="tarjeta" style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <Foto ruta={b.imagen} tam={64} emoji={EMOJI_TIPO[b.tipo]} />
          <div>
            <div className="suave" style={{ fontSize: '0.85rem' }}>{persona ? (saldo >= 0 ? `${b.nombre} te debe` : `Le debes a ${b.nombre}`) : 'Saldo'}</div>
            <div style={{ fontSize: '1.6rem', fontWeight: 700 }} className={!persona && saldo < 0 ? 'neg' : ''}>{pesos(persona ? Math.abs(saldo) : saldo)}</div>
          </div>
        </div>
        {persona ? (
          <div className="dos" style={{ marginBottom: 6 }}>
            <button className="btn sec" onClick={() => setCobrarMes(true)}>🤝 Cobrar el mes</button>
            <button className="btn" onClick={() => nav(`/movimiento/transferencia?origen=${b.id}`)}>💵 Registrar pago</button>
          </div>
        ) : (
          <div className="dos" style={{ marginBottom: 6 }}>
            <button className="btn" onClick={() => nav(`/movimiento/ingreso?billetera=${b.id}`)}>💰 Ingreso aquí</button>
            <button className="btn sec" onClick={() => nav(`/movimiento/transferencia?origen=${b.id}`)}>🔁 Transferir</button>
          </div>
        )}
        {conceptos.length > 1 && (
          <div className="segmentos" style={{ marginTop: 8 }}>
            <button className={filtro === null ? 'activo' : ''} onClick={() => { setFiltro(null); setCuantos(60) }}>Todo</button>
            {conceptos.map(([k, t]) => (
              <button key={k} className={filtro === k ? 'activo' : ''} onClick={() => { setFiltro(k); setCuantos(60) }}>{t}</button>
            ))}
          </div>
        )}
        {filtro && (
          <div className="suave" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: 4 }}>
            <span>{filtrados.length} movimientos</span>
            <b>Total {pesos(filtrados.reduce((s, x) => s + x.monto, 0))}</b>
          </div>
        )}
        {meses.map(([m, lista]) => (
          <div key={m}>
            <div className="seccion"><span>{nombreMes(m)}</span><span>{pesos(lista.reduce((s, x) => s + x.monto, 0))}</span></div>
            <div className="lista">
              {lista.map((x) => (
                <Link key={x.id} to={x.enlace} className="fila">
                  <span style={{ fontSize: 22 }}>{x.emoji}</span>
                  <div className="cuerpo"><div className="titulo">{x.titulo}</div><div className="sub">{fechaCorta(x.fecha)} · {x.sub}</div></div>
                  <div className={`monto ${x.monto < 0 ? 'neg' : 'pos'}`}>{x.monto > 0 ? '+' : ''}{pesos(x.monto)}</div>
                </Link>
              ))}
            </div>
          </div>
        ))}
        {!filtrados.length && <div className="vacio">Sin movimientos</div>}
        {filtrados.length > cuantos && <button className="btn sec bloque" onClick={() => setCuantos(cuantos + 120)}>Ver más</button>}
      </div>
      {cobrarMes && <CobrarMes billeteraId={b.id} onCerrar={() => setCobrarMes(false)} />}
    </>
  )
}

/** Propone repetir los cobros del último mes cobrado (Netflix, YouTube…) el día 1 de este mes. */
function CobrarMes({ billeteraId, onCerrar }: { billeteraId: string; onCerrar: () => void }) {
  const cobros = vivos('cobros').filter((x) => x.billetera_id === billeteraId).sort((a, b) => b.fecha.localeCompare(a.fecha))
  const hoy = new Date()
  const esteMes = mes(hoy.toISOString())
  const ultimoMes = cobros.find((x) => mes(x.fecha) !== esteMes) ? mes(cobros.find((x) => mes(x.fecha) !== esteMes)!.fecha) : null
  const yaEsteMes = new Set(cobros.filter((x) => mes(x.fecha) === esteMes).map((x) => x.producto_id))
  const base = cobros.filter((x) => ultimoMes && mes(x.fecha) === ultimoMes)
  const [items, setItems] = useState(() =>
    [...new Map(base.map((x) => [x.producto_id ?? x.id, x])).values()].map((x) => ({
      producto_id: x.producto_id ?? null, nota: x.nota ?? null, monto: String(x.monto).replace('.', ','), marcado: !yaEsteMes.has(x.producto_id ?? null),
    })))
  const primero = new Date(hoy.getFullYear(), hoy.getMonth(), 1, 8).toISOString()

  const guardar = async () => {
    const sel = items.filter((i) => i.marcado && (leerPesos(i.monto) ?? 0) > 0)
    await guardarVarios(sel.map((i) => ({ tabla: 'cobros' as const, fila: { fecha: primero, billetera_id: billeteraId, producto_id: i.producto_id, monto: leerPesos(i.monto)!, nota: i.nota } })))
    onCerrar()
  }

  return (
    <Hoja titulo={`Cobros de ${nombreMes(esteMes)}`} onCerrar={onCerrar}>
      {!items.length && <div className="vacio">No hay cobros anteriores para repetir. Usa “Cobro” en el botón ＋ de Billeteras.</div>}
      {items.length > 0 && (
        <>
          <p className="suave" style={{ marginTop: 0 }}>Basado en {nombreMes(ultimoMes!)}. Se registran con fecha 1 de este mes.</p>
          <div className="lista">
            {items.map((i, k) => (
              <label key={k} className="fila">
                <input type="checkbox" checked={i.marcado} onChange={(e) => setItems(items.map((x, j) => (j === k ? { ...x, marcado: e.target.checked } : x)))} style={{ width: 22, height: 22 }} />
                <div className="cuerpo">
                  <div className="titulo">{i.producto_id ? datos.productos.get(i.producto_id)?.nombre : i.nota}</div>
                  {yaEsteMes.has(i.producto_id) && <div className="sub">Ya cobrado este mes</div>}
                </div>
                <input className="entrada" style={{ width: 120, textAlign: 'right' }} inputMode="decimal" value={i.monto}
                  onChange={(e) => setItems(items.map((x, j) => (j === k ? { ...x, monto: e.target.value } : x)))} />
              </label>
            ))}
          </div>
          <button className="btn bloque" onClick={guardar}>
            Cobrar {pesos(items.filter((i) => i.marcado).reduce((s, i) => s + (leerPesos(i.monto) ?? 0), 0))}
          </button>
        </>
      )}
    </Hoja>
  )
}
