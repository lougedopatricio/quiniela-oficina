import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Send, Trash2 } from 'lucide-react'
import { getChat, enviarAlChat, borrarDelChat, escucharChat } from '../lib/api.js'
import { MODO_DEMO } from '../lib/supabase.js'
import { useSesion } from '../lib/sesion.js'
import { jugadorDemo } from '../lib/demo.js'
import { marcarGradaVista } from '../lib/grada.js'
import { Avatar, Cargando, AvisoError, Portada, Vacio } from '../components/ui.jsx'

// ---------------------------------------------------------------------------
// La grada: el chat de la quiniela (0031).
//
// Uno solo para toda la oficina, separado por jornadas: cada mensaje queda
// apuntado a la jornada en curso cuando se escribió, y se puede ver solo lo
// de una. Llega al momento (Supabase Realtime) sin recargar.
// ---------------------------------------------------------------------------

const EMOJIS = ['⚽', '🔥', '😂', '👏', '😭', '🏆', '🤞', '💸']
const LIMITE = 100

const hora = (iso) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
const dia = (iso) => {
  const d = new Date(iso)
  const hoy = new Date()
  const ayer = new Date(Date.now() - 864e5)
  if (d.toDateString() === hoy.toDateString()) return 'Hoy'
  if (d.toDateString() === ayer.toDateString()) return 'Ayer'
  return d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
}

