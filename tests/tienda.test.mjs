import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { nuevaBase } from './helpers.mjs'
import {
  ARTICULOS, ARTICULO, HUECOS, MUNECO_BASE, normalizarMuneco, paraGuardar, estadoEnTienda,
} from '../src/lib/tienda.js'

// 0034: el muñeco, los puntos y la tienda. 0035: las noticias.

async function escenario() {
  const db = await nuevaBase()
  const cuenta = async (email) => (await db.query(
    `insert into auth.users (email) values ($1) returning id`, [email])).rows[0].id
  const ficha = async (alias, user, admin = false) => (await db.query(
    `insert into players (nombre, alias, user_id, is_admin) values ($1, $1, $2, $3) returning id`,
    [alias, user, admin])).rows[0].id
  const como = async (uid) => db.exec(`create or replace function auth.uid() returns uuid language sql stable as $$ select ${uid ? `'${uid}'::uuid` : 'null::uuid'} $$`)
  const puntos = async (id) => (await db.query(`select puntos from v_puntos where player_id = $1`, [id])).rows[0].puntos

  const uAdmin = await cuenta('admin@e.com'); const fAdmin = await ficha('admin', uAdmin, true)
  const uAna = await cuenta('ana@e.com'); const fAna = await ficha('ana', uAna)
  const uBruno = await cuenta('bruno@e.com'); const fBruno = await ficha('bruno', uBruno)
  return { db, como, puntos, uAdmin, fAdmin, uAna, fAna, uBruno, fBruno }
}

test('el catálogo de la base es el mismo que el de la web', async () => {
  const db = await nuevaBase()
  const { rows } = await db.query(`select id, hueco, nombre, precio from tienda_articulos order by orden`)
  assert.deepEqual(rows, ARTICULOS.map(({ id, hueco, nombre, precio }) => ({ id, hueco, nombre, precio })))
})

test('cada artículo del catálogo tiene su dibujo', async () => {
  const fuente = await readFile(new URL('../src/components/Muneco.jsx', import.meta.url), 'utf8')
  const bloque = fuente.slice(fuente.indexOf('const DIBUJOS = {'), fuente.indexOf('// fin de DIBUJOS'))
  const dibujados = new Set([...bloque.matchAll(/^\s{2}(\w+):/gm)].map(m => m[1]))
  const sinDibujo = ARTICULOS.filter(x => !dibujados.has(x.id)).map(x => x.id)
  assert.deepEqual(sinDibujo, [])
  const huerfanos = [...dibujados].filter(id => !ARTICULO[id])
  assert.deepEqual(huerfanos, [], 'dibujos de artículos que ya no están en el catálogo')
  assert.equal(new Set(ARTICULOS.map(x => x.id)).size, ARTICULOS.length, 'ids repetidos')
  for (const x of ARTICULOS) assert.ok(HUECOS.some(h => h.id === x.hueco), x.id)
})

test('el administrador da puntos a uno o a todos; un jugador no', async () => {
  const e = await escenario()
  await e.como(e.uAdmin)
  assert.equal((await e.db.query(`select admin_dar_puntos(null, 10, 'Regalo de Reyes') as n`)).rows[0].n, 3)
  await e.db.query(`select admin_dar_puntos($1, 5, 'Por guapa')`, [e.fAna])
  assert.equal(await e.puntos(e.fAna), 15)
  assert.equal(await e.puntos(e.fBruno), 10)
  await assert.rejects(e.db.query(`select admin_dar_puntos($1, 0, 'x')`, [e.fAna]), /no ser 0/)
  await assert.rejects(e.db.query(`select admin_dar_puntos($1, 5, '  ')`, [e.fAna]), /motivo/)
  await e.como(e.uAna)
  await assert.rejects(e.db.query(`select admin_dar_puntos($1, 100, 'trampa')`, [e.fAna]), /Solo el administrador/)
})

