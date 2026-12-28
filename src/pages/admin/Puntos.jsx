import { useState } from 'react'
import { getJugadores, getPuntosDeTodos, darPuntos, regalarArticulo } from '../../lib/api.js'
import { ARTICULOS, HUECOS } from '../../lib/tienda.js'
import { useAsync, Cargando, AvisoError, Portada, Seccion, Vacio } from '../../components/ui.jsx'
import { nombreVisible } from '../../lib/formato.js'

// ===========================================================================
// Puntos y tienda: dar puntos (a uno o a todos) y regalar complementos.
// El reparto automático por jornada y la ruleta llegarán después; mientras,
// esto es la llave para abrir la tienda.
// ===========================================================================

export default function PuntosAdmin() {
  const [recarga, setRecarga] = useState(0)
  const datos = useAsync(async () => {
    const [jugadores, puntos] = await Promise.all([getJugadores(), getPuntosDeTodos()])
    return { jugadores, puntos }
  }, [recarga])

  const [quien, setQuien] = useState('')          // '' = todos
  const [cantidad, setCantidad] = useState(10)
  const [motivo, setMotivo] = useState('')
  const [regaloA, setRegaloA] = useState('')
  const [regalo, setRegalo] = useState(ARTICULOS[0].id)
  const [aviso, setAviso] = useState(null)
  const [trabajando, setTrabajando] = useState(false)

  if (datos.cargando && !datos.datos) return <Cargando filas={5} />
  if (datos.error) return <AvisoError error={datos.error} />
  const { jugadores, puntos } = datos.datos
  const sinTienda = Object.keys(puntos).length === 0 && jugadores.length > 0

  async function dar(e) {
    e.preventDefault()
    const n = Number(cantidad)
    if (!Number.isInteger(n) || n === 0) return setAviso('La cantidad tiene que ser un número entero distinto de 0.')
    const destino = quien ? nombreVisible(jugadores.find(j => j.id === quien)) : 'todos'
    if (!quien && !confirm(`¿Dar ${n} puntos a todos los participantes activos?`)) return
    setTrabajando(true)
    try {
      const a = await darPuntos(quien || null, n, motivo.trim())
      setAviso(`Hecho: ${n > 0 ? '+' : ''}${n} puntos para ${quien ? destino : `${a} participantes`}.`)
      setMotivo('')
      setRecarga(x => x + 1)
    } catch (err) {
      setAviso(err.message)
    } finally {
      setTrabajando(false)
    }
  }

  async function regalar(e) {
    e.preventDefault()
    if (!regaloA) return setAviso('Elige a quién regalárselo.')
    setTrabajando(true)
    try {
      await regalarArticulo(regaloA, regalo)
      setAviso(`Regalado: ${ARTICULOS.find(a => a.id === regalo).nombre} para ${nombreVisible(jugadores.find(j => j.id === regaloA))}. Ya se lo puede poner.`)
    } catch (err) {
      setAviso(err.message)
    } finally {
      setTrabajando(false)
    }
  }

  return (
    <>
      <Portada
        antetitulo="Redacción"
        titular="Puntos y tienda"
        entradilla="Los puntos son para la tienda del muñeco: no son dinero y no tocan el bote ni la caja. De momento se dan a mano; el reparto por jornada y la ruleta vendrán después."
      />

      {sinTienda && (
        <div className="aviso" style={{ marginTop: 20 }}>
          Falta preparar la base de datos para la tienda (migración 0034). Hasta entonces no se pueden dar puntos.
        </div>
      )}
      {aviso && <div className="aviso" style={{ marginTop: 20 }}>{aviso}</div>}

      <Seccion titulo="Dar puntos">
        <form onSubmit={dar} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end', padding: '16px 0' }}>
          <label style={{ display: 'grid', gap: 4 }}>
            <span className="rotulo">A quién</span>
            <select value={quien} onChange={e => setQuien(e.target.value)}>
              <option value="">Todos los participantes activos</option>
              {jugadores.map(j => <option key={j.id} value={j.id}>{nombreVisible(j)}</option>)}
            </select>
          </label>
          <label style={{ display: 'grid', gap: 4 }}>
            <span className="rotulo">Cuántos</span>
            <input type="number" value={cantidad} onChange={e => setCantidad(e.target.value)} step={1} min={-1000} max={1000} style={{ width: 90 }} />
          </label>
          <label style={{ display: 'grid', gap: 4, flex: '1 1 220px' }}>
            <span className="rotulo">Motivo (lo verá en su historial)</span>
            <input value={motivo} onChange={e => setMotivo(e.target.value)} maxLength={140} placeholder="Regalo de Reyes" />
          </label>
          <button className="principal" type="submit" disabled={trabajando || !motivo.trim()}>Dar puntos</button>
        </form>
        <p style={{ fontSize: 12.5, color: 'var(--tinta-3)', margin: 0 }}>Con un número negativo se quitan.</p>
      </Seccion>

      <Seccion titulo="Regalar un complemento" nota="Sin gastar sus puntos">
        <form onSubmit={regalar} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end', padding: '16px 0' }}>
          <label style={{ display: 'grid', gap: 4 }}>
            <span className="rotulo">A quién</span>
            <select value={regaloA} onChange={e => setRegaloA(e.target.value)}>
              <option value="">Elige…</option>
              {jugadores.map(j => <option key={j.id} value={j.id}>{nombreVisible(j)}</option>)}
            </select>
          </label>
          <label style={{ display: 'grid', gap: 4 }}>
            <span className="rotulo">Qué</span>
            <select value={regalo} onChange={e => setRegalo(e.target.value)}>
              {HUECOS.map(h => (
                <optgroup key={h.id} label={h.txt}>
                  {ARTICULOS.filter(a => a.hueco === h.id).map(a => <option key={a.id} value={a.id}>{a.nombre} ({a.precio} pts)</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <button type="submit" disabled={trabajando}>Regalar</button>
        </form>
      </Seccion>

      <Seccion titulo="Los puntos de cada uno">
        {jugadores.length === 0 ? <Vacio>No hay participantes.</Vacio> : (
          <div className="tabla-scroll">
            <table>
              <thead><tr><th>Participante</th><th className="num">Puntos</th></tr></thead>
              <tbody>
                {[...jugadores].sort((a, b) => (puntos[b.id] ?? 0) - (puntos[a.id] ?? 0)).map(j => (
                  <tr key={j.id}>
                    <td>{nombreVisible(j)}</td>
                    <td className="num destaca">{puntos[j.id] ?? 0}</td>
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
