import { useState } from 'react'
import { BotonFoto, CampoPesos, Escaner, Foto, OpcionesCategoria } from './componentes'
import { hijasDe, raizDe } from './lib/categorias'
import { datos, guardar, vivos } from './lib/store'
import type { GrupoAlimento, Producto, Unidad } from './lib/tipos'

const UNIDADES: { v: Unidad; t: string }[] = [
  { v: 'und', t: 'Unidad' }, { v: 'kg', t: 'Kilo' }, { v: 'lb', t: 'Libra' }, { v: 'l', t: 'Litro' },
]

export const GRUPOS: { v: GrupoAlimento; t: string }[] = [
  { v: 'frutas', t: 'Frutas' }, { v: 'verduras', t: 'Verduras' },
  { v: 'cereales_tuberculos', t: 'Cereales, tubérculos y plátanos' }, { v: 'leguminosas', t: 'Leguminosas (fríjol, lenteja…)' },
  { v: 'carnes_huevos', t: 'Carnes, pescado y huevos' }, { v: 'lacteos', t: 'Lácteos' }, { v: 'grasas', t: 'Grasas y aceites' },
  { v: 'azucares_dulces', t: 'Azúcares y dulces' }, { v: 'snacks_salados', t: 'Paquetes y snacks salados' },
  { v: 'bebidas', t: 'Bebidas' }, { v: 'condimentos_salsas', t: 'Salsas y condimentos' }, { v: 'comidas_preparadas', t: 'Comidas preparadas' },
]
export const NOVA: { v: 1 | 2 | 3 | 4; t: string }[] = [
  { v: 1, t: '1 · Natural o poco procesado' }, { v: 2, t: '2 · Ingrediente de cocina (aceite, sal, azúcar)' },
  { v: 3, t: '3 · Procesado (queso, enlatados, pan)' }, { v: 4, t: '4 · Ultraprocesado (paquetes, gaseosas, embutidos)' },
]
/** Categorías principales donde un producto puede ser un alimento. */
const ES_ALIMENTO = ['Mercado', 'Comer fuera']

/** Mercado › Comida por defecto (o la primera que pueda tener productos). */
function categoriaInicial(): string {
  const cats = vivos('categorias')
  const mercado = cats.find((c) => !c.padre_id && c.nombre === 'Mercado')
  const comida = mercado && hijasDe(mercado.id).find((c) => c.nombre === 'Comida')
  return comida?.id ?? mercado?.id ?? cats.find((c) => !hijasDe(c.id).length)?.id ?? ''
}

