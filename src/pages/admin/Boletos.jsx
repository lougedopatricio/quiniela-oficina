import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Trash2, Check, ChevronRight } from 'lucide-react'
import {
  getTemporada, getJornadas, getJugadores, getBoletosDeJornada, getPartidosDeJornada,
  guardarBoleto, borrarBoleto, recalcularJornada, getMarcas,
} from '../../lib/api.js'
import {
  SIGNOS, GOLES, plenoConGoles, columnaPara, loQueFalta, escribirColumna, leerColumna,
  siguienteSinColumna,
} from '../../lib/columna.js'
import Casilla from '../../components/Casilla.jsx'
import { useAsync, Cargando, AvisoError, Portada, Seccion, Vacio, Persona, Equipo } from '../../components/ui.jsx'
import { nombreVisible } from '../../lib/formato.js'

/**
 * Rellenar la columna de cualquiera desde administración: la que entregó en
 * papel, la que dictó por teléfono, la que hay que corregir. Se elige a la
 * persona, se marca como en «Jugar» —o se escribe de corrido, «1X2 11X…»— y
 * «Guardar y siguiente» salta al próximo que todavía no tiene columna.
 *
 * El importador de Excel sigue en «Importar», para cargar una jornada entera
 * de golpe.
 */
export default function Boletos() {
  const [roundId, setRoundId] = useState('')
  const [recarga, setRecarga] = useState(0)
  const [playerId, setPlayerId] = useState('')
  const [columna, setColumna] = useState(null)     // { id?, picks, pleno_local, pleno_visitante }
  const [texto, setTexto] = useState('')
  const [problema, setProblema] = useState(null)
  const [soloFaltan, setSoloFaltan] = useState(false)
  const [aviso, setAviso] = useState(null)
  const [trabajando, setTrabajando] = useState(false)
  const cajaTexto = useRef(null)

  const base = useAsync(async () => {
    const season = await getTemporada()
    if (!season) return null
    const [jornadas, jugadores, marcas] = await Promise.all([getJornadas(season.id), getJugadores(), getMarcas()])
    return { jornadas, jugadores, marcas }
  }, [])

  const lista = useAsync(
    () => (roundId ? getBoletosDeJornada(roundId) : Promise.resolve([])),
    [roundId, recarga]
  )
  const calendario = useAsync(
    () => (roundId ? getPartidosDeJornada(roundId) : Promise.resolve([])),
    [roundId]
  )

  // De entrada, la jornada abierta; si no hay, la última.
  useEffect(() => {
    const js = base.datos?.jornadas
    if (!roundId && js?.length) setRoundId((js.find(j => j.estado === 'abierta') ?? js[0]).round_id)
  }, [base.datos, roundId])

  const boletos = lista.datos ?? []
  const partidos = calendario.datos ?? []
  const cargandoAlgo = lista.cargando || calendario.cargando
  // Mientras se recarga la lista tras guardar se sigue enseñando lo que había:
  // si no, la pantalla entera parpadea y se pierde el foco de la caja de texto.
  const listo = !!roundId && !!lista.datos && !!calendario.datos

  // Al cambiar de persona o de jornada se carga su columna, o una en blanco.
  // Solo entonces: una recarga de la lista que no cambia su boleto no debe
  // pisar lo que ya se está escribiendo para la siguiente persona.
  const claveCargada = useRef('')
  useEffect(() => {
    if (!roundId || !playerId) { setColumna(null); claveCargada.current = ''; return }
    if (cargandoAlgo || !lista.datos || !calendario.datos) return
    const b = lista.datos.find(x => x.player_id === playerId)
    const clave = `${roundId}|${playerId}|${b?.id ?? ''}`
    if (clave === claveCargada.current) return
    claveCargada.current = clave
    const c = {
      id: b?.id, picks: columnaPara(calendario.datos, b?.picks),
      pleno_local: b?.pleno_local ?? '', pleno_visitante: b?.pleno_visitante ?? '',
    }
    setColumna(c)
    setTexto(escribirColumna(c, calendario.datos))
    setProblema(null)
  }, [roundId, playerId, cargandoAlgo, lista.datos, calendario.datos])

  if (base.cargando) return <Cargando filas={4} />
  if (base.error) return <AvisoError error={base.error} />
  if (!base.datos) return <Vacio>No hay temporada abierta.</Vacio>

  const { jornadas, jugadores, marcas } = base.datos
  const jornada = jornadas.find(j => j.round_id === roundId)
  const pleno = plenoConGoles(partidos)
  const boletoDe = Object.fromEntries(boletos.map(b => [b.player_id, b]))
  const yaJuegan = new Set(boletos.map(b => b.player_id))
  // Alguien que ya no está activo pero tiene columna en esta jornada también
  // tiene que poder abrirse, así que se añade a la lista.
  const porId = Object.fromEntries(jugadores.map(j => [j.id, j]))
  const gente = [
    ...jugadores,
    ...boletos.filter(b => !porId[b.player_id])
      .map(b => ({ id: b.player_id, nombre: b.players?.nombre ?? '—', apodo: b.players?.apodo, inactivo: true })),
  ]
  const faltan = gente.filter(j => !yaJuegan.has(j.id)).length
  const persona = gente.find(j => j.id === playerId)
  const falta = columna ? loQueFalta(columna, partidos) : null
  const siguiente = siguienteSinColumna(gente, yaJuegan, playerId)

  const refrescar = () => setRecarga(n => n + 1)

  function elegir(id) {
    setPlayerId(id)
    setAviso(null)
  }

  function cambiar(c) {
    setColumna(c)
    setTexto(escribirColumna(c, partidos))
    setProblema(null)
  }

  function marcar(orden, s) {
    const picks = [...columna.picks]
    picks[orden - 1] = picks[orden - 1] === s ? '-' : s
    cambiar({ ...columna, picks })
  }

  function escribir(t) {
    setTexto(t)
    const r = leerColumna(t, columna, partidos)
    setColumna(r.columna)
    setProblema(r.problema)
  }

  // El caso benigno —"jornada sin liquidar, faltan signos"— no lanza:
  // recalcularJornada() lo devuelve como dato normal. Si lanza es un fallo
  // real, y hay que decir que la columna sí quedó guardada.
  async function recalcularSinBloquear(txtOk) {
    try {
      await recalcularJornada(roundId)
      setAviso({ tipo: 'ok', txt: txtOk })
    } catch (e) {
      setAviso({ tipo: 'error', txt: `${txtOk}, pero no se ha podido recalcular la jornada: ${e.message}` })
    }
  }

  async function guardar(yPasar) {
    if (falta.huecos.length) {
      return setAviso({ tipo: 'error', txt: `Faltan signos en ${falta.huecos.length === 1 ? 'el partido' : 'los partidos'} ${falta.huecos.join(', ')}.` })
    }
    if (falta.faltaPleno) {
      return setAviso({ tipo: 'error', txt: 'Falta el resultado del Pleno al 15: los goles de los dos equipos.' })
    }
    setTrabajando(true)
    try {
      await guardarBoleto({ ...columna, round_id: roundId, player_id: playerId })
      const quien = nombreVisible(persona)
      const otro = yPasar ? siguienteSinColumna(gente, new Set([...yaJuegan, playerId]), playerId) : null
      refrescar()
      if (yPasar) {
        setPlayerId(otro?.id ?? '')
        cajaTexto.current?.focus()
      }
      await recalcularSinBloquear(
        `Columna de ${quien} guardada` + (yPasar ? (otro ? `. Ahora: ${nombreVisible(otro)}` : '. Ya tienen columna todos') : '')
      )
    } catch (e) {
      setAviso({ tipo: 'error', txt: e.message })
    } finally {
      setTrabajando(false)
    }
  }

  async function borrar() {
    if (!confirm(`¿Borrar la columna de ${nombreVisible(persona)} en esta jornada?`)) return
    setTrabajando(true)
    try {
      await borrarBoleto(columna.id)
      refrescar()
      await recalcularSinBloquear(`Columna de ${nombreVisible(persona)} borrada`)
    } catch (e) {
      setAviso({ tipo: 'error', txt: e.message })
    } finally {
      setTrabajando(false)
    }
  }

  const visibles = soloFaltan ? gente.filter(j => !yaJuegan.has(j.id) || j.id === playerId) : gente
  const marca = marcas[playerId] ?? null

  return (
    <>
      <Portada
        antetitulo="Redacción"
        titular="Rellenar columnas"
        entradilla={<>
          Para meter a mano la columna de cualquiera: la que te dieron en papel, la que te dictaron,
          la que hay que corregir. Elige a la persona, marca o escríbela de corrido y pasa a la
          siguiente. Para cargar la jornada entera de golpe sigue estando
          el <Link to="/admin/importar">Excel</Link>.
        </>}
      />

      {aviso && <div className="aviso" style={{ marginTop: 20 }}>{aviso.txt}</div>}

      <Seccion titulo="Jornada"
               nota={jornada && jornada.estado !== 'abierta' ? `Está ${jornada.estado.replace('_', ' ')}: al guardar se vuelve a puntuar` : undefined}>
        <div style={{ padding: '14px 0' }}>
          <select value={roundId} onChange={e => { setRoundId(e.target.value); setAviso(null) }}>
            {!roundId && <option value="">Elige una…</option>}
            {jornadas.map(j => (
              <option key={j.round_id} value={j.round_id}>
                Jornada {j.numero} · {j.estado.replace('_', ' ')} · {j.boletos} {j.boletos === 1 ? 'columna' : 'columnas'}
              </option>
            ))}
          </select>
        </div>
      </Seccion>

      {roundId && (lista.error || calendario.error) && <AvisoError error={lista.error ?? calendario.error} />}

      {listo && (
        <Seccion titulo="¿De quién?"
                 nota={faltan === 0 ? 'Todos tienen columna' : `Faltan ${faltan} de ${gente.length}`}
                 accion={
                   <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
                     <input type="checkbox" checked={soloFaltan} onChange={e => setSoloFaltan(e.target.checked)} />
                     Solo los que faltan
                   </label>
                 }>
          <div className="relleno-gente">
            {visibles.map(j => {
              const tiene = yaJuegan.has(j.id)
              return (
                <button key={j.id} type="button"
                        className={`relleno-persona${j.id === playerId ? ' elegida' : ''}${tiene ? ' tiene' : ''}`}
                        onClick={() => elegir(j.id)} aria-pressed={j.id === playerId}>
                  {tiene ? <Check size={13} aria-label="tiene columna" /> : <span className="relleno-hueco" aria-label="sin columna" />}
                  <span>{nombreVisible(j)}</span>
                  {boletoDe[j.id]?.origen && boletoDe[j.id].origen !== 'admin' && (
                    <span className="relleno-origen">{boletoDe[j.id].origen}</span>
                  )}
                </button>
              )
            })}
            {visibles.length === 0 && <Vacio>Todos tienen ya su columna.</Vacio>}
          </div>
        </Seccion>
      )}

      {listo && !playerId && faltan > 0 && (
        <div style={{ marginTop: 18 }}>
          <button className="principal" onClick={() => elegir(siguienteSinColumna(gente, yaJuegan, null).id)}>
            Empezar por el primero que falta <ChevronRight size={14} style={{ verticalAlign: -2 }} />
          </button>
        </div>
      )}

      {listo && columna && persona && (
        <div id="editor-columna">
        <Seccion titulo={`La columna de ${nombreVisible(persona)}`}
                 nota={falta.completa ? (columna.id ? 'Completa · ya guardada antes' : 'Completa') : `Faltan ${falta.huecos.length + (falta.faltaPleno ? 1 : 0)}`}
                 accion={
                   <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
                     {columna.id && (
                       <button onClick={borrar} disabled={trabajando} title="Borrar esta columna">
                         <Trash2 size={14} style={{ verticalAlign: -2 }} />
                       </button>
                     )}
                     <button onClick={() => guardar(false)} disabled={trabajando || cargandoAlgo || !falta.completa}>Guardar</button>
                     <button className="principal" onClick={() => guardar(true)}
                             disabled={trabajando || cargandoAlgo || !falta.completa}
                             title={siguiente ? `Después: ${nombreVisible(siguiente)}` : undefined}>
                       Guardar y siguiente
                     </button>
                   </span>
                 }>
          <div style={{ padding: '14px 0 4px', display: 'grid', gap: 6 }}>
            <label className="rotulo" htmlFor="columna-de-corrido">Escríbela de corrido</label>
            <input id="columna-de-corrido" ref={cajaTexto} value={texto} readOnly={cargandoAlgo} autoComplete="off" spellCheck={false}
                   onChange={e => escribir(e.target.value)}
                   onKeyDown={e => { if (e.key === 'Enter' && falta.completa && !trabajando && !cargandoAlgo) guardar(true) }}
                   placeholder={pleno ? '1X2 11X 2X1 12X 21  2-1' : '1X2 11X 2X1 12X 21'}
                   style={{ fontFamily: 'var(--mono)', fontSize: 16, letterSpacing: '.08em', maxWidth: 460, width: '100%' }} />
            <span style={{ fontSize: 12.5, color: problema ? 'var(--rojo)' : 'var(--tinta-3)' }}>
              {problema ?? <>
                Un signo por partido, en orden; los espacios dan igual y «-» deja uno en blanco.
                {pleno && ' Al final, los goles del pleno: «2-1», «0-M».'} Con Intro se guarda y pasa al siguiente.
              </>}
            </span>
          </div>

          <div className="tabla-scroll">
            <table>
              <thead>
                <tr>
                  <th style={{ width: 28 }}>Nº</th>
                  <th>Encuentro</th>
                  <th style={{ width: 130 }}>Signo</th>
                </tr>
              </thead>
              <tbody>
                {columna.picks.map((p, i) => {
                  const orden = i + 1
                  const m = partidos.find(x => x.orden === orden)
                  const noPuntua = m ? m.modo_puntuacion === 'no_puntua' : orden > 14
                  const esPleno = m && m === pleno
                  return (
                    <tr key={orden} style={noPuntua ? { opacity: .45 } : undefined}>
                      <td className="posicion">{String(orden).padStart(2, '0')}</td>
                      <td>
                        {m ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                            <Equipo nombre={m.local} laeId={m.lae_id_local} />
                            <span style={{ color: 'var(--tinta-3)' }}>–</span>
                            <Equipo nombre={m.visitante} laeId={m.lae_id_visitante} alinear="derecha" />
                            {m.modo_puntuacion === 'pleno' && <span className="etiqueta oro">Pleno</span>}
                            {noPuntua && <span className="etiqueta">No puntúa</span>}
                          </span>
                        ) : <span style={{ color: 'var(--tinta-3)' }}>Partido {orden}</span>}
                      </td>
                      <td>
                        {noPuntua ? <span style={{ color: 'var(--tinta-3)', fontSize: 12.5 }}>—</span>
                          : esPleno ? <span style={{ color: 'var(--tinta-3)', fontSize: 12.5 }}>Abajo</span>
                          : (
                            <div style={{ display: 'flex', gap: 4 }}>
                              {SIGNOS.map(s => (
                                <Casilla key={s} texto={s} marca={marca} marcada={p === s}
                                         clave={`${playerId}${orden}${s}`}
                                         onClick={() => marcar(orden, s)} />
                              ))}
                            </div>
                          )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {pleno && (
            <div style={{ display: 'grid', gap: 8, padding: '16px 0 6px' }}>
              <span className="rotulo" style={{ color: 'var(--oro)' }}>
                Pleno al 15 · {pleno.local} – {pleno.visitante} · «M» vale por tres goles o más
              </span>
              <div style={{ display: 'flex', gap: 26, flexWrap: 'wrap' }}>
                {[['pleno_local', pleno.local], ['pleno_visitante', pleno.visitante]].map(([campo, equipo]) => (
                  <div key={campo} style={{ display: 'grid', gap: 6 }}>
                    <span style={{ fontSize: 12.5, color: 'var(--tinta-2)' }}>{equipo}</span>
                    <div style={{ display: 'flex', gap: 4 }}>
                      {GOLES.map(g => (
                        <Casilla key={g} texto={g} oro marca={marca}
                                 marcada={columna[campo] === g} clave={`${playerId}${campo}${g}`}
                                 onClick={() => cambiar({ ...columna, [campo]: columna[campo] === g ? '' : g })} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Seccion>
        </div>
      )}

      {listo && (
        <Seccion titulo="Columnas de esta jornada" nota={`${boletos.length} en total`}>
          {boletos.length === 0 ? <Vacio>Todavía no hay columnas en esta jornada.</Vacio>
            : (
              <div className="tabla-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Participante</th>
                      <th>Columna</th>
                      <th>Origen</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...boletos]
                      .sort((a, b) => nombreVisible(a.players).localeCompare(nombreVisible(b.players), 'es'))
                      .map(b => (
                      <tr key={b.id} style={b.player_id === playerId ? { background: 'var(--papel-2)' } : undefined}>
                        <td><Persona nombre={nombreVisible(b.players) ?? b.nombre ?? '—'} /></td>
                        <td>
                          <div className="tira-signos">
                            {b.picks.map((p, i) => <span key={i} className="signo">{p}</span>)}
                            {b.pleno_local && (
                              <span className="signo" style={{ width: 'auto', padding: '0 5px' }} title="Pleno al 15">
                                {b.pleno_local}-{b.pleno_visitante}
                              </span>
                            )}
                          </div>
                        </td>
                        <td><span className="etiqueta">{b.origen}</span></td>
                        <td className="num">
                          <button style={{ padding: '5px 9px' }}
                                  onClick={() => {
                                    elegir(b.player_id)
                                    setTimeout(() => document.getElementById('editor-columna')?.scrollIntoView({ behavior: 'smooth' }), 50)
                                  }}>
                            Editar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </Seccion>
      )}
    </>
  )
}
