import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ordenesConSigno, columnaPara, loQueFalta, escribirColumna, leerColumna, siguienteSinColumna,
} from '../src/lib/columna.js'

// Rellenar a mano la columna de alguien desde administración, sin Excel.

const partido = (orden, extra = {}) => ({ orden, local: `L${orden}`, visitante: `V${orden}`, modo_puntuacion: 'normal', ...extra })
const catorce = Array.from({ length: 14 }, (_, i) => partido(i + 1))
const conPleno = [...catorce, partido(15, { modo_puntuacion: 'pleno', exige_resultado: true })]
const vacia = (partidos) => ({ picks: columnaPara(partidos), pleno_local: '', pleno_visitante: '' })

test('ordenesConSigno: fuera los que no puntúan y el pleno con goles', () => {
  assert.deepEqual(ordenesConSigno(conPleno), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14])
  const conAplazado = conPleno.map(m => (m.orden === 3 ? { ...m, modo_puntuacion: 'no_puntua' } : m))
  assert.equal(ordenesConSigno(conAplazado).includes(3), false)
  assert.equal(ordenesConSigno([]).length, 14, 'sin partidos todavía, los 14 de siempre')
  const plenoPorSigno = [...catorce, partido(15, { modo_puntuacion: 'pleno', exige_resultado: false })]
  assert.equal(ordenesConSigno(plenoPorSigno).length, 15, 'un pleno que se juega por signo es una casilla más')
})

test('leerColumna: de corrido, con espacios, minúsculas y el pleno al final', () => {
  const { columna, problema } = leerColumna('1x2 111 xxx 222 12  2-M', vacia(conPleno), conPleno)
  assert.equal(problema, null)
  assert.deepEqual(columna.picks.slice(0, 14), [...'1X2111XXX22212'])
  assert.equal(columna.pleno_local, '2')
  assert.equal(columna.pleno_visitante, 'M')
  assert.equal(loQueFalta(columna, conPleno).completa, true)
})

test('leerColumna: el pleno vale escrito de varias formas, y la 3 cuenta como M', () => {
  for (const [final, l, v] of [['21', '2', '1'], ['2 1', '2', '1'], ['0-3', '0', 'M'], ['m-m', 'M', 'M']]) {
    const { columna, problema } = leerColumna('11111111111111' + final, vacia(conPleno), conPleno)
    assert.equal(problema, null, final)
    assert.deepEqual([columna.pleno_local, columna.pleno_visitante], [l, v], final)
  }
})

test('leerColumna: un guion deja ese partido en blanco y lo demás sigue en su sitio', () => {
  const { columna } = leerColumna('1-2', vacia(catorce), catorce)
  assert.deepEqual(columna.picks.slice(0, 4), ['1', '-', '2', '-'])
  assert.deepEqual(loQueFalta(columna, catorce).huecos, [2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14])
})

test('leerColumna: se salta los partidos que no puntúan', () => {
  const partidos = catorce.map(m => (m.orden === 2 ? { ...m, modo_puntuacion: 'no_puntua' } : m))
  const { columna } = leerColumna('1X2', vacia(partidos), partidos)
  assert.deepEqual(columna.picks.slice(0, 4), ['1', '-', 'X', '2'], 'el 2 no se toca: X va al 3 y 2 al 4')
})

test('leerColumna: avisa de lo que no entiende o de lo que sobra, sin perder lo demás', () => {
  let r = leerColumna('1A2', vacia(catorce), catorce)
  assert.match(r.problema, /«A» no es un signo/)
  assert.deepEqual(r.columna.picks.slice(0, 2), ['1', '2'])
  r = leerColumna('1'.repeat(15), vacia(catorce), catorce)
  assert.match(r.problema, /Sobran signos: esta jornada tiene 14/)
  r = leerColumna('1'.repeat(14) + '2-1-0', vacia(conPleno), conPleno)
  assert.match(r.problema, /Sobra algo al final/)
  r = leerColumna('1'.repeat(14) + '25', vacia(conPleno), conPleno)
  assert.match(r.problema, /«5» no vale para el pleno/)
})

test('leerColumna: escribir menos borra los siguientes, como al borrar en el texto', () => {
  const llena = leerColumna('1'.repeat(14) + '21', vacia(conPleno), conPleno).columna
  const corta = leerColumna('111', llena, conPleno).columna
  assert.deepEqual(loQueFalta(corta, conPleno).huecos.length, 11)
  assert.equal(corta.pleno_local, '')
})

test('escribirColumna y leerColumna van y vuelven sin perder nada', () => {
  const original = leerColumna('1X2-11X2XX1-21 ?-M', vacia(conPleno), conPleno).columna
  const texto = escribirColumna(original, conPleno)
  assert.equal(texto, '1X2-11X2XX1-21 ?-M')
  assert.deepEqual(leerColumna(texto, vacia(conPleno), conPleno).columna, original)
  assert.equal(escribirColumna(vacia(catorce), catorce), '', 'una columna en blanco es un texto vacío')
})

test('loQueFalta: los huecos y el pleno', () => {
  const r = loQueFalta(vacia(conPleno), conPleno)
  assert.equal(r.huecos.length, 14)
  assert.equal(r.faltaPleno, true)
  assert.equal(r.completa, false)
})

test('siguienteSinColumna: el siguiente que falta, dando la vuelta a la lista', () => {
  const jugadores = ['ana', 'beto', 'carla', 'dani'].map(id => ({ id }))
  assert.equal(siguienteSinColumna(jugadores, new Set(['beto']), 'ana').id, 'carla')
  assert.equal(siguienteSinColumna(jugadores, new Set(['ana', 'dani']), 'carla').id, 'beto', 'da la vuelta')
  assert.equal(siguienteSinColumna(jugadores, new Set(), null).id, 'ana', 'sin nadie elegido, el primero')
  assert.equal(siguienteSinColumna(jugadores, new Set(['ana', 'beto', 'carla']), 'dani'), null,
    'el actual no cuenta como siguiente')
})