/** conPrecio: pide también el precio (al crear el producto desde una compra). */
export function FormProducto({ producto, codigo, nombre, conPrecio, onGuardado }: {
  producto?: Producto; codigo?: string; nombre?: string; conPrecio?: boolean; onGuardado: (id: string, precio?: number | null) => void
}) {
  const [f, setF] = useState({
    nombre: producto?.nombre ?? nombre ?? '',
    categoria_id: producto?.categoria_id ?? categoriaInicial(),
    grupo_alimento: producto?.grupo_alimento ?? '',
    procesamiento: producto?.procesamiento ? String(producto.procesamiento) : '',
    contenido: producto?.contenido ? String(producto.contenido) : '',
    unidad_contenido: producto?.unidad_contenido ?? 'g',
    marca: producto?.marca ?? '',
    unidad: producto?.unidad ?? ('und' as Unidad),
    codigo_barras: producto?.codigo_barras ?? codigo ?? '',
    imagen: producto?.imagen ?? null as string | null,
  })
  const [precio, setPrecio] = useState<number | null>(null)
  const [escanear, setEscanear] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const alimento = ES_ALIMENTO.includes(datos.categorias.get(raizDe(f.categoria_id) ?? '')?.nombre ?? '')

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    const cb = f.codigo_barras.trim() || null
    if (cb && !/^\d+$/.test(cb)) return setError('El código de barras solo lleva números.')
    const otro = cb && vivos('productos').find((p) => p.codigo_barras === cb && p.id !== producto?.id)
    if (otro) return setError(`Ese código ya es de "${otro.nombre}".`)
    if (!f.nombre.trim()) return setError('Escribe el nombre.')
    if (hijasDe(f.categoria_id).length) return setError('Elige una subcategoría.')
    const cont = Number(f.contenido.replace(',', '.'))
    if (f.contenido.trim() && !(cont > 0)) return setError('El contenido debe ser un número mayor que cero.')
    const id = await guardar('productos', {
      id: producto?.id, nombre: f.nombre.trim(), categoria_id: f.categoria_id, unidad: f.unidad,
      codigo_barras: cb, imagen: f.imagen, activo: producto?.activo ?? true,
      grupo_alimento: alimento && f.grupo_alimento ? f.grupo_alimento as GrupoAlimento : null,
      procesamiento: alimento && f.procesamiento ? Number(f.procesamiento) as 1 | 2 | 3 | 4 : null,
      contenido: f.contenido.trim() ? cont : null,
      unidad_contenido: f.contenido.trim() ? f.unidad_contenido : null,
      marca: f.marca.trim() || null,
    })
    onGuardado(id, precio)
  }

  return (
    <form onSubmit={enviar}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12 }}>
        <Foto ruta={f.imagen} tam={72} emoji="📦" />
        <BotonFoto carpeta="productos" alListo={(r) => setF({ ...f, imagen: r })} />
      </div>
      <label className="campo"><span>Nombre</span>
        <input value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} autoFocus={!producto} />
      </label>
      <div className="dos">
        <label className="campo"><span>Categoría</span>
          <select value={f.categoria_id} onChange={(e) => setF({ ...f, categoria_id: e.target.value })}>
            <OpcionesCategoria hojas />
          </select>
        </label>
        <label className="campo"><span>Se compra por</span>
          <select value={f.unidad} onChange={(e) => setF({ ...f, unidad: e.target.value as Unidad })}>
            {UNIDADES.map((u) => <option key={u.v} value={u.v}>{u.t}</option>)}
          </select>
        </label>
      </div>
      <label className="campo"><span>Código de barras (opcional)</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <input inputMode="numeric" value={f.codigo_barras} onChange={(e) => setF({ ...f, codigo_barras: e.target.value })} />
          <button type="button" className="btn sec" onClick={() => setEscanear(true)} aria-label="Escanear">▥</button>
        </div>
        {producto?.codigo_anterior && <div className="ayuda">Código en AppSheet: {producto.codigo_anterior}</div>}
      </label>
      <div className="dos">
        <label className="campo"><span>Contenido (opcional)</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <input inputMode="decimal" placeholder="Ej. 500" value={f.contenido} onChange={(e) => setF({ ...f, contenido: e.target.value })} style={{ minWidth: 0 }} />
            <select value={f.unidad_contenido} onChange={(e) => setF({ ...f, unidad_contenido: e.target.value as 'g' | 'ml' | 'und' })} style={{ width: 70 }}>
              <option value="g">g</option><option value="ml">ml</option><option value="und">und</option>
            </select>
          </div>
        </label>
        <label className="campo"><span>Marca (opcional)</span>
          <input value={f.marca} onChange={(e) => setF({ ...f, marca: e.target.value })} />
        </label>
      </div>
      {alimento && (
        <div className="dos">
          <label className="campo"><span>Grupo de alimento</span>
            <select value={f.grupo_alimento} onChange={(e) => setF({ ...f, grupo_alimento: e.target.value })}>
              <option value="">— No es alimento / sin definir —</option>
              {GRUPOS.map((g) => <option key={g.v} value={g.v}>{g.t}</option>)}
            </select>
          </label>
          <label className="campo"><span>Procesamiento</span>
            <select value={f.procesamiento} onChange={(e) => setF({ ...f, procesamiento: e.target.value })}>
              <option value="">— Sin definir —</option>
              {NOVA.map((x) => <option key={x.v} value={x.v}>{x.t}</option>)}
            </select>
          </label>
        </div>
      )}
      {conPrecio && <CampoPesos etiqueta="Precio en esta compra" valor={precio} onCambio={setPrecio} />}
      {error && <div className="aviso mal">{error}</div>}
      <button className="btn bloque">Guardar</button>
      {escanear && <Escaner onCodigo={(c) => { setEscanear(false); setF({ ...f, codigo_barras: c }) }} onCerrar={() => setEscanear(false)} />}
    </form>
  )
}

export const nombreProducto = (id?: string | null) => (id && datos.productos.get(id)?.nombre) || '—'
