import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nuevaBase, sembrarTemporada, crearJornada, apostar, columnaCon } from './helpers.mjs'

// 0032: marcar una jornada como «finalizada» a mano (Redacción → Jornadas)
// tiene que liquidarla igual que si se cerrara sola: trofeo, premio y bote.

const SIGNOS = Array(14).fill('1')

async function jornadaAbiertaConResultados() {
  const db = await nuevaBase()
  const { seasonId, players } = await sembrarTemporada(db, { precio: 200 })
  // Se juega abierta y los resultados se meten antes de cerrarla.
  const r = await crearJornada(db, seasonId, 1, SIGNOS, { estado: 'abierta' })
  await apostar(db, r, players.ana, columnaCon(SIGNOS, 12))
  await apostar(db, r, players.bruno, columnaCon(SIGNOS, 12))   // empate arriba
  await apostar(db, r, players.carla, columnaCon(SIGNOS, 9))
  await db.query(`update matches set signo = signo where round_id = $1`, [r])   // los triggers recalculan
  return { db, r, players }
}

test('pasar de abierta a finalizada a mano reparte el premio y marca a los ganadores empatados', async () => {
  const { db, r, players } = await jornadaAbiertaConResultados()
  await db.query(`update rounds set estado = 'finalizada' where id = $1`, [r])

  const { rows } = await db.query(
    `select player_id, aciertos, es_ganador from round_scores where round_id = $1 order by aciertos desc`, [r])
  assert.deepEqual(rows.filter(x => x.es_ganador).map(x => x.player_id).sort(), [players.ana, players.bruno].sort())
  const { rows: premios } = await db.query(`select count(*)::int n from ledger where round_id = $1 and tipo = 'premio'`, [r])
  assert.equal(premios[0].n, 2, 'el premio se reparte entre los dos')
  const { rows: [j] } = await db.query(`select estado, liquidada_at from rounds where id = $1`, [r])
  assert.equal(j.estado, 'finalizada')
  assert.ok(j.liquidada_at)
})

test('si le faltan resultados, no se puede dar por finalizada: vuelve a «en juego» sin premios', async () => {
  const { db, r } = await jornadaAbiertaConResultados()
  await db.query(`update matches set signo = null where round_id = $1 and orden = 3`, [r])
  await db.query(`update rounds set estado = 'finalizada' where id = $1`, [r])
  const { rows: [j] } = await db.query(`select estado from rounds where id = $1`, [r])
  assert.equal(j.estado, 'en_juego')
  const { rows: [g] } = await db.query(`select count(*)::int n from round_scores where round_id = $1 and es_ganador`, [r])
  assert.equal(g.n, 0)
})

test('la migración repara las jornadas que ya se quedaron finalizadas sin ganador', async () => {
  const { db, r, players } = await jornadaAbiertaConResultados()
  // Así se quedaban antes de 0032: finalizada a mano, sin liquidar.
  await db.exec(`alter table rounds disable trigger rounds_recalcula_estado`)
  await db.query(`update rounds set estado = 'finalizada' where id = $1`, [r])
  await db.exec(`alter table rounds enable trigger rounds_recalcula_estado`)
  const { rows: [antes] } = await db.query(`select count(*)::int n from round_scores where round_id = $1 and es_ganador`, [r])
  assert.equal(antes.n, 0)

  const { readFile } = await import('node:fs/promises')
  await db.exec(await readFile(new URL('../supabase/migrations/0032_finalizar_a_mano_liquida.sql', import.meta.url), 'utf8'))

  const { rows } = await db.query(`select player_id from round_scores where round_id = $1 and es_ganador`, [r])
  assert.deepEqual(rows.map(x => x.player_id).sort(), [players.ana, players.bruno].sort())
})
