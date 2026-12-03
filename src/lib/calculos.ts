// Índices y cálculos derivados, recalculados solo cuando cambian los datos.
import { useMemo } from 'react'
import { datos, useVersion, vivos } from './store'
import { mes } from './formato'
import { raizDe } from './categorias'
import type { Compra, Gasto } from './tipos'

export interface Indices {
  gastosPorCompra: Map<string, Gasto[]>
  totalCompra: Map<string, number>
  compras: Compra[] // vivas, más recientes primero
  saldo: Map<string, number>
  ultimoPrecio: Map<string, { precio: number; cantidad: number; fecha: string; tienda_id: string; billetera_id: string }>
  vecesProducto: Map<string, number>
  vecesTienda: Map<string, number>
  ultimaCompraProducto: Map<string, string> // fecha
  ultimaBilletera: string | null
}

const r2 = (n: number) => Math.round(n * 100) / 100

function calcular(): Indices {
  const compras = vivos('compras').sort((a, b) => b.fecha.localeCompare(a.fecha))
  const compraViva = new Map(compras.map((c) => [c.id, c]))
  const gastosPorCompra = new Map<string, Gasto[]>()
  const totalCompra = new Map<string, number>()
  for (const g of vivos('gastos')) {
    if (!compraViva.has(g.compra_id)) continue
    const l = gastosPorCompra.get(g.compra_id)
    if (l) l.push(g)
    else gastosPorCompra.set(g.compra_id, [g])
    totalCompra.set(g.compra_id, (totalCompra.get(g.compra_id) ?? 0) + (g.total ?? g.cantidad * g.precio_unitario))
  }

  // Las líneas de cada compra, en el orden en que se registraron
  for (const l of gastosPorCompra.values())
    l.sort((a, b) => (a.orden ?? 1e9) - (b.orden ?? 1e9) || (a.appsheet_id ?? 1e12) - (b.appsheet_id ?? 1e12) || (a.creado_en ?? "").localeCompare(b.creado_en ?? ""))

  const saldo = new Map<string, number>()
  const suma = (id: string, v: number) => saldo.set(id, (saldo.get(id) ?? 0) + v)
  for (const b of vivos('billeteras')) saldo.set(b.id, Number(b.saldo_inicial) || 0)
  for (const i of vivos('ingresos')) suma(i.billetera_id, i.monto)
  for (const c of compras) suma(c.billetera_id, -(totalCompra.get(c.id) ?? 0))
  for (const t of vivos('transferencias')) {
    suma(t.origen_id, -t.monto)
    suma(t.destino_id, t.monto)
  }
  for (const x of vivos('cobros')) suma(x.billetera_id, x.monto)
  for (const [k, v] of saldo) saldo.set(k, r2(v))

  // compras va de la más reciente a la más vieja: el primer precio visto es el último
  const ultimoPrecio: Indices['ultimoPrecio'] = new Map()
  const vecesProducto = new Map<string, number>()
  const vecesTienda = new Map<string, number>()
  const ultimaCompraProducto = new Map<string, string>()
  for (const c of compras) {
    vecesTienda.set(c.tienda_id, (vecesTienda.get(c.tienda_id) ?? 0) + 1)
    for (const g of gastosPorCompra.get(c.id) ?? []) {
      vecesProducto.set(g.producto_id, (vecesProducto.get(g.producto_id) ?? 0) + 1)
      if (!ultimoPrecio.has(g.producto_id))
        ultimoPrecio.set(g.producto_id, { precio: g.precio_unitario, cantidad: g.cantidad, fecha: c.fecha, tienda_id: c.tienda_id, billetera_id: c.billetera_id })
      if (!ultimaCompraProducto.has(g.producto_id)) ultimaCompraProducto.set(g.producto_id, c.fecha)
    }
  }
  for (const [k, v] of totalCompra) totalCompra.set(k, r2(v))
  return {
    gastosPorCompra, totalCompra, compras, saldo, ultimoPrecio, vecesProducto, vecesTienda,
    ultimaCompraProducto, ultimaBilletera: compras[0]?.billetera_id ?? null,
  }
}

