import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

// Solo ingreso con Google: nada de contraseñas que recordar.
export default function Login() {
  const [msg, setMsg] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [activo, setActivo] = useState<boolean | null>(null)

  useEffect(() => {
    fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY } })
      .then((r) => r.json())
      .then((s: { external?: { google?: boolean } }) => setActivo(!!s.external?.google))
      .catch(() => setActivo(null))
  }, [])

  const conGoogle = async () => {
    if (activo === false) return setMsg('El ingreso con Google aún no está activado en Supabase.')
    if (!navigator.onLine) return setMsg('Para entrar la primera vez se necesita internet.')
    setOcupado(true)
    setMsg(null)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } },
    })
    if (error) {
      setMsg(error.message)
      setOcupado(false)
    }
  }

  return (
    <div className="contenido" style={{ maxWidth: 420, margin: '0 auto', paddingTop: 'calc(env(safe-area-inset-top) + 72px)', textAlign: 'center' }}>
      <img src="./icon-192.png" width={96} height={96} style={{ borderRadius: 24, margin: '0 auto' }} alt="" />
      <h1 style={{ marginBottom: 4 }}>Finanzas Hogar</h1>
      <div className="suave" style={{ marginBottom: 40 }}>Compras, billeteras y recetas de la casa</div>
      <button className="btn bloque" disabled={ocupado} onClick={conGoogle}
        style={{ background: '#fff', color: '#1d2329', border: '1px solid var(--borde)', minHeight: 54, fontSize: '1.05rem' }}>
        <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
        {ocupado ? 'Abriendo Google…' : 'Continuar con Google'}
      </button>
      {msg && <div className="aviso mal" style={{ marginTop: 12 }}>{msg}</div>}
      <p className="ayuda" style={{ marginTop: 16 }}>Solo entran las cuentas de Gmail autorizadas de la casa.<br />La sesión queda abierta en este celular.</p>
    </div>
  )
}
