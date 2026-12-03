import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Barra, BotonFoto, CampoPesos, Foto, Hoja } from '../componentes'
import { filaDe, resumenMes, useIndices } from '../lib/calculos'
import { estaEn, hijasDe, nombreCategoria, principales, raizDe } from '../lib/categorias'
import { datos, guardar, vivos } from '../lib/store'
import { mes, nombreMes, pesos } from '../lib/formato'
import type { Categoria } from '../lib/tipos'

function FormCategoria({ categoria, padreInicial, onGuardado }: { categoria?: Categoria; padreInicial?: string; onGuardado: (id: string) => void }) {
  const [nombre, setNombre] = useState(categoria?.nombre ?? '')
  const [imagen, setImagen] = useState<string | null>(categoria?.imagen ?? null)
  const [presupuesto, setPresupuesto] = useState<number | null>(categoria?.presupuesto_mensual ?? null)
  const [padre, setPadre] = useState(categoria ? categoria.padre_id ?? '' : padreInicial ?? '')
  const [error, setError] = useState<string | null>(null)
  const tieneHijas = !!categoria && hijasDe(categoria.id).length > 0
  const madres = principales().filter((c) => c.id !== categoria?.id)
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    const n = nombre.trim()
    if (!n) return setError('Escribe el nombre.')
    if (vivos('categorias').some((c) => c.nombre.toLowerCase() === n.toLowerCase() && (c.padre_id ?? '') === padre && c.id !== categoria?.id))
      return setError('Ya existe una categoría con ese nombre aquí.')
    let orden = categoria?.orden
    if (orden === undefined || (categoria?.padre_id ?? '') !== padre) {
      const m = padre ? datos.categorias.get(padre) : undefined
      orden = m ? m.orden + hijasDe(m.id).length + 1 : Math.max(0, ...principales().map((c) => c.orden)) + 10
    }
    onGuardado(await guardar('categorias', {
      id: categoria?.id, nombre: n, imagen, padre_id: padre || null, orden,
      // el presupuesto se pone en la categoría principal
      presupuesto_mensual: !padre && presupuesto && presupuesto > 0 ? presupuesto : null,
    }))
  }
  return (
    <form onSubmit={enviar}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12 }}>
        <Foto ruta={imagen} tam={72} iniciales={nombre || '?'} />
        <BotonFoto carpeta="categorias" texto={imagen ? '📷 Cambiar imagen' : '📷 Poner imagen'} alListo={setImagen} />
      </div>
      <label className="campo"><span>Nombre</span><input value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus={!categoria} /></label>
      <label className="campo"><span>Es subcategoría de</span>
        <select value={padre} onChange={(e) => setPadre(e.target.value)} disabled={tieneHijas}>
          <option value="">— Ninguna (categoría principal) —</option>
          {madres.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
        {tieneHijas && <div className="ayuda">Tiene subcategorías, así que es una categoría principal.</div>}
      </label>
      {!padre && <CampoPesos etiqueta="Presupuesto mensual (opcional)" valor={presupuesto} onCambio={setPresupuesto} />}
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
  const productos = useMemo(() => {
    const m = new Map<string, number>()
    const suma = (k: string | null) => k && m.set(k, (m.get(k) ?? 0) + 1)
    for (const p of vivos('productos')) {
      suma(p.categoria_id)
      const rid = raizDe(p.categoria_id)
      if (rid !== p.categoria_id) suma(rid)
    }
    return m
  }, [ix])
  return (
    <>
      <Barra titulo="Categorías" atras />
      <div className="contenido">
        <div className="seccion"><span>Categoría</span><span>{nombreMes(esteMes)}</span></div>
        <div className="lista">
          {principales().map((c) => (
            <div key={c.id}>
              <Link to={`/categorias/${c.id}`} className="fila">
                <Foto ruta={c.imagen} tam={44} iniciales={c.nombre} />
                <div className="cuerpo">
                  <div className="titulo">{c.nombre}</div>
                  <div className="sub">{productos.get(c.id) ?? 0} productos{c.presupuesto_mensual ? ` · presupuesto ${pesos(c.presupuesto_mensual)}` : ''}</div>
                </div>
                <div className="monto">{pesos(filaDe(r.filas, c.id)?.neto ?? 0)}</div>
              </Link>
              {hijasDe(c.id).map((h) => (
                <Link key={h.id} to={`/categorias/${h.id}`} className="fila hija">
                  <div className="cuerpo">
                    <div className="titulo">{h.nombre}</div>
                    <div className="sub">{productos.get(h.id) ?? 0} productos</div>
                  </div>
                  <div className="monto" style={{ fontWeight: 500 }}>{pesos(filaDe(r.filas, h.id)?.neto ?? 0)}</div>
                </Link>
              ))}
            </div>
          ))}
        </div>
      </div>
      <button className="fab" aria-label="Nueva categoría" onClick={() => setNueva(true)}>＋</button>
      {nueva && <Hoja titulo="Nueva categoría" onCerrar={() => setNueva(false)}><FormCategoria onGuardado={() => setNueva(false)} /></Hoja>}
    </>
  )
}

