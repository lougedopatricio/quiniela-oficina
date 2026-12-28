import { test } from 'node:test'
import assert from 'node:assert/strict'
import { trozosDeLinea, bloquesDeNoticia, resumenDeNoticia } from '../src/lib/noticias.js'

test('trozosDeLinea: negrita, cursiva y enlaces', () => {
  assert.deepEqual(trozosDeLinea('Gana **Javi** con *11* en https://ejemplo.com/a.'), [
    { t: 'texto', v: 'Gana ' }, { t: 'negrita', v: 'Javi' }, { t: 'texto', v: ' con ' },
    { t: 'cursiva', v: '11' }, { t: 'texto', v: ' en ' }, { t: 'enlace', v: 'https://ejemplo.com/a' },
    { t: 'texto', v: '.' },
  ])
  assert.deepEqual(trozosDeLinea('2 * 3 = 6'), [{ t: 'texto', v: '2 * 3 = 6' }], 'un asterisco suelto es texto')
})

test('trozosDeLinea: lo que parece HTML se queda en texto', () => {
  assert.deepEqual(trozosDeLinea('<img src=x onerror=alert(1)>'), [{ t: 'texto', v: '<img src=x onerror=alert(1)>' }])
  assert.equal(trozosDeLinea('javascript:alert(1)').some(x => x.t === 'enlace'), false)
})

test('bloquesDeNoticia: párrafos, saltos de línea y listas', () => {
  const b = bloquesDeNoticia('Uno\nsigue\n\n\n- a\n- **b**\r\n\r\nFin')
  assert.equal(b.length, 3)
  assert.equal(b[0].t, 'parrafo')
  assert.equal(b[0].lineas.length, 2)
  assert.equal(b[1].t, 'lista')
  assert.deepEqual(b[1].items[1], [{ t: 'negrita', v: 'b' }])
  assert.deepEqual(bloquesDeNoticia('   \n\n  '), [])
  assert.deepEqual(bloquesDeNoticia(null), [])
})

test('resumenDeNoticia: el primer párrafo, sin marcas y recortado', () => {
  assert.equal(resumenDeNoticia('Llega **la tienda**.\n\nMás cosas'), 'Llega la tienda.')
  assert.equal(resumenDeNoticia('a'.repeat(300), 20).length, 20)
})
