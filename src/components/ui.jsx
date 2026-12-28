import { useEffect, useState } from 'react'
import { Trophy } from 'lucide-react'
import { iniciales, euros, claseDinero } from '../lib/formato.js'
import { idDeEquipo } from '../lib/equipos.js'
import { banderaDe } from '../lib/selecciones.js'
import { AdornoSobreFoto } from './Muneco.jsx'

/** Carga asíncrona con estados de carga y error, para no repetirlo en cada pantalla. */
export function useAsync(fn, deps = []) {
  const [estado, setEstado] = useState({ cargando: true, error: null, datos: null })
  useEffect(() => {
    let vivo = true
    setEstado(e => ({ ...e, cargando: true }))
    Promise.resolve()
      .then(fn)
      .then(datos => vivo && setEstado({ cargando: false, error: null, datos }))
      .catch(error => vivo && setEstado({ cargando: false, error, datos: null }))
    return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return estado
}

export const Cargando = ({ filas = 4 }) => (
  <div className="cargando">
    {Array.from({ length: filas }, (_, i) => <div key={i} className="esqueleto" />)}
  </div>
)

export const Vacio = ({ children }) => <div className="vacio">{children}</div>

export const AvisoError = ({ error }) => (
  <div className="aviso">
    <strong>No se han podido cargar los datos.</strong>
    <div style={{ marginTop: 4, color: 'var(--tinta-2)' }}>{error?.message}</div>
  </div>
)

/**
 * Cabecera de página, con la estructura de una portada: antetítulo, titular
 * que cuenta algo, y entradilla que sitúa.
 */
export const Portada = ({ antetitulo, titular, entradilla, children }) => (
  <header className="portada">
    {antetitulo && <div className="antetitulo">{antetitulo}</div>}
    <h1 className="titular">{titular}</h1>
    {entradilla && <p className="entradilla">{entradilla}</p>}
    {children}
  </header>
)

/** Las dos o tres cifras que de verdad importan en cada pantalla. */
export const Destacado = ({ rotulo, valor, nota, tono }) => (
  <div>
    <div className="rotulo">{rotulo}</div>
    <div className={`cifra-grande ${tono ?? ''}`}>{valor}</div>
    {nota && <div className="pie-cifra">{nota}</div>}
  </div>
)

/** Todo lo demás. Mismo dato, un tercio del peso visual. */
export const CifraMenor = ({ rotulo, valor, tono }) => (
  <div>
    <div className="rotulo">{rotulo}</div>
    <div className="valor" style={tono ? { color: tono } : undefined}>{valor}</div>
  </div>
)

export const Seccion = ({ titulo, nota, entradilla, accion, children }) => (
  <section className="seccion">
    <div className="seccion-cabecera">
      <h2>{titulo}</h2>
      {accion ?? (nota && <span className="nota">{nota}</span>)}
    </div>
    {entradilla && <p className="entradilla">{entradilla}</p>}
    {children}
  </section>
)

/**
 * La foto de alguien, o sus iniciales si no tiene. Igual que `Escudo`: que la
 * foto no cargue (borrada, sin red) no es un error, es volver a las iniciales.
 */
export const Avatar = ({ nombre, foto, tamano = 28, style, adorno }) => {
  const [rota, setRota] = useState(false)
  // Una foto nueva tiene que volver a intentarse aunque la anterior fallara.
  useEffect(() => setRota(false), [foto])
  const estilo = { width: tamano, height: tamano, fontSize: Math.max(10, Math.round(tamano * 0.38)), ...style }

  const circulo = !foto || rota
    ? <div className="inicial" style={estilo}>{iniciales(nombre)}</div>
    : <img className="inicial foto" style={estilo} src={foto} alt="" title={nombre}
           loading="lazy" onError={() => setRota(true)} />
  // El complemento de la cabeza del muñeco (corona, gorro…) sale también
  // encima de la foto.
  if (!adorno) return circulo
  return (
    <span className="avatar-con-adorno" style={{ width: tamano, height: tamano }}>
      {circulo}
      <AdornoSobreFoto id={adorno} tamano={tamano} />
    </span>
  )
}

export const Persona = ({ nombre, foto, adorno, mostrarInicial = true }) => (
  <div className="persona">
    {mostrarInicial && <Avatar nombre={nombre} foto={foto} adorno={adorno} />}
    <span className="nombre">{nombre}</span>
  </div>
)

/**
 * Escudo de un equipo. Busca /escudos/{lae_id}.png y, si no lo encuentra, cae
 * en un avatar con las iniciales igual que hace `Persona` con la gente.
 *
 * El id normalmente viene del partido, que lo trae de la ingesta. Cuando no
 * viene —jornada rellenada a mano, o el modo demo— se resuelve por nombre,
 * así que el escudo sale igual. Que no se reconozca el equipo es normal cada
 * vez que asciende alguien nuevo, y por eso el avatar no es un caso de error
 * sino la otra mitad del componente.
 */
export const Escudo = ({ nombre, laeId, tamano = 22 }) => {
  const [rota, setRota] = useState(false)
  const estilo = { width: tamano, height: tamano }
  const id = laeId ?? idDeEquipo(nombre)
  // Una selección no tiene escudo de club: va su bandera, dibujada en
  // src/lib/selecciones.js. Los dibujos son nuestros, no vienen de fuera.
  const bandera = !laeId && banderaDe(nombre)
  if (bandera) {
    return (
      <svg className="escudo bandera" style={{ width: tamano, height: tamano }} viewBox="-1 -6 32 32"
           role="img" aria-label={nombre}>
        <title>{nombre}</title>
        <g dangerouslySetInnerHTML={{ __html: bandera }} />
        <rect x="0" y="0" width="30" height="20" fill="none" stroke="rgba(0,0,0,.25)" strokeWidth="0.6" />
      </svg>
    )
  }

  if (!id || rota) {
    return (
      <div className="escudo escudo-inicial" style={estilo} title={nombre}>
        {iniciales(nombre)}
      </div>
    )
  }
  return (
    <img
      className="escudo"
      style={estilo}
      src={`${import.meta.env.BASE_URL}escudos/${id}.png`}
      alt=""
      title={nombre}
      loading="lazy"
      onError={() => setRota(true)}
    />
  )
}

/** Nombre de un equipo con su escudo delante, para las tablas de partidos. */
export const Equipo = ({ nombre, laeId, alinear = 'izquierda' }) =>
  alinear === 'derecha' ? (
    <span className="equipo equipo-derecha">
      <span className="equipo-nombre">{nombre}</span>
      <Escudo nombre={nombre} laeId={laeId} />
    </span>
  ) : (
    <span className="equipo">
      <Escudo nombre={nombre} laeId={laeId} />
      <span className="equipo-nombre">{nombre}</span>
    </span>
  )

export const Posicion = ({ n }) => (
  <span className={`posicion ${n === 1 ? 'p1' : ''}`}>{String(n).padStart(2, '0')}</span>
)

/** Medalla numerada, para cuando lo que se marca es un puesto del podio. */
export const Medalla = ({ puesto }) =>
  puesto <= 3 ? <span className={`medalla m${puesto}`} title={`${puesto}º`}>{puesto}</span> : null

/**
 * Marca de "ganó la jornada". Va SIN cifra a propósito: cuando se pone al lado
 * de un número (los aciertos, las victorias) una medalla numerada se lee como
 * un segundo dato y confunde.
 */
export const Ganador = () => (
  <Trophy size={13} strokeWidth={2.2} style={{ color: 'var(--oro)', flex: 'none' }} aria-label="Ganador" />
)

export const Dinero = ({ cents, conSigno = false }) => (
  <span className={`dinero ${claseDinero(cents)}`}>
    {conSigno && cents > 0 ? '+' : ''}{euros(cents)}
  </span>
)

/**
 * La columna de signos, coloreada contra el resultado si ya se conoce.
 *
 * Se pinta hasta donde lleguen los signos que se le pasen, no hasta 14 fijos:
 * con el Pleno al 15 activo la columna tiene quince y recortarla escondía
 * justo el que decide el bote.
 */
export const TiraSignos = ({ picks = [], signos = [] }) => (
  <div className="tira-signos">
    {picks.slice(0, Math.max(signos.length, 14)).map((p, i) => {
      const s = signos[i]
      const clase = !s ? 'sin-signo' : p === s ? 'acierto' : 'fallo'
      // El 15 (pleno) un poco separado, como en el boleto.
      return (
        <span key={i} className={`signo ${clase}${i === 14 ? ' signo-pleno' : ''}`}
              title={i === 14 ? 'Pleno al 15' : `Partido ${i + 1}`}>
          {p === '-' ? '·' : p}
        </span>
      )
    })}
  </div>
)
