import { useMemo, useState } from 'react'
import { Barra, CampoPesos, EMOJI_TIPO, Foto, Hoja, SelectorProducto } from '../componentes'
import { FormTienda } from './Tiendas'
import { useIndices } from '../lib/calculos'
import { nombreCategoria } from '../lib/categorias'
import { datos, eliminar, guardar, guardarVarios, vivos } from '../lib/store'
import { fechaCorta, pesos } from '../lib/formato'
import type { Programado } from '../lib/tipos'

type Tipo = 'gasto' | 'ahorro'
type Ix = ReturnType<typeof useIndices>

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

const tipoDe = (p: Programado): Tipo => p.tipo ?? 'gasto'
const esAhorro = (p: Programado) => tipoDe(p) === 'ahorro'
/** Filtro por billetera: la que paga, o en un ahorro también la que recibe. */
const usaBilletera = (p: Programado, id: string) => !id || p.billetera_id === id || p.destino_id === id

/** Lo registrado para una cuota: una compra (gasto) o una transferencia (ahorro). */
interface Pago { id: string; fecha: string; monto: number }
function pagoDe(p: Programado, periodo: string, ix: Ix): Pago | undefined {
  if (esAhorro(p)) return vivos('transferencias').find((t) => t.programado_id === p.id && t.programado_periodo === periodo)
  const c = vivos('compras').find((x) => x.programado_id === p.id && x.programado_periodo === periodo)
  return c && { id: c.id, fecha: c.fecha, monto: ix.totalCompra.get(c.id) ?? 0 }
}

/** Monto variable: se estima con el último pago de este programado (o, si no hay, el último precio del concepto). */
function estimado(p: Programado, ix: Ix): number | null {
  if (esAhorro(p)) {
    // El último traslado de este ahorro; si aún no hay, el último entre las mismas billeteras; si no, el último que entró a la de ahorro
    const ts = vivos('transferencias').sort((a, b) => b.fecha.localeCompare(a.fecha))
    const t = ts.find((x) => x.programado_id === p.id)
      ?? ts.find((x) => x.origen_id === p.billetera_id && x.destino_id === p.destino_id)
      ?? ts.find((x) => x.destino_id === p.destino_id)
    return t?.monto ?? null
  }
  const ultimo = ix.compras.find((c) => c.programado_id === p.id) // compras va de la más reciente a la más vieja
  if (ultimo) return ix.totalCompra.get(ultimo.id) ?? null
  return p.producto_id ? ix.ultimoPrecio.get(p.producto_id)?.precio ?? null : null
}

const TEXTOS = {
  gasto: {
    titulo: 'Gastos programados', uno: 'gasto programado', porPagar: 'Por pagar', hecho: 'Pagado', ultimo: 'último pago',
    vacio: 'Agrega con ＋ los gastos que se repiten: arriendo, servicios, SOAT, impuestos… Al marcarlos ✓ quedan registrados como gasto.',
    ayuda: 'Marca ✓ cuando pagues: se registra como gasto (con su tienda, categoría y billetera) y sale en Compras, Billeteras y Resumen. Toca un gasto para editarlo.',
  },
  ahorro: {
    titulo: 'Ahorros programados', uno: 'ahorro programado', porPagar: 'Por ahorrar', hecho: 'Ahorrado', ultimo: 'último traslado',
    vacio: 'Agrega con ＋ lo que separas cada cierto tiempo: ahorro del mes, fondo de emergencia, vacaciones… Al marcarlos ✓ se registra la transferencia entre billeteras.',
    ayuda: 'Marca ✓ cuando separes la plata: se registra una transferencia de la billetera de origen a la de ahorro y se ve en Billeteras. Toca uno para editarlo.',
  },
}

