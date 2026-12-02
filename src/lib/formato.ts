const fmtPesos = new Intl.NumberFormat('es-CO', {
  style: 'currency', currency: 'COP', minimumFractionDigits: 0, maximumFractionDigits: 2,
})
const fmtNum = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 3 })

export const pesos = (n: number) => fmtPesos.format(Math.round(n * 100) / 100)
export const numero = (n: number) => fmtNum.format(n)

/** Dinero escrito a la colombiana: "3.500" = 3500, "6.999,20" = 6999.2 */
export function leerPesos(s: string): number | null {
  const t = s.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.')
  if (!t || t === '-') return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/** Cantidad: acepta coma o punto como decimal ("1,5" o "1.5"). */
export function leerCantidad(s: string): number | null {
  const t = s.replace(',', '.').replace(/[^\d.]/g, '')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

const fFecha = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const fCorta = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short' })
const fHora = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit' })
const fMes = new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric' })

export const fechaLarga = (iso: string) => cap(fFecha.format(new Date(iso)))
export const fechaCorta = (iso: string) => fCorta.format(new Date(iso))
export const hora = (iso: string) => fHora.format(new Date(iso))
export const nombreMes = (mes: string) => cap(fMes.format(new Date(mes + '-15T12:00:00')))
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Clave de día local "2026-12-02" */
export function dia(iso: string) {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** Clave de mes local "2026-12" */
export const mes = (iso: string) => dia(iso).slice(0, 7)

/** Para <input type="datetime-local"> */
export function aInputFecha(iso: string) {
  const d = new Date(iso)
  return `${dia(iso)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
export const deInputFecha = (v: string) => new Date(v).toISOString()

export function haceDias(iso: string) {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)
  return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`
}

/** Para buscar sin tildes ni mayúsculas */
export const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