test('comprar cobra y entrega; sin puntos o repetido, no', async () => {
  const e = await escenario()
  await e.como(e.uAdmin)
  await e.db.query(`select admin_dar_puntos($1, 12, 'Para estrenar')`, [e.fAna])
  await e.como(e.uAna)
  assert.equal((await e.db.query(`select comprar_articulo('gorro_papa_noel') as q`)).rows[0].q, 4)
  assert.equal(await e.puntos(e.fAna), 4)
  const { rows } = await e.db.query(`select articulo_id from inventario where player_id = $1`, [e.fAna])
  assert.deepEqual(rows, [{ articulo_id: 'gorro_papa_noel' }])
  await assert.rejects(e.db.query(`select comprar_articulo('gorro_papa_noel')`), /Ya tienes/)
  await assert.rejects(e.db.query(`select comprar_articulo('corona')`), /No te llega: «Corona de oro» cuesta 30 puntos y tienes 4/)
  await assert.rejects(e.db.query(`select comprar_articulo('no_existe')`), /no está a la venta/)
  assert.equal(await e.puntos(e.fAna), 4, 'lo que falla no cobra')
  const mov = (await e.db.query(`select cantidad, motivo from puntos_movimientos where player_id = $1 and cantidad < 0`, [e.fAna])).rows
  assert.deepEqual(mov, [{ cantidad: -8, motivo: 'Compra: Gorro de Papá Noel' }])
})

test('quien no tiene ficha no compra', async () => {
  const e = await escenario()
  const { rows: [{ id }] } = await e.db.query(`insert into auth.users (email) values ('suelta@e.com') returning id`)
  await e.como(id)
  await assert.rejects(e.db.query(`select comprar_articulo('boleto')`), /ficha de participante/)
})

test('el muñeco solo lleva lo comprado; lo gratis, siempre', async () => {
  const e = await escenario()
  await e.como(e.uAna)
  await e.db.query(`update players set muneco = '{"pelo": "rizos", "colorPelo": "rosa", "barba": "bigote"}' where id = $1`, [e.fAna])
  await assert.rejects(
    e.db.query(`update players set muneco = '{"cabeza": "corona"}' where id = $1`, [e.fAna]),
    /No tienes «Corona de oro»/)
  await assert.rejects(
    e.db.query(`update players set muneco = '{"cabeza": "playeros"}' where id = $1`, [e.fAna]),
    /no va ahí/, 'unos playeros en la cabeza no')
  await assert.rejects(
    e.db.query(`update players set muneco = '{"tatuaje": "ancla"}' where id = $1`, [e.fAna]),
    /buena forma/)
  await assert.rejects(
    e.db.query(`update players set muneco = '{"pelo": "<script>"}' where id = $1`, [e.fAna]),
    /buena forma/)

  await e.como(e.uAdmin)
  await e.db.query(`select admin_regalar_articulo($1, 'corona')`, [e.fAna])
  await e.como(e.uAna)
  await e.db.query(`update players set muneco = '{"cabeza": "corona", "pies": null}' where id = $1`, [e.fAna])
  const { rows: [m] } = await e.db.query(`select muneco from players where id = $1`, [e.fAna])
  assert.equal(m.muneco.cabeza, 'corona')
  // Lo que tiene Ana no lo puede llevar Bruno.
  await e.como(e.uBruno)
  await assert.rejects(
    e.db.query(`update players set muneco = '{"cabeza": "corona"}' where id = $1`, [e.fBruno]), /No tienes/)
})

