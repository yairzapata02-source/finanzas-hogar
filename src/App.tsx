import { useEffect, useState } from 'react'
import { HashRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { pedirAlmacenamientoPersistente, supabase } from './lib/supabase'
import { iniciar } from './lib/store'
import { IconoBilletera } from './componentes'
import Login from './pantallas/Login'
import Compras from './pantallas/Compras'
import CompraForm from './pantallas/CompraForm'
import Billeteras from './pantallas/Billeteras'
import BilleteraDetalle from './pantallas/BilleteraDetalle'
import Movimiento from './pantallas/Movimiento'
import Resumen from './pantallas/Resumen'
import Recetas from './pantallas/Recetas'
import RecetaDetalle from './pantallas/RecetaDetalle'
import RecetaForm from './pantallas/RecetaForm'
import Productos, { ProductoPagina } from './pantallas/Productos'
import ListaMercado from './pantallas/ListaMercado'
import Mas from './pantallas/Mas'
import Guia from './pantallas/Guia'
import Tiendas, { TiendaDetalle } from './pantallas/Tiendas'
import Categorias, { CategoriaDetalle } from './pantallas/Categorias'
import Programados from './pantallas/Programados'

type Acceso = 'cargando' | 'fuera' | 'no-miembro' | 'reintentar' | 'dentro'

export default function App() {
  const [sesion, setSesion] = useState<Session | null | undefined>(undefined)
  const [acceso, setAcceso] = useState<Acceso>('cargando')
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSesion(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSesion(s))
    return () => data.subscription.unsubscribe()
  }, [])

  // Solo cambia cuando cambia el usuario (no en cada renovación del token)
  const correo = sesion === undefined ? undefined : sesion?.user.email ?? null

  useEffect(() => {
    if (correo === undefined) return
    if (correo === null) { setAcceso('fuera'); return }
    // Quita el ?code= que deja la vuelta de Google
    if (location.search) history.replaceState(null, '', location.pathname + location.hash)
    const clave = 'miembro:' + correo
    ;(async () => {
      // Ya verificado en este dispositivo: entra aunque no haya internet
      if (localStorage.getItem(clave) !== 'si') {
        const { data, error } = await supabase.rpc('es_miembro')
        if (error) { setAcceso('reintentar'); return } // fallo de red: NO cierra la sesión
        if (!data) { setAcceso('no-miembro'); return }
        localStorage.setItem(clave, 'si')
      }
      void pedirAlmacenamientoPersistente()
      await iniciar()
      setAcceso('dentro')
    })()
  }, [correo, intento])

  if (acceso === 'cargando') return <div className="vacio">Cargando…</div>
  if (acceso === 'fuera') return <Login />
  if (acceso === 'reintentar')
    return (
      <div className="contenido" style={{ paddingTop: 60, textAlign: 'center' }}>
        <h2>Sin conexión</h2>
        <p className="suave">Para el primer ingreso en este celular se necesita internet.</p>
        <button className="btn" onClick={() => { setAcceso('cargando'); setIntento(intento + 1) }}>Reintentar</button>
      </div>
    )
  if (acceso === 'no-miembro')
    return (
      <div className="contenido" style={{ paddingTop: 60, textAlign: 'center' }}>
        <h2>Correo sin acceso</h2>
        <p className="suave">{correo} no está autorizado en esta casa.</p>
        <button className="btn" onClick={() => void supabase.auth.signOut()}>Usar otro correo</button>
      </div>
    )

  return (
    <HashRouter>
      <div className="app">
        <Routes>
          <Route path="/" element={<Navigate to="/compras" replace />} />
          <Route path="/compras" element={<Compras />} />
          <Route path="/compras/nueva" element={<CompraForm />} />
          <Route path="/compras/:id" element={<CompraForm />} />
          <Route path="/billeteras" element={<Billeteras />} />
          <Route path="/billeteras/:id" element={<BilleteraDetalle />} />
          <Route path="/movimiento/:tipo" element={<Movimiento />} />
          <Route path="/movimiento/:tipo/:id" element={<Movimiento />} />
          <Route path="/resumen" element={<Resumen />} />
          <Route path="/recetas" element={<Recetas />} />
          <Route path="/recetas/nueva" element={<RecetaForm />} />
          <Route path="/recetas/:id" element={<RecetaDetalle />} />
          <Route path="/recetas/:id/editar" element={<RecetaForm />} />
          <Route path="/productos" element={<Productos />} />
          <Route path="/productos/:id" element={<ProductoPagina />} />
          <Route path="/lista" element={<ListaMercado />} />
          <Route path="/mas" element={<Mas />} />
          <Route path="/guia" element={<Guia />} />
          <Route path="/tiendas" element={<Tiendas />} />
          <Route path="/tiendas/:id" element={<TiendaDetalle />} />
          <Route path="/categorias" element={<Categorias />} />
          <Route path="/categorias/:id" element={<CategoriaDetalle />} />
          <Route path="/programados" element={<Programados />} />
          <Route path="/ahorros" element={<Programados key="ahorro" tipo="ahorro" />} />
          <Route path="*" element={<Navigate to="/compras" replace />} />
        </Routes>
      </div>
      <MenuInferior />
    </HashRouter>
  )
}

/** Pestaña del menú inferior a la que pertenece cada pantalla. */
const SECCIONES: [string, string[]][] = [
  ['/compras', ['/compras']],
  ['/billeteras', ['/billeteras', '/movimiento']],
  ['/resumen', ['/resumen']],
  ['/mas', ['/mas', '/tiendas', '/categorias', '/productos', '/lista', '/recetas', '/guia', '/programados', '/ahorros']],
]

function MenuInferior() {
  const { pathname } = useLocation()
  const actual = SECCIONES.find(([, rutas]) => rutas.some((r) => pathname === r || pathname.startsWith(r + '/')))?.[0]
  const item = (to: string, ico: React.ReactNode, texto: string) => (
    <Link to={to} className={actual === to ? 'activo' : ''} aria-current={actual === to ? 'page' : undefined}>
      <span className="ico">{ico}</span>{texto}
    </Link>
  )
  return (
    <nav className="nav">
      <div className="nav-interno">
        {item('/compras', '🛒', 'Compras')}
        {item('/billeteras', <IconoBilletera />, 'Billeteras')}
        {item('/resumen', '📊', 'Resumen')}
        {item('/mas', '☰', 'Más')}
      </div>
    </nav>
  )
}
