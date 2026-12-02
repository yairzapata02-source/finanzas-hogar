import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Barra, BotonFoto, Foto, Hoja } from '../componentes'
import { useIndices } from '../lib/calculos'
import { datos, guardar, vivos } from '../lib/store'
import { fechaCorta, haceDias, hora, mes, nombreMes, normal, pesos } from '../lib/formato'
import type { Compra, Tienda } from '../lib/tipos'

/** Crear o editar una tienda (nombre y foto). */
export function FormTienda({ tienda, onGuardado }: { tienda?: Tienda; onGuardado: (id: string) => void }) {
  const [nombre, setNombre] = useState(tienda?.nombre ?? '')
  const [imagen, setImagen] = useState<string | null>(tienda?.imagen ?? null)
  const [error, setError] = useState<string | null>(null)
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    const n = nombre.trim()
    if (!n) return setError('Escribe el nombre.')
    if (vivos('tiendas').some((t) => t.nombre.toLowerCase() === n.toLowerCase() && t.id !== tienda?.id)) return setError('Ya existe una tienda con ese nombre.')
    onGuardado(await guardar('tiendas', { id: tienda?.id, nombre: n, imagen }))
  }
  return (
    <form onSubmit={enviar}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12 }}>
        <Foto ruta={imagen} tam={72} iniciales={nombre || '?'} />
        <BotonFoto carpeta="tiendas" texto={imagen ? '📷 Cambiar foto' : '📷 Poner foto o logo'} alListo={setImagen} />
      </div>
      <label className="campo"><span>Nombre</span>
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus={!tienda} />
      </label>
      {error && <div className="aviso mal">{error}</div>}
      <button className="btn bloque">Guardar</button>
    </form>
  )
}

export default function Tiendas() {
  const ix = useIndices()
  const [nueva, setNueva] = useState(false)
  const [q, setQ] = useState('')
  const gastado = useMemo(() => {
    const m = new Map<string, number>()
    for (const c of ix.compras) m.set(c.tienda_id, (m.get(c.tienda_id) ?? 0) + (ix.totalCompra.get(c.id) ?? 0))
    return m
  }, [ix])
  const lista = vivos('tiendas')
    .filter((t) => !q.trim() || normal(t.nombre).includes(normal(q.trim())))
    .sort((a, b) => (ix.vecesTienda.get(b.id) ?? 0) - (ix.vecesTienda.get(a.id) ?? 0))
  return (
    <>
      <Barra titulo="Tiendas" atras />
      <div className="contenido">
        <div className="buscar"><input className="entrada" placeholder="Buscar tienda" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="lista">
          {lista.map((x) => (
            <Link key={x.id} to={`/tiendas/${x.id}`} className="fila">
              <Foto ruta={x.imagen} tam={44} iniciales={x.nombre} />
              <div className="cuerpo">
                <div className="titulo">{x.nombre}</div>
                <div className="sub">{ix.vecesTienda.get(x.id) ?? 0} compras</div>
              </div>
              <div className="monto">{pesos(gastado.get(x.id) ?? 0)}</div>
            </Link>
          ))}
        </div>
      </div>
      <button className="fab" aria-label="Nueva tienda" onClick={() => setNueva(true)}>＋</button>
      {nueva && (
        <Hoja titulo="Nueva tienda" onCerrar={() => setNueva(false)}>
          <FormTienda onGuardado={() => setNueva(false)} />
        </Hoja>
      )}
    </>
  )
}

