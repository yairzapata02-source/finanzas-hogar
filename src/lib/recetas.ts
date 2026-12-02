import { datos, vivos } from './store'
import type { Indices } from './calculos'
import type { RecetaIngrediente } from './tipos'

export const TIPOS_RECETA = ['Desayuno', 'Almuerzo', 'Cena', 'Algo', 'Postre', 'Bebida']
export const DIFICULTAD = { facil: 'Fácil', media: 'Media', dificil: 'Difícil' } as const

export function ingredientesDe(recetaId: string): RecetaIngrediente[] {
  return vivos('receta_ingredientes').filter((i) => i.receta_id === recetaId).sort((a, b) => a.orden - b.orden)
}
export function pasosDe(recetaId: string) {
  return vivos('receta_pasos').filter((p) => p.receta_id === recetaId).sort((a, b) => a.orden - b.orden)
}

/**
 * ¿Probablemente está en casa? Se deduce de las compras (sin inventario):
 * lo que se compra por peso dura ~10 días; lo empacado, ~30.
 */
export function probablementeHay(ix: Indices, productoId: string): boolean {
  const ultima = ix.ultimaCompraProducto.get(productoId)
  if (!ultima) return false
  const p = datos.productos.get(productoId)
  const dias = p?.unidad === 'und' ? 30 : 10
  return Date.now() - new Date(ultima).getTime() <= dias * 86400000
}

export function analizarReceta(ix: Indices, recetaId: string) {
  const ings = ingredientesDe(recetaId)
  const conProducto = ings.filter((i) => i.producto_id)
  const faltan = conProducto.filter((i) => !probablementeHay(ix, i.producto_id!))
  let costo = 0
  let sinCosto = 0
  for (const i of conProducto) {
    const precio = ix.ultimoPrecio.get(i.producto_id!)?.precio
    if (precio != null && i.cantidad_compra) costo += precio * i.cantidad_compra
    else sinCosto++
  }
  const preps = vivos('preparaciones').filter((p) => p.receta_id === recetaId).sort((a, b) => b.fecha.localeCompare(a.fecha))
  const notas = preps.filter((p) => p.calificacion).map((p) => p.calificacion!)
  return {
    ings,
    total: conProducto.length,
    hay: conProducto.length - faltan.length,
    faltan,
    costo: Math.round(costo),
    costoCompleto: sinCosto === 0 && conProducto.length > 0,
    veces: preps.length,
    ultima: preps[0]?.fecha ?? null,
    estrellas: notas.length ? Math.round((notas.reduce((s, n) => s + n, 0) / notas.length) * 10) / 10 : null,
    preps,
  }
}

export const nombreIngrediente = (i: RecetaIngrediente) =>
  (i.producto_id ? datos.productos.get(i.producto_id)?.nombre : i.nombre_libre) ?? '—'
