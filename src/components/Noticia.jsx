import { Fragment } from 'react'
import { bloquesDeNoticia } from '../lib/noticias.js'

const Trozos = ({ trozos }) => trozos.map((x, i) => {
  if (x.t === 'negrita') return <strong key={i}>{x.v}</strong>
  if (x.t === 'cursiva') return <em key={i}>{x.v}</em>
  if (x.t === 'enlace') return <a key={i} href={x.v} target="_blank" rel="noreferrer">{x.v.replace(/^https?:\/\//, '')}</a>
  return <Fragment key={i}>{x.v}</Fragment>
})

/** El cuerpo de una noticia, ya en párrafos y listas (ver src/lib/noticias.js). */
export function CuerpoDeNoticia({ cuerpo }) {
  return bloquesDeNoticia(cuerpo).map((b, i) => (
    b.t === 'lista' ? (
      <ul key={i}>{b.items.map((it, k) => <li key={k}><Trozos trozos={it} /></li>)}</ul>
    ) : (
      <p key={i}>
        {b.lineas.map((l, k) => <Fragment key={k}>{k > 0 && <br />}<Trozos trozos={l} /></Fragment>)}
      </p>
    )
  ))
}

const fecha = (iso) => iso
  ? new Date(iso).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
  : 'Sin publicar'

/** Una noticia entera, como en el periódico. `grande` para la de apertura. */
export default function Noticia({ noticia, grande = false }) {
  return (
    <article className={`noticia${grande ? ' grande' : ''}`}>
      <div className="noticia-cabecera">
        {noticia.antetitulo && <span className="antetitulo">{noticia.antetitulo}</span>}
        {!noticia.publicada && <span className="etiqueta">Borrador</span>}
        <time dateTime={noticia.publicada_at ?? undefined}>{fecha(noticia.publicada_at)}</time>
      </div>
      <h2 className="noticia-titular">{noticia.titulo}</h2>
      <div className="noticia-cuerpo"><CuerpoDeNoticia cuerpo={noticia.cuerpo} /></div>
    </article>
  )
}
