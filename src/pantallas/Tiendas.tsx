import { useState } from 'react'
import { Barra, BotonFoto, Foto, Hoja } from '../componentes'
import { useIndices } from '../lib/calculos'
import { datos, guardar, vivos } from '../lib/store'
import type { Tienda } from '../lib/tipos'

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
  const [editar, setEditar] = useState<string | 'nueva' | null>(null)
  const lista = vivos('tiendas').sort((a, b) => (ix.vecesTienda.get(b.id) ?? 0) - (ix.vecesTienda.get(a.id) ?? 0))
  const t = editar && editar !== 'nueva' ? datos.tiendas.get(editar) : undefined
  return (
    <>
      <Barra titulo="Tiendas" atras />
      <div className="contenido">
        <p className="ayuda" style={{ marginTop: 0 }}>Toca una tienda para cambiarle el nombre o ponerle foto (puedes fotografiar el letrero o el logo).</p>
        <div className="lista">
          {lista.map((x) => (
            <button key={x.id} className="fila" onClick={() => setEditar(x.id)}>
              <Foto ruta={x.imagen} tam={44} iniciales={x.nombre} />
              <div className="cuerpo">
                <div className="titulo">{x.nombre}</div>
                <div className="sub">{ix.vecesTienda.get(x.id) ?? 0} compras{x.imagen ? '' : ' · sin foto'}</div>
              </div>
              <span className="suave">✎</span>
            </button>
          ))}
        </div>
      </div>
      <button className="fab" aria-label="Nueva tienda" onClick={() => setEditar('nueva')}>＋</button>
      {editar && (
        <Hoja titulo={t ? t.nombre : 'Nueva tienda'} onCerrar={() => setEditar(null)}>
          <FormTienda key={editar} tienda={t} onGuardado={() => setEditar(null)} />
        </Hoja>
      )}
    </>
  )
}