/** Ficha de la categoría: gasto de los últimos 12 meses, sus subcategorías y sus productos. */
export function CategoriaDetalle() {
  const { id } = useParams()
  const ix = useIndices()
  const [editar, setEditar] = useState(false)
  const [nuevaSub, setNuevaSub] = useState(false)
  const c = id ? datos.categorias.get(id) : undefined

  const meses = useMemo(() => {
    const r: { m: string; neto: number; cobrado: number }[] = []
    const hoy = new Date()
    for (let k = 0; k < 12; k++) {
      const m = mes(new Date(hoy.getFullYear(), hoy.getMonth() - k, 15).toISOString())
      const f = filaDe(resumenMes(ix, m).filas, id ?? null)
      r.push({ m, neto: f?.neto ?? 0, cobrado: f?.cobrado ?? 0 })
    }
    return r
  }, [ix, id])

  const productos = useMemo(() => vivos('productos').filter((p) => id && estaEn(p.categoria_id, id))
    .sort((a, b) => (ix.vecesProducto.get(b.id) ?? 0) - (ix.vecesProducto.get(a.id) ?? 0)), [ix, id])

  if (!c) return <><Barra titulo="Categoría" atras /><div className="vacio">No encontrada</div></>
  const hijas = hijasDe(c.id)
  const madre = c.padre_id ? datos.categorias.get(c.padre_id) : undefined
  const conGasto = meses.filter((x) => x.neto > 0)
  const promedio = conGasto.length ? conGasto.reduce((s, x) => s + x.neto, 0) / conGasto.length : 0
  const maximo = Math.max(1, ...meses.map((x) => x.neto))

  return (
    <>
      <Barra titulo={nombreCategoria(c.id)} atras>
        <button className="icono-btn" aria-label="Editar" onClick={() => setEditar(true)}>✎</button>
      </Barra>
      <div className="contenido">
        <div className="cifras">
          <div className="cifra"><div className="et">Este mes</div><div className="val">{pesos(meses[0].neto)}</div>
            {c.presupuesto_mensual ? <div className="ayuda">de {pesos(c.presupuesto_mensual)} presupuestados</div> : null}</div>
          <div className="cifra"><div className="et">Promedio mensual</div><div className="val">{pesos(promedio)}</div><div className="ayuda">últimos 12 meses</div></div>
        </div>
        {madre && <p className="ayuda">Subcategoría de <Link to={`/categorias/${madre.id}`}>{madre.nombre}</Link>. El presupuesto se pone en la categoría principal.</p>}
        {!madre && <>
          <div className="seccion"><span>Subcategorías ({hijas.length})</span></div>
          <div className="lista">
            {hijas.map((h) => (
              <Link key={h.id} to={`/categorias/${h.id}`} className="fila">
                <div className="cuerpo"><div className="titulo">{h.nombre}</div></div>›
              </Link>
            ))}
            <button className="fila" onClick={() => setNuevaSub(true)}><div className="cuerpo" style={{ color: 'var(--verde)', fontWeight: 600 }}>＋ Nueva subcategoría</div></button>
          </div>
        </>}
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
              <div className="cuerpo"><div className="titulo">{p.nombre}</div>
                <div className="sub">{hijas.length ? `${datos.categorias.get(p.categoria_id)?.nombre} · ` : ''}{ix.vecesProducto.get(p.id) ?? 0} compras</div></div>
              {ix.ultimoPrecio.get(p.id) && <div className="monto">{pesos(ix.ultimoPrecio.get(p.id)!.precio)}</div>}
            </Link>
          ))}
          {!productos.length && <div className="vacio">Sin productos</div>}
        </div>
      </div>
      {editar && <Hoja titulo="Editar categoría" onCerrar={() => setEditar(false)}><FormCategoria categoria={c} onGuardado={() => setEditar(false)} /></Hoja>}
      {nuevaSub && <Hoja titulo={`Nueva subcategoría de ${c.nombre}`} onCerrar={() => setNuevaSub(false)}>
        <FormCategoria padreInicial={c.id} onGuardado={() => setNuevaSub(false)} /></Hoja>}
    </>
  )
}
