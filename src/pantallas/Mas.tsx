import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Barra, IconoBilletera } from '../componentes'
import { supabase } from '../lib/supabase'
import { cerrarSesion, descartarConError, hayPendientes, sincronizar, useEstadoSync, vivos } from '../lib/store'
import { hora, haceDias } from '../lib/formato'
import { usePendientesProgramados } from './Programados'

export default function Mas() {
  const e = useEstadoSync()
  const [correo, setCorreo] = useState('')
  useEffect(() => { void supabase.auth.getSession().then(({ data }) => setCorreo(data.session?.user.email ?? '')) }, [])
  const pendProg = usePendientesProgramados()
  const pendAhorro = usePendientesProgramados('ahorro')
  const pendientesLista = vivos('lista_mercado').filter((i) => !i.comprado).length

  const salir = async () => {
    if (await hayPendientes() && !confirm('Hay cambios sin subir que se perderán. ¿Cerrar sesión de todos modos?')) return
    if (!confirm('Se borrarán los datos guardados en este celular (no los de la nube). ¿Cerrar sesión?')) return
    await cerrarSesion()
  }

  return (
    <>
      <Barra titulo="Más" />
      <div className="contenido">
        <div className="seccion" style={{ marginTop: 4 }}><span>Tablas maestras</span></div>
        <div className="lista">
          <Link to="/categorias" className="fila"><span style={{ fontSize: 24 }}>🗂️</span><div className="cuerpo"><div className="titulo">Categorías</div><div className="sub">Gasto mes a mes, presupuesto y sus productos</div></div>›</Link>
          <Link to="/tiendas" className="fila"><span style={{ fontSize: 24 }}>🏪</span><div className="cuerpo"><div className="titulo">Tiendas</div><div className="sub">Histórico de compras y lo que más se compra en cada una</div></div>›</Link>
          <Link to="/productos" className="fila"><span style={{ fontSize: 24 }}>📦</span><div className="cuerpo"><div className="titulo">Productos</div><div className="sub">Códigos de barras e historial de precios</div></div>›</Link>
          <Link to="/billeteras" className="fila"><span style={{ fontSize: 24 }}><IconoBilletera /></span><div className="cuerpo"><div className="titulo">Billeteras</div><div className="sub">Saldos y movimientos</div></div>›</Link>
        </div>

        <div className="seccion"><span>Hogar</span></div>
        <div className="lista">
          <Link to="/programados" className="fila"><span style={{ fontSize: 24 }}>📅</span><div className="cuerpo"><div className="titulo">Gastos programados</div><div className="sub">{pendProg ? `${pendProg} por pagar este mes` : 'Arriendo, servicios, SOAT… márcalos ✓ al pagar'}</div></div>{pendProg > 0 && <span className="chip alerta">{pendProg}</span>}›</Link>
          <Link to="/ahorros" className="fila"><span style={{ fontSize: 24 }}>🐷</span><div className="cuerpo"><div className="titulo">Ahorros programados</div><div className="sub">{pendAhorro ? `${pendAhorro} por ahorrar este mes` : 'Separa plata cada mes: márcalo ✓ y se hace la transferencia'}</div></div>{pendAhorro > 0 && <span className="chip alerta">{pendAhorro}</span>}›</Link>
          <Link to="/lista" className="fila"><span style={{ fontSize: 24 }}>📝</span><div className="cuerpo"><div className="titulo">Lista de mercado</div><div className="sub">{pendientesLista ? `${pendientesLista} por comprar` : 'Con sugerencias según lo que compran'}</div></div>›</Link>
          <Link to="/recetas" className="fila"><span style={{ fontSize: 24 }}>🍲</span><div className="cuerpo"><div className="titulo">Recetas</div><div className="sub">¿Qué cocino hoy?, costo por plato y modo cocina</div></div>›</Link>
        </div>

        <div className="seccion"><span>Ayuda</span></div>
        <div className="lista">
          <Link to="/guia" className="fila"><span style={{ fontSize: 24 }}>📖</span><div className="cuerpo"><div className="titulo">Cómo se usa</div><div className="sub">Guía rápida de cada función</div></div>›</Link>
        </div>

        <div className="seccion"><span>Sincronización</span></div>
        <div className="tarjeta">
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Conexión</span><b className={e.enLinea ? 'pos' : 'neg'}>{e.enLinea ? 'En línea' : 'Sin internet'}</b></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}><span>Cambios por subir</span><b>{e.pendientes}</b></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}><span>Última sincronización</span><b>{e.ultima ? `${haceDias(e.ultima)}, ${hora(e.ultima)}` : '—'}</b></div>
          {e.error && (
            <div className="aviso mal" style={{ marginTop: 10 }}>
              Un cambio no se pudo guardar en la nube: {e.error}
              <div style={{ marginTop: 8 }}><button className="btn peligro chico" onClick={() => void descartarConError()}>Descartar ese cambio</button></div>
            </div>
          )}
          <button className="btn sec bloque" style={{ marginTop: 12 }} disabled={!e.enLinea || e.sincronizando} onClick={() => void sincronizar()}>
            {e.sincronizando ? 'Sincronizando…' : '↻ Sincronizar ahora'}
          </button>
        </div>

        <div className="seccion"><span>Cuenta</span></div>
        <div className="tarjeta">
          <div className="suave" style={{ marginBottom: 10 }}>{correo}</div>
          <button className="btn peligro bloque" onClick={salir}>Cerrar sesión</button>
        </div>
        <p className="ayuda" style={{ textAlign: 'center' }}>Finanzas Hogar · los datos se guardan en este celular y en tu nube privada.</p>
      </div>
    </>
  )
}
