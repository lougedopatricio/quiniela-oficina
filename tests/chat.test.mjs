import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nuevaBase } from './helpers.mjs'

// 0031: la grada. Un chat para todos, cada mensaje apuntado a su jornada.

async function escenario() {
  const db = await nuevaBase()
  const { rows: [s] } = await db.query(`insert into seasons (nombre, precio_columna_cents, activa) values ('T', 100, true) returning id`)
  const ronda = async (numero, estado) => (await db.query(
    `insert into rounds (season_id, numero, estado) values ($1, $2, $3) returning id`, [s.id, numero, estado])).rows[0].id
  const persona = async (alias, extra = {}) => {
    const { rows: [u] } = await db.query(`insert into auth.users (email) values ($1) returning id`, [`${alias}@e.com`])
    const { rows: [p] } = await db.query(
      `insert into players (nombre, alias, email, activo, is_admin) values ($1, $1, $2, $3, $4) returning id`,
      [alias, `${alias}@e.com`, extra.activo ?? true, !!extra.admin])
    return { u: u.id, p: p.id }
  }
  // Escribe como esa persona, con RLS de verdad (rol authenticated).
  const como = async (u, sql, params = []) => {
    await db.exec(`create or replace function auth.uid() returns uuid language sql stable as $$ select ${u ? `'${u}'::uuid` : 'null::uuid'} $$`)
    await db.exec(`set role ${u ? 'authenticated' : 'anon'}`)
    try { return await db.query(sql, params) } finally { await db.exec('reset role') }
  }
  return { db, ronda, persona, como }
}

test('cada mensaje se apunta a la jornada en curso, y si no hay, a la última jugada', async () => {
  const e = await escenario()
  const ana = await e.persona('ana')
  const r1 = await e.ronda(1, 'finalizada')
  await e.como(ana.u, `insert into chat_mensajes (player_id, texto) values ($1, '  ¡Vamos!  ')`, [ana.p])
  const r2 = await e.ronda(2, 'abierta')
  await e.como(ana.u, `insert into chat_mensajes (player_id, texto) values ($1, 'Esta la gano')`, [ana.p])
  const { rows } = await e.db.query(`select texto, round_id from chat_mensajes order by created_at, texto`)
  assert.deepEqual(rows.map(r => [r.texto, r.round_id]), [['¡Vamos!', r1], ['Esta la gano', r2]])
})

test('solo leen y escriben quienes tienen ficha; sin entrar no se ve nada', async () => {
  const e = await escenario()
  const ana = await e.persona('ana')
  await e.como(ana.u, `insert into chat_mensajes (player_id, texto) values ($1, 'hola')`, [ana.p])
  // Una cuenta sin ficha no lee ni escribe.
  const { rows: [suelta] } = await e.db.query(`insert into auth.users (email) values ('x@e.com') returning id`)
  assert.equal((await e.como(suelta.id, `select * from chat_mensajes`)).rows.length, 0)
  await assert.rejects(e.como(suelta.id, `insert into chat_mensajes (player_id, texto) values ($1, 'cuela')`, [ana.p]))
  // Sin sesión, tampoco.
  await assert.rejects(e.como(null, `select * from chat_mensajes`))
  // Nadie escribe en nombre de otro.
  const bruno = await e.persona('bruno')
  await assert.rejects(e.como(bruno.u, `insert into chat_mensajes (player_id, texto) values ($1, 'soy Ana')`, [ana.p]))
  assert.equal((await e.como(bruno.u, `select * from chat_mensajes`)).rows.length, 1)
})

test('cada uno borra los suyos; el administrador, cualquiera', async () => {
  const e = await escenario()
  const ana = await e.persona('ana'); const bruno = await e.persona('bruno'); const jefa = await e.persona('jefa', { admin: true })
  await e.como(ana.u, `insert into chat_mensajes (player_id, texto) values ($1, 'uno')`, [ana.p])
  await e.como(ana.u, `insert into chat_mensajes (player_id, texto) values ($1, 'dos')`, [ana.p])
  await e.como(bruno.u, `delete from chat_mensajes`)
  assert.equal((await e.db.query(`select count(*)::int n from chat_mensajes`)).rows[0].n, 2, 'Bruno no borra lo de Ana')
  await e.como(ana.u, `delete from chat_mensajes where texto = 'uno'`)
  await e.como(jefa.u, `delete from chat_mensajes`)
  assert.equal((await e.db.query(`select count(*)::int n from chat_mensajes`)).rows[0].n, 0)
})

test('ni vacíos, ni kilométricos, ni a ráfagas', async () => {
  const e = await escenario()
  const ana = await e.persona('ana')
  await assert.rejects(e.como(ana.u, `insert into chat_mensajes (player_id, texto) values ($1, '   ')`, [ana.p]), /chat_texto_largo/)
  await assert.rejects(e.como(ana.u, `insert into chat_mensajes (player_id, texto) values ($1, $2)`, [ana.p, 'a'.repeat(501)]), /chat_texto_largo/)
  for (let i = 0; i < 10; i++) await e.como(ana.u, `insert into chat_mensajes (player_id, texto) values ($1, $2)`, [ana.p, `m${i}`])
  await assert.rejects(e.como(ana.u, `insert into chat_mensajes (player_id, texto) values ($1, 'once')`, [ana.p]), /espera un momento/)
})

test('quien está de baja no escribe', async () => {
  const e = await escenario()
  const ana = await e.persona('ana', { activo: false })
  await assert.rejects(e.como(ana.u, `insert into chat_mensajes (player_id, texto) values ($1, 'hola')`, [ana.p]))
})
