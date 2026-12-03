import { useState } from 'react'
import { BotonFoto, CampoPesos, Escaner, Foto } from './componentes'
import { datos, guardar, vivos } from './lib/store'
import type { Producto, Unidad } from './lib/tipos'

const UNIDADES: { v: Unidad; t: string }[] = [
  { v: 'und', t: 'Unidad' }, { v: 'kg', t: 'Kilo' }, { v: 'lb', t: 'Libra' }, { v: 'l', t: 'Litro' },
]

/** conPrecio: pide también el precio (al crear el producto desde una compra). */
export function FormProducto({ producto, codigo, nombre, conPrecio, onGuardado }: {
  producto?: Producto; codigo?: string; nombre?: string; conPrecio?: boolean; onGuardado: (id: string, precio?: number | null) => void
}) {
  const cats = vivos('categorias').sort((a, b) => a.orden - b.orden)
  const [f, setF] = useState({
    nombre: producto?.nombre ?? nombre ?? '',
    categoria_id: producto?.categoria_id ?? cats.find((c) => c.nombre === 'Mercado')?.id ?? cats[0]?.id ?? '',
    unidad: producto?.unidad ?? ('und' as Unidad),
    codigo_barras: producto?.codigo_barras ?? codigo ?? '',
    imagen: producto?.imagen ?? null as string | null,
  })
  const [precio, setPrecio] = useState<number | null>(null)
  const [escanear, setEscanear] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    const cb = f.codigo_barras.trim() || null
    if (cb && !/^\d+$/.test(cb)) return setError('El código de barras solo lleva números.')
    const otro = cb && vivos('productos').find((p) => p.codigo_barras === cb && p.id !== producto?.id)
    if (otro) return setError(`Ese código ya es de "${otro.nombre}".`)
    if (!f.nombre.trim()) return setError('Escribe el nombre.')
    const id = await guardar('productos', {
      id: producto?.id, nombre: f.nombre.trim(), categoria_id: f.categoria_id, unidad: f.unidad,
      codigo_barras: cb, imagen: f.imagen, activo: producto?.activo ?? true,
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
            {cats.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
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
      {conPrecio && <CampoPesos etiqueta="Precio en esta compra" valor={precio} onCambio={setPrecio} />}
      {error && <div className="aviso mal">{error}</div>}
      <button className="btn bloque">Guardar</button>
      {escanear && <Escaner onCodigo={(c) => { setEscanear(false); setF({ ...f, codigo_barras: c }) }} onCerrar={() => setEscanear(false)} />}
    </form>
  )
}

export const nombreProducto = (id?: string | null) => (id && datos.productos.get(id)?.nombre) || '—'