export default function Grada() {
  const sesion = useSesion()
  const yo = MODO_DEMO ? jugadorDemo : sesion.jugador
  const puedeBorrarTodo = MODO_DEMO || sesion.esAdmin

  const [mensajes, setMensajes] = useState(null)
  const [error, setError] = useState(null)
  const [hayMas, setHayMas] = useState(false)
  const [texto, setTexto] = useState('')
  const [aviso, setAviso] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const [jornada, setJornada] = useState('todas')
  const lista = useRef(null)
  const pegadoAbajo = useRef(true)

  async function cargar() {
    try {
      const m = await getChat({ limite: LIMITE })
      // Si ya se habían cargado anteriores, se conservan.
      setMensajes(prev => {
        if (!prev || prev.length <= m.length) return m
        const desde = m[0]?.created_at
        return [...prev.filter(x => desde && x.created_at < desde), ...m]
      })
      setHayMas(h => h || m.length === LIMITE)
      setError(null)
      marcarGradaVista()
    } catch (e) { setError(e) }
  }

  useEffect(() => {
    if (!yo) return
    cargar()
    return escucharChat(() => cargar())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yo?.id])

  // Al llegar mensajes, abajo del todo, salvo que se esté leyendo lo de arriba.
  useLayoutEffect(() => {
    const el = lista.current
    if (el && pegadoAbajo.current) el.scrollTop = el.scrollHeight
  }, [mensajes, jornada])

  if (sesion.cargando) return <Cargando filas={6} />
  if (!yo) {
    return (
      <>
        <Portada antetitulo="La grada" titular="Aquí se comenta la jornada" />
        <Vacio>
          {sesion.user
            ? 'Tu cuenta todavía no está unida a tu ficha de participante. En cuanto el administrador la una, podrás leer y escribir aquí.'
            : <><Link to="/entrar" style={{ color: 'var(--rojo)' }}>Entra</Link> para leer y escribir en la grada.</>}
        </Vacio>
      </>
    )
  }
  if (error) return <AvisoError error={error} />
  if (!mensajes) return <Cargando filas={6} />

  const jornadas = [...new Set(mensajes.map(m => m.jornada).filter(n => n != null))].sort((a, b) => b - a)
  const visibles = jornada === 'todas' ? mensajes : mensajes.filter(m => String(m.jornada) === jornada)

  async function enviar(e) {
    e?.preventDefault()
    if (!texto.trim() || enviando) return
    setEnviando(true)
    try {
      await enviarAlChat(yo.id, texto)
      setTexto('')
      setAviso(null)
      pegadoAbajo.current = true
      await cargar()
    } catch (err) { setAviso(err.message) }
    setEnviando(false)
  }

  async function borrar(m) {
    if (!window.confirm('¿Borrar este mensaje?')) return
    try {
      await borrarDelChat(m.id)
      setMensajes(prev => prev.filter(x => x.id !== m.id))
    } catch (err) { setAviso(err.message) }
  }

  async function anteriores() {
    const el = lista.current
    const alto = el?.scrollHeight ?? 0
    try {
      const m = await getChat({ antesDe: mensajes[0]?.created_at, limite: LIMITE })
      setHayMas(m.length === LIMITE)
      pegadoAbajo.current = false
      setMensajes(prev => [...m, ...prev])
      // Que no salte: se mantiene a la vista lo que se estaba leyendo.
      requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - alto })
    } catch (err) { setAviso(err.message) }
  }

  // Separadores: cuando cambia la jornada y, dentro de ella, cuando cambia el día.
  const filas = []
  let jAnt, dAnt, autorAnt, horaAnt
  for (const m of visibles) {
    const j = m.jornada ?? null
    const d = dia(m.created_at)
    if (j !== jAnt) {
      filas.push({ tipo: 'jornada', clave: `j${j}-${m.id}`, txt: j != null ? `Jornada ${j}` : 'Antes de la temporada' })
      jAnt = j; dAnt = null; autorAnt = null
    }
    if (d !== dAnt) {
      filas.push({ tipo: 'dia', clave: `d${m.id}`, txt: d })
      dAnt = d; autorAnt = null
    }
    // Mensajes seguidos de la misma persona en pocos minutos van juntos.
    const seguido = autorAnt === m.player_id && new Date(m.created_at) - horaAnt < 5 * 60000
    filas.push({ tipo: 'msg', clave: m.id, m, seguido })
    autorAnt = m.player_id; horaAnt = new Date(m.created_at)
  }

  return (
    <>
      <Portada
        antetitulo="La grada"
        titular="Aquí se comenta la jornada"
        entradilla="El chat de la quiniela: para picarse, celebrar y lamentarse. Cada mensaje queda en la jornada en la que se escribe."
      />

      <div className="grada">
        <div className="grada-barra">
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span className="rotulo">Ver</span>
            <select value={jornada} onChange={e => { pegadoAbajo.current = true; setJornada(e.target.value) }}>
              <option value="todas">Toda la grada</option>
              {jornadas.map(n => <option key={n} value={String(n)}>Jornada {n}</option>)}
            </select>
          </label>
          <span style={{ fontSize: 12, color: 'var(--tinta-3)' }}>{visibles.length} mensaje{visibles.length === 1 ? '' : 's'}</span>
        </div>

        <div className="grada-lista" ref={lista}
             onScroll={e => { const el = e.currentTarget; pegadoAbajo.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60 }}>
          {hayMas && jornada === 'todas' && (
            <button type="button" className="grada-anteriores" onClick={anteriores}>Ver mensajes anteriores</button>
          )}
          {visibles.length === 0 && (
            <div className="grada-vacia">Todavía no ha dicho nadie nada. ¡Rompe el hielo! ⚽</div>
          )}
          {filas.map(f => f.tipo === 'jornada'
            ? <div key={f.clave} className="grada-jornada"><span>{f.txt}</span></div>
            : f.tipo === 'dia'
              ? <div key={f.clave} className="grada-dia">{f.txt}</div>
              : <Burbuja key={f.clave} m={f.m} seguido={f.seguido} mio={f.m.player_id === yo.id}
                         puedeBorrar={f.m.player_id === yo.id || puedeBorrarTodo} alBorrar={() => borrar(f.m)} />)}
        </div>

        <form className="grada-escribir" onSubmit={enviar}>
          <div className="grada-emojis">
            {EMOJIS.map(em => (
              <button key={em} type="button" onClick={() => setTexto(t => t + em)} aria-label={`Añadir ${em}`}>{em}</button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
            <textarea value={texto} onChange={e => setTexto(e.target.value.slice(0, 500))}
                      onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar() } }}
                      rows={2} placeholder="Escribe algo… (Intro envía, Mayús+Intro cambia de línea)"
                      aria-label="Mensaje" style={{ flex: 1, resize: 'none' }} />
            <button className="principal" type="submit" disabled={!texto.trim() || enviando} aria-label="Enviar"
                    style={{ padding: '9px 14px' }}>
              <Send size={16} style={{ verticalAlign: -3 }} />
            </button>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--tinta-3)' }}>
            <span>{aviso ?? (MODO_DEMO ? 'Edición de muestra: lo que escribas se queda en esta pestaña.' : '')}</span>
            <span>{texto.length}/500</span>
          </div>
        </form>
      </div>
    </>
  )
}

function Burbuja({ m, seguido, mio, puedeBorrar, alBorrar }) {
  return (
    <div className={`grada-msg${mio ? ' mio' : ''}${seguido ? ' seguido' : ''}`}>
      {!mio && (
        <div className="grada-avatar">{!seguido && <Avatar nombre={m.nombre} foto={m.avatar_url} tamano={30} />}</div>
      )}
      <div className="grada-burbuja">
        {!seguido && !mio && <div className="grada-autor">{m.nombre}</div>}
        <div className="grada-texto">{m.texto}</div>
        <div className="grada-pie">
          <span>{hora(m.created_at)}</span>
          {puedeBorrar && (
            <button type="button" onClick={alBorrar} title="Borrar" aria-label="Borrar mensaje" className="grada-borrar">
              <Trash2 size={12} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