test('los puntos y lo comprado: cada uno ve lo suyo, el administrador todo', async () => {
  const e = await escenario()
  await e.como(e.uAdmin)
  await e.db.query(`select admin_dar_puntos(null, 7, 'Bienvenida')`)
  await e.db.query(`select admin_regalar_articulo($1, 'balon')`, [e.fBruno])
  const comoRol = async (uid, sql, params) => {
    await e.como(uid)
    await e.db.exec('set role authenticated')
    try { return (await e.db.query(sql, params)).rows } finally { await e.db.exec('reset role') }
  }
  assert.equal((await comoRol(e.uAna, `select * from puntos_movimientos`)).length, 1)
  assert.equal((await comoRol(e.uAna, `select * from inventario`)).length, 0, 'Ana no ve lo de Bruno')
  assert.equal((await comoRol(e.uAdmin, `select * from puntos_movimientos`)).length, 3)
  await assert.rejects(comoRol(e.uAna, `insert into puntos_movimientos (player_id, cantidad, motivo) values ($1, 999, 'trampa')`, [e.fAna]))
  await assert.rejects(comoRol(e.uAna, `insert into inventario (player_id, articulo_id) values ($1, 'corona')`, [e.fAna]))
  assert.equal((await comoRol(e.uAna, `select puntos from v_puntos where player_id = $1`, [e.fAna]))[0].puntos, 7)
})

test('noticias: los borradores solo los ve el administrador; publicar pone la hora', async () => {
  const e = await escenario()
  await e.como(e.uAdmin)
  await e.db.query(`insert into noticias (titulo, cuerpo) values ('  Borrador  ', 'aún no')`)
  await e.db.query(`insert into noticias (titulo, cuerpo, publicada, antetitulo) values ('Llega la tienda', 'Ya podéis…', true, ' ')`)
  const { rows } = await e.db.query(`select titulo, publicada_at, antetitulo, autor_id from noticias order by titulo`)
  assert.equal(rows[0].titulo, 'Borrador', 'el título se guarda sin espacios a los lados')
  assert.equal(rows[0].publicada_at, null)
  assert.ok(rows[1].publicada_at)
  assert.equal(rows[1].antetitulo, null, 'un antetítulo en blanco es ninguno')
  assert.equal(rows[1].autor_id, e.fAdmin)

  const lee = async (uid) => {
    await e.como(uid)
    await e.db.exec(`set role ${uid ? 'authenticated' : 'anon'}`)
    try { return (await e.db.query(`select titulo from noticias`)).rows.map(r => r.titulo) } finally { await e.db.exec('reset role') }
  }
  assert.deepEqual(await lee(null), ['Llega la tienda'])
  assert.deepEqual(await lee(e.uAna), ['Llega la tienda'])
  assert.equal((await lee(e.uAdmin)).length, 2)
  await e.como(e.uAna)
  await e.db.exec('set role authenticated')
  try {
    await e.db.query(`insert into noticias (titulo, publicada) values ('Fake news', true)`).then(
      () => assert.fail('un jugador no debería poder publicar'), () => {})
  } finally { await e.db.exec('reset role') }
})

// --- La parte de la web -----------------------------------------------------

test('normalizarMuneco: lo raro se ignora y sale de serie', () => {
  assert.deepEqual(normalizarMuneco(null), MUNECO_BASE)
  const m = normalizarMuneco({ pelo: 'rizos', cabeza: 'corona', pies: 'corona', piel: 'verde', cara: 'nada' })
  assert.equal(m.pelo, 'rizos')
  assert.equal(m.cabeza, 'corona')
  assert.equal(m.pies, undefined, 'una corona en los pies no')
  assert.equal(m.piel, MUNECO_BASE.piel)
  assert.equal(m.cara, undefined)
})

test('paraGuardar: solo lo que cambia y solo lo que se tiene', () => {
  const tengo = new Set(['corona'])
  assert.deepEqual(paraGuardar({ ...MUNECO_BASE, pelo: 'largo', cabeza: 'corona', torso: 'traje' }, tengo),
    { pelo: 'largo', cabeza: 'corona' })
  assert.deepEqual(paraGuardar(MUNECO_BASE, tengo), {})
})

test('estadoEnTienda', () => {
  const corona = ARTICULO.corona
  assert.equal(estadoEnTienda(corona, { tengo: new Set(['corona']), puntos: 0 }), 'tuyo')
  assert.equal(estadoEnTienda(corona, { tengo: new Set(), puntos: 30 }), 'comprable')
  assert.equal(estadoEnTienda(corona, { tengo: new Set(), puntos: 29 }), 'caro')
})
