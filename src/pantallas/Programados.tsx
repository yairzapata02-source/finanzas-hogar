import { useMemo, useState } from 'react'
import { Barra, CampoPesos, EMOJI_TIPO, Foto, Hoja, SelectorProducto } from '../componentes'
import { FormTienda } from './Tiendas'
import { useIndices } from '../lib/calculos'
import { datos, eliminar, guardar, guardarVarios, vivos } from '../lib/store'
import { fechaCorta, pesos } from '../lib/formato'
import type { Compra, Programado } from '../lib/tipos'

// ------------------------------------------------------------------ Fechas de las cuotas
const FRECUENCIAS: [number, string][] = [[1, 'Cada mes'], [2, 'Cada 2 meses'], [3, 'Cada 3 meses'], [4, 'Cada 4 meses'], [6, 'Cada 6 meses'], [12, 'Cada año']]
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const indiceMes = (aaaamm: string) => Number(aaaamm.slice(0, 4)) * 12 + Number(aaaamm.slice(5, 7)) - 1
const deIndice = (i: number) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`
const hoyMes = () => { const d = new Date(); return d.getFullYear() * 12 + d.getMonth() }

/** Fecha de vencimiento de la cuota del periodo (el día se ajusta a meses cortos). */
function vence(p: Programado, periodo: string) {
  const y = Number(periodo.slice(0, 4)), m = Number(periodo.slice(5, 7)) - 1
  return new Date(y, m, Math.min(p.dia, new Date(y, m + 1, 0).getDate()), 8)
}
/** Cuota que toca ahora: la última que ya empezó (o la primera, si aún no empieza). */
function periodoActual(p: Programado) {
  const ini = indiceMes(p.mes_inicio), h = hoyMes()
  if (h < ini) return deIndice(ini)
  return deIndice(ini + Math.floor((h - ini) / p.cada_meses) * p.cada_meses)
}
const frecuenciaTxt = (p: Programado) => {
  if (p.cada_meses === 12) return `Cada año, el ${p.dia} de ${MESES[Number(p.mes_inicio.slice(5, 7)) - 1]}`
  return `${FRECUENCIAS.find(([n]) => n === p.cada_meses)?.[1] ?? ''}, el día ${p.dia}`
}

/** Monto variable: se estima con el último pago de este programado (o, si no hay, el último precio del concepto). */
function estimado(p: Programado, ix: ReturnType<typeof useIndices>): number | null {
  const ultimo = ix.compras.find((c) => c.programado_id === p.id) // compras va de la más reciente a la más vieja
  if (ultimo) return ix.totalCompra.get(ultimo.id) ?? null
  return ix.ultimoPrecio.get(p.producto_id)?.precio ?? null
}

function pagoDe(p: Programado, periodo: string): Compra | undefined {
  return vivos('compras').find((c) => c.programado_id === p.id && c.programado_periodo === periodo)
}

// ------------------------------------------------------------------ Pantalla
export default function Programados() {
  const ix = useIndices()
  const [editar, setEditar] = useState<Programado | 'nuevo' | null>(null)
  const [soloMes, setSoloMes] = useState(true)
  const [pagar, setPagar] = useState<{ p: Programado; periodo: string } | null>(null)

  const filas = useMemo(() => vivos('programados').filter((p) => p.activo).map((p) => {
    const periodo = periodoActual(p)
    const pago = pagoDe(p, periodo)
    const siguiente = deIndice(indiceMes(periodo) + p.cada_meses)
    // Pendiente: la cuota sin pagar ya venció o vence este mes. Próximo: aún no le toca.
    const estado = pago ? 2 : indiceMes(periodo) > hoyMes() ? 1 : 0
    return { p, periodo, pago, estado, fecha: pago ? vence(p, siguiente) : vence(p, periodo) }
  }).sort((a, b) => a.estado - b.estado || a.fecha.getTime() - b.fecha.getTime()), [ix])
  const inactivos = vivos('programados').filter((p) => !p.activo)

  const pendientes = filas.filter((f) => f.estado === 0)
  // Del mes: lo pendiente (incluye lo vencido) y lo pagado de este mes
  const visibles = soloMes ? filas.filter((f) => f.estado === 0 || (f.estado === 2 && indiceMes(f.periodo) === hoyMes())) : filas
  const porPagar = pendientes.reduce((s, f) => s + (f.p.monto ?? estimado(f.p, ix) ?? 0), 0)

  const marcar = async (f: (typeof filas)[number]) => {
    if (f.pago) {
      if (!confirm(`¿Deshacer el pago de ${f.p.nombre}? Se borra el gasto registrado.`)) return
      await eliminar('gastos', (ix.gastosPorCompra.get(f.pago.id) ?? []).map((g) => g.id))
      await eliminar('compras', [f.pago.id])
      return
    }
    // Monto variable o sin billetera: se pregunta antes de registrar
    if (f.p.monto == null || !f.p.billetera_id || !datos.billeteras.get(f.p.billetera_id)?.activa) return setPagar({ p: f.p, periodo: f.periodo })
    await registrarPago(f.p, f.periodo, f.p.monto, f.p.billetera_id)
  }

  return (
    <>
      <Barra titulo="Gastos programados" atras />
      <div className="contenido">
        <div className="cifras">
          <div className="cifra"><div className="et">Pendientes este mes</div><div className="val">{pendientes.length}</div></div>
          <div className="cifra"><div className="et">Por pagar</div><div className="val">{pesos(porPagar)}</div>
            {pendientes.some((f) => f.p.monto == null) && <div className="ayuda">incluye estimados (≈)</div>}</div>
        </div>
        {filas.length > 0 && (
          <div className="segmentos">
            <button className={soloMes ? 'activo' : ''} onClick={() => setSoloMes(true)}>Este mes</button>
            <button className={!soloMes ? 'activo' : ''} onClick={() => setSoloMes(false)}>Todos ({filas.length})</button>
          </div>
        )}
        {filas.length > 0 && !visibles.length && <div className="vacio">Nada pendiente este mes 🎉</div>}
        {!filas.length && (
          <div className="vacio">Agrega con ＋ los gastos que se repiten: arriendo, servicios, SOAT, impuestos… Al marcarlos ✓ quedan registrados como gasto.</div>
        )}
        {visibles.length > 0 && (
          <div className="lista">
            {visibles.map((f) => {
              const pr = datos.productos.get(f.p.producto_id)
              const atrasado = !f.pago && f.fecha.getTime() < Date.now()
              const monto = f.pago ? ix.totalCompra.get(f.pago.id) ?? 0 : f.p.monto
              return (
                <div key={f.p.id} className="fila" data-estado={f.estado} style={{ cursor: 'pointer' }} onClick={() => setEditar(f.p)}>
                  <button className={`marca${f.pago ? ' hecha' : ''}`} aria-label={f.pago ? 'Deshacer pago' : 'Marcar pagado'}
                    onClick={(e) => { e.stopPropagation(); void marcar(f) }}>{f.pago ? '✓' : ''}</button>
                  <Foto ruta={pr?.imagen} tam={36} iniciales={f.p.nombre} />
                  <div className="cuerpo">
                    <div className="titulo" style={f.pago ? { textDecoration: 'line-through', opacity: 0.6 } : undefined}>{f.p.nombre}</div>
                    <div className={`sub${atrasado ? ' neg' : ''}`}>
                      {f.pago ? `Pagado ${fechaCorta(f.pago.fecha)} · próximo ${fechaCorta(f.fecha.toISOString())}`
                        : `${atrasado ? 'Venció' : f.estado === 1 ? 'Próximo:' : 'Vence'} ${fechaCorta(f.fecha.toISOString())} · ${frecuenciaTxt(f.p)}`}
                    </div>
                  </div>
                  <div className="monto">{monto != null ? pesos(monto) : (() => {
                    const e = estimado(f.p, ix)
                    return e != null
                      ? <><span className="suave">≈ </span>{pesos(e)}<div className="suave" style={{ fontSize: '0.7rem', fontWeight: 400 }}>último pago</div></>
                      : <span className="suave">variable</span>
                  })()}</div>
                </div>
              )
            })}
          </div>
        )}
        {inactivos.length > 0 && (
          <>
            <div className="seccion"><span>Pausados</span></div>
            <div className="lista">
              {inactivos.map((p) => (
                <div key={p.id} className="fila" style={{ cursor: 'pointer', opacity: 0.6 }} onClick={() => setEditar(p)}>
                  <div className="cuerpo"><div className="titulo">{p.nombre}</div><div className="sub">{frecuenciaTxt(p)}</div></div>
                  <div className="monto">{p.monto != null ? pesos(p.monto) : estimado(p, ix) != null ? `≈ ${pesos(estimado(p, ix)!)}` : 'variable'}</div>
                </div>
              ))}
            </div>
          </>
        )}
        <p className="ayuda">Marca ✓ cuando pagues: se registra como gasto (con su tienda, categoría y billetera) y sale en Compras, Billeteras y Resumen. Toca un gasto para editarlo.</p>
      </div>
      <button className="fab" aria-label="Nuevo gasto programado" onClick={() => setEditar('nuevo')}>＋</button>
      {editar && (
        <Hoja titulo={editar === 'nuevo' ? 'Nuevo gasto programado' : 'Editar gasto programado'} onCerrar={() => setEditar(null)}>
          <FormProgramado programado={editar === 'nuevo' ? undefined : editar} onListo={() => setEditar(null)} />
        </Hoja>
      )}
      {pagar && <Pagar {...pagar} onCerrar={() => setPagar(null)} />}
    </>
  )
}

async function registrarPago(p: Programado, periodo: string, monto: number, billetera_id: string) {
  const compraId = crypto.randomUUID()
  // Si la cuota es de este mes o ya pasó, el pago queda con fecha de hoy
  await guardarVarios([
    { tabla: 'compras', fila: { id: compraId, fecha: new Date().toISOString(), tienda_id: p.tienda_id, billetera_id, total_factura: monto, nota: p.nombre, programado_id: p.id, programado_periodo: periodo } },
    { tabla: 'gastos', fila: { compra_id: compraId, producto_id: p.producto_id, cantidad: 1, precio_unitario: monto, orden: 0 } },
  ])
}

/** Pago con monto variable o con otra billetera. */
function Pagar({ p, periodo, onCerrar }: { p: Programado; periodo: string; onCerrar: () => void }) {
  const ix = useIndices()
  const [monto, setMonto] = useState<number | null>(p.monto ?? estimado(p, ix))
  const [billetera, setBilletera] = useState(p.billetera_id && datos.billeteras.get(p.billetera_id)?.activa ? p.billetera_id : '')
  const [error, setError] = useState<string | null>(null)
  const ok = async () => {
    if (!monto || monto <= 0) return setError('Escribe cuánto pagaste.')
    if (!billetera) return setError('Elige con qué pagaste.')
    await registrarPago(p, periodo, monto, billetera)
    onCerrar()
  }
  return (
    <Hoja titulo={`Pagar ${p.nombre}`} onCerrar={onCerrar}>
      <CampoPesos etiqueta="Monto pagado" valor={monto} onCambio={setMonto} autoFocus />
      <SelectBilletera valor={billetera} onCambio={setBilletera} />
      {error && <div className="aviso mal">{error}</div>}
      <button className="btn bloque" onClick={ok}>✓ Registrar pago</button>
    </Hoja>
  )
}

function SelectBilletera({ valor, onCambio, etiqueta = 'Pagado con' }: { valor: string; onCambio: (v: string) => void; etiqueta?: string }) {
  const ix = useIndices()
  const b = valor ? datos.billeteras.get(valor) : undefined
  return (
    <label className="campo"><span>{etiqueta}</span>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        {b ? <Foto ruta={b.imagen} tam={40} emoji={EMOJI_TIPO[b.tipo]} /> : null}
        <select style={{ flex: 1 }} value={valor} onChange={(e) => onCambio(e.target.value)}>
          <option value="">Elegir…</option>
          {vivos('billeteras').filter((x) => x.activa || x.id === valor).sort((a, c) => a.orden - c.orden)
            .map((x) => <option key={x.id} value={x.id}>{x.nombre} · {pesos(ix.saldo.get(x.id) ?? 0)}</option>)}
        </select>
      </div>
    </label>
  )
}

// ------------------------------------------------------------------ Formulario
function FormProgramado({ programado, onListo }: { programado?: Programado; onListo: () => void }) {
  const ix = useIndices()
  const hoy = new Date()
  const [f, setF] = useState({
    nombre: programado?.nombre ?? '',
    producto_id: programado?.producto_id ?? '',
    tienda_id: programado?.tienda_id ?? '',
    billetera_id: programado?.billetera_id ?? '',
    monto: programado?.monto ?? null as number | null,
    cada_meses: programado?.cada_meses ?? 1,
    mes: programado?.mes_inicio.slice(0, 7) ?? deIndice(hoyMes()),
    dia: programado?.dia ?? 1,
    activo: programado?.activo ?? true,
  })
  const [elegir, setElegir] = useState(false)
  const [nuevaTienda, setNuevaTienda] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const prod = f.producto_id ? datos.productos.get(f.producto_id) : undefined
  const tienda = f.tienda_id ? datos.tiendas.get(f.tienda_id) : undefined
  const tiendas = useMemo(() => vivos('tiendas').sort((a, b) => a.nombre.localeCompare(b.nombre)), [ix])
  // Montos de CampoPesos se reinician con key al autollenar
  const [k, setK] = useState(0)

  const elegirConcepto = (pid: string) => {
    setElegir(false)
    const p = datos.productos.get(pid)
    const u = ix.ultimoPrecio.get(pid)
    // Autollenado con la última vez que se pagó
    setF((x) => ({
      ...x, producto_id: pid, nombre: x.nombre || p?.nombre || '',
      tienda_id: x.tienda_id || u?.tienda_id || '',
      billetera_id: x.billetera_id || (u && datos.billeteras.get(u.billetera_id)?.activa ? u.billetera_id : ''),
      monto: x.monto ?? u?.precio ?? null,
      dia: !programado && u ? new Date(u.fecha).getDate() : x.dia,
    }))
    setK((n) => n + 1)
  }

  const enviar = async () => {
    setError(null)
    if (!f.producto_id) return setError('Elige el concepto del gasto (ej. Arriendo).')
    if (!f.nombre.trim()) return setError('Escribe el nombre.')
    if (!f.tienda_id) return setError('Elige a quién se le paga.')
    if (!(f.dia >= 1 && f.dia <= 31)) return setError('El día debe estar entre 1 y 31.')
    await guardar('programados', {
      id: programado?.id, nombre: f.nombre.trim(), producto_id: f.producto_id, tienda_id: f.tienda_id,
      billetera_id: f.billetera_id || null, monto: f.monto && f.monto > 0 ? f.monto : null,
      cada_meses: f.cada_meses, mes_inicio: `${f.mes}-01`, dia: f.dia, activo: f.activo,
    })
    onListo()
  }
  const borrar = async () => {
    if (!programado || !confirm(`¿Eliminar "${programado.nombre}"? Los pagos ya registrados se conservan.`)) return
    await eliminar('programados', [programado.id])
    onListo()
  }

  return (
    <div>
      <label className="campo"><span>Concepto del gasto</span>
        <button type="button" className="btn sec bloque" style={{ justifyContent: 'flex-start', display: 'flex', gap: 10, alignItems: 'center' }} onClick={() => setElegir(true)}>
          {prod ? <><Foto ruta={prod.imagen} tam={28} emoji="📦" /> {prod.nombre} · {datos.categorias.get(prod.categoria_id)?.nombre}</> : '🔍 Elegir o crear (ej. Arriendo, SOAT)'}
        </button>
      </label>
      <label className="campo"><span>Nombre</span>
        <input value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} placeholder="Ej. Arriendo apartamento" />
      </label>
      <label className="campo"><span>A quién se le paga</span>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          {tienda ? <Foto ruta={tienda.imagen} tam={40} iniciales={tienda.nombre} /> : <span style={{ fontSize: 26 }}>🏪</span>}
          <select style={{ flex: 1 }} value={f.tienda_id} onChange={(e) => e.target.value === '__nueva' ? setNuevaTienda(true) : setF({ ...f, tienda_id: e.target.value })}>
            <option value="">Elegir…</option>
            {tiendas.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
            <option value="__nueva">＋ Nueva…</option>
          </select>
        </div>
      </label>
      <CampoPesos key={k} etiqueta="Monto (vacío si cambia cada vez)" valor={f.monto} onCambio={(n) => setF((x) => ({ ...x, monto: n }))} />
      <SelectBilletera etiqueta="Se paga con" valor={f.billetera_id} onCambio={(v) => setF({ ...f, billetera_id: v })} />
      <label className="campo"><span>Frecuencia</span>
        <select value={f.cada_meses} onChange={(e) => setF({ ...f, cada_meses: Number(e.target.value) })}>
          {FRECUENCIAS.map(([n, t]) => <option key={n} value={n}>{t}</option>)}
        </select>
      </label>
      <div className="dos">
        <label className="campo"><span>Día del mes</span>
          <input type="number" inputMode="numeric" min={1} max={31} value={f.dia} onChange={(e) => setF({ ...f, dia: Number(e.target.value) })} />
        </label>
        <label className="campo"><span>{f.cada_meses === 1 ? 'Desde' : 'Próximo mes en que toca'}</span>
          <input type="month" value={f.mes} min={`${hoy.getFullYear() - 2}-01`} onChange={(e) => e.target.value && setF({ ...f, mes: e.target.value })} />
        </label>
      </div>
      {programado && (
        <label className="campo" style={{ flexDirection: 'row', display: 'flex', gap: 10, alignItems: 'center' }}>
          <input type="checkbox" checked={f.activo} onChange={(e) => setF({ ...f, activo: e.target.checked })} style={{ width: 22, height: 22 }} />
          <span>Activo (desmárcalo para pausarlo)</span>
        </label>
      )}
      {error && <div className="aviso mal">{error}</div>}
      <button className="btn bloque" onClick={enviar}>Guardar</button>
      {programado && <button className="btn peligro bloque" style={{ marginTop: 8 }} onClick={borrar}>Eliminar</button>}
      {elegir && <SelectorProducto titulo="Concepto del gasto" onElegir={(p) => elegirConcepto(p.id)} onCerrar={() => setElegir(false)} />}
      {nuevaTienda && (
        <Hoja titulo="Nueva tienda o beneficiario" onCerrar={() => setNuevaTienda(false)}>
          <FormTienda onGuardado={(tid) => { setNuevaTienda(false); setF((x) => ({ ...x, tienda_id: tid })) }} />
        </Hoja>
      )}
    </div>
  )
}

/** Cuántos programados activos faltan por pagar (para el menú Más). */
export function usePendientesProgramados() {
  const ix = useIndices()
  return useMemo(() => vivos('programados').filter((p) => p.activo && indiceMes(periodoActual(p)) <= hoyMes() && !pagoDe(p, periodoActual(p))).length, [ix])
}
