// Árbol de categorías de dos niveles: categoría principal (raíz) › subcategoría.
// Los productos apuntan a una subcategoría, o a una principal que no tiene hijas.
// El presupuesto se fija en la principal.
import { datos, vivos } from './store'
import type { Categoria } from './tipos'

const porOrden = (a: Categoria, b: Categoria) => a.orden - b.orden || a.nombre.localeCompare(b.nombre)

/** Id de la categoría principal (ella misma si no tiene madre). */
export function raizDe(catId: string | null | undefined): string | null {
  if (!catId) return null
  const c = datos.categorias.get(catId)
  return c?.padre_id ?? catId
}

/** "Mercado › Aseo del hogar", o solo "Mercado" si es principal. */
export function nombreCategoria(catId: string | null | undefined): string {
  const c = catId ? datos.categorias.get(catId) : undefined
  if (!c) return 'Sin categoría'
  const m = c.padre_id ? datos.categorias.get(c.padre_id) : undefined
  return m ? `${m.nombre} › ${c.nombre}` : c.nombre
}

/** ¿La categoría catId es filtro o una de sus subcategorías? */
export function estaEn(catId: string | null | undefined, filtro: string): boolean {
  if (!catId) return false
  return catId === filtro || datos.categorias.get(catId)?.padre_id === filtro
}

export function principales(): Categoria[] {
  return vivos('categorias').filter((c) => !c.padre_id).sort(porOrden)
}

export function hijasDe(id: string): Categoria[] {
  return vivos('categorias').filter((c) => c.padre_id === id).sort(porOrden)
}

/** Grupos para un <select>: cada principal con sus hijas (o sola, si no tiene). */
export function arbol(): { madre: Categoria; hijas: Categoria[] }[] {
  const vivas = vivos('categorias')
  return principales().map((madre) => ({ madre, hijas: vivas.filter((c) => c.padre_id === madre.id).sort(porOrden) }))
}
