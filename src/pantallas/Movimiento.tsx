import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Barra, BotonFoto, CampoPesos, Foto, SelectorProducto } from '../componentes'
import { datos, eliminar, guardar, vivos } from '../lib/store'
import { aInputFecha, deInputFecha } from '../lib/formato'
import type { FuenteIngreso, NombreTabla, TipoBilletera } from '../lib/tipos'

const FUENTES: { v: FuenteIngreso; t: string }[] = [
  { v: 'salario', t: 'Salario' }, { v: 'reembolso', t: 'Reembolso' }, { v: 'venta', t: 'Venta' },
  { v: 'otro', t: 'Otro' }, { v: 'ajuste', t: 'Ajuste' },
]
const TIPOS: { v: TipoBilletera; t: string }[] = [
  { v: 'banco', t: 'Cuenta de banco' }, { v: 'efectivo', t: 'Efectivo' }, { v: 'ahorro', t: 'Ahorro / bolsillo' },
  { v: 'tarjeta_credito', t: 'Tarjeta de crédito' }, { v: 'por_cobrar', t: 'Persona que nos debe' },
]
const TITULOS: Record<string, string> = { ingreso: 'Ingreso', transferencia: 'Transferencia', cobro: 'Cobro', billetera: 'Billetera' }
const TABLA: Record<string, NombreTabla> = { ingreso: 'ingresos', transferencia: 'transferencias', cobro: 'cobros', billetera: 'billeteras' }

