import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Barra, Foto } from '../componentes'
import { useIndices } from '../lib/calculos'
import { vivos } from '../lib/store'
import { analizarReceta } from '../lib/recetas'
import { haceDias, normal, pesos } from '../lib/formato'

export default function Recetas() {
  const ix = useIndices()
  const nav = useNavigate()
  const [vista, setVista] = useState<'hoy' | 'todas'>('hoy')
  const [q, setQ] = useState('')

  const recetas = useMemo(() => {
    const t = normal(q.trim())
    const r = vivos('recetas')
      .filter((x) => !t || normal(x.nombre).includes(t) || normal(x.tipo ?? '').includes(t))
      .map((x) => ({ r: x, a: analizarReceta(ix, x.id) }))
    if (vista === 'hoy')
      return r.sort((a, b) => (b.a.total ? b.a.hay / b.a.total : 0) - (a.a.total ? a.a.hay / a.a.total : 0) || Number(b.r.favorita) - Number(a.r.favorita))
    return r.sort((a, b) => Number(b.r.favorita) - Number(a.r.favorita) || a.r.nombre.localeCompare(b.r.nombre))
  }, [ix, q, vista])

  return (
    <>
      <Barra titulo="Recetas" atras />
      <div className="contenido">
        <div className="segmentos">
          <button className={vista === 'hoy' ? 'activo' : ''} onClick={() => setVista('hoy')}>¿Qué cocino hoy?</button>
          <button className={vista === 'todas' ? 'activo' : ''} onClick={() => setVista('todas')}>Todas</button>
        </div>
        <div className="buscar"><input className="entrada" placeholder="Buscar receta" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {vista === 'hoy' && <p className="ayuda" style={{ marginTop: -4 }}>Ordenadas por los ingredientes que compraron hace poco.</p>}
        <div className="lista">
          {recetas.map(({ r, a }) => {
            const pct = a.total ? a.hay / a.total : 0
            return (
              <Link key={r.id} to={`/recetas/${r.id}`} className="fila" style={{ alignItems: 'flex-start' }}>
                <Foto ruta={r.imagen} tam={64} emoji="🍲" />
                <div className="cuerpo">
                  <div className="titulo">{r.favorita ? '♥ ' : ''}{r.nombre}</div>
                  <div className="sub">
                    {[r.tipo, r.tiempo_min && `${r.tiempo_min} min`, a.costo ? `≈ ${pesos(a.costo)}` : null].filter(Boolean).join(' · ') || 'Sin detalles'}
                  </div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                    {a.total > 0 && <span className={`chip ${pct === 1 ? 'ok' : pct >= 0.6 ? 'alerta' : ''}`}>{pct === 1 ? '✓ Hay todo' : `${a.hay} de ${a.total} ingredientes`}</span>}
                    {a.estrellas && <span className="chip">★ {a.estrellas}</span>}
                    {a.ultima && <span className="chip">{haceDias(a.ultima)}</span>}
                  </div>
                </div>
              </Link>
            )
          })}
          {!recetas.length && <div className="vacio">{q ? 'Sin resultados' : 'Aún no hay recetas'}</div>}
        </div>
      </div>
      <button className="fab" aria-label="Nueva receta" onClick={() => nav('/recetas/nueva')}>＋</button>
    </>
  )
}
