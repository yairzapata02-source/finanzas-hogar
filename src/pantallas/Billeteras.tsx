import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Barra, EMOJI_TIPO, Foto, Hoja, IconoBilletera } from '../componentes'
import { useIndices } from '../lib/calculos'
import { vivos } from '../lib/store'
import { pesos } from '../lib/formato'
import type { TipoBilletera } from '../lib/tipos'

const GRUPOS: { titulo: string; tipos: TipoBilletera[] }[] = [
  { titulo: 'Disponible', tipos: ['banco', 'efectivo', 'tarjeta_credito'] },
  { titulo: 'Ahorros y bolsillos', tipos: ['ahorro'] },
  { titulo: 'Por cobrar', tipos: ['por_cobrar'] },
]

export default function Billeteras() {
  const ix = useIndices()
  const nav = useNavigate()
  const [menu, setMenu] = useState(false)
  const todas = vivos('billeteras').sort((a, b) => a.orden - b.orden)
  const activas = todas.filter((b) => b.activa)
  const suma = (tipos: TipoBilletera[]) => activas.filter((b) => tipos.includes(b.tipo)).reduce((s, b) => s + (ix.saldo.get(b.id) ?? 0), 0)

  return (
    <>
      <Barra titulo="Billeteras" />
      <div className="contenido">
        <div className="cifras">
          <div className="cifra"><div className="et">Disponible</div><div className="val">{pesos(suma(GRUPOS[0].tipos))}</div></div>
          <div className="cifra"><div className="et">Ahorros</div><div className="val">{pesos(suma(GRUPOS[1].tipos))}</div></div>
        </div>
        <div className="dos">
          <button className="btn" onClick={() => nav('/movimiento/ingreso')}>💰 Ingreso</button>
          <button className="btn sec" onClick={() => nav('/movimiento/transferencia')}>🔁 Transferir</button>
        </div>
        {GRUPOS.map((g) => {
          const lista = activas.filter((b) => g.tipos.includes(b.tipo))
          if (!lista.length) return null
          return (
            <div key={g.titulo}>
              <div className="seccion"><span>{g.titulo}</span><span>{pesos(suma(g.tipos))}</span></div>
              <div className="lista">
                {lista.map((b) => {
                  const s = ix.saldo.get(b.id) ?? 0
                  return (
                    <Link key={b.id} to={`/billeteras/${b.id}`} className="fila">
                      <Foto ruta={b.imagen} tam={52} emoji={EMOJI_TIPO[b.tipo]} />
                      <div className="cuerpo">
                        <div className="titulo">{b.nombre}</div>
                        <div className="sub">{b.tipo === 'por_cobrar' ? (s > 0 ? 'Te debe' : s < 0 ? 'Le debes' : 'A paz y salvo') : ''}</div>
                      </div>
                      {b.tipo === 'por_cobrar'
                        ? <div className="monto">{pesos(Math.abs(s))}</div>
                        : <div className={`monto ${s < 0 ? 'neg' : ''}`}>{pesos(s)}</div>}
                    </Link>
                  )
                })}
              </div>
            </div>
          )
        })}
        {todas.some((b) => !b.activa) && (
          <div className="ayuda" style={{ textAlign: 'center' }}>{todas.filter((b) => !b.activa).length} billeteras inactivas ocultas</div>
        )}
      </div>
      <button className="fab" aria-label="Nuevo movimiento" onClick={() => setMenu(true)}>＋</button>
      {menu && (
        <Hoja titulo="Nuevo movimiento" onCerrar={() => setMenu(false)}>
          <div className="lista">
            <button className="fila" onClick={() => nav('/compras/nueva')}><span style={{ fontSize: 26 }}>🛒</span><div className="cuerpo"><div className="titulo">Compra</div><div className="sub">Gasto en una tienda</div></div></button>
            <button className="fila" onClick={() => nav('/movimiento/ingreso')}><span style={{ fontSize: 26 }}>💰</span><div className="cuerpo"><div className="titulo">Ingreso</div><div className="sub">Salario, reembolso, venta…</div></div></button>
            <button className="fila" onClick={() => nav('/movimiento/transferencia')}><span style={{ fontSize: 26 }}>🔁</span><div className="cuerpo"><div className="titulo">Transferencia</div><div className="sub">Mover plata entre billeteras</div></div></button>
            <button className="fila" onClick={() => nav('/movimiento/cobro')}><span style={{ fontSize: 26 }}>🤝</span><div className="cuerpo"><div className="titulo">Cobro</div><div className="sub">Parte de un gasto que otra persona debe</div></div></button>
            <button className="fila" onClick={() => nav('/movimiento/billetera')}><span style={{ fontSize: 26 }}><IconoBilletera /></span><div className="cuerpo"><div className="titulo">Billetera nueva</div><div className="sub">Cuenta, bolsillo o persona</div></div></button>
          </div>
        </Hoja>
      )}
    </>
  )
}
