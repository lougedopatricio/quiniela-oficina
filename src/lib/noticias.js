// ===========================================================================
// El texto de las noticias de la portada.
//
// Se escribe como un correo: párrafos separados por una línea en blanco,
// **negrita**, *cursiva*, listas con «- » al principio de la línea y enlaces
// pegados tal cual (https://…). No se usa HTML: el texto se convierte en
// trozos y la pantalla los pinta con React, así que nada de lo que se escriba
// puede colar código en la página.
// ===========================================================================

const TROZOS = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|https?:\/\/[^\s<>()]+[^\s<>().,;:!?¡¿"'»])/g

/** Una línea en trozos: { t: 'texto' | 'negrita' | 'cursiva' | 'enlace', v }. */
export function trozosDeLinea(linea) {
  const fuera = []
  let desde = 0
  for (const m of linea.matchAll(TROZOS)) {
    if (m.index > desde) fuera.push({ t: 'texto', v: linea.slice(desde, m.index) })
    const s = m[0]
    if (s.startsWith('**')) fuera.push({ t: 'negrita', v: s.slice(2, -2) })
    else if (s.startsWith('*')) fuera.push({ t: 'cursiva', v: s.slice(1, -1) })
    else fuera.push({ t: 'enlace', v: s })
    desde = m.index + s.length
  }
  if (desde < linea.length) fuera.push({ t: 'texto', v: linea.slice(desde) })
  return fuera
}

/**
 * El cuerpo en bloques: { t: 'parrafo', lineas: [[trozos]] } o
 * { t: 'lista', items: [[trozos]] }.
 */
export function bloquesDeNoticia(cuerpo) {
  const bloques = []
  for (const trozo of String(cuerpo ?? '').replace(/\r\n?/g, '\n').split(/\n\s*\n/)) {
    const lineas = trozo.split('\n').map(l => l.trimEnd()).filter(l => l.trim())
    if (!lineas.length) continue
    if (lineas.every(l => /^\s*[-•]\s+/.test(l))) {
      bloques.push({ t: 'lista', items: lineas.map(l => trozosDeLinea(l.replace(/^\s*[-•]\s+/, ''))) })
    } else {
      bloques.push({ t: 'parrafo', lineas: lineas.map(l => trozosDeLinea(l.trim())) })
    }
  }
  return bloques
}

/** El primer párrafo en texto plano y recortado, para avances. */
export function resumenDeNoticia(cuerpo, max = 180) {
  const plano = String(cuerpo ?? '').split(/\n\s*\n/)[0].replace(/\*\*|\*/g, '').replace(/\s+/g, ' ').trim()
  return plano.length > max ? `${plano.slice(0, max - 1).trimEnd()}…` : plano
}