// ------------------------------------------------------------------ Pantalla
export default function Programados({ tipo = 'gasto' }: { tipo?: Tipo }) {
  const ix = useIndices()
  const tx = TEXTOS[tipo]
  const [editar, setEditar] = useState<Programado | 'nuevo' | null>(null)
  const [soloMes, setSoloMes] = useState(true)
  const [billetera, setBilletera] = useState('') // '' = todas
  const [pagar, setPagar] = useState<{ p: Programado; periodo: string } | null>(null)

  const filas = useMemo(() => vivos('programados').filter((p) => p.activo && tipoDe(p) === tipo && usaBilletera(p, billetera)).map((p) => {
    const periodo = periodoActual(p)
    const pago = pagoDe(p, periodo, ix)
    const siguiente = deIndice(indiceMes(periodo) + p.cada_meses)
    // Pendiente: la cuota sin pagar ya venció o vence este mes. Próximo: aún no le toca.
    const estado = pago ? 2 : indiceMes(periodo) > hoyMes() ? 1 : 0
    return { p, periodo, pago, estado, fecha: pago ? vence(p, siguiente) : vence(p, periodo) }
  }).sort((a, b) => a.estado - b.estado || a.fecha.getTime() - b.fecha.getTime()), [ix, tipo, billetera])
  const inactivos = vivos('programados').filter((p) => !p.activo && tipoDe(p) === tipo && usaBilletera(p, billetera))
  // Solo las billeteras que usa algún programado de este tipo
  const billeterasUsadas = useMemo(() => {
    const ids = new Set<string>()
    for (const p of vivos('programados')) if (tipoDe(p) === tipo) for (const id of [p.billetera_id, p.destino_id]) if (id) ids.add(id)
    return [...ids].map((id) => datos.billeteras.get(id)).filter((b) => !!b).sort((a, b) => a.orden - b.orden)
  }, [ix, tipo])
  const bSel = billetera ? datos.billeteras.get(billetera) : undefined

  const pendientes = filas.filter((f) => f.estado === 0)
  // Del mes: lo pendiente (incluye lo vencido) y lo pagado de este mes
  const visibles = soloMes ? filas.filter((f) => f.estado === 0 || (f.estado === 2 && indiceMes(f.periodo) === hoyMes())) : filas
  const porPagar = pendientes.reduce((s, f) => s + (f.p.monto ?? estimado(f.p, ix) ?? 0), 0)

  const marcar = async (f: (typeof filas)[number]) => {
    if (f.pago) {
      if (esAhorro(f.p)) {
        if (!confirm(`¿Deshacer el ahorro de ${f.p.nombre}? Se borra la transferencia registrada.`)) return
        await eliminar('transferencias', [f.pago.id])
        return
      }
      if (!confirm(`¿Deshacer el pago de ${f.p.nombre}? Se borra el gasto registrado.`)) return
      await eliminar('gastos', (ix.gastosPorCompra.get(f.pago.id) ?? []).map((g) => g.id))
      await eliminar('compras', [f.pago.id])
      return
    }
    // Monto variable o billeteras sin elegir o inactivas: se pregunta antes de registrar
    const activa = (id?: string | null) => !!id && !!datos.billeteras.get(id)?.activa
    if (f.p.monto == null || !activa(f.p.billetera_id) || (esAhorro(f.p) && !activa(f.p.destino_id))) return setPagar({ p: f.p, periodo: f.periodo })
    await registrarPago(f.p, f.periodo, f.p.monto, f.p.billetera_id!)
  }

  const montoTxt = (p: Programado) => {
    const e = estimado(p, ix)
    return e != null
      ? <><span className="suave">≈ </span>{pesos(e)}<div className="suave" style={{ fontSize: '0.7rem', fontWeight: 400 }}>{tx.ultimo}</div></>
      : <span className="suave">variable</span>
  }

  return (
    <>
      <Barra titulo={tx.titulo} atras />
      <div className="contenido">
        <div className="cifras">
          <div className="cifra">
            <div className="et">Billetera</div>
            {/* El nombre se ve como texto (baja de renglón si es largo); el select invisible encima recibe el toque */}
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
              {bSel && <Foto ruta={bSel.imagen} tam={26} emoji={EMOJI_TIPO[bSel.tipo]} />}
              <span style={{ flex: 1, minWidth: 0, fontWeight: 600, overflowWrap: 'anywhere', lineHeight: 1.25 }}>{bSel?.nombre ?? 'Todas'}</span>
              <span className="suave" aria-hidden="true">▾</span>
              <select value={billetera} onChange={(e) => setBilletera(e.target.value)} aria-label="Filtrar por billetera"
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }}>
                <option value="">Todas</option>
                {billeterasUsadas.map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}
              </select>
            </div>
          </div>
          <div className="cifra"><div className="et">{tx.porPagar}</div><div className="val">{pesos(porPagar)}</div>
            {pendientes.some((f) => f.p.monto == null) && <div className="ayuda">incluye estimados (≈)</div>}</div>
        </div>
        {filas.length > 0 && (
          <div className="segmentos">
            <button className={soloMes ? 'activo' : ''} onClick={() => setSoloMes(true)}>Este mes</button>
            <button className={!soloMes ? 'activo' : ''} onClick={() => setSoloMes(false)}>Todos ({filas.length})</button>
          </div>
        )}
        {filas.length > 0 && !visibles.length && <div className="vacio">Nada pendiente este mes 🎉</div>}
        {!filas.length && <div className="vacio">{billetera ? "Nada programado con esta billetera" : tx.vacio}</div>}
        {visibles.length > 0 && (
          <div className="lista">
            {visibles.map((f) => {
              const pr = f.p.producto_id ? datos.productos.get(f.p.producto_id) : undefined
              const destino = f.p.destino_id ? datos.billeteras.get(f.p.destino_id) : undefined
              const origen = f.p.billetera_id ? datos.billeteras.get(f.p.billetera_id) : undefined
              const atrasado = !f.pago && f.fecha.getTime() < Date.now()
              const monto = f.pago ? f.pago.monto : f.p.monto
              return (
                <div key={f.p.id} className="fila" data-estado={f.estado} style={{ cursor: 'pointer' }} onClick={() => setEditar(f.p)}>
                  <button className={`marca${f.pago ? ' hecha' : ''}`} aria-label={f.pago ? 'Deshacer' : 'Marcar hecho'}
                    onClick={(e) => { e.stopPropagation(); void marcar(f) }}>{f.pago ? '✓' : ''}</button>
                  {esAhorro(f.p)
                    ? <Foto ruta={destino?.imagen} tam={36} emoji={destino ? EMOJI_TIPO[destino.tipo] : '🐷'} />
                    : <Foto ruta={pr?.imagen} tam={36} iniciales={f.p.nombre} />}
                  <div className="cuerpo">
                    <div className="titulo" style={f.pago ? { textDecoration: 'line-through', opacity: 0.6 } : undefined}>{f.p.nombre}</div>
                    {esAhorro(f.p) && <div className="sub">{origen?.nombre ?? '—'} → {destino?.nombre ?? '—'}</div>}
                    <div className={`sub${atrasado ? ' neg' : ''}`}>
                      {f.pago ? `${tx.hecho} ${fechaCorta(f.pago.fecha)} · próximo ${fechaCorta(f.fecha.toISOString())}`
                        : `${atrasado ? 'Venció' : f.estado === 1 ? 'Próximo:' : 'Vence'} ${fechaCorta(f.fecha.toISOString())} · ${frecuenciaTxt(f.p)}`}
                    </div>
                  </div>
                  <div className="monto">{monto != null ? pesos(monto) : montoTxt(f.p)}</div>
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
                  <div className="monto">{p.monto != null ? pesos(p.monto) : montoTxt(p)}</div>
                </div>
              ))}
            </div>
          </>
        )}
        <p className="ayuda">{tx.ayuda}</p>
      </div>
      <button className="fab" aria-label={`Nuevo ${tx.uno}`} onClick={() => setEditar('nuevo')}>＋</button>
      {editar && (
        <Hoja titulo={editar === 'nuevo' ? `Nuevo ${tx.uno}` : `Editar ${tx.uno}`} onCerrar={() => setEditar(null)}>
          {tipo === 'ahorro'
            ? <FormAhorro programado={editar === 'nuevo' ? undefined : editar} onListo={() => setEditar(null)} />
            : <FormProgramado programado={editar === 'nuevo' ? undefined : editar} onListo={() => setEditar(null)} />}
        </Hoja>
      )}
      {pagar && <Pagar {...pagar} onCerrar={() => setPagar(null)} />}
    </>
  )
}

