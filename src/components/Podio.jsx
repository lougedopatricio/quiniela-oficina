import { Link } from 'react-router-dom'
import Muneco from './Muneco.jsx'

// ===========================================================================
// Los muñecos de todos, en el orden de la clasificación: los tres primeros en
// un podio y el resto detrás, en fila. Lo usan la portada y el ranking.
// ===========================================================================

/**
 * El podio. `filas` ya viene ordenado; cada fila trae player_id, nombre,
 * muneco y `dato` (lo que se enseña debajo del nombre, p. ej. «84 aciertos»).
 * El primero en el centro y más alto, como en cualquier podio.
 */
export function Podio({ filas }) {
  const tres = filas.slice(0, 3)
  if (!tres.length) return null
  // Orden visual: 2.º, 1.º, 3.º.
  const enPodio = [tres[1], tres[0], tres[2]].map((f, i) => f && { ...f, puesto: [2, 1, 3][i] }).filter(Boolean)
  return (
    <div className="podio" role="list" aria-label="Los tres primeros">
      {enPodio.map(f => (
        <Link key={f.player_id} to={`/perfil/${f.player_id}`} className={`podio-puesto p${f.puesto}`} role="listitem">
          <Muneco muneco={f.muneco} alto={f.puesto === 1 ? 190 : 160} titulo={f.nombre} />
          <span className="podio-escalon"><span>{f.puesto}</span></span>
          <span className="podio-nombre">{f.nombre}</span>
          {f.dato && <span className="podio-dato">{f.dato}</span>}
        </Link>
      ))}
    </div>
  )
}

/** Los demás, en fila, con su puesto. */
export function Vestuario({ filas, desde = 4 }) {
  if (!filas.length) return null
  return (
    <div className="vestuario" role="list">
      {filas.map((f, i) => (
        <Link key={f.player_id} to={`/perfil/${f.player_id}`} className="vestuario-muneco" role="listitem">
          <Muneco muneco={f.muneco} alto={118} titulo={f.nombre} />
          <span className="vestuario-nombre">
            {f.puesto != null && <span className="vestuario-puesto">{f.puesto ?? desde + i}.º</span>}
            {f.nombre}
          </span>
          {f.dato && <span className="vestuario-dato">{f.dato}</span>}
        </Link>
      ))}
    </div>
  )
}
