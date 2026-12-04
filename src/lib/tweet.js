// El número de un tweet (un post de X) en lo que se ha pegado (0033):
//   · x.com/usuario/status/NÚMERO o twitter.com/… (también mobile.,
//     www., y los espejos fxtwitter / vxtwitter / fixupx que se usan para
//     compartir), con /photo/1, /video/1 o ?s=20 detrás;
//   · el código de «Insertar post» (<blockquote …><a href="…/status/NÚMERO">).
// Devuelve el número, o null.
export function numeroDeTweet(enlace) {
  const t = String(enlace ?? '').trim()
  const m = t.match(
    /(?:^|[\s"'/>(])(?:https?:\/\/)?(?:(?:www|mobile)\.)?(?:x|twitter|fxtwitter|vxtwitter|fixupx|fixvx)\.com\/(?:[A-Za-z0-9_]{1,30}|i(?:\/web)?)\/status(?:es)?\/(\d{5,25})(?!\d)/
  )
  return m ? m[1] : null
}

export const esEnlaceDeTweet = (enlace) =>
  /(?:^|[\s"'/>(])(?:https?:\/\/)?(?:(?:www|mobile)\.)?(?:x|twitter|fxtwitter|vxtwitter|fixupx|fixvx)\.com\//.test(String(enlace ?? '').trim())