async function registrarPago(p: Programado, periodo: string, monto: number, billetera_id: string) {
  const fecha = new Date().toISOString() // el pago queda con la fecha de hoy
  if (esAhorro(p)) {
    await guardarVarios([{ tabla: 'transferencias', fila: { fecha, origen_id: billetera_id, destino_id: p.destino_id!, monto, nota: p.nombre, programado_id: p.id, programado_periodo: periodo } }])
    return
  }
  const compraId = crypto.randomUUID()
  await guardarVarios([
    { tabla: 'compras', fila: { id: compraId, fecha, tienda_id: p.tienda_id!, billetera_id, total_factura: monto, nota: p.nombre, programado_id: p.id, programado_periodo: periodo } },
    { tabla: 'gastos', fila: { compra_id: compraId, producto_id: p.producto_id!, cantidad: 1, precio_unitario: monto, orden: 0 } },
  ])
}

/** Pago (o ahorro) con monto variable o con otra billetera. */
function Pagar({ p, periodo, onCerrar }: { p: Programado; periodo: string; onCerrar: () => void }) {
  const ix = useIndices()
  const ahorro = esAhorro(p)
  const [monto, setMonto] = useState<number | null>(p.monto ?? estimado(p, ix))
  const [billetera, setBilletera] = useState(p.billetera_id && datos.billeteras.get(p.billetera_id)?.activa ? p.billetera_id : '')
  const [destino, setDestino] = useState(p.destino_id && datos.billeteras.get(p.destino_id)?.activa ? p.destino_id : '')
  const [error, setError] = useState<string | null>(null)
  const ok = async () => {
    if (!monto || monto <= 0) return setError(ahorro ? 'Escribe cuánto separaste.' : 'Escribe cuánto pagaste.')
    if (!billetera) return setError(ahorro ? 'Elige de dónde sale la plata.' : 'Elige con qué pagaste.')
    if (ahorro && !destino) return setError('Elige la billetera de ahorro.')
    if (ahorro && billetera === destino) return setError('La billetera de origen debe ser distinta a la de ahorro.')
    await registrarPago(ahorro ? { ...p, destino_id: destino } : p, periodo, monto, billetera)
    onCerrar()
  }
  return (
    <Hoja titulo={`${ahorro ? 'Ahorrar' : 'Pagar'} ${p.nombre}`} onCerrar={onCerrar}>
      <CampoPesos etiqueta={ahorro ? 'Monto a ahorrar' : 'Monto pagado'} valor={monto} onCambio={setMonto} autoFocus />
      <SelectBilletera etiqueta={ahorro ? 'Sale de' : 'Pagado con'} valor={billetera} onCambio={setBilletera} />
      {ahorro && <SelectBilletera etiqueta="Va para" valor={destino} onCambio={setDestino} />}
      {error && <div className="aviso mal">{error}</div>}
      <button className="btn bloque" onClick={ok}>✓ {ahorro ? 'Registrar ahorro' : 'Registrar pago'}</button>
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

// ------------------------------------------------------------------ Formularios
interface Frecuencia { cada_meses: number; dia: number; mes: string; activo: boolean }
const frecuenciaInicial = (p?: Programado): Frecuencia => ({
  cada_meses: p?.cada_meses ?? 1, dia: p?.dia ?? 1, mes: p?.mes_inicio.slice(0, 7) ?? deIndice(hoyMes()), activo: p?.activo ?? true,
})

/** Frecuencia, día, mes y (al editar) activo: comunes a gastos y ahorros. */
function CamposFrecuencia({ f, setF, editando }: { f: Frecuencia; setF: (c: Partial<Frecuencia>) => void; editando: boolean }) {
  const hoy = new Date()
  return (
    <>
      <label className="campo"><span>Frecuencia</span>
        <select value={f.cada_meses} onChange={(e) => setF({ cada_meses: Number(e.target.value) })}>
          {FRECUENCIAS.map(([n, t]) => <option key={n} value={n}>{t}</option>)}
        </select>
      </label>
      <div className="dos">
        <label className="campo"><span>Día del mes</span>
          <input type="number" inputMode="numeric" min={1} max={31} value={f.dia} onChange={(e) => setF({ dia: Number(e.target.value) })} />
        </label>
        <label className="campo"><span>{f.cada_meses === 1 ? 'Desde' : 'Próximo mes en que toca'}</span>
          <input type="month" value={f.mes} min={`${hoy.getFullYear() - 2}-01`} onChange={(e) => e.target.value && setF({ mes: e.target.value })} />
        </label>
      </div>
      {editando && (
        <label className="campo" style={{ flexDirection: 'row', display: 'flex', gap: 10, alignItems: 'center' }}>
          <input type="checkbox" checked={f.activo} onChange={(e) => setF({ activo: e.target.checked })} style={{ width: 22, height: 22 }} />
          <span>Activo (desmárcalo para pausarlo)</span>
        </label>
      )}
    </>
  )
}

const camposComunes = (f: Frecuencia) => ({ cada_meses: f.cada_meses, mes_inicio: `${f.mes}-01`, dia: f.dia, activo: f.activo })

function FormProgramado({ programado, onListo }: { programado?: Programado; onListo: () => void }) {
  const ix = useIndices()
  const [f, setF] = useState({
    nombre: programado?.nombre ?? '',
    producto_id: programado?.producto_id ?? '',
    tienda_id: programado?.tienda_id ?? '',
    billetera_id: programado?.billetera_id ?? '',
    monto: programado?.monto ?? null as number | null,
    ...frecuenciaInicial(programado),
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
      id: programado?.id, tipo: 'gasto', nombre: f.nombre.trim(), producto_id: f.producto_id, tienda_id: f.tienda_id,
      billetera_id: f.billetera_id || null, destino_id: null, monto: f.monto && f.monto > 0 ? f.monto : null, ...camposComunes(f),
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
          {prod ? <><Foto ruta={prod.imagen} tam={28} emoji="📦" /> {prod.nombre} · {nombreCategoria(prod.categoria_id)}</> : '🔍 Elegir o crear (ej. Arriendo, SOAT)'}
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
      <CamposFrecuencia f={f} setF={(c) => setF((x) => ({ ...x, ...c }))} editando={!!programado} />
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

/** Ahorro: de qué billetera sale la plata y a cuál va. */
function FormAhorro({ programado, onListo }: { programado?: Programado; onListo: () => void }) {
  const [f, setF] = useState({
    nombre: programado?.nombre ?? '',
    billetera_id: programado?.billetera_id ?? '',
    destino_id: programado?.destino_id ?? '',
    monto: programado?.monto ?? null as number | null,
    ...frecuenciaInicial(programado),
  })
  const [error, setError] = useState<string | null>(null)
  const enviar = async () => {
    setError(null)
    if (!f.nombre.trim()) return setError('Escribe el nombre (ej. Ahorro del mes).')
    if (!f.billetera_id) return setError('Elige de qué billetera sale la plata.')
    if (!f.destino_id) return setError('Elige la billetera de ahorro.')
    if (f.billetera_id === f.destino_id) return setError('La billetera de origen y la de ahorro deben ser distintas.')
    if (!(f.dia >= 1 && f.dia <= 31)) return setError('El día debe estar entre 1 y 31.')
    await guardar('programados', {
      id: programado?.id, tipo: 'ahorro', nombre: f.nombre.trim(), producto_id: null, tienda_id: null,
      billetera_id: f.billetera_id, destino_id: f.destino_id, monto: f.monto && f.monto > 0 ? f.monto : null, ...camposComunes(f),
    })
    onListo()
  }
  const borrar = async () => {
    if (!programado || !confirm(`¿Eliminar "${programado.nombre}"? Las transferencias ya registradas se conservan.`)) return
    await eliminar('programados', [programado.id])
    onListo()
  }
  return (
    <div>
      <label className="campo"><span>Nombre</span>
        <input value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} placeholder="Ej. Ahorro del mes, Vacaciones" autoFocus={!programado} />
      </label>
      <SelectBilletera etiqueta="Sale de" valor={f.billetera_id} onCambio={(v) => setF({ ...f, billetera_id: v })} />
      <SelectBilletera etiqueta="Va para (billetera de ahorro)" valor={f.destino_id} onCambio={(v) => setF({ ...f, destino_id: v })} />
      <CampoPesos etiqueta="Monto (vacío si cambia cada vez)" valor={f.monto} onCambio={(n) => setF((x) => ({ ...x, monto: n }))} />
      <CamposFrecuencia f={f} setF={(c) => setF((x) => ({ ...x, ...c }))} editando={!!programado} />
      {error && <div className="aviso mal">{error}</div>}
      <button className="btn bloque" onClick={enviar}>Guardar</button>
      {programado && <button className="btn peligro bloque" style={{ marginTop: 8 }} onClick={borrar}>Eliminar</button>}
    </div>
  )
}

/** Cuántos programados activos de un tipo faltan por hacer este mes (para el menú Más). */
export function usePendientesProgramados(tipo: Tipo = 'gasto') {
  const ix = useIndices()
  return useMemo(() => vivos('programados').filter((p) => p.activo && tipoDe(p) === tipo
    && indiceMes(periodoActual(p)) <= hoyMes() && !pagoDe(p, periodoActual(p), ix)).length, [ix, tipo])
}
