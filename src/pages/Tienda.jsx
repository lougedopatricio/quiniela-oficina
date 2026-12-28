import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getMiTienda, comprarArticulo, guardarMuneco, getMuneco } from '../lib/api.js'
import {
  HUECOS, ARTICULOS, ARTICULO, PIELES, PEINADOS, COLORES_PELO, CAMISETAS, BARBAS,
  normalizarMuneco, paraGuardar, estadoEnTienda,
} from '../lib/tienda.js'
import Muneco, { ArticuloSuelto } from '../components/Muneco.jsx'
import { useAsync, Cargando, AvisoError, Portada, Seccion, Vacio } from '../components/ui.jsx'
import { useSesion } from '../lib/sesion.js'
import { jugadorDemo } from '../lib/demo.js'
import { MODO_DEMO } from '../lib/supabase.js'
import { fechaCorta } from '../lib/formato.js'

// ===========================================================================
// La tienda y el probador.
//
// A la izquierda, tu muñeco tal como lo vas dejando. A la derecha, los
// estantes: tocar un artículo te lo prueba (aunque no lo tengas), y desde ahí
// se compra o se pone. «Guardar el muñeco» guarda lo que llevas puesto;
// lo que te estás probando sin haberlo comprado no se guarda.
// ===========================================================================

const PESTANAS = [{ id: 'basico', txt: 'Lo básico' }, ...HUECOS]
const puntosTxt = (n) => `${n} punto${n === 1 ? '' : 's'}`