/** Ficha de la tienda: datos, totales, productos más comprados e histórico de compras. */
export function TiendaDetalle() {
  const { id } = useParams()
  const ix = useIndices()
  const [editar, setEditar] = useState(false)
  const [cuantas, setCuantas] = useState(60)
  const t = id ? datos.tiendas.get(id) : undefined
  const compras = useMemo(() => ix.compras.filter((c) => c.tienda_id === id), [ix, id])
  const top = useMemo(() => {
    const m = new Map<string, { veces: number; total: number }>()
    for (const c of compras) for (const g of ix.gastosPorCompra.get(c.id) ?? []) {
      const x = m.get(g.producto_id) ?? { veces: 0, total: 0 }
      x.veces++
      x.total += g.total ?? 0
      m.set(g.producto_id, x)
    }
    return [...m.entries()].sort((a, b) => b[1].veces - a[1].veces).slice(0, 8)
  }, [compras, ix])
  const meses = useMemo(() => {
    const m = new Map<string, Compra[]>()
    for (const c of compras.slice(0, cuantas)) m.set(mes(c.fecha), [...(m.get(mes(c.fecha)) ?? []), c])
    return [...m.entries()]
  }, [compras, cuantas])
  if (!t) return <><Barra titulo="Tienda" atras /><div className="vacio">No encontrada</div></>

  const total = compras.reduce((s, c) => s + (ix.totalCompra.get(c.id) ?? 0), 0)
  const esteMes = mes(new Date().toISOString())
  const totalMes = compras.filter((c) => mes(c.fecha) === esteMes).reduce((s, c) => s + (ix.totalCompra.get(c.id) ?? 0), 0)

  return (
    <>
      <Barra titulo={t.nombre} atras>
        <button className="icono-btn" aria-label="Editar" onClick={() => setEditar(true)}>✎</button>
      </Barra>
      <div className="contenido">
        <div className="tarjeta" style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <Foto ruta={t.imagen} tam={64} iniciales={t.nombre} />
          <div>
            <div style={{ fontWeight: 700, fontSize: '1.15rem' }}>{t.nombre}</div>
            <div className="suave">{compras.length} compras{compras[0] ? ` · última ${haceDias(compras[0].fecha)}` : ''}</div>
          </div>
        </div>
        <div className="cifras">
          <div className="cifra"><div className="et">Este mes</div><div className="val">{pesos(totalMes)}</div></div>
          <div className="cifra"><div className="et">Total histórico</div><div className="val">{pesos(total)}</div>
            <div className="ayuda">Promedio por compra {pesos(compras.length ? total / compras.length : 0)}</div></div>
        </div>
        {top.length > 0 && (
          <>
            <div className="seccion"><span>Lo que más se compra aquí</span></div>
            <div className="lista">
              {top.map(([pid, x]) => {
                const p = datos.productos.get(pid)
                return (
                  <Link key={pid} to={`/productos/${pid}`} className="fila">
                    <Foto ruta={p?.imagen} tam={36} emoji="📦" />
                    <div className="cuerpo"><div className="titulo">{p?.nombre}</div><div className="sub">{x.veces} veces</div></div>
                    <div className="monto">{pesos(x.total)}</div>
                  </Link>
                )
              })}
            </div>
          </>
        )}
        <div className="seccion"><span>Histórico de compras</span></div>
        {meses.map(([m, lista]) => (
          <div key={m}>
            <div className="seccion" style={{ marginTop: 8 }}><span>{nombreMes(m)}</span><span>{pesos(lista.reduce((s, c) => s + (ix.totalCompra.get(c.id) ?? 0), 0))}</span></div>
            <div className="lista">
              {lista.map((c) => {
                const l = ix.gastosPorCompra.get(c.id) ?? []
                return (
                  <Link key={c.id} to={`/compras/${c.id}`} className="fila">
                    <div className="cuerpo">
                      <div className="titulo">{fechaCorta(c.fecha)} · {hora(c.fecha)}</div>
                      <div className="sub">{l.length === 1 ? datos.productos.get(l[0].producto_id)?.nombre : `${l.length} productos`} · {datos.billeteras.get(c.billetera_id)?.nombre}</div>
                    </div>
                    <div className="monto">{pesos(ix.totalCompra.get(c.id) ?? 0)}</div>
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
        {!compras.length && <div className="vacio">Aún no hay compras en esta tienda</div>}
        {compras.length > cuantas && <button className="btn sec bloque" onClick={() => setCuantas(cuantas + 120)}>Ver más</button>}
      </div>
      {editar && (
        <Hoja titulo="Editar tienda" onCerrar={() => setEditar(false)}>
          <FormTienda tienda={t} onGuardado={() => setEditar(false)} />
        </Hoja>
      )}
    </>
  )
}