export default function Movimiento() {
  const { tipo = 'ingreso', id } = useParams()
  const [qs] = useSearchParams()
  const nav = useNavigate()
  const tabla = TABLA[tipo]
  const prev = id ? (datos[tabla].get(id) as unknown as Record<string, unknown> | undefined) : undefined
  const billeteras = vivos('billeteras').filter((b) => b.activa).sort((a, b) => a.orden - b.orden)
  const personas = billeteras.filter((b) => b.tipo === 'por_cobrar')

  const [f, setF] = useState<Record<string, unknown>>(() => prev ? { ...prev } : {
    fecha: new Date().toISOString(),
    fuente: 'otro',
    origen_id: qs.get('origen') ?? '',
    destino_id: '',
    billetera_id: qs.get('billetera') ?? (tipo === 'cobro' ? personas[0]?.id ?? '' : ''),
    tipo: 'ahorro', activa: true, saldo_inicial: 0, orden: billeteras.length + 2,
  })
  const [elegir, setElegir] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (k: string, v: unknown) => setF((x) => ({ ...x, [k]: v }))
  const s = (k: string) => (f[k] as string | null | undefined) ?? ''

  const enviar = async () => {
    setError(null)
    if (tipo === 'billetera') {
      if (!s('nombre').trim()) return setError('Escribe el nombre.')
      if (vivos('billeteras').some((b) => b.nombre.toLowerCase() === s('nombre').trim().toLowerCase() && b.id !== id)) return setError('Ya existe una billetera con ese nombre.')
      await guardar('billeteras', { id, nombre: s('nombre').trim(), tipo: f.tipo as TipoBilletera, saldo_inicial: Number(f.saldo_inicial) || 0, activa: !!f.activa, orden: Number(f.orden) || 0, imagen: (f.imagen as string) ?? null })
      return nav(-1)
    }
    const monto = Number(f.monto)
    if (!monto || (monto < 0 && !(tipo === 'ingreso' && f.fuente === 'ajuste'))) return setError('Escribe un monto válido.')
    const nota = s('nota').trim() || null
    if (tipo === 'ingreso') {
      if (!f.billetera_id) return setError('Elige la billetera.')
      await guardar('ingresos', { id, fecha: s('fecha'), billetera_id: s('billetera_id'), monto, fuente: f.fuente as FuenteIngreso, nota })
    } else if (tipo === 'transferencia') {
      if (!f.origen_id || !f.destino_id) return setError('Elige origen y destino.')
      if (f.origen_id === f.destino_id) return setError('Origen y destino deben ser distintos.')
      await guardar('transferencias', { id, fecha: s('fecha'), origen_id: s('origen_id'), destino_id: s('destino_id'), monto, nota })
    } else {
      if (!f.billetera_id) return setError('Elige a quién se le cobra.')
      await guardar('cobros', { id, fecha: s('fecha'), billetera_id: s('billetera_id'), producto_id: (f.producto_id as string) || null, monto, nota })
    }
    nav(-1)
  }

  const borrar = async () => {
    if (!id || !confirm('¿Eliminar este registro?')) return
    await eliminar(tabla, [id])
    nav(-1)
  }

  const selBilletera = (k: string, etiqueta: string, lista = billeteras) => (
    <label className="campo"><span>{etiqueta}</span>
      <select value={s(k)} onChange={(e) => set(k, e.target.value)}>
        <option value="">Elegir…</option>
        {lista.map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}
      </select>
    </label>
  )

  return (
    <>
      <Barra titulo={(id ? '' : 'Nuevo ') + TITULOS[tipo]} atras>
        {id && tipo !== 'billetera' && <button className="icono-btn" aria-label="Eliminar" onClick={borrar}>🗑</button>}
      </Barra>
      <div className="contenido">
        <div className="tarjeta">
          {tipo === 'billetera' ? (
            <>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12 }}>
                <Foto ruta={f.imagen as string} tam={64} emoji="👛" />
                <BotonFoto carpeta="billeteras" alListo={(r) => set('imagen', r)} />
              </div>
              <label className="campo"><span>Nombre</span><input value={s('nombre')} onChange={(e) => set('nombre', e.target.value)} /></label>
              <label className="campo"><span>Tipo</span>
                <select value={s('tipo')} onChange={(e) => set('tipo', e.target.value)}>
                  {TIPOS.map((t) => <option key={t.v} value={t.v}>{t.t}</option>)}
                </select>
              </label>
              <CampoPesos etiqueta="Saldo inicial" valor={Number(f.saldo_inicial) || 0} onCambio={(n) => set('saldo_inicial', n ?? 0)} />
              <label className="fila" style={{ padding: '8px 0' }}>
                <input type="checkbox" checked={!!f.activa} onChange={(e) => set('activa', e.target.checked)} style={{ width: 22, height: 22 }} />
                <div className="cuerpo">Activa (se muestra en las listas)</div>
              </label>
            </>
          ) : (
            <>
              <CampoPesos etiqueta="Monto" valor={(f.monto as number) ?? null} onCambio={(n) => set('monto', n)} autoFocus={!id} />
              {tipo === 'ingreso' && (
                <>
                  {selBilletera('billetera_id', 'Entra a')}
                  <label className="campo"><span>Tipo de ingreso</span>
                    <select value={s('fuente')} onChange={(e) => set('fuente', e.target.value)}>
                      {FUENTES.map((x) => <option key={x.v} value={x.v}>{x.t}</option>)}
                    </select>
                  </label>
                </>
              )}
              {tipo === 'transferencia' && (
                <div className="dos">
                  {selBilletera('origen_id', 'Sale de')}
                  {selBilletera('destino_id', 'Llega a')}
                </div>
              )}
              {tipo === 'cobro' && (
                <>
                  {selBilletera('billetera_id', 'Se le cobra a', personas)}
                  <label className="campo"><span>Por qué (opcional)</span>
                    <button type="button" className="entrada" style={{ textAlign: 'left' }} onClick={() => setElegir(true)}>
                      {f.producto_id ? datos.productos.get(s('producto_id'))?.nombre : 'Elegir producto o servicio…'}
                    </button>
                  </label>
                </>
              )}
              <label className="campo"><span>Fecha</span>
                <input type="datetime-local" value={aInputFecha(s('fecha'))} onChange={(e) => e.target.value && set('fecha', deInputFecha(e.target.value))} />
              </label>
              <label className="campo"><span>Nota</span><input value={s('nota')} onChange={(e) => set('nota', e.target.value)} placeholder="Opcional" /></label>
            </>
          )}
        </div>
        {error && <div className="aviso mal">{error}</div>}
        <button className="btn bloque" onClick={enviar}>Guardar</button>
      </div>
      {elegir && <SelectorProducto titulo="¿Qué se cobra?" onElegir={(p) => { set('producto_id', p.id); setElegir(false) }} onCerrar={() => setElegir(false)} />}
    </>
  )
}
