import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Barra, BotonFoto, CampoPesos, EMOJI_TIPO, Escaner, Foto, Hoja, SelectorProducto } from '../componentes'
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
  foto_recibo: string | null
  lineas: Linea[]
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
        total_factura: existente.total_factura ?? null, nota: existente.nota ?? '', foto_recibo: existente.foto_recibo ?? null,
        lineas: (ix.gastosPorCompra.get(existente.id) ?? []).map((g) => ({
          id: g.id, clave: g.id, producto_id: g.producto_id, cantidad: txtNum(g.cantidad), precio: txtNum(g.precio_unitario), nota: g.nota ?? '',
        })),
      }
    }
    const b = localStorage.getItem(CLAVE_BORRADOR)
    if (b) return JSON.parse(b) as Borrador
    return { fecha: new Date().toISOString(), tienda_id: '', billetera_id: ix.ultimaBilletera ?? '', total_factura: null, nota: '', foto_recibo: null, lineas: [] }
  })
  const [elegir, setElegir] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [escaneando, setEscaneando] = useState(false)
  const [msgEscaner, setMsgEscaner] = useState<string | null>(null)
  const [leidos, setLeidos] = useState(0)
  const [crearCodigo, setCrearCodigo] = useState<string | null>(null)
  const [nuevaTienda, setNuevaTienda] = useState(false)

  const alEscanear = (codigo: string) => {
    const p = vivos('productos').find((x) => x.codigo_barras === codigo)
    if (!p) {
      // Código nuevo: se cierra la cámara para crear el producto y luego se vuelve a abrir
      setEscaneando(false)
      setCrearCodigo(codigo)
      return
    }
    agregar(p)
    setLeidos((n) => n + 1)
    const precio = ix.ultimoPrecio.get(p.id)?.precio
    setMsgEscaner(`✓ ${p.nombre}${precio != null ? ` · ${pesos(precio)}` : ' · sin precio'}`)
  }
  const borradas = useMemo(() => new Set<string>(), [])

  // Borrador automático (solo compras nuevas)
  useEffect(() => {
    if (!existente && (f.lineas.length || f.tienda_id)) localStorage.setItem(CLAVE_BORRADOR, JSON.stringify(f))
  }, [f, existente])

  const tiendas = useMemo(() => vivos('tiendas').sort((a, b) => (ix.vecesTienda.get(b.id) ?? 0) - (ix.vecesTienda.get(a.id) ?? 0)), [ix])
  const billeteras = vivos('billeteras').filter((b) => b.activa || b.id === f.billetera_id).sort((a, b) => a.orden - b.orden)

  const billeteraPago = f.billetera_id ? datos.billeteras.get(f.billetera_id) : undefined
  const subtotal = (l: Linea) => (leerCantidad(l.cantidad) ?? 0) * (leerPesos(l.precio) ?? 0)
  const total = Math.round(f.lineas.reduce((s, l) => s + subtotal(l), 0) * 100) / 100
  const dif = f.total_factura != null ? Math.round((f.total_factura - total) * 100) / 100 : null

  const cambiarLinea = (clave: string, cambios: Partial<Linea>) =>
    setF((x) => ({ ...x, lineas: x.lineas.map((l) => (l.clave === clave ? { ...l, ...cambios } : l)) }))

  const agregar = (p: Producto) => {
    setElegir(false)
    setF((x) => {
      const ya = x.lineas.find((l) => l.producto_id === p.id)
      if (ya && p.unidad === 'und') {
        return { ...x, lineas: x.lineas.map((l) => (l === ya ? { ...l, cantidad: txtNum((leerCantidad(l.cantidad) ?? 0) + 1) } : l)) }
      }
      // Precio: el último pagado en esta misma tienda, si no, el último en cualquiera
      const enTienda = x.tienda_id && ix.compras.find((c) => c.tienda_id === x.tienda_id && ix.gastosPorCompra.get(c.id)?.some((g) => g.producto_id === p.id))
      const g = enTienda ? ix.gastosPorCompra.get(enTienda.id)!.find((g2) => g2.producto_id === p.id) : undefined
      const precio = g?.precio_unitario ?? ix.ultimoPrecio.get(p.id)?.precio
      const nueva: Linea = { clave: crypto.randomUUID(), producto_id: p.id, cantidad: '1', precio: precio != null ? txtNum(precio) : '', nota: '' }
      return { ...x, lineas: [nueva, ...x.lineas] }
    })
  }

  const quitar = (l: Linea) => {
    if (l.id) borradas.add(l.id)
    setF((x) => ({ ...x, lineas: x.lineas.filter((y) => y.clave !== l.clave) }))
  }

  const guardarCompra = async () => {
    setError(null)
    if (!f.tienda_id) return setError('Elige la tienda.')
    if (!f.billetera_id) return setError('Elige con qué se pagó.')
    if (!f.lineas.length) return setError('Agrega al menos un producto.')
    for (const l of f.lineas) {
      const c = leerCantidad(l.cantidad)
      const p = leerPesos(l.precio)
      if (!c || c <= 0) return setError(`Revisa la cantidad de ${datos.productos.get(l.producto_id)?.nombre}.`)
      if (p == null || p < 0) return setError(`Falta el precio de ${datos.productos.get(l.producto_id)?.nombre}.`)
    }
    const compraId = existente?.id ?? crypto.randomUUID()
    const productos = new Set(f.lineas.map((l) => l.producto_id))
    const ahora = new Date().toISOString()
    await guardarVarios([
      { tabla: 'compras', fila: { id: compraId, fecha: f.fecha, tienda_id: f.tienda_id, billetera_id: f.billetera_id, total_factura: f.total_factura, nota: f.nota.trim() || null, foto_recibo: f.foto_recibo } },
      ...f.lineas.map((l) => ({
        tabla: 'gastos' as const,
        fila: { id: l.id, compra_id: compraId, producto_id: l.producto_id, cantidad: leerCantidad(l.cantidad)!, precio_unitario: leerPesos(l.precio)!, nota: l.nota.trim() || null },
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

  return (
    <>
      <Barra titulo={existente ? 'Compra' : 'Nueva compra'} atras>
        {existente
          ? <button className="icono-btn" aria-label="Eliminar" onClick={borrarCompra}>🗑</button>
          : <button className="icono-btn" aria-label="Descartar" onClick={descartar}>✕</button>}
      </Barra>
      <div className="contenido">
        <div className="tarjeta">
          <label className="campo"><span>Tienda</span>
            <select value={f.tienda_id} onChange={(e) => e.target.value === '__nueva' ? setNuevaTienda(true) : setF({ ...f, tienda_id: e.target.value })}>
              <option value="">Elegir…</option>
              {tiendas.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
              <option value="__nueva">＋ Nueva tienda…</option>
            </select>
          </label>
          <div className="dos">
            <label className="campo"><span>Pagado con</span>
              <select value={f.billetera_id} onChange={(e) => setF({ ...f, billetera_id: e.target.value })}>
                <option value="">Elegir…</option>
                {billeteras.map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}
              </select>
            </label>
            <label className="campo"><span>Fecha</span>
              <input type="datetime-local" value={aInputFecha(f.fecha)} onChange={(e) => e.target.value && setF({ ...f, fecha: deInputFecha(e.target.value) })} />
            </label>
          </div>
        </div>

        <div className="seccion"><span>Productos ({f.lineas.length})</span></div>
        <div className="dos" style={{ marginBottom: 10 }}>
          <button className="btn" onClick={() => { setLeidos(0); setMsgEscaner(null); setEscaneando(true) }}>▥ Escanear</button>
          <button className="btn sec" onClick={() => setElegir(true)}>🔍 Buscar</button>
        </div>
        {f.lineas.length > 0 && (
          <div className="lista">
            {f.lineas.map((l) => {
              const p = datos.productos.get(l.producto_id)
              const u = p?.unidad !== 'und' ? p?.unidad : 'und'
              return (
                <div key={l.clave} className="linea">
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', minWidth: 0 }}>
                    <Foto ruta={p?.imagen} tam={36} emoji="📦" />
                    <div className="titulo" style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p?.nombre}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <b>{pesos(subtotal(l))}</b>
                    <button className="icono-btn" style={{ width: 32, height: 32, fontSize: '1rem' }} aria-label="Quitar" onClick={() => quitar(l)}>✕</button>
                  </div>
                  <div className="nums">
                    <input inputMode="decimal" aria-label="Cantidad" value={l.cantidad} onChange={(e) => cambiarLinea(l.clave, { cantidad: e.target.value })} />
                    <span className="suave">{u} ×</span>
                    <input className="precio" inputMode="decimal" aria-label="Precio" placeholder="Precio" value={l.precio} onChange={(e) => cambiarLinea(l.clave, { precio: e.target.value })} />
                    {leerPesos(l.precio) != null && <span className="suave" style={{ fontSize: '0.8rem' }}>{pesos(leerPesos(l.precio)!)}</span>}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        <div className="tarjeta">
          <CampoPesos etiqueta="Total de la factura (para cuadrar)" valor={f.total_factura} onCambio={(n) => setF({ ...f, total_factura: n })} />
          <label className="campo"><span>Nota</span>
            <input value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} placeholder="Opcional" />
          </label>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {f.foto_recibo && <Foto ruta={f.foto_recibo} tam={56} />}
            <BotonFoto carpeta="recibos" texto={f.foto_recibo ? '📷 Cambiar recibo' : '📷 Foto del recibo'} alListo={(r) => setF({ ...f, foto_recibo: r })} />
          </div>
        </div>

        <div className="totales">
          <div className="tarjeta" style={{ marginBottom: 8 }}>
            {billeteraPago && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingBottom: 10, marginBottom: 10, borderBottom: '1px solid var(--borde)' }}>
                <Foto ruta={billeteraPago.imagen} tam={44} emoji={EMOJI_TIPO[billeteraPago.tipo]} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="suave" style={{ fontSize: '0.78rem' }}>Pagado con</div>
                  <div style={{ fontWeight: 600 }}>{billeteraPago.nombre}</div>
                </div>
                <div style={{ textAlign: 'right', fontSize: '0.8rem' }} className="suave">
                  Saldo<br /><b className={(ix.saldo.get(billeteraPago.id) ?? 0) < 0 ? 'neg' : ''}>{pesos(ix.saldo.get(billeteraPago.id) ?? 0)}</b>
                </div>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.15rem' }}>
              <b>Total</b><b>{pesos(total)}</b>
            </div>
            {dif !== null && (
              <div className={dif === 0 ? 'pos' : 'neg'} style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
                <span>{dif === 0 ? '✓ Cuadra con la factura' : dif > 0 ? 'Falta anotar' : 'Anotado de más'}</span>
                {dif !== 0 && <b>{pesos(Math.abs(dif))}</b>}
              </div>
            )}
            <div className="suave" style={{ fontSize: '0.8rem', marginTop: 4 }}>
              {numero(f.lineas.reduce((s, l) => s + (leerCantidad(l.cantidad) ?? 0), 0))} unidades
            </div>
          </div>
          {error && <div className="aviso mal">{error}</div>}
          <button className="btn bloque" onClick={guardarCompra}>Guardar compra</button>
        </div>
      </div>
      {elegir && <SelectorProducto onElegir={agregar} onCerrar={() => setElegir(false)} />}
      {escaneando && (
        <Escaner continuo mensaje={msgEscaner} conteo={leidos} onCodigo={alEscanear}
          onCerrar={() => setEscaneando(false)} />
      )}
      {nuevaTienda && (
        <Hoja titulo="Nueva tienda" onCerrar={() => setNuevaTienda(false)}>
          <FormTienda onGuardado={(tid) => { setNuevaTienda(false); setF((x) => ({ ...x, tienda_id: tid })) }} />
        </Hoja>
      )}
      {crearCodigo && (
        <Hoja titulo="Producto nuevo" onCerrar={() => { setCrearCodigo(null); setEscaneando(true) }}>
          <div className="aviso alerta">El código {crearCodigo} aún no está en tus productos. Ponle nombre y sigue escaneando.</div>
          <FormProducto codigo={crearCodigo} onGuardado={(pid) => {
            const p = datos.productos.get(pid)
            setCrearCodigo(null)
            if (p) { agregar(p); setLeidos((n) => n + 1); setMsgEscaner(`✓ ${p.nombre} (nuevo) · escribe el precio al terminar`) }
            setEscaneando(true)
          }} />
        </Hoja>
      )}
    </>
  )
}
