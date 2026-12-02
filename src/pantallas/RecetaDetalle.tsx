import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Barra, BotonFoto, Foto, Hoja } from '../componentes'
import { useIndices } from '../lib/calculos'
import { datos, esRutaImagen, guardar, guardarVarios, urlImagen, vivos } from '../lib/store'
import { analizarReceta, DIFICULTAD, nombreIngrediente, pasosDe, probablementeHay } from '../lib/recetas'
import { fechaCorta, haceDias, numero, pesos } from '../lib/formato'
import type { RecetaPaso } from '../lib/tipos'

export default function RecetaDetalle() {
  const { id } = useParams()
  const ix = useIndices()
  const r = id ? datos.recetas.get(id) : undefined
  const [cocinar, setCocinar] = useState(false)
  const [registrar, setRegistrar] = useState(false)
  const [portada, setPortada] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  useEffect(() => { if (esRutaImagen(r?.imagen)) void urlImagen(r.imagen).then(setPortada) }, [r?.imagen])
  if (!r) return <><Barra titulo="Receta" atras /><div className="vacio">No encontrada</div></>

  const a = analizarReceta(ix, r.id)
  const pasos = pasosDe(r.id)
  const porciones = r.porciones ?? null

  const faltantesALista = async () => {
    const yaEnLista = new Set(vivos('lista_mercado').filter((i) => !i.comprado).map((i) => i.producto_id))
    const nuevos = a.faltan.filter((i) => !yaEnLista.has(i.producto_id!))
    await guardarVarios(nuevos.map((i) => ({ tabla: 'lista_mercado' as const, fila: { producto_id: i.producto_id!, cantidad: 1, comprado: false } })))
    setAviso(nuevos.length ? `${nuevos.length} ingredientes agregados a la lista de mercado.` : 'Ya estaban en la lista.')
  }

  return (
    <>
      <Barra titulo={r.nombre} atras>
        <button className="icono-btn" aria-label="Favorita" onClick={() => void guardar('recetas', { id: r.id, favorita: !r.favorita })}>{r.favorita ? '♥' : '♡'}</button>
        <Link className="icono-btn" to={`/recetas/${r.id}/editar`} aria-label="Editar">✎</Link>
      </Barra>
      <div className="contenido">
        <div className="receta-portada">{portada ? <img src={portada} alt={r.nombre} /> : '🍲'}</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
          {r.tipo && <span className="chip">{r.tipo}</span>}
          {r.tiempo_min && <span className="chip">⏱ {r.tiempo_min} min</span>}
          {porciones && <span className="chip">🍽 {porciones} porciones</span>}
          {r.dificultad && <span className="chip">{DIFICULTAD[r.dificultad]}</span>}
          {a.estrellas && <span className="chip">★ {a.estrellas}</span>}
          {a.veces > 0 && <span className="chip">Hecha {a.veces} {a.veces === 1 ? 'vez' : 'veces'} · {haceDias(a.ultima!)}</span>}
        </div>

        {a.costo > 0 && (
          <div className="cifras">
            <div className="cifra"><div className="et">Costo{a.costoCompleto ? '' : ' (parcial)'}</div><div className="val">{pesos(a.costo)}</div></div>
            <div className="cifra"><div className="et">Por porción</div><div className="val">{porciones ? pesos(Math.round(a.costo / porciones)) : '—'}</div></div>
          </div>
        )}

        <div className="seccion"><span>Ingredientes</span>{a.total > 0 && <span>{a.hay} de {a.total} en casa</span>}</div>
        <div className="lista">
          {a.ings.map((i) => {
            const hay = i.producto_id ? probablementeHay(ix, i.producto_id) : null
            const precio = i.producto_id ? ix.ultimoPrecio.get(i.producto_id)?.precio : undefined
            return (
              <div key={i.id} className="fila">
                <span style={{ width: 22, textAlign: 'center' }} title={hay === null ? '' : hay ? 'Comprado hace poco' : 'Hace rato no se compra'}>{hay === null ? '•' : hay ? '✅' : '🛒'}</span>
                <div className="cuerpo">
                  <div className="titulo">{nombreIngrediente(i)}{i.cantidad ? <span className="suave" style={{ fontWeight: 400 }}> · {i.cantidad}</span> : null}</div>
                  {i.nota && <div className="sub">{i.nota}</div>}
                </div>
                {precio != null && i.cantidad_compra ? <div className="monto suave" style={{ fontWeight: 400 }}>{pesos(precio * i.cantidad_compra)}</div> : null}
              </div>
            )
          })}
          {!a.ings.length && <div className="vacio">Sin ingredientes. Edita la receta para agregarlos.</div>}
        </div>
        {a.faltan.length > 0 && <button className="btn sec bloque" style={{ marginBottom: 10 }} onClick={faltantesALista}>🛒 Agregar {a.faltan.length} faltantes a la lista</button>}
        {aviso && <div className="aviso ok">{aviso}</div>}

        {pasos.length > 0 && (
          <>
            <div className="seccion"><span>Preparación</span></div>
            <div className="lista">
              {pasos.map((p, k) => (
                <div key={p.id} className="fila" style={{ alignItems: 'flex-start' }}>
                  <b style={{ color: 'var(--verde)', minWidth: 20 }}>{k + 1}</b>
                  <div className="cuerpo" style={{ whiteSpace: 'pre-wrap' }}>{p.texto}{p.temporizador_seg ? <span className="chip" style={{ marginLeft: 6 }}>⏱ {Math.round(p.temporizador_seg / 60)} min</span> : null}</div>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="dos" style={{ margin: '6px 0 10px' }}>
          <button className="btn" disabled={!pasos.length} onClick={() => setCocinar(true)}>▶ Cocinar</button>
          <button className="btn sec" onClick={() => setRegistrar(true)}>✓ La preparamos</button>
        </div>

        {a.preps.length > 0 && (
          <>
            <div className="seccion"><span>Historial</span></div>
            <div className="lista">
              {a.preps.map((p) => (
                <div key={p.id} className="fila">
                  {p.foto ? <Foto ruta={p.foto} tam={40} /> : <span style={{ fontSize: 22 }}>🍽</span>}
                  <div className="cuerpo"><div className="titulo">{fechaCorta(p.fecha)}{p.calificacion ? ` · ${'★'.repeat(p.calificacion)}` : ''}</div>{p.nota && <div className="sub">{p.nota}</div>}</div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      {cocinar && <ModoCocina pasos={pasos} titulo={r.nombre} onCerrar={() => setCocinar(false)} onTerminar={() => { setCocinar(false); setRegistrar(true) }} />}
      {registrar && <RegistrarPreparacion recetaId={r.id} onCerrar={() => setRegistrar(false)} />}
    </>
  )
}

function RegistrarPreparacion({ recetaId, onCerrar }: { recetaId: string; onCerrar: () => void }) {
  const [estrellas, setEstrellas] = useState(0)
  const [nota, setNota] = useState('')
  const [foto, setFoto] = useState<string | null>(null)
  const hoy = new Date()
  const fecha = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`
  return (
    <Hoja titulo="¿Cómo quedó?" onCerrar={onCerrar}>
      <div className="estrellas" style={{ textAlign: 'center', marginBottom: 10 }}>
        {[1, 2, 3, 4, 5].map((n) => <button key={n} aria-label={`${n} estrellas`} onClick={() => setEstrellas(n)}>{n <= estrellas ? '★' : '☆'}</button>)}
      </div>
      <label className="campo"><span>Nota</span><input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej.: menos sal la próxima" /></label>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12 }}>
        {foto && <Foto ruta={foto} tam={56} />}
        <BotonFoto carpeta="recetas" texto="📷 Foto del plato" alListo={setFoto} />
      </div>
      <button className="btn bloque" onClick={async () => {
        await guardar('preparaciones', { receta_id: recetaId, fecha, calificacion: estrellas || null, nota: nota.trim() || null, foto })
        onCerrar()
      }}>Guardar</button>
    </Hoja>
  )
}

function pitar() {
  try {
    const ctx = new AudioContext()
    for (let k = 0; k < 3; k++) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = 880
      o.connect(g).connect(ctx.destination)
      g.gain.setValueAtTime(0.3, ctx.currentTime + k * 0.4)
      o.start(ctx.currentTime + k * 0.4)
      o.stop(ctx.currentTime + k * 0.4 + 0.25)
    }
  } catch { /* sin audio */ }
  navigator.vibrate?.([300, 150, 300, 150, 300])
}

function ModoCocina({ pasos, titulo, onCerrar, onTerminar }: { pasos: RecetaPaso[]; titulo: string; onCerrar: () => void; onTerminar: () => void }) {
  const [i, setI] = useState(0)
  const [restante, setRestante] = useState<number | null>(null)
  const [corriendo, setCorriendo] = useState(false)
  const fin = useRef<number>(0)
  const p = pasos[i]

  // Pantalla siempre encendida mientras se cocina
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    void navigator.wakeLock?.request('screen').then((l) => { lock = l }).catch(() => {})
    return () => { void lock?.release() }
  }, [])

  useEffect(() => { setRestante(p?.temporizador_seg ?? null); setCorriendo(false) }, [i, p?.temporizador_seg])

  useEffect(() => {
    if (!corriendo) return
    const t = window.setInterval(() => {
      const s = Math.max(0, Math.round((fin.current - Date.now()) / 1000))
      setRestante(s)
      if (s === 0) { setCorriendo(false); pitar() }
    }, 250)
    return () => clearInterval(t)
  }, [corriendo])

  const iniciar = () => { fin.current = Date.now() + (restante ?? 0) * 1000; setCorriendo(true) }
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

  return (
    <div className="cocina">
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <div style={{ flex: 1, opacity: 0.75 }}>{titulo} · Paso {i + 1} de {pasos.length}</div>
        <button className="icono-btn" style={{ color: '#fff' }} aria-label="Cerrar" onClick={onCerrar}>✕</button>
      </div>
      <div className="paso">
        <div>{p.texto}</div>
        {restante !== null && (
          <>
            <div className="reloj" style={{ color: restante === 0 ? '#ffb4a8' : '#fff' }}>{mmss(restante)}</div>
            <div className="dos">
              {corriendo
                ? <button className="btn sec" onClick={() => setCorriendo(false)}>⏸ Pausar</button>
                : <button className="btn" onClick={iniciar} disabled={restante === 0}>▶ Iniciar</button>}
              <button className="btn sec" onClick={() => { setCorriendo(false); setRestante(p.temporizador_seg ?? 0) }}>↺ Reiniciar</button>
            </div>
          </>
        )}
      </div>
      <div className="dos">
        <button className="btn sec" disabled={i === 0} onClick={() => setI(i - 1)}>‹ Anterior</button>
        {i < pasos.length - 1
          ? <button className="btn" onClick={() => setI(i + 1)}>Siguiente ›</button>
          : <button className="btn" onClick={onTerminar}>¡Listo! 🎉</button>}
      </div>
      <div className="ayuda" style={{ color: '#9fb8b0', textAlign: 'center', marginTop: 8 }}>{numero(i + 1)}/{pasos.length} · la pantalla no se apagará</div>
    </div>
  )
}
