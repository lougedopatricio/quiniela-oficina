import { test } from 'node:test'
import assert from 'node:assert/strict'
import { numeroDeTweet, esEnlaceDeTweet } from '../src/lib/tweet.js'
import { nuevaBase } from './helpers.mjs'

const ID = '1864321098765432101'

test('saca el número de todas las formas de enlace de un tweet', () => {
  for (const enlace of [
    `https://x.com/LaLiga/status/${ID}`,
    `https://twitter.com/LaLiga/status/${ID}?s=20&t=abc`,
    `https://mobile.twitter.com/LaLiga/status/${ID}`,
    `https://www.x.com/LaLiga/status/${ID}/photo/1`,
    `x.com/LaLiga/status/${ID}`,
    `https://fxtwitter.com/LaLiga/status/${ID}`,
    `https://vxtwitter.com/la_liga_2/status/${ID}`,
    `https://x.com/i/web/status/${ID}`,
    `https://twitter.com/LaLiga/statuses/${ID}`,
    `<blockquote class="twitter-tweet"><p lang="es">¡Golazo!</p>&mdash; LaLiga (@LaLiga) <a href="https://twitter.com/LaLiga/status/${ID}?ref_src=twsrc%5Etfw">3 de diciembre de 2026</a></blockquote> <script async src="https://platform.twitter.com/widgets.js"></script>`,
  ]) {
    assert.equal(numeroDeTweet(enlace), ID, enlace)
  }
})

test('no confunde otras cosas con un tweet', () => {
  assert.equal(numeroDeTweet('https://x.com/LaLiga'), null, 'un perfil no es un tweet')
  assert.equal(numeroDeTweet(`https://notx.com/a/status/${ID}`), null)
  assert.equal(numeroDeTweet(`https://www.tiktok.com/@a/video/${ID}`), null)
  assert.equal(numeroDeTweet(''), null)
  assert.ok(esEnlaceDeTweet('https://x.com/LaLiga'))
  assert.ok(!esEnlaceDeTweet('https://www.youtube.com/watch?v=dQw4w9WgXcQ'))
  assert.ok(!esEnlaceDeTweet('https://netflix.com/x'))
})

test('la base solo guarda números', async () => {
  const db = await nuevaBase()
  const { rows: [s] } = await db.query(`insert into seasons (nombre, precio_columna_cents, activa) values ('T', 100, true) returning id`)
  await db.query(`update seasons set meme_tweet_id = $1 where id = $2`, [ID, s.id])
  await assert.rejects(db.query(`update seasons set meme_tweet_id = 'https://x.com' where id = $1`, [s.id]), /seasons_meme_tweet_forma/)
})