export default function Tienda() {
  const sesion = useSesion()
  const playerId = MODO_DEMO ? jugadorDemo.id : sesion.jugador?.id ?? null

  const [recarga, setRecarga] = useState(0)
  const datos = useAsync(async () => {
    if (!playerId) return null
    const [tienda, muneco] = await Promise.all([getMiTienda(playerId), getMuneco(playerId)])
    return { ...tienda, muneco }
  }, [playerId, recarga])

  const [pestana, setPestana] = useState('basico')
  const [puesto, setPuesto] = useState(null)        // lo que lleva (y se guarda)
  const [probando, setProbando] = useState(null)    // un artículo que se está probando
  const [aviso, setAviso] = useState(null)
  const [trabajando, setTrabajando] = useState(false)

  // Al cargar, el muñeco tal como está guardado.
  useEffect(() => {
    if (datos.datos && puesto === null) setPuesto(normalizarMuneco(datos.datos.muneco))
  }, [datos.datos, puesto])

  if (!MODO_DEMO && sesion.cargando) return <Cargando filas={6} />
  if (!playerId) {
    return (
      <>
        <Portada antetitulo="La tienda" titular="Viste a tu muñeco"
                 entradilla="Coronas, gorros, jerséis, playeros… Para probarte cosas y comprarlas hay que entrar con tu cuenta." />
        <Vacio>{sesion.user ? 'Tu cuenta todavía no está unida a tu ficha de participante.' : <><Link to="/entrar">Entra</Link> para abrir la tienda.</>}</Vacio>
      </>
    )
  }
  if (datos.cargando && !datos.datos) return <Cargando filas={6} />
  if (datos.error) return <AvisoError error={datos.error} />
  if (!puesto) return <Cargando filas={6} />

  const { disponible, puntos, tengo, movimientos } = datos.datos
  const guardado = normalizarMuneco(datos.datos.muneco)
  const visto = probando ? { ...puesto, [probando.hueco]: probando.id } : puesto
  const cambios = JSON.stringify(paraGuardar(puesto, tengo)) !== JSON.stringify(paraGuardar(guardado, tengo))

  function elegirBasico(clave, valor) {
    setProbando(null)
    setPuesto(p => ({ ...p, [clave]: valor }))
    setAviso(null)
  }

  function tocar(art) {
    setAviso(null)
    if (tengo.has(art.id)) {
      // Lo tuyo se pone o se quita directamente.
      setProbando(null)
      setPuesto(p => ({ ...p, [art.hueco]: p[art.hueco] === art.id ? undefined : art.id }))
    } else {
      setProbando(probando?.id === art.id ? null : art)
    }
  }

  async function comprar(art) {
    setTrabajando(true)
    setAviso(null)
    try {
      const quedan = await comprarArticulo(art.id, art)
      // Lo comprado se queda puesto: es lo que uno quiere al comprar algo.
      const nuevo = { ...puesto, [art.hueco]: art.id }
      setPuesto(nuevo)
      setProbando(null)
      await guardarMuneco(playerId, paraGuardar(nuevo, new Set([...tengo, art.id])))
      setAviso({ tipo: 'ok', txt: `¡Tuyo! «${art.nombre}» ya lo llevas puesto. Te quedan ${puntosTxt(quedan)}.` })
      setRecarga(n => n + 1)
    } catch (e) {
      setAviso({ tipo: 'error', txt: e.message })
    } finally {
      setTrabajando(false)
    }
  }

  async function guardar() {
    setTrabajando(true)
    try {
      await guardarMuneco(playerId, paraGuardar(puesto, tengo))
      setProbando(null)
      setAviso({ tipo: 'ok', txt: 'Muñeco guardado: así sale en la portada.' })
      setRecarga(n => n + 1)
    } catch (e) {
      setAviso({ tipo: 'error', txt: e.message })
    } finally {
      setTrabajando(false)
    }
  }

  const articulos = ARTICULOS.filter(x => x.hueco === pestana)
  const hueco = HUECOS.find(h => h.id === pestana)

  return (
    <>
      <Portada
        antetitulo="La tienda"
        titular="Viste a tu muñeco"
        entradilla="Toca cualquier cosa para probártela. Lo básico es gratis; lo demás se compra con puntos, que se ganan jugando. Lo que te pongas en la cabeza sale también encima de tu foto en el ranking."
      />

      {!disponible && (
        <div className="aviso" style={{ marginTop: 20 }}>
          La tienda todavía no está abierta: falta preparar la base de datos (migración 0034). Puedes
          mirar y probarte cosas, pero no comprar ni guardar.
        </div>
      )}

      <div className="tienda">
        <aside className="probador" aria-label="Tu muñeco">
          <Muneco muneco={visto} alto={240} titulo="Tu muñeco" />
          <div className="probador-puntos" title="Tus puntos">{puntos}<small>{puntos === 1 ? 'punto' : 'puntos'}</small></div>
          <button className="principal" onClick={guardar} disabled={!disponible || !cambios || trabajando} style={{ width: '100%' }}>
            Guardar el muñeco
          </button>
          {probando && (
            <div className="probador-aviso">
              Te estás probando <strong>{probando.nombre}</strong>.
              {!tengo.has(probando.id) && ' Si no lo compras, no se guarda.'}
            </div>
          )}
          {cambios && !probando && <span className="probador-aviso">Tienes cambios sin guardar.</span>}
          {aviso && <div className="aviso" role="status" style={{ fontSize: 13, width: '100%' }}>{aviso.txt}</div>}
        </aside>

        <div style={{ minWidth: 0 }}>
          <div className="pestanas-mini" role="tablist" style={{ flexWrap: 'wrap' }}>
            {PESTANAS.map(p => (
              <button key={p.id} type="button" role="tab" aria-selected={pestana === p.id}
                      className={pestana === p.id ? 'activo' : ''} onClick={() => { setPestana(p.id); setProbando(null) }}>
                {p.txt}
              </button>
            ))}
          </div>

          {pestana === 'basico' ? (
            <div className="basicos">
              <Muestras titulo="Piel" lista={PIELES} valor={puesto.piel} alElegir={v => elegirBasico('piel', v)} />
              <Opciones titulo="Peinado" lista={PEINADOS} valor={puesto.pelo} alElegir={v => elegirBasico('pelo', v)} />
              <Muestras titulo="Color de pelo" lista={COLORES_PELO} valor={puesto.colorPelo} alElegir={v => elegirBasico('colorPelo', v)} />
              <Opciones titulo="Barba" lista={BARBAS} valor={puesto.barba} alElegir={v => elegirBasico('barba', v)} />
              <Muestras titulo="Camiseta de serie" lista={CAMISETAS} valor={puesto.camiseta} alElegir={v => elegirBasico('camiseta', v)}
                        nota={puesto.torso ? `Ahora llevas puesto «${ARTICULO[puesto.torso].nombre}» encima.` : null} />
            </div>
          ) : (
            <>
              {hueco?.nota && <p style={{ fontSize: 12.5, color: 'var(--tinta-3)', margin: '12px 0 0' }}>{hueco.nota}.</p>}
              <div className="estanteria">
                {articulos.map(art => {
                  const estado = estadoEnTienda(art, { tengo, puntos })
                  const lleva = puesto[art.hueco] === art.id
                  return (
                    <div key={art.id} style={{ display: 'grid', gap: 4 }}>
                      <button type="button" onClick={() => tocar(art)}
                              className={`articulo${probando?.id === art.id ? ' probando' : ''}${lleva ? ' puesto-ya' : ''}`}
                              aria-pressed={lleva || probando?.id === art.id}>
                        <ArticuloSuelto id={art.id} hueco={art.hueco} tamano={72} />
                        <span className="articulo-nombre">{art.nombre}</span>
                        {art.nota && <span className="articulo-nota">{art.nota}</span>}
                        <span className={`articulo-precio ${estado}`}>
                          {estado === 'tuyo' ? (lleva ? 'Puesto · tócalo para quitar' : 'Tuyo · tócalo para ponerlo') : puntosTxt(art.precio)}
                        </span>
                      </button>
                      {estado !== 'tuyo' && probando?.id === art.id && (
                        <button className="principal" disabled={!disponible || estado === 'caro' || trabajando}
                                onClick={() => comprar(art)} style={{ fontSize: 12, padding: '6px 8px' }}>
                          {estado === 'caro' ? `Te faltan ${art.precio - puntos}` : `Comprar por ${art.precio}`}
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </div>
      </div>

      <Seccion titulo="Tus puntos" nota="Se ganan jugando; se gastan aquí">
        {movimientos.length === 0 ? (
          <Vacio>Todavía no tienes puntos. Pronto se repartirán por jugar cada jornada.</Vacio>
        ) : (
          <div className="tabla-scroll">
            <table>
              <thead><tr><th style={{ width: 90 }}>Fecha</th><th>Concepto</th><th className="num">Puntos</th></tr></thead>
              <tbody>
                {movimientos.map(m => (
                  <tr key={m.id}>
                    <td style={{ color: 'var(--tinta-3)', fontFamily: 'var(--mono)', fontSize: 12.5 }}>{fechaCorta(m.created_at)}</td>
                    <td>{m.motivo}</td>
                    <td className="num" style={{ color: m.cantidad > 0 ? 'var(--verde)' : 'var(--tinta-2)' }}>
                      {m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Seccion>
    </>
  )
}

function Muestras({ titulo, lista, valor, alElegir, nota }) {
  return (
    <div className="fila">
      <span className="rotulo">{titulo}</span>
      <div className="muestras">
        {lista.map(x => (
          <button key={x.id} type="button" className={`muestra${valor === x.id ? ' elegida' : ''}`}
                  style={{ background: x.color }} aria-label={`${titulo}: ${x.id}`} aria-pressed={valor === x.id}
                  onClick={() => alElegir(x.id)} />
        ))}
      </div>
      {nota && <span style={{ fontSize: 12, color: 'var(--tinta-3)' }}>{nota}</span>}
    </div>
  )
}

function Opciones({ titulo, lista, valor, alElegir }) {
  return (
    <div className="fila">
      <span className="rotulo">{titulo}</span>
      <div className="pestanas-mini" style={{ flexWrap: 'wrap' }}>
        {lista.map(x => (
          <button key={x.id} type="button" className={valor === x.id ? 'activo' : ''} aria-pressed={valor === x.id}
                  onClick={() => alElegir(x.id)}>{x.txt}</button>
        ))}
      </div>
    </div>
  )
}
