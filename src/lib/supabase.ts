import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: true,     // la sesión vive en el celular
      autoRefreshToken: true,   // se renueva sola cada hora
      detectSessionInUrl: true, // vuelta del inicio con Google
      flowType: 'pkce',         // devuelve ?code= (compatible con las rutas #/)
    },
  },
)

/** Pide al navegador que no borre los datos de la app aunque falte espacio. */
export async function pedirAlmacenamientoPersistente() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist()
  } catch { /* no soportado */ }
}