export function useIndices(): Indices {
  const v = useVersion()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(calcular, [v])
}

export interface FilaResumen {
  categoria_id: string | null
  nombre: string
  presupuesto: number | null
  bruto: number
  cobrado: number
  neto: number
  subs?: FilaResumen[] // desglose por subcategoría (solo en las principales que tienen hijas)
}

/** Fila de una categoría principal o de una subcategoría dentro del resumen. */
export function filaDe(filas: FilaResumen[], id: string | null): FilaResumen | undefined {
  for (const f of filas) {
    if (f.categoria_id === id) return f
    const s = f.subs?.find((x) => x.categoria_id === id)
    if (s) return s
  }
  return undefined
}

/** Gasto del mes por categoría principal (con su desglose por subcategoría): bruto, lo cobrado a terceros y el neto. */
export function resumenMes(ix: Indices, m: string) {
  const fila = new Map<string, FilaResumen>() // por subcategoría (la categoría del producto)
  const obtener = (catId: string | null) => {
    const k = catId ?? '-'
    let f = fila.get(k)
    if (!f) {
      const c = catId ? datos.categorias.get(catId) : undefined
      f = { categoria_id: catId, nombre: c?.nombre ?? 'Sin categoría', presupuesto: c?.presupuesto_mensual ?? null, bruto: 0, cobrado: 0, neto: 0 }
      fila.set(k, f)
    }
    return f
  }
  for (const c of ix.compras) {
    if (mes(c.fecha) !== m) continue
    for (const g of ix.gastosPorCompra.get(c.id) ?? []) {
      const p = datos.productos.get(g.producto_id)
      obtener(p?.categoria_id ?? null).bruto += g.total ?? g.cantidad * g.precio_unitario
    }
  }
  for (const x of vivos('cobros')) {
    if (mes(x.fecha) !== m) continue
    const p = x.producto_id ? datos.productos.get(x.producto_id) : undefined
    obtener(p?.categoria_id ?? null).cobrado += x.monto
  }
  const ingresos = vivos('ingresos').filter((i) => mes(i.fecha) === m)

  // Sumar las subcategorías en su categoría principal
  const raices = new Map<string, FilaResumen>()
  for (const f of fila.values()) {
    const rid = raizDe(f.categoria_id)
    const k = rid ?? '-'
    const sub = { ...f, bruto: r2(f.bruto), cobrado: r2(f.cobrado), neto: r2(f.bruto - f.cobrado) }
    let r = raices.get(k)
    if (!r) {
      const c = rid ? datos.categorias.get(rid) : undefined
      r = { categoria_id: rid, nombre: c?.nombre ?? 'Sin categoría', presupuesto: c?.presupuesto_mensual ?? null, bruto: 0, cobrado: 0, neto: 0 }
      raices.set(k, r)
    }
    r.bruto += sub.bruto
    r.cobrado += sub.cobrado
    if (rid !== f.categoria_id) (r.subs ??= []).push(sub)
  }
  const filas = [...raices.values()]
    .map((f) => ({ ...f, bruto: r2(f.bruto), cobrado: r2(f.cobrado), neto: r2(f.bruto - f.cobrado), subs: f.subs?.sort((a, b) => b.neto - a.neto) }))
    .sort((a, b) => b.neto - a.neto)
  const total = (k: 'bruto' | 'cobrado' | 'neto') => r2(filas.reduce((s, f) => s + f[k], 0))
  return {
    filas,
    bruto: total('bruto'),
    cobrado: total('cobrado'),
    neto: total('neto'),
    ingresos: r2(ingresos.reduce((s, i) => s + i.monto, 0)),
    ingresosPorFuente: ingresos.reduce((m2, i) => m2.set(i.fuente, (m2.get(i.fuente) ?? 0) + i.monto), new Map<string, number>()),
  }
}
