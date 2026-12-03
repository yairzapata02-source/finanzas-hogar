import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Barra, CampoPesos, EMOJI_TIPO, Escaner, Foto, Hoja, SelectorProducto } from '../componentes'
import { FormProducto } from '../FormProducto'
import { FormTienda } from './Tiendas'
import { useIndices } from '../lib/calculos'
import { datos, eliminar, guardarVarios, vivos } from '../lib/store'
import { aInputFecha, deInputFecha, leerCantidad, leerPesos, numero, pesos } from '../lib/formato'
import type { Producto } from '../lib/tipos'

interface Linea {
  id?: string
  clave: string
  producto_id: string
  cantidad: string
  precio: string
  nota: string
}
interface Borrador {
  fecha: string
  tienda_id: string
  billetera_id: string
  total_factura: number | null
  nota: string
  lineas: Linea[]
}

const UMBRAL = 70 // px para contar el deslizamiento

/** Fila que se desliza: a la derecha suma, a la izquierda resta. */
function Deslizable({ onMas, onMenos, onToque, activa, children }: { onMas: () => void; onMenos: () => void; onToque: () => void; activa?: boolean; children: ReactNode }) {
  const [dx, setDx] = useState(0)
  const ini = useRef<{ x: number; y: number; id: number } | null>(null)
  const lim = (v: number) => Math.max(-110, Math.min(110, v))
  return (
    <div className="desliza"
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('input,button,select')) return
        ini.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
      }}
      onPointerMove={(e) => {
        const s = ini.current
        if (!s || s.id !== e.pointerId) return
        const mx = e.clientX - s.x
        if (dx === 0 && Math.abs(e.clientY - s.y) > Math.abs(mx) && Math.abs(e.clientY - s.y) > 8) { ini.current = null; return }
        setDx(lim(mx))
      }}
      onPointerUp={(e) => {
        const s = ini.current
        if (s && Math.abs(e.clientX - s.x) < 8 && Math.abs(e.clientY - s.y) < 8) onToque()
        else if (dx >= UMBRAL) { onMas(); navigator.vibrate?.(30) }
        else if (dx <= -UMBRAL) { onMenos(); navigator.vibrate?.(30) }
        ini.current = null
        setDx(0)
      }}
      onPointerCancel={() => { ini.current = null; setDx(0) }}>
      {dx !== 0 && (
        <div className={`fondo ${dx > 0 ? 'mas' : 'menos'}`}>
          <span style={{ opacity: dx > 0 ? (dx >= UMBRAL ? 1 : 0.6) : 0 }}>＋1</span>
          <span style={{ opacity: dx < 0 ? (dx <= -UMBRAL ? 1 : 0.6) : 0 }}>−1</span>
        </div>
      )}
      <div className={`linea${activa ? ' activa' : ''}`} style={{ transform: `translateX(${dx}px)`, transition: dx === 0 ? 'transform .2s' : 'none' }}>{children}</div>
    </div>
  )
}

const CLAVE_BORRADOR = 'borrador-compra'
const txtNum = (n: number) => String(n).replace('.', ',')

