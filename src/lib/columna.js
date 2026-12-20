// ===========================================================================
// La columna de un boleto, para rellenarla a mano desde administración.
//
// Es la lógica de «Redacción → Boletos»: qué casillas pide cada jornada, qué
// falta por rellenar y cómo se lee una columna escrita de corrido
// («1X2 11X 2…»), que es la forma rápida de pasar a la web el boleto en papel
// de alguien sin tener que subir un Excel.
// ===========================================================================

export const SIGNOS = ['1', 'X', '2']
export const GOLES = ['0', '1', '2', 'M']

/** El pleno que se juega con goles. Si se juega por signo es una casilla 1/X/2 más. */
export const plenoConGoles = (partidos) =>
  partidos.find(m => m.modo_puntuacion === 'pleno' && m.exige_resultado) ?? null

/**
 * Los números de partido que llevan signo 1/X/2, en orden. Quedan fuera los
 * que no puntúan y el pleno con goles. Si la jornada todavía no tiene partidos,
 * son los 14 de siempre.
 */
export function ordenesConSigno(partidos) {
  if (!partidos.length) return Array.from({ length: 14 }, (_, i) => i + 1)
  const pleno = plenoConGoles(partidos)
  return partidos
    .filter(m => m.modo_puntuacion !== 'no_puntua' && m !== pleno)
    .map(m => m.orden)
    .sort((a, b) => a - b)
}

/**
 * La columna tiene tantas casillas como partidos la jornada —14 o 15, desde
 * que existe el Pleno al 15 (0013)—, nunca menos de 14. Un boleto viejo de 14
 * se alarga con huecos para que el 15 se pueda rellenar al editarlo.
 */
export const columnaPara = (partidos, picks = []) =>
  Array.from({ length: Math.max(14, partidos.length, picks.length) }, (_, i) => picks[i] ?? '-')

/** Lo que falta para poder guardar: partidos sin signo y si falta el pleno. */
export function loQueFalta(columna, partidos) {
  const huecos = ordenesConSigno(partidos).filter(o => (columna.picks[o - 1] ?? '-') === '-')
  const pleno = plenoConGoles(partidos)
  const faltaPleno = !!pleno && !(columna.pleno_local && columna.pleno_visitante)
  return { huecos, faltaPleno, completa: huecos.length === 0 && !faltaPleno }
}

/** El texto de corrido de una columna: los signos y, si hay pleno, «2-M». */
export function escribirColumna(columna, partidos) {
  const signos = ordenesConSigno(partidos).map(o => columna.picks[o - 1] ?? '-').join('')
  const pleno = plenoConGoles(partidos)
  if (!pleno || !(columna.pleno_local || columna.pleno_visitante)) return signos.replace(/-+$/, '')
  return `${signos} ${columna.pleno_local || '?'}-${columna.pleno_visitante || '?'}`
}

/**
 * Lee una columna escrita de corrido sobre la columna que ya hay.
 *
 * Cada 1, X o 2 rellena el siguiente partido con signo, en orden; un «-» o un
 * «?» deja ese partido en blanco. Espacios, comas, puntos y barras dan igual,
 * y la x vale en minúscula. Cuando ya están todos los signos, lo que sigue son
 * los goles del pleno: dos de 0, 1, 2 o M («2-1», «2 M», «21»). Se acepta
 * también la «3» como «M», que es como lo diría cualquiera.
 *
 * Devuelve la columna nueva y, si sobra o no se entiende algo, `problema`.
 * Lo que no se escribe se queda en blanco: escribir menos signos de la cuenta
 * borra los siguientes, igual que borrar caracteres en el texto.
 */
export function leerColumna(texto, columnaActual, partidos) {
  const ordenes = ordenesConSigno(partidos)
  const pleno = plenoConGoles(partidos)
  const picks = [...columnaActual.picks]
  for (const o of ordenes) picks[o - 1] = '-'
  const goles = []
  let i = 0
  let problema = null

  for (const c of String(texto ?? '').toUpperCase()) {
    if (/[\s,.;/|]/.test(c)) continue
    if (i < ordenes.length) {
      if (SIGNOS.includes(c)) picks[ordenes[i++] - 1] = c
      else if (c === '-' || c === '?') i++
      else { problema ??= `«${c}» no es un signo: solo valen 1, X y 2.`; continue }
    } else if (pleno) {
      if (c === '-' && goles.length === 1) continue   // el guion entre los goles
      const g = c === '3' ? 'M' : c
      if (c === '?' && goles.length < 2) { goles.push(''); continue }
      if (GOLES.includes(g) && goles.length < 2) goles.push(g)
      else problema ??= goles.length >= 2
        ? 'Sobra algo al final: la columna y el pleno ya están completos.'
        : `«${c}» no vale para el pleno: solo 0, 1, 2 o M.`
    } else {
      problema ??= `Sobran signos: esta jornada tiene ${ordenes.length}.`
    }
  }

  return {
    columna: {
      ...columnaActual,
      picks,
      pleno_local: pleno ? (goles[0] ?? '') : columnaActual.pleno_local,
      pleno_visitante: pleno ? (goles[1] ?? '') : columnaActual.pleno_visitante,
    },
    problema,
  }
}

/**
 * El siguiente participante sin columna, empezando detrás del actual y dando
 * la vuelta a la lista. `null` si ya han jugado todos.
 */
export function siguienteSinColumna(jugadores, yaJuegan, actualId) {
  const n = jugadores.length
  const desde = jugadores.findIndex(j => j.id === actualId)
  for (let k = 1; k <= n; k++) {
    const j = jugadores[(desde + k + n) % n]
    if (j.id !== actualId && !yaJuegan.has(j.id)) return j
  }
  return null
}
