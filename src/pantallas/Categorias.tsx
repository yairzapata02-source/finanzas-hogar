import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Barra, BotonFoto, CampoPesos, Foto, Hoja } from '../componentes'
import { resumenMes, useIndices } from '../lib/calculos'
import { datos, guardar, vivos } from '../lib/store'
import { mes, nombreMes, pesos } from '../lib/formato'
import type { Categoria } from '../lib/tipos'

function FormCategoria({ categoria, onGuardado }: { categoria?: Categoria; onGuardado: (id: string) => void }) {
  const [nombre, setNombre] = useState(categoria?.nombre ?? '')
  const [imagen, setImagen] = useState<string | null>(categoria?.imagen ?? null)
  const [presupuesto, setPresupuesto] = useState<number | null>(categoria?.presupuesto_mensual ?? null)
  const [error, setError] = useState<string | null>(null)
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    const n = nombre.trim()
    if (!n) return setError('Escribe el nombre.')
    if (vivos('categorias').some((c) => c.nombre.toLowerCase() === n.toLowerCase() && c.id !== categoria?.id)) return setError('Ya existe una categoría con ese nombre.')
    onGuardado(await guardar('categorias', {
      id: categoria?.id, nombre: n, imagen, presupuesto_mensual: presupuesto && presupuesto > 0 ? presupuesto : null,
      orden: categoria?.orden ?? vivos('categorias').length + 2,
    }))
  }
  return (
    <form onSubmit={enviar}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12 }}>
        <Foto ruta={imagen} tam={72} iniciales={nombre || '?'} />
        <BotonFoto carpeta="categorias" texto={imagen ? '📷 Cambiar imagen' : '📷 Poner imagen'} alListo={setImagen} />
      </div>
      <label className="campo"><span>Nombre</span><input value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus={!categoria} /></label>
      <CampoPesos etiqueta="Presupuesto mensual (opcional)" valor={presupuesto} onCambio={setPresupuesto} />
      {error && <div className="aviso mal">{error}</div>}
      <button className="btn bloque">Guardar</button>
    </form>
  )
}

export default function Categorias() {
  const ix = useIndices()
  const [nueva, setNueva] = useState(false)
  const esteMes = mes(new Date().toISOString())
  const r = useMemo(() => resumenMes(ix, esteMes), [ix, esteMes])
  const delMes = new Map(r.filas.map((f) => [f.categoria_id, f.neto]))
  const productos = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of vivos('productos')) m.set(p.categoria_id, (m.get(p.categoria_id) ?? 0) + 1)
    return m
  }, [ix])
  return (
    <>
      <Barra titulo="Categorías" atras />
      <div className="contenido">
        <div className="seccion"><span>Categoría</span><span>{nombreMes(esteMes)}</span></div>
        <div className="lista">
          {vivos('categorias').sort((a, b) => a.orden - b.orden).map((c) => (
            <Link key={c.id} to={`/categorias/${c.id}`} className="fila">
              <Foto ruta={c.imagen} tam={44} iniciales={c.nombre} />
              <div className="cuerpo">
                <div className="titulo">{c.nombre}</div>
                <div className="sub">{productos.get(c.id) ?? 0} productos{c.presupuesto_mensual ? ` · presupuesto ${pesos(c.presupuesto_mensual)}` : ''}</div>
              </div>
              <div className="monto">{pesos(delMes.get(c.id) ?? 0)}</div>
            </Link>
          ))}
        </div>
      </div>
      <button className="fab" aria-label="Nueva categoría" onClick={() => setNueva(true)}>＋</button>
      {nueva && <Hoja titulo="Nueva categoría" onCerrar={() => setNueva(false)}><FormCategoria onGuardado={() => setNueva(false)} /></Hoja>}
    </>
  )
}

/** Ficha de la categoría: gasto de los últimos 12 meses y sus productos. */
export function CategoriaDetalle() {
  const { id } = useParams()
  const ix = useIndices()
  const [editar, setEditar] = useState(false)
  const c = id ? datos.categorias.get(id) : undefined

  const meses = useMemo(() => {
    const r: { m: string; neto: number; cobrado: number }[] = []
    const hoy = new Date()
    for (let k = 0; k < 12; k++) {
      const m = mes(new Date(hoy.getFullYear(), hoy.getMonth() - k, 15).toISOString())
      const f = resumenMes(ix, m).filas.find((x) => x.categoria_id === id)
      r.push({ m, neto: f?.neto ?? 0, cobrado: f?.cobrado ?? 0 })
    }
    return r
  }, [ix, id])

  const productos = useMemo(() => vivos('productos').filter((p) => p.categoria_id === id)
    .sort((a, b) => (ix.vecesProducto.get(b.id) ?? 0) - (ix.vecesProducto.get(a.id) ?? 0)), [ix, id])

  if (!c) return <><Barra titulo="Categoría" atras /><div className="vacio">No encontrada</div></>
  const conGasto = meses.filter((x) => x.neto > 0)
  const promedio = conGasto.length ? conGasto.reduce((s, x) => s + x.neto, 0) / conGasto.length : 0
  const maximo = Math.max(1, ...meses.map((x) => x.neto))

  return (
    <>
      <Barra titulo={c.nombre} atras>
        <button className="icono-btn" aria-label="Editar" onClick={() => setEditar(true)}>✎</button>
      </Barra>
      <div className="contenido">
        <div className="cifras">
          <div className="cifra"><div className="et">Este mes</div><div className="val">{pesos(meses[0].neto)}</div>
            {c.presupuesto_mensual ? <div className="ayuda">de {pesos(c.presupuesto_mensual)} presupuestados</div> : null}</div>
          <div className="cifra"><div className="et">Promedio mensual</div><div className="val">{pesos(promedio)}</div><div className="ayuda">últimos 12 meses</div></div>
        </div>
        <div className="seccion"><span>Gasto por mes</span></div>
        <div className="lista">
          {meses.map((x) => (
            <div key={x.m} className="fila">
              <div className="cuerpo">
                <div className="titulo" style={{ fontWeight: 500 }}>{nombreMes(x.m)}</div>
                <div className="barra-prog"><div style={{ width: `${(x.neto / maximo) * 100}%` }} /></div>
              </div>
              <div className="monto">{pesos(x.neto)}</div>
            </div>
          ))}
        </div>
        <div className="seccion"><span>Productos ({productos.length})</span></div>
        <div className="lista">
          {productos.slice(0, 100).map((p) => (
            <Link key={p.id} to={`/productos/${p.id}`} className="fila" style={{ opacity: p.activo ? 1 : 0.5 }}>
              <Foto ruta={p.imagen} tam={36} emoji="📦" />
              <div className="cuerpo"><div className="titulo">{p.nombre}</div><div className="sub">{ix.vecesProducto.get(p.id) ?? 0} compras</div></div>
              {ix.ultimoPrecio.get(p.id) && <div className="monto">{pesos(ix.ultimoPrecio.get(p.id)!.precio)}</div>}
            </Link>
          ))}
          {!productos.length && <div className="vacio">Sin productos</div>}
        </div>
      </div>
      {editar && <Hoja titulo="Editar categoría" onCerrar={() => setEditar(false)}><FormCategoria categoria={c} onGuardado={() => setEditar(false)} /></Hoja>}
    </>
  )
}