export default function CompraForm() {
  const { id } = useParams()
  const nav = useNavigate()
  const ix = useIndices()
  const existente = id ? datos.compras.get(id) : undefined

  const [f, setF] = useState<Borrador>(() => {
    if (existente) {
      return {
        fecha: existente.fecha, tienda_id: existente.tienda_id, billetera_id: existente.billetera_id,
        total_factura: existente.total_factura ?? null, nota: existente.nota ?? '',
        lineas: (ix.gastosPorCompra.get(existente.id) ?? []).map((g) => ({
          id: g.id, clave: g.id, producto_id: g.producto_id, cantidad: txtNum(g.cantidad), precio: txtNum(g.precio_unitario), nota: g.nota ?? '',
        })),
      }
    }
    const b = localStorage.getItem(CLAVE_BORRADOR)
    if (b) return JSON.parse(b) as Borrador
    // Tienda y billetera se llenan solas con el primer producto
    return { fecha: new Date().toISOString(), tienda_id: '', billetera_id: '', total_factura: null, nota: '', lineas: [] }
  })
  const [elegir, setElegir] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [escaneando, setEscaneando] = useState(false)
  const [leidos, setLeidos] = useState(0)
  const [ultimaLeida, setUltimaLeida] = useState<string | null>(null) // clave de la línea
  const [crearCodigo, setCrearCodigo] = useState<string | null>(null)
  const [nuevaTienda, setNuevaTienda] = useState(false)
  const [editando, setEditando] = useState<string | null>(null) // clave de la línea abierta
  const borradas = useMemo(() => new Set<string>(), [])

  // Borrador automático (solo compras nuevas)
  useEffect(() => {
    if (!existente && (f.lineas.length || f.tienda_id)) localStorage.setItem(CLAVE_BORRADOR, JSON.stringify(f))
  }, [f, existente])

  const tiendas = useMemo(() => vivos('tiendas').sort((a, b) => (ix.vecesTienda.get(b.id) ?? 0) - (ix.vecesTienda.get(a.id) ?? 0)), [ix])
  const billeteras = vivos('billeteras').filter((b) => b.activa || b.id === f.billetera_id).sort((a, b) => a.orden - b.orden)

  const tiendaSel = f.tienda_id ? datos.tiendas.get(f.tienda_id) : undefined
  const billeteraPago = f.billetera_id ? datos.billeteras.get(f.billetera_id) : undefined
  const subtotal = (l: Linea) => (leerCantidad(l.cantidad) ?? 0) * (leerPesos(l.precio) ?? 0)
  const total = Math.round(f.lineas.reduce((s, l) => s + subtotal(l), 0) * 100) / 100
  const dif = f.total_factura != null ? Math.round((f.total_factura - total) * 100) / 100 : null

  const cambiarLinea = (clave: string, cambios: Partial<Linea>) =>
    setF((x) => ({ ...x, lineas: x.lineas.map((l) => (l.clave === clave ? { ...l, ...cambios } : l)) }))

  /** Agrega un producto al final (orden de registro) y devuelve la clave de su línea. */
  const agregar = (p: Producto, precioDado?: number | null): string => {
    setElegir(false)
    const x = f
    const ya = x.lineas.find((l) => l.producto_id === p.id)
    if (ya && p.unidad === 'und') {
      setF({ ...x, lineas: x.lineas.map((l) => (l === ya ? { ...l, cantidad: txtNum((leerCantidad(l.cantidad) ?? 0) + 1) } : l)) })
      return ya.clave
    }
    // Primer producto: tienda y billetera de la última vez que se compró (solo si están vacías)
    const ult = ix.ultimoPrecio.get(p.id)
    const primero = !x.lineas.length && ult
    const tienda_id = x.tienda_id || (primero ? ult.tienda_id : '')
    const billetera_id = x.billetera_id || (primero && datos.billeteras.get(ult.billetera_id)?.activa ? ult.billetera_id : '')
    // Precio: el último pagado en esta misma tienda, si no, el último en cualquiera
    const enTienda = tienda_id && ix.compras.find((c) => c.tienda_id === tienda_id && ix.gastosPorCompra.get(c.id)?.some((g) => g.producto_id === p.id))
    const g = enTienda ? ix.gastosPorCompra.get(enTienda.id)!.find((g2) => g2.producto_id === p.id) : undefined
    const precio = precioDado ?? g?.precio_unitario ?? ult?.precio
    const nueva: Linea = { clave: crypto.randomUUID(), producto_id: p.id, cantidad: '1', precio: precio != null ? txtNum(precio) : '', nota: '' }
    setF({ ...x, tienda_id, billetera_id, lineas: [...x.lineas, nueva] })
    return nueva.clave
  }

  const alEscanear = (codigo: string) => {
    const p = vivos('productos').find((x) => x.codigo_barras === codigo)
    if (!p) {
      // Código nuevo: se cierra la cámara para crear el producto (con su precio) y luego se vuelve a abrir
      setEscaneando(false)
      setCrearCodigo(codigo)
      return
    }
    setUltimaLeida(agregar(p))
    setLeidos((n) => n + 1)
  }

  /** Suma o resta: de a 1 en unidades, de a 0,5 en kilos, libras o litros. Nunca baja del paso. */
  const sumar = (l: Linea, signo: 1 | -1) => {
    const paso = datos.productos.get(l.producto_id)?.unidad === 'und' ? 1 : 0.5
    const n = Math.max(paso, Math.round(((leerCantidad(l.cantidad) ?? 0) + signo * paso) * 1000) / 1000)
    cambiarLinea(l.clave, { cantidad: txtNum(n) })
  }

  const quitar = (l: Linea) => {
    if (l.id) borradas.add(l.id)
    setF((x) => ({ ...x, lineas: x.lineas.filter((y) => y.clave !== l.clave) }))
  }

  const guardarCompra = async () => {
    setError(null)
    if (!f.lineas.length) return setError('Agrega al menos un producto.')
    for (const l of f.lineas) {
      const c = leerCantidad(l.cantidad)
      const p = leerPesos(l.precio)
      if (!c || c <= 0) return setError(`Revisa la cantidad de ${datos.productos.get(l.producto_id)?.nombre}.`)
      if (p == null || p < 0) return setError(`Falta el precio de ${datos.productos.get(l.producto_id)?.nombre}.`)
    }
    if (!f.tienda_id) return setError('Elige la tienda.')
    if (!f.billetera_id) return setError('Elige con qué se pagó.')
    const compraId = existente?.id ?? crypto.randomUUID()
    const productos = new Set(f.lineas.map((l) => l.producto_id))
    const ahora = new Date().toISOString()
    await guardarVarios([
      { tabla: 'compras', fila: { id: compraId, fecha: f.fecha, tienda_id: f.tienda_id, billetera_id: f.billetera_id, total_factura: f.total_factura, nota: f.nota.trim() || null } },
      ...f.lineas.map((l, i) => ({
        tabla: 'gastos' as const,
        fila: { id: l.id, compra_id: compraId, producto_id: l.producto_id, cantidad: leerCantidad(l.cantidad)!, precio_unitario: leerPesos(l.precio)!, nota: l.nota.trim() || null, orden: i },
      })),
      ...[...borradas].map((gid) => ({ tabla: 'gastos' as const, fila: { id: gid, eliminado_en: ahora } })),
      // Lo que estaba en la lista de mercado queda comprado
      ...vivos('lista_mercado').filter((i) => !i.comprado && productos.has(i.producto_id))
        .map((i) => ({ tabla: 'lista_mercado' as const, fila: { id: i.id, comprado: true, compra_id: compraId } })),
    ])
    if (!existente) localStorage.removeItem(CLAVE_BORRADOR)
    nav('/compras', { replace: true })
  }

  const borrarCompra = async () => {
    if (!existente || !confirm('¿Eliminar esta compra completa?')) return
    await eliminar('gastos', (ix.gastosPorCompra.get(existente.id) ?? []).map((g) => g.id))
    await eliminar('compras', [existente.id])
    nav('/compras', { replace: true })
  }

  const descartar = () => {
    if (f.lineas.length && !confirm('¿Descartar esta compra?')) return
    localStorage.removeItem(CLAVE_BORRADOR)
    nav(-1)
  }

  // Panel del escáner: el último producto leído, con su precio y cantidad editables
  const lineaLeida = ultimaLeida ? f.lineas.find((l) => l.clave === ultimaLeida) : undefined
  const prodLeido = lineaLeida ? datos.productos.get(lineaLeida.producto_id) : undefined
  const panelEscaner = lineaLeida && prodLeido ? (
    <div className="panel-escaner">
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 8 }}>
        <Foto ruta={prodLeido.imagen} tam={40} emoji="📦" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>✓ {prodLeido.nombre}</div>
          <div className="suave" style={{ fontSize: '0.8rem' }}>
            {ix.ultimoPrecio.get(prodLeido.id) ? `Última vez ${pesos(ix.ultimoPrecio.get(prodLeido.id)!.precio)}` : 'Sin precio anterior'}
          </div>
        </div>
        <b>{pesos(subtotal(lineaLeida))}</b>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 8 }}>
        <label className="campo" style={{ margin: 0 }}><span>Cantidad</span>
          <input inputMode="decimal" value={lineaLeida.cantidad} onChange={(e) => cambiarLinea(lineaLeida.clave, { cantidad: e.target.value })} />
        </label>
        <label className="campo" style={{ margin: 0 }}><span>Precio</span>
          <input inputMode="decimal" placeholder="Precio" value={lineaLeida.precio} onChange={(e) => cambiarLinea(lineaLeida.clave, { precio: e.target.value })} />
        </label>
      </div>
      <div className="suave" style={{ fontSize: '0.8rem', marginTop: 8, display: 'flex', justifyContent: 'space-between' }}>
        <span>{f.lineas.length} productos</span><b>Total {pesos(total)}</b>
      </div>
    </div>
  ) : null

  return (
    <>
      <Barra titulo={existente ? 'Editar compra' : 'Nueva compra'} atras>
        {existente
          ? <button className="icono-btn" aria-label="Eliminar" onClick={borrarCompra}>🗑</button>
          : <button className="icono-btn" aria-label="Descartar" onClick={descartar}>✕</button>}
      </Barra>
      <div className="contenido">
        <div className="tarjeta">
          <label className="campo"><span>Fecha</span>
            <input type="datetime-local" value={aInputFecha(f.fecha)} onChange={(e) => e.target.value && setF({ ...f, fecha: deInputFecha(e.target.value) })} />
          </label>
          <CampoPesos etiqueta="Total de la factura (para cuadrar)" valor={f.total_factura} onCambio={(n) => setF((x) => ({ ...x, total_factura: n }))} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.1rem' }}>
            <b>Anotado</b><b>{pesos(total)}</b>
          </div>
          {dif !== null && (
            <div className={dif === 0 ? 'pos' : 'neg'} style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
              <span>{dif === 0 ? '✓ Cuadra con la factura' : dif > 0 ? 'Falta anotar' : 'Anotado de más'}</span>
              {dif !== 0 && <b>{pesos(Math.abs(dif))}</b>}
            </div>
          )}
        </div>

        <div className="seccion">
          <span>Productos ({f.lineas.length})</span>
          <span>{numero(f.lineas.reduce((s, l) => s + (leerCantidad(l.cantidad) ?? 0), 0))} unidades</span>
        </div>
        <div className="dos" style={{ marginBottom: 10 }}>
          <button className="btn" onClick={() => { setLeidos(0); setUltimaLeida(null); setEscaneando(true) }}>▥ Escanear</button>
          <button className="btn sec" onClick={() => setElegir(true)}>🔍 Buscar</button>
        </div>
        {f.lineas.length > 0 && (
          <div className="lista">
            {f.lineas.map((l, i) => {
              const p = datos.productos.get(l.producto_id)
              const u = p?.unidad !== 'und' ? p?.unidad : 'und'
              return (
                <Deslizable key={l.clave} activa={editando === l.clave} onMas={() => sumar(l, 1)} onMenos={() => sumar(l, -1)}
                  onToque={() => setEditando(editando === l.clave ? null : l.clave)}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', minWidth: 0 }}>
                    <span className="suave" style={{ fontSize: '0.75rem', minWidth: 16 }}>{i + 1}</span>
                    <Foto ruta={p?.imagen} tam={36} emoji="📦" />
                    <div style={{ minWidth: 0 }}>
                      <div className="titulo" style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p?.nombre}</div>
                      <div className={leerPesos(l.precio) == null ? 'neg' : 'suave'} style={{ fontSize: '0.82rem' }}>
                        {l.cantidad || '0'} {u} × {leerPesos(l.precio) != null ? pesos(leerPesos(l.precio)!) : 'sin precio'}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <b>{pesos(subtotal(l))}</b>
                    {editando === l.clave && <button className="icono-btn" style={{ width: 32, height: 32, fontSize: '1rem' }} aria-label="Quitar" onClick={() => quitar(l)}>✕</button>}
                  </div>
                  {editando === l.clave && (
                    <div className="nums">
                      <button className="btn sec chico" aria-label="Menos" onClick={() => sumar(l, -1)}>−</button>
                      <input className="cant" inputMode="decimal" aria-label="Cantidad" value={l.cantidad} onChange={(e) => cambiarLinea(l.clave, { cantidad: e.target.value })} />
                      <button className="btn sec chico" aria-label="Más" onClick={() => sumar(l, 1)}>＋</button>
                      <span className="suave">{u} ×</span>
                      <input className="precio" inputMode="decimal" aria-label="Precio" placeholder="Precio" value={l.precio} autoFocus={leerPesos(l.precio) == null}
                        onChange={(e) => cambiarLinea(l.clave, { precio: e.target.value })} />
                    </div>
                  )}
                </Deslizable>
              )
            })}
          </div>
        )}

        <div className="seccion"><span>Pago</span></div>
        <div className="tarjeta">
          <label className="campo"><span>Tienda</span>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {tiendaSel ? <Foto ruta={tiendaSel.imagen} tam={44} iniciales={tiendaSel.nombre} /> : <span style={{ fontSize: 30 }}>🏪</span>}
            <select style={{ flex: 1 }} value={f.tienda_id} onChange={(e) => e.target.value === '__nueva' ? setNuevaTienda(true) : setF({ ...f, tienda_id: e.target.value })}>
              <option value="">Elegir…</option>
              {tiendas.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
              <option value="__nueva">＋ Nueva tienda…</option>
            </select>
            </div>
          </label>
          <label className="campo"><span>Pagado con</span>
            <select value={f.billetera_id} onChange={(e) => setF({ ...f, billetera_id: e.target.value })}>
              <option value="">Elegir…</option>
              {billeteras.map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}
            </select>
          </label>
          {billeteraPago && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <Foto ruta={billeteraPago.imagen} tam={44} emoji={EMOJI_TIPO[billeteraPago.tipo]} />
              <div style={{ flex: 1, minWidth: 0, fontWeight: 600 }}>{billeteraPago.nombre}</div>
              <div style={{ textAlign: 'right', fontSize: '0.8rem' }} className="suave">
                Saldo<br /><b className={(ix.saldo.get(billeteraPago.id) ?? 0) < 0 ? 'neg' : ''}>{pesos(ix.saldo.get(billeteraPago.id) ?? 0)}</b>
              </div>
            </div>
          )}
          <label className="campo"><span>Nota</span>
            <input value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} placeholder="Opcional" />
          </label>
          {error && <div className="aviso mal">{error}</div>}
          <button className="btn bloque" onClick={guardarCompra}>Guardar compra · {pesos(total)}</button>
        </div>
      </div>
      {elegir && <SelectorProducto onElegir={(p) => setEditando(agregar(p))} onCerrar={() => setElegir(false)} />}
      {escaneando && (
        <Escaner continuo conteo={leidos} onCodigo={alEscanear} panel={panelEscaner}
          onCerrar={() => setEscaneando(false)} />
      )}
      {nuevaTienda && (
        <Hoja titulo="Nueva tienda" onCerrar={() => setNuevaTienda(false)}>
          <FormTienda onGuardado={(tid) => { setNuevaTienda(false); setF((x) => ({ ...x, tienda_id: tid })) }} />
        </Hoja>
      )}
      {crearCodigo && (
        <Hoja titulo="Producto nuevo" onCerrar={() => { setCrearCodigo(null); setEscaneando(true) }}>
          <div className="aviso alerta">El código {crearCodigo} aún no está en tus productos. Ponle nombre y precio, y sigue escaneando.</div>
          <FormProducto codigo={crearCodigo} conPrecio onGuardado={(pid, precio) => {
            const p = datos.productos.get(pid)
            setCrearCodigo(null)
            if (p) { setUltimaLeida(agregar(p, precio)); setLeidos((n) => n + 1) }
            setEscaneando(true)
          }} />
        </Hoja>
      )}
    </>
  )
}
