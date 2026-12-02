# Finanzas Hogar

App web instalable (PWA) para las finanzas de la casa: compras por tienda, billeteras,
cuentas por cobrar, resumen mensual, lista de mercado y recetas.

- React + Vite + TypeScript, funciona sin internet (IndexedDB) y sincroniza con Supabase.
- Ingreso solo con Google; el acceso a los datos lo controlan las reglas (RLS) de la base de datos.
- Se publica sola en GitHub Pages con cada cambio en `main`.

```bash
npm install
npm run dev
```

Requiere un archivo `.env` con `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`.
