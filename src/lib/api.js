// ===========================================================================
// Única puerta de acceso a datos. Las pantallas no saben si detrás hay
// Supabase o el modo demo: piden lo mismo y reciben la misma forma.
// ===========================================================================

import { supabase, MODO_DEMO } from './supabase.js'
import { DEMO, jugadorDemo, NOTICIAS_DEMO } from './demo.js'
import { acumularAciertos } from './evolucion.js'
import { puestoEn } from './puestos.js'
import { nombreVisible } from './formato.js'
import { errorDeCorreo } from './sesion.js'
import { numeroEnEnlace, esEnlaceCortoDeTiktok, AYUDA_ENLACE_CORTO } from './tiktok.js'
// Puro JS sin nada de Node, así que se puede importar tal cual en el
// navegador: es el mismo parser que usa scripts/sync-lae.mjs, para no tener
// dos versiones de "qué significa este JSON de LAE" que puedan divergir.
import { normalizarSorteo, normalizarProximo, esFinDeSemana, signoDeMarcador } from '../../scripts/lae.mjs'

const ok = (data) => Promise.resolve(data)

/**
 * Pide algo a `players` con la columna `muneco` (0034) y, si la base todavía
 * no la tiene, sin ella: hasta que se pase la migración, la web sigue
 * funcionando con los muñecos de serie en vez de romperse.
 */
async function conMuneco(consulta) {
  const r = await consulta(', muneco')
  if (r.error && /muneco/.test(r.error.message)) return consulta('')
  return r
}

function lanzar({ data, error }) {
  if (error) throw new Error(error.message)
  return data
}

/**
 * Los aciertos que hay que enseñar de una puntuación.
 *
 * `round_scores` guarda dos cuentas distintas a propósito (ver 0004):
 * `aciertos` suma solo los signos OFICIALES de LAE y es la que decide quién
 * cobra, y `aciertos_provisional` incluye además los deducidos del marcador en
 * vivo. Mientras la jornada no está liquidada la buena es la provisional: si
 * no, la tabla del domingo enseña un contador a cero al lado de casillas ya
 * pintadas en verde, porque la tira de signos sí usa el provisional.
 *
 * Una vez finalizada las dos coinciden —ya está todo oficial—, pero se usa
 * `aciertos` explícitamente, que es la que repartió el dinero.
 */
/**
 * Las pantallas públicas pintan `nombre` sin pensar; aquí se decide qué nombre
 * es ese. Se resuelve en un solo sitio para que la clasificación, la jornada,
 * la caja y el expediente no puedan discrepar sobre cómo se llama alguien.
 */
const conNombreVisible = (fila) => ({ ...fila, nombre: nombreVisible(fila) })

const aciertosVigentes = (score, estadoRonda) =>
  estadoRonda === 'finalizada'
    ? (score?.aciertos ?? 0)
    : (score?.aciertos_provisional ?? score?.aciertos ?? 0)

// ---------------------------------------------------------------------------
// Temporada
// ---------------------------------------------------------------------------
export async function getTemporada() {
  if (MODO_DEMO) return ok(DEMO.season)
  return lanzar(await supabase.from('seasons').select('*').eq('activa', true).maybeSingle())
}

// ---------------------------------------------------------------------------
// Clasificación acumulada
// ---------------------------------------------------------------------------
export async function getClasificacion(seasonId) {
  if (MODO_DEMO) {
    const acc = new Map()
    for (const r of DEMO.rounds) {
      if (r.estado !== 'finalizada') continue
      for (const b of r.boletos) {
        const e = acc.get(b.player_id) ?? { aciertos_total: 0, jornadas_jugadas: 0, mejor_jornada: 0, victorias: 0 }
        e.aciertos_total += b.aciertos
        e.jornadas_jugadas += 1
        e.mejor_jornada = Math.max(e.mejor_jornada, b.aciertos)
        if (b.es_ganador) e.victorias += 1
        acc.set(b.player_id, e)
      }
    }
    return ok(
      DEMO.jugadores
        .filter(j => acc.has(j.id))
        .map(j => {
          const e = acc.get(j.id)
          return { player_id: j.id, nombre: nombreVisible(j), alias: j.alias, avatar_url: j.avatar_url, ...e,
                   media_aciertos: +(e.aciertos_total / e.jornadas_jugadas).toFixed(2) }
        })
        .sort(ordenClasificacion)
    )
  }

  const filas = lanzar(
    await supabase.from('v_clasificacion_temporada').select('*').eq('season_id', seasonId)
  )
  return filas.map(conNombreVisible).sort(ordenClasificacion)
}

// Empate a aciertos: manda quien más jornadas ha ganado, y luego la media.
const ordenClasificacion = (a, b) =>
  b.aciertos_total - a.aciertos_total ||
  b.victorias - a.victorias ||
  b.media_aciertos - a.media_aciertos

/**
 * Aciertos acumulados de cada participante jornada a jornada.
 *
 * La clasificación cuenta cómo va la temporada; esto cuenta cómo se ha
 * llegado hasta ahí. Solo jornadas finalizadas, para que la línea no dé un
 * salto con datos provisionales que luego cambian.
 *
 * Quien no juega una jornada no suma: su línea se queda plana ese tramo, que
 * es exactamente lo que le pasa en la general. No se interpola.
 *
 * Devuelve los acumulados indexados por `player_id`, sin nombres: quien lo
 * pinta ya tiene la clasificación cargada al lado y de ahí saca el nombre.
 * Todo el que aparece aquí está en esa tabla —las dos salen de las mismas
 * jornadas finalizadas—, así que el cruce siempre casa.
 */
export async function getEvolucion(seasonId) {
  if (MODO_DEMO) {
    const jornadas = DEMO.rounds
      .filter(r => r.estado === 'finalizada')
      .sort((a, b) => a.numero - b.numero)
    return ok({
      jornadas: jornadas.map(r => ({ round_id: r.id, numero: r.numero })),
      acumulado: acumularAciertos(jornadas, r => r.boletos.map(b => [b.player_id, b.aciertos])),
    })
  }

  // En dos pasos y no con un embed: `round_scores` y `rounds` se filtran por
  // temporada, que vive en `rounds`. Pedir las jornadas primero deja la
  // segunda consulta acotada a sus ids y evita depender de cómo PostgREST
  // resuelve los filtros sobre tablas empotradas.
  const jornadas = [...lanzar(
    await supabase.from('rounds').select('id, numero')
      .eq('season_id', seasonId).eq('estado', 'finalizada')
  )].sort((a, b) => a.numero - b.numero)

  if (jornadas.length === 0) return { jornadas: [], acumulado: {} }

  const scores = lanzar(
    await supabase.from('round_scores').select('round_id, player_id, aciertos')
      .in('round_id', jornadas.map(j => j.id))
  )
  const porJornada = new Map(jornadas.map(j => [j.id, []]))
  for (const s of scores) porJornada.get(s.round_id)?.push([s.player_id, s.aciertos])

  return {
    jornadas: jornadas.map(j => ({ round_id: j.id, numero: j.numero })),
    acumulado: acumularAciertos(jornadas, j => porJornada.get(j.id)),
  }
}

/**
 * Lo que necesita la página de Ranking: las jornadas finalizadas con sus
 * partidos y los boletos de cada uno, para leerlos partido a partido.
 *
 * Solo finalizadas: las columnas ajenas de una jornada abierta no se pueden
 * leer (0003), y con datos provisionales las cifras bailarían. Las cuentas
 * las hace src/lib/ranking.js.
 */
export async function getDatosRanking(seasonId) {
  if (MODO_DEMO) {
    return ok({
      jugadores: DEMO.jugadores.map(j => ({ ...j, nombre: nombreVisible(j) })),
      jornadas: DEMO.rounds.filter(r => r.estado === 'finalizada').map(r => ({
        id: r.id, numero: r.numero, partidos: r.partidos, boletos: r.boletos,
      })),
    })
  }

  const rondas = lanzar(
    await supabase.from('rounds').select('id, numero').eq('season_id', seasonId).eq('estado', 'finalizada')
  )
  const ids = rondas.map(r => r.id)
  if (!ids.length) return { jugadores: [], jornadas: [] }

  const [partidos, boletos, scores, jugadores] = await Promise.all([
    supabase.from('matches')
      .select('round_id, orden, signo, modo_puntuacion, exige_resultado, goles_local, goles_visitante, estado')
      .in('round_id', ids).then(lanzar),
    supabase.from('bets').select('round_id, player_id, picks, pleno_local, pleno_visitante')
      .in('round_id', ids).eq('estado', 'confirmada').then(lanzar),
    supabase.from('round_scores').select('round_id, player_id, aciertos, es_ganador')
      .in('round_id', ids).then(lanzar),
    conMuneco(extra => supabase.from('players').select(`id, nombre, apodo, avatar_url${extra}`)).then(lanzar),
  ])
  const scoreDe = new Map(scores.map(s => [`${s.round_id}:${s.player_id}`, s]))

  return {
    jugadores: jugadores.map(j => ({ ...j, nombre: nombreVisible(j) })),
    jornadas: rondas.map(r => ({
      id: r.id, numero: r.numero,
      partidos: partidos.filter(m => m.round_id === r.id),
      boletos: boletos.filter(b => b.round_id === r.id).map(b => ({
        ...b,
        aciertos: scoreDe.get(`${r.id}:${b.player_id}`)?.aciertos ?? 0,
        es_ganador: scoreDe.get(`${r.id}:${b.player_id}`)?.es_ganador ?? false,
      })),
    })),
  }
}

/**
 * El número de un vídeo de TikTok a partir de lo que se pegue.
 *
 * Con la dirección completa (www.tiktok.com/@alguien/video/1234…) sale
 * directamente. Con el enlace corto de compartir (vm.tiktok.com/…) el número
 * no va en el enlace: se le pregunta a TikTok por su servicio oEmbed, que es
 * público. Si el navegador no deja (TikTok no siempre lo permite desde otra
 * web), se pide pegar la dirección completa.
 */
export async function numeroDeTiktok(enlace) {
  const t = String(enlace ?? '').trim()
  const directo = numeroEnEnlace(t)
  if (directo) return directo
  if (esEnlaceCortoDeTiktok(t) || /^https?:\/\/(www\.)?tiktok\.com\//.test(t)) {
    try {
      const r = await fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(t)}`)
      const j = await r.json()
      const n = numeroEnEnlace(String(j.embed_product_id ?? '')) ??
        String(j.html ?? '').match(/data-video-id="(\d{8,25})"/)?.[1]
      if (n) return n
    } catch { /* lo de abajo */ }
    const e = new Error(AYUDA_ENLACE_CORTO)
    e.enlaceCorto = esEnlaceCortoDeTiktok(t) ? t : null
    throw e
  }
  throw new Error('Eso no parece un enlace de TikTok.')
}

// Un meme cada vez: al poner uno se vacían los otros. Si la base aún no
// tiene las columnas de YouTube (0029) o del tweet (0033), se guarda sin
// ellas para que lo que ya funcionaba siga igual.
const SIN_MEME = {
  meme_tiktok_id: null, meme_imagen_url: null,
  meme_youtube_id: null, meme_youtube_vertical: false,
  meme_tweet_id: null,
}
const COLUMNAS_NUEVAS = [
  { patron: /meme_youtube/, columnas: ['meme_youtube_id', 'meme_youtube_vertical'], falta: 'la migración 0029 (meme de YouTube)' },
  { patron: /meme_tweet/, columnas: ['meme_tweet_id'], falta: 'la migración 0033 (meme de un tweet)' },
]
async function guardarMeme(seasonId, campos) {
  let datos = { ...SIN_MEME, ...campos }
  for (let intento = 0; intento <= COLUMNAS_NUEVAS.length; intento++) {
    const { error } = await supabase.from('seasons').update(datos).eq('id', seasonId)
    if (!error) return
    const nueva = COLUMNAS_NUEVAS.find(c => c.patron.test(error.message))
    // Si la que falta es justo la del meme que se quiere poner, no hay arreglo.
    if (!nueva || nueva.columnas.some(c => campos[c])) {
      throw new Error(nueva ? `Falta ejecutar en Supabase ${nueva.falta}.` : error.message)
    }
    datos = Object.fromEntries(Object.entries(datos).filter(([k]) => !nueva.columnas.includes(k)))
  }
}

/** Pone un tweet (post de X) como meme de la jornada (0033). */
export async function ponerMemeDeTweet(seasonId, tweetId) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  await guardarMeme(seasonId, { meme_tweet_id: tweetId })
}

/** Pone (o quita, con null) el TikTok de la semana. */
export async function ponerMemeDeLaJornada(seasonId, tiktokId) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  await guardarMeme(seasonId, { meme_tiktok_id: tiktokId || null })
}

/** Pone un vídeo de YouTube como meme de la jornada (0029). */
export async function ponerMemeDeYoutube(seasonId, { id, vertical }) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  await guardarMeme(seasonId, { meme_youtube_id: id, meme_youtube_vertical: !!vertical })
}

/**
 * Sube una imagen como meme de la jornada (0026). Se reduce en el navegador
 * a 1000 píxeles por el lado largo: sale en un lateral, y la foto del móvil
 * pesaría varios megas para cada persona que abra la portada.
 */
export async function subirMemeImagen(seasonId, archivo) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  if (!archivo?.type?.startsWith('image/')) throw new Error('Eso no parece una imagen.')
  const blob = await reducirImagen(archivo, 1000)
  const ruta = `meme/${seasonId}.jpg`
  const { error } = await supabase.storage.from('avatares')
    .upload(ruta, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '3600' })
  if (error) throw new Error(error.message)
  const { data } = supabase.storage.from('avatares').getPublicUrl(ruta)
  const url = `${data.publicUrl}?v=${Date.now()}`
  await guardarMeme(seasonId, { meme_imagen_url: url })
  return url
}

async function reducirImagen(archivo, ladoMax) {
  const url = URL.createObjectURL(archivo)
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('No se ha podido leer la imagen.'))
      i.src = url
    })
    const escala = Math.min(1, ladoMax / Math.max(img.naturalWidth, img.naturalHeight))
    const lienzo = document.createElement('canvas')
    lienzo.width = Math.round(img.naturalWidth * escala)
    lienzo.height = Math.round(img.naturalHeight * escala)
    lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height)
    return await new Promise((resolve, reject) =>
      lienzo.toBlob(b => (b ? resolve(b) : reject(new Error('No se ha podido preparar la imagen.'))), 'image/jpeg', 0.86))
  } finally {
    URL.revokeObjectURL(url)
  }
}

// ---------------------------------------------------------------------------
// Jornadas
// ---------------------------------------------------------------------------
export async function getJornadas(seasonId) {
  if (MODO_DEMO) {
    return ok(DEMO.rounds.map(r => ({
      round_id: r.id, numero: r.numero, estado: r.estado, es_especial: r.es_especial,
      cierra_at: r.cierra_at, precio_cents: r.precio_cents,
      boletos: r.boletos.length,
      recaudacion_cents: r.liquidacion?.recaudacion ?? r.boletos.length * r.precio_cents,
      premio_cents: r.liquidacion?.premio ?? 0,
      al_bote_cents: r.liquidacion?.alBote ?? 0,
      // Sin boletos no hay mejor puntuación: `null`, igual que devuelve el
      // max() de la vista. Un Math.max() sin argumentos daría -Infinity, que
      // el `?? '—'` de la tabla no atrapa y acabaría impreso en pantalla.
      mejor_puntuacion: r.boletos.length ? Math.max(...r.boletos.map(b => b.aciertos)) : null,
    })).sort((a, b) => b.numero - a.numero))
  }

  const filas = lanzar(
    await supabase.from('v_jornada_resumen').select('*').eq('season_id', seasonId)
  )
  return [...filas].sort((a, b) => b.numero - a.numero)
}

export async function getJornada(roundId) {
  if (MODO_DEMO) {
    const r = DEMO.rounds.find(x => x.id === roundId) ?? DEMO.rounds.at(-1)
    const porId = Object.fromEntries(DEMO.jugadores.map(j => [j.id, j]))
    return ok({
      round: { id: r.id, numero: r.numero, estado: r.estado, es_especial: r.es_especial,
               cierra_at: r.cierra_at, precio_cents: r.precio_cents },
      partidos: r.partidos,
      boletos: r.boletos
        .map(b => ({ ...b, nombre: nombreVisible(porId[b.player_id]), alias: porId[b.player_id].alias,
                     avatar_url: porId[b.player_id].avatar_url }))
        .sort((a, b) => b.aciertos - a.aciertos),
      resumen: {
        boletos: r.boletos.length,
        recaudacion_cents: r.boletos.length * r.precio_cents,
        premio_cents: r.liquidacion?.premio ?? 0,
        al_bote_cents: r.liquidacion?.alBote ?? 0,
        bote_pagado_cents: r.liquidacion?.botePagado ?? 0,
      },
    })
  }

  // `bets` y `round_scores` son tablas hermanas: las dos apuntan a `rounds` y
  // `players`, pero no hay ninguna relación directa entre ellas, así que
  // PostgREST no puede unirlas con un embed. Se piden por separado y se
  // cruzan aquí por player_id.
  const [round, partidos, boletos, scores, premios] = await Promise.all([
    supabase.from('v_rounds_precio').select('*').eq('id', roundId).single().then(lanzar),
    supabase.from('matches').select('*').eq('round_id', roundId).order('orden').then(lanzar),
    supabase.from('bets').select('player_id, picks, players(nombre, alias, apodo, avatar_url)').eq('round_id', roundId).then(lanzar),
    supabase.from('round_scores').select('player_id, aciertos, aciertos_provisional, es_ganador')
      .eq('round_id', roundId).then(lanzar),
    // De la vista pública (0021): `ledger` solo deja ver el dinero propio.
    supabase.from('v_premios').select('player_id, premio_cents').eq('round_id', roundId).then(lanzar),
  ])
  const resumen = lanzar(
    await supabase.from('v_jornada_resumen').select('*').eq('round_id', roundId).maybeSingle()
  )

  const scoreDe = Object.fromEntries(scores.map(s => [s.player_id, s]))

  return {
    round,
    partidos,
    boletos: boletos
      .map(b => ({
        player_id: b.player_id,
        picks: b.picks,
        nombre: nombreVisible(b.players),
        alias: b.players?.alias ?? '',
        avatar_url: b.players?.avatar_url ?? null,
        aciertos: aciertosVigentes(scoreDe[b.player_id], round.estado),
        es_ganador: scoreDe[b.player_id]?.es_ganador ?? false,
        premio_cents: premios.find(p => p.player_id === b.player_id)?.premio_cents ?? 0,
        provisional: round.estado === 'en_juego',
      }))
      .sort((a, b) => b.aciertos - a.aciertos),
    resumen: resumen ?? {},
  }
}

// ---------------------------------------------------------------------------
// Bote
// ---------------------------------------------------------------------------
export async function getBote(seasonId) {
  if (MODO_DEMO) {
    return ok({ actual_cents: DEMO.boteActual, movimientos: DEMO.movimientosBote })
  }
  const [actual, movimientos] = await Promise.all([
    supabase.from('v_bote_actual').select('*').eq('season_id', seasonId).maybeSingle().then(lanzar),
    supabase.from('v_bote_evolucion').select('*').eq('season_id', seasonId).order('fecha').then(lanzar),
  ])
  return { actual_cents: actual?.saldo_cents ?? 0, movimientos }
}

// ---------------------------------------------------------------------------
// Saldos y perfil
// ---------------------------------------------------------------------------
export async function getSaldos() {
  if (MODO_DEMO) {
    return ok(DEMO.jugadores.map(j => {
      const suyos = DEMO.ledger.filter(l => l.player_id === j.id)
      const suma = (t) => suyos.filter(l => l.tipo === t).reduce((a, l) => a + l.importe_cents, 0)
      return {
        player_id: j.id, nombre: nombreVisible(j), alias: j.alias, avatar_url: j.avatar_url,
        saldo_cents: suyos.reduce((a, l) => a + l.importe_cents, 0),
        cuotas_cents: -suma('cuota'), premios_cents: suma('premio'), pagado_cents: suma('pago'),
      }
    }).sort((a, b) => a.saldo_cents - b.saldo_cents))
  }
  const filas = lanzar(await supabase.from('v_saldos').select('*'))
  return filas.map(conNombreVisible).sort((a, b) => a.saldo_cents - b.saldo_cents)
}

export async function getPerfil(playerId) {
  if (MODO_DEMO) {
    const j = DEMO.jugadores.find(x => x.id === playerId) ?? jugadorDemo
    const historial = DEMO.rounds
      .map(r => {
        const b = r.boletos.find(x => x.player_id === j.id)
        if (!b) return null
        return {
          round_id: r.id, jornada: r.numero, estado: r.estado,
          aciertos: b.aciertos, es_ganador: !!b.es_ganador,
          premio_cents: b.premio_cents ?? 0,
          puesto: puestoEn(b.aciertos, r.boletos.map(x => x.aciertos)),
          de: r.boletos.length,
          picks: b.picks,
        }
      })
      .filter(Boolean)
    const movimientos = DEMO.ledger.filter(l => l.player_id === j.id)
    return ok({
      jugador: { ...conNombreVisible(j), nombre_real: j.nombre },
      historial,
      movimientos,
      saldo_cents: movimientos.reduce((a, l) => a + l.importe_cents, 0),
    })
  }

  const [jugador, scores, movimientos] = await Promise.all([
    conMuneco(extra => supabase.from('players').select(`id, nombre, alias, apodo, avatar_url${extra}`).eq('id', playerId).single()).then(lanzar),
    supabase.from('round_scores')
      .select('aciertos, aciertos_provisional, es_ganador, rounds(id, numero, estado)')
      .eq('player_id', playerId).then(lanzar),
    supabase.from('ledger').select('*').eq('player_id', playerId).order('fecha', { ascending: false }).then(lanzar),
  ])

  // Los premios, de la vista pública (0021): en el expediente de otra persona
  // `ledger` no devuelve nada, y la columna «Premio» salía vacía aunque
  // hubiera ganado.
  const premioDe = Object.fromEntries(
    lanzar(await supabase.from('v_premios').select('round_id, premio_cents').eq('player_id', playerId))
      .map(p => [p.round_id, p.premio_cents])
  )

  // El puesto no está en `round_scores`: sale de comparar con el resto de la
  // jornada, así que hacen falta también las puntuaciones de los demás. Es una
  // consulta más, pero sin ella la columna "Puesto" del expediente se quedaba
  // siempre en un guión —que es justo lo que pasaba, porque solo la rama demo
  // lo calculaba.
  const rondas = scores.map(s => s.rounds)
  const rivales = rondas.length
    ? lanzar(
        await supabase.from('round_scores')
          .select('round_id, aciertos, aciertos_provisional')
          .in('round_id', rondas.map(r => r.id))
      )
    : []

  const porRonda = new Map(rondas.map(r => [r.id, []]))
  for (const rs of rivales) {
    const ronda = rondas.find(r => r.id === rs.round_id)
    porRonda.get(rs.round_id)?.push(aciertosVigentes(rs, ronda?.estado))
  }

  return {
    // `apodo` viaja tal cual para el editor del propio perfil; `nombre` ya es
    // el que se enseña.
    jugador: { ...conNombreVisible(jugador), nombre_real: jugador.nombre },
    historial: scores
      .map(s => {
        const todos = porRonda.get(s.rounds.id) ?? []
        const aciertos = aciertosVigentes(s, s.rounds.estado)
        return {
          round_id: s.rounds.id, jornada: s.rounds.numero, estado: s.rounds.estado,
          aciertos, es_ganador: s.es_ganador,
          premio_cents: premioDe[s.rounds.id] ?? 0,
          puesto: puestoEn(aciertos, todos),
          de: todos.length,
        }
      })
      .sort((a, b) => a.jornada - b.jornada),
    movimientos,
    saldo_cents: movimientos.reduce((a, l) => a + l.importe_cents, 0),
  }
}

// ---------------------------------------------------------------------------
// Administración
// ---------------------------------------------------------------------------
export async function getJugadores() {
  if (MODO_DEMO) return ok(DEMO.jugadores.map(j => ({ ...j, alias_alternativos: [] })))
  return lanzar(
    await supabase.from('players')
      .select('id, nombre, apodo, alias, alias_alternativos')
      .eq('activo', true).order('nombre')
  )
}

/**
 * Ficha completa de cada participante, con email y estado de la cuenta.
 *
 * Va contra `v_players_admin` y no contra `players` porque el email no está
 * concedido a `authenticated` a nivel de columna (ver 0007): la vista corre con
 * los permisos de su propietario y se filtra ella sola con is_admin(), así que
 * es el único camino por el que un administrador puede leer los correos.
 */
export async function getParticipantes() {
  if (MODO_DEMO) {
    const saldos = await getSaldos()
    return ok(DEMO.jugadores.map((j, i) => {
      const columnas = DEMO.rounds.filter(r => r.boletos.some(b => b.player_id === j.id))
      return {
        ...j, email: `${j.alias}@ejemplo.com`,
        is_admin: j.id === 'p1' || j.id === 'p2',
        is_owner: j.id === 'p1',
        activo: true, user_id: i < 5 ? `demo-${j.id}` : null, alias_alternativos: [],
        ultima_entrada: i < 5 ? new Date(Date.now() - (i * 2 + 1) * 36e5 * 7).toISOString() : null,
        columnas: columnas.length,
        ultima_columna: columnas.at(-1)?.cierra_at ?? null,
        juega_abierta: i % 3 !== 2,
        saldo_cents: saldos.find(s => s.player_id === j.id)?.saldo_cents ?? 0,
      }
    }))
  }

  // Todo lo de la ficha —apodo, foto, última entrada, actividad— sale ya de
  // la vista (0016). Solo el saldo se cruza aparte, para que siga saliendo
  // del mismo sitio que en la pantalla de caja.
  const [fichas, saldos] = await Promise.all([
    supabase.from('v_players_admin').select('*').order('nombre').then(lanzar),
    getSaldos(),
  ])
  const saldoDe = Object.fromEntries(saldos.map(s => [s.player_id, s.saldo_cents]))

  return fichas.map(f => ({
    ...f,
    alias_alternativos: f.alias_alternativos ?? [],
    saldo_cents: saldoDe[f.id] ?? 0,
  }))
}

export async function crearParticipante({ nombre, apodo = null, alias, email, alias_alternativos = [], user_id = null }) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  return lanzar(
    await supabase.from('players')
      // `user_id` se pasa solo al dar de alta desde una cuenta ya registrada;
      // en el alta normal va null y lo rellena el trigger por correo (0012).
      .insert({ nombre, apodo: apodo || null, alias, email: email || null, alias_alternativos, user_id })
      .select('id')   // nunca '*': email no es legible y reventaría la consulta
      .single()
  )
}

/**
 * Cuentas que han entrado alguna vez pero no son de ningún participante.
 *
 * Pasa por `v_cuentas_sin_ficha` (0012) y no por `auth.users` porque ese
 * esquema no está expuesto a la API: la vista corre con los permisos de su
 * propietario y se filtra sola con is_admin(), igual que `v_players_admin`.
 */
export async function getCuentasSinFicha() {
  if (MODO_DEMO) {
    return ok([{
      user_id: 'demo-huerfana',
      email: 'alguien@empresa.com',
      created_at: new Date(Date.now() - 3 * 864e5).toISOString(),
      last_sign_in_at: new Date(Date.now() - 864e5).toISOString(),
    }])
  }
  return lanzar(
    await supabase.from('v_cuentas_sin_ficha').select('*').order('created_at', { ascending: false })
  )
}

// ---------------------------------------------------------------------------
// Cuentas (0030): verlas todas, cambiar la contraseña, unirlas con su perfil
// y crearlas, sin pasar por el SQL Editor.
// ---------------------------------------------------------------------------

// Si la base todavía no tiene 0030, se dice qué falta en vez del error crudo.
function errorDeCuentas(error) {
  const m = String(error?.message ?? '')
  if (/v_cuentas|admin_(cambiar_contrasena|enlazar_cuenta|crear_cuenta)|PGRST202|schema cache/i.test(`${error?.code} ${m}`)) {
    return new Error('Falta ejecutar en Supabase la migración 0030 (cuentas desde la web).')
  }
  return new Error(m)
}

/** Todas las cuentas, con su perfil si lo tienen. Las más recientes primero. */
export async function getCuentas() {
  if (MODO_DEMO) {
    const ahora = Date.now()
    return ok([
      ...DEMO.jugadores.slice(0, 5).map((j, i) => ({
        user_id: `demo-${j.id}`, email: `${j.alias}@ejemplo.com`,
        created_at: new Date(ahora - (40 - i) * 864e5).toISOString(),
        last_sign_in_at: new Date(ahora - (i * 2 + 1) * 36e5 * 7).toISOString(),
        confirmada: true, con_contrasena: i % 2 === 0,
        player_id: j.id, player_nombre: j.nombre, player_alias: j.alias, player_apodo: j.apodo ?? null,
        player_con_permisos: j.id === 'p1' || j.id === 'p2',
      })),
      { user_id: 'demo-huerfana', email: 'alguien@empresa.com',
        created_at: new Date(ahora - 3 * 864e5).toISOString(), last_sign_in_at: new Date(ahora - 864e5).toISOString(),
        confirmada: true, con_contrasena: true, player_id: null, player_nombre: null, player_alias: null,
        player_apodo: null, player_con_permisos: false },
    ])
  }
  const { data, error } = await supabase.from('v_cuentas').select('*').order('created_at', { ascending: false })
  if (error) throw errorDeCuentas(error)
  return data
}

export async function cambiarContrasenaDe(userId, password) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const { error } = await supabase.rpc('admin_cambiar_contrasena', { p_user: userId, p_password: password })
  if (error) throw errorDeCuentas(error)
}

/** Une la cuenta con el perfil, o la suelta si `playerId` es null. */
export async function enlazarCuentaConPerfil(userId, playerId) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const { error } = await supabase.rpc('admin_enlazar_cuenta', { p_user: userId, p_player: playerId })
  if (error) throw errorDeCuentas(error)
}

/** Crea una cuenta ya confirmada (sin correo) y, si se dice, la une al perfil. */
export async function crearCuentaDesdeAdmin({ email, password, playerId = null }) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const { error } = await supabase.rpc('admin_crear_cuenta', { p_email: email, p_password: password, p_player: playerId })
  if (error) throw errorDeCuentas(error)
}

/** Ata una cuenta ya registrada a una ficha que existía sin ella. */
export async function vincularCuenta(playerId, userId) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const { error } = await supabase.from('players').update({ user_id: userId }).eq('id', playerId)
  if (error) throw new Error(error.message)
}

/**
 * La marca con la que alguien rellena sus casillas (0028). Si la base todavía
 * no tiene la columna, sale la cruz de siempre en vez de romper «Jugar».
 */
export async function getMarca(playerId) {
  if (MODO_DEMO || !playerId) return null
  const { data, error } = await supabase.from('players').select('marca').eq('id', playerId).maybeSingle()
  return error ? null : (data?.marca ?? null)
}

/** Las marcas de todos, para la pantalla de participantes. Vacío si falta 0028. */
export async function getMarcas() {
  if (MODO_DEMO) return {}
  const { data, error } = await supabase.from('players').select('id, marca')
  if (error) return {}
  return Object.fromEntries(data.map(p => [p.id, p.marca]))
}

export async function actualizarParticipante(id, campos) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const { error } = await supabase.from('players').update(campos).eq('id', id)
  if (error) throw new Error(error.message)
}

/**
 * Lo que cada uno puede tocar de su propia ficha: cómo sale y con qué cara.
 *
 * Va por la policy `players_edita_su_perfil` (0003); el guardián de 0014 ya
 * impide que por aquí se cuele un cambio de alias, correo o permisos.
 */
export async function actualizarPerfil(playerId, { apodo, avatar_url }) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const campos = {}
  if (apodo !== undefined) campos.apodo = apodo?.trim() || null
  if (avatar_url !== undefined) campos.avatar_url = avatar_url
  const { error } = await supabase.from('players').update(campos).eq('id', playerId)
  if (error) {
    throw new Error(
      error.code === '23505' ? 'Ese apodo ya lo lleva otra persona.'
      : error.code === '23514' ? 'El apodo tiene que tener entre 1 y 24 caracteres.'
      : error.message
    )
  }
}

/**
 * Sube una foto de perfil y la deja puesta en la ficha.
 *
 * Se recorta a un cuadrado pequeño en el propio navegador antes de subirla:
 * la foto sale a 28 píxeles en la clasificación, y bajarse la de 4 MB del
 * móvil de cada compañero cada vez que alguien abre la portada no tiene
 * sentido. Siempre se sobrescribe el mismo archivo (0016 solo deja escribir
 * en la carpeta propia), y el `?v=` obliga a los navegadores a no quedarse
 * con la foto anterior en caché.
 */
export async function subirFoto(playerId, archivo) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  if (!archivo?.type?.startsWith('image/')) throw new Error('Eso no parece una imagen.')

  const blob = await recortarCuadrado(archivo, 256)
  const ruta = `${playerId}/foto.jpg`
  const { error } = await supabase.storage.from('avatares')
    .upload(ruta, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '3600' })
  if (error) throw new Error(error.message)

  const { data } = supabase.storage.from('avatares').getPublicUrl(ruta)
  const url = `${data.publicUrl}?v=${Date.now()}`
  await actualizarPerfil(playerId, { avatar_url: url })
  return url
}

/** Quita la foto: la ficha vuelve a las iniciales y el archivo se borra. */
export async function quitarFoto(playerId) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  await actualizarPerfil(playerId, { avatar_url: null })
  // Si el borrado del archivo falla no pasa nada visible: la ficha ya no
  // apunta a él, y la próxima foto lo sobrescribe.
  await supabase.storage.from('avatares').remove([`${playerId}/foto.jpg`])
}

async function recortarCuadrado(archivo, lado) {
  const url = URL.createObjectURL(archivo)
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('No se ha podido leer la imagen.'))
      i.src = url
    })
    const corte = Math.min(img.naturalWidth, img.naturalHeight)
    const lienzo = document.createElement('canvas')
    lienzo.width = lienzo.height = Math.min(lado, corte)
    lienzo.getContext('2d').drawImage(
      img,
      (img.naturalWidth - corte) / 2, (img.naturalHeight - corte) / 2, corte, corte,
      0, 0, lienzo.width, lienzo.height
    )
    return await new Promise((resolve, reject) =>
      lienzo.toBlob(b => (b ? resolve(b) : reject(new Error('No se ha podido preparar la imagen.'))),
                    'image/jpeg', 0.85)
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function borrarParticipante(id) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const { error } = await supabase.from('players').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

/**
 * Le manda a alguien su enlace de acceso.
 *
 * No hay contraseñas que restablecer: el acceso es por enlace mágico, así que
 * "he perdido la contraseña" se resuelve pidiendo otro enlace. Esto no toca la
 * sesión de quien lo pulsa; solo dispara un correo a la dirección indicada.
 */
export async function enviarEnlaceAcceso(email) {
  if (MODO_DEMO) throw new Error('El modo demo no envía correos.')
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: window.location.origin + window.location.pathname },
  })
  if (error) throw new Error(errorDeCorreo(error))
}

// ---------------------------------------------------------------------------
// Jornadas y partidos
// ---------------------------------------------------------------------------
export async function crearJornada({ season_id, numero, abre_at, cierra_at, precio_override_cents }) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const { data, error } = await supabase.from('rounds')
    .insert({ season_id, numero, abre_at, cierra_at, precio_override_cents })
    .select().single()
  if (error) throw new Error(error.message)

  // Los 15 huecos, para poder rellenar los equipos a mano si LAE no los trae.
  const filas = Array.from({ length: 15 }, (_, i) => ({
    round_id: data.id, orden: i + 1, local: '', visitante: '',
  }))
  const { error: e2 } = await supabase.from('matches').insert(filas)
  if (e2) throw new Error(e2.message)
  return data
}

/**
 * Pone los equipos de una jornada desde el creador rápido.
 *
 * Actualiza los huecos que ya existan y crea los que falten. No toca ni el
 * marcador ni el signo, ni los partidos marcados como sustituidos a mano.
 */
export async function ponerEquipos(roundId, partidos) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const existentes = lanzar(
    await supabase.from('matches').select('id, orden, sustituido_de').eq('round_id', roundId)
  )
  const porOrden = new Map(existentes.map(m => [m.orden, m]))
  const nuevos = []
  for (const p of partidos) {
    const m = porOrden.get(p.orden)
    if (!m) { nuevos.push({ round_id: roundId, orden: p.orden, local: p.local, visitante: p.visitante }); continue }
    if (m.sustituido_de) continue
    const { error } = await supabase.from('matches')
      .update({ local: p.local, visitante: p.visitante }).eq('id', m.id)
    if (error) throw new Error(error.message)
  }
  if (nuevos.length) {
    const { error } = await supabase.from('matches').insert(nuevos)
    if (error) throw new Error(error.message)
  }
}

export async function actualizarJornada(id, campos) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const { error } = await supabase.from('rounds').update(campos).eq('id', id)
  if (error) throw new Error(error.message)
}

export async function borrarJornada(id) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const { error } = await supabase.from('rounds').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

/**
 * Pide a GitHub Actions que sincronice con LAE ahora mismo, en vez de esperar
 * al cron. El token de GitHub nunca toca el navegador: vive cifrado en Vault
 * y es la propia base la que llama por su cuenta (ver 0011).
 */
export async function sincronizarConLae() {
  if (MODO_DEMO) throw new Error('El modo demo no puede lanzar la sincronización.')
  const { data, error } = await supabase.rpc('disparar_sync_lae')
  if (error) throw new Error(error.message)
  return data
}

/**
 * Camino manual para cuando la sincronización automática no puede llegar a
 * LAE (Akamai bloqueando la IP de turno, por ejemplo). El admin ejecuta un
 * comando en la consola del navegador ESTANDO en loteriasyapuestas.es —así
 * el fetch sale desde su propia conexión, no desde un centro de datos, y sin
 * problema de CORS porque el origen coincide— y pega aquí el resultado.
 *
 * A partir de ahí es el mismo proceso que sync-lae.mjs, solo que corriendo
 * en el navegador del admin (ya autenticado) en vez de con service_role:
 * las policies de RLS son las mismas que ya usan crearJornada y
 * guardarPartidos, así que no hace falta ningún permiso especial.
 */
export async function procesarDatosLae({ celebrados = [], proximos = [] }) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')

  const { data: season, error: eSeason } = await supabase
    .from('seasons').select('id').eq('activa', true).single()
  if (eSeason) throw new Error('No hay ninguna temporada activa.')

  async function jornadaPara(laeIdSorteo, laeJornada) {
    const { data: existente } = await supabase
      .from('rounds').select('*').eq('lae_id_sorteo', laeIdSorteo).maybeSingle()
    if (existente) return existente

    const { data: ultima } = await supabase
      .from('rounds').select('numero').eq('season_id', season.id)
      .order('numero', { ascending: false }).limit(1).maybeSingle()

    const { data: nueva, error } = await supabase.from('rounds').insert({
      season_id: season.id, numero: (ultima?.numero ?? 0) + 1,
      lae_id_sorteo: laeIdSorteo, lae_jornada: laeJornada, estado: 'borrador',
    }).select().single()
    if (error) throw new Error(error.message)
    return nueva
  }

  const resumen = []

  for (const crudo of celebrados) {
    const s = normalizarSorteo(crudo)
    if (!esFinDeSemana(s.fecha_sorteo)) {
      resumen.push({ lae_jornada: s.lae_jornada, omitida: 'intersemanal' })
      continue
    }

    const round = await jornadaPara(s.lae_id_sorteo, s.lae_jornada)

    const { data: existentes } = await supabase
      .from('matches').select('orden, sustituido_de').eq('round_id', round.id)
    const protegidos = new Set((existentes ?? []).filter(m => m.sustituido_de).map(m => m.orden))

    const filas = s.partidos.filter(p => !protegidos.has(p.orden)).map(p => ({
      round_id: round.id, orden: p.orden, local: p.local, visitante: p.visitante,
      lae_id_local: p.lae_id_local, lae_id_visitante: p.lae_id_visitante,
      kickoff_at: p.kickoff_at, goles_local: p.goles_local, goles_visitante: p.goles_visitante,
      signo: p.signo, signo_provisional: p.signo_provisional, estado: p.estado,
    }))
    if (filas.length) {
      const { error } = await supabase.from('matches').upsert(filas, { onConflict: 'round_id,orden' })
      if (error) throw new Error(error.message)
    }

    if (round.estado === 'borrador' || round.estado === 'abierta') {
      await supabase.from('rounds').update({ estado: 'cerrada' }).eq('id', round.id)
    }

    const { data: res, error: eRpc } = await supabase.rpc('recalcular_jornada', { p_round_id: round.id })
    if (eRpc) throw new Error(eRpc.message)
    resumen.push({ jornada: round.numero, ...res })
  }

  for (const crudo of proximos.filter(p => p.game_id === 'LAQU')) {
    const p = normalizarProximo(crudo)
    if (!esFinDeSemana(p.fecha_sorteo) || (!p.abre_at && !p.cierra_at)) continue

    const round = await jornadaPara(p.lae_id_sorteo, p.lae_jornada)
    if (round.estado !== 'borrador') continue

    const { error } = await supabase.from('rounds')
      .update({ abre_at: p.abre_at, cierra_at: p.cierra_at, lae_jornada: p.lae_jornada })
      .eq('id', round.id)
    if (error) throw new Error(error.message)
  }

  return resumen
}

/** Guarda equipos, marcadores y signos de una jornada de una sentada. */
export async function guardarPartidos(partidos) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const { error } = await supabase.from('matches').upsert(
    partidos.map(m => ({
      id: m.id, round_id: m.round_id, orden: m.orden,
      local: m.local, visitante: m.visitante,
      goles_local: m.goles_local, goles_visitante: m.goles_visitante,
      signo: m.signo || null,
      // El provisional se deduce del marcador que teclea el admin, no se pide
      // aparte: es lo que permite que la tabla del domingo se mueva mientras
      // LAE aún no ha publicado nada. El oficial se queda como esté.
      //
      // Se deduce para cualquier partido que puntúe, no solo del 1 al 14: el
      // 15 puede estar jugándose como uno normal.
      signo_provisional: m.modo_puntuacion === 'no_puntua'
        ? null
        : signoDeMarcador(m.goles_local, m.goles_visitante),
      modo_puntuacion: m.modo_puntuacion ?? 'normal',
      exige_resultado: !!m.exige_resultado,
      estado: m.estado,
      sustituido_de: m.sustituido_de || null,
    })),
    { onConflict: 'id' }
  )
  if (error) throw new Error(error.message)
}

/**
 * Pide a la base que recalcule. La aritmética del reparto vive en PL/pgSQL y
 * es idempotente, así que corregir un signo mal metido y volver a llamar deja
 * las cuentas bien sin duplicar cuotas ni premios.
 */
export async function recalcularJornada(roundId) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const { data, error } = await supabase.rpc('recalcular_jornada', { p_round_id: roundId })
  if (error) throw new Error(error.message)
  return data
}

// ---------------------------------------------------------------------------
// Boletos
// ---------------------------------------------------------------------------
export async function getBoletosDeJornada(roundId) {
  if (MODO_DEMO) {
    const r = DEMO.rounds.find(x => x.id === roundId)
    const porId = Object.fromEntries(DEMO.jugadores.map(j => [j.id, j]))
    return ok((r?.boletos ?? []).map(b => ({
      ...b, id: `${r.id}-${b.player_id}`, origen: 'excel', players: porId[b.player_id],
    })))
  }
  return lanzar(
    await supabase.from('bets')
      .select('id, player_id, picks, pleno_local, pleno_visitante, estado, origen, players(nombre, alias, apodo)')
      .eq('round_id', roundId)
  )
}

/** Los partidos de una jornada, con cómo puntúa cada uno, para el editor de boletos. */
export async function getPartidosDeJornada(roundId) {
  if (MODO_DEMO) return ok(DEMO.rounds.find(x => x.id === roundId)?.partidos ?? [])
  return lanzar(await supabase.from('matches').select('*').eq('round_id', roundId).order('orden'))
}

export async function guardarBoleto({ id, round_id, player_id, picks, pleno_local, pleno_visitante }) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const fila = {
    round_id, player_id, picks,
    pleno_local: pleno_local || null,
    pleno_visitante: pleno_visitante || null,
    estado: 'confirmada', origen: 'admin',
  }
  const { error } = id
    ? await supabase.from('bets').update(fila).eq('id', id)
    : await supabase.from('bets').upsert(fila, { onConflict: 'round_id,player_id' })
  if (error) throw new Error(error.message)
}

export async function borrarBoleto(id) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const { error } = await supabase.from('bets').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

// ---------------------------------------------------------------------------
// La jornada que se puede jugar ahora
// ---------------------------------------------------------------------------
/**
 * La jornada abierta con sus partidos y, si lo hay, el boleto de quien pregunta.
 *
 * Solo una: en la quiniela de la oficina se juega de una en una, y ofrecer dos
 * a la vez sería una forma cómoda de equivocarse de columna.
 */
export async function getJornadaJugable(playerId) {
  if (MODO_DEMO) {
    // La demo no tiene ninguna jornada 'abierta' —la última está en juego—,
    // así que se finge una con el plazo por delante. Si no, esta pantalla solo
    // se podría ver en su estado "ya no se puede tocar", que es justo el que
    // no hace falta enseñar.
    const r = DEMO.rounds.at(-1)
    return ok({
      round: {
        id: r.id, numero: r.numero + 1, precio_cents: r.precio_cents,
        cierra_at: new Date(Date.now() + 3 * 864e5).toISOString(),
      },
      partidos: r.partidos.map(m => ({ ...m, signo: null, signo_provisional: null })),
      boleto: null,
    })
  }

  const round = lanzar(
    await supabase.from('v_rounds_precio').select('*')
      .eq('estado', 'abierta').order('numero', { ascending: false }).limit(1).maybeSingle()
  )
  if (!round) return null

  const [partidos, boleto] = await Promise.all([
    supabase.from('matches').select('*').eq('round_id', round.id).order('orden').then(lanzar),
    supabase.from('bets').select('*')
      .eq('round_id', round.id).eq('player_id', playerId).maybeSingle().then(lanzar),
  ])
  return { round, partidos, boleto }
}

/**
 * Guarda la columna de quien está jugando.
 *
 * No lleva `player_id` por parámetro a propósito: lo pone quien llama con su
 * propia ficha, y las policies de 0003 comprueban además que coincida con
 * `me()` y que el plazo siga abierto —con el reloj de Postgres, no con el del
 * navegador—. La cuota la apunta sola la base al confirmar (0015).
 */
export async function jugarMiBoleto({ round_id, player_id, picks, pleno_local, pleno_visitante }) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const { error } = await supabase.from('bets').upsert(
    {
      round_id, player_id, picks,
      pleno_local: pleno_local || null,
      pleno_visitante: pleno_visitante || null,
      estado: 'confirmada',
      origen: 'web',   // el esquema solo admite excel | web | admin
    },
    { onConflict: 'round_id,player_id' }
  )
  if (error) throw new Error(error.message)
}

// ---------------------------------------------------------------------------
// Caja
// ---------------------------------------------------------------------------
/**
 * Anota un movimiento de dinero real.
 *
 * Solo tipos 'pago' y 'ajuste': las cuotas y los premios los calcula
 * recalcular_jornada y los rehace en cada liquidación, así que cualquier
 * apunte manual de esos dos tipos se perdería al recalcular.
 */
export async function registrarMovimiento({ player_id, tipo, importe_cents, nota }) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  if (!['pago', 'ajuste'].includes(tipo)) {
    throw new Error('Solo se pueden anotar pagos o ajustes a mano.')
  }
  const { error } = await supabase.from('ledger')
    .insert({ player_id, tipo, importe_cents, nota })
  if (error) throw new Error(error.message)
}

export async function borrarMovimiento(id) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const { error } = await supabase.from('ledger').delete().eq('id', id).in('tipo', ['pago', 'ajuste'])
  if (error) throw new Error(error.message)
}

export async function getMovimientosManuales() {
  if (MODO_DEMO) return ok(DEMO.ledger.filter(l => l.tipo === 'pago'))
  // `ledger` tiene DOS relaciones con `players` (player_id y created_by), así
  // que hay que decirle a PostgREST cuál seguir o da un 300 de ambigüedad.
  return lanzar(
    await supabase.from('ledger')
      .select('id, player_id, tipo, importe_cents, nota, fecha, players!ledger_player_id_fkey(nombre)')
      .in('tipo', ['pago', 'ajuste'])
      .order('fecha', { ascending: false })
  )
}

/**
 * Inserta los boletos de un Excel y recalcula la jornada.
 *
 * `upsert` sobre (round_id, player_id): reimportar el mismo Excel corregido
 * sustituye las columnas en vez de duplicarlas, que es exactamente lo que pasa
 * cuando se detecta una errata después de haber subido el archivo.
 */
/**
 * Mete en la jornada los partidos y los resultados que trae el Excel de la
 * oficina.
 *
 * Crea los partidos que la jornada todavía no tenga (sin renombrar los que
 * ya estén) y pone los resultados del Excel, corrigiendo el signo si el
 * guardado era otro. Con la sincronización de LAE bloqueada (ver
 * docs/lae.md), el Excel es en la práctica de donde salen los resultados.
 */
export async function volcarPartidosDelExcel(roundId, partidos) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const existentes = lanzar(
    await supabase.from('matches').select('id, orden, signo, estado').eq('round_id', roundId)
  )
  const porOrden = new Map(existentes.map(m => [m.orden, m]))

  const nuevos = partidos
    .filter(p => !porOrden.has(p.orden) && p.local && p.visitante)
    .map(p => ({
      round_id: roundId, orden: p.orden, local: p.local, visitante: p.visitante,
      modo_puntuacion: p.orden === 15 ? 'pleno' : 'normal',
      exige_resultado: false,
      signo: p.resultado,
      estado: p.resultado ? 'finalizado' : 'pendiente',
    }))
  if (nuevos.length) {
    const { error } = await supabase.from('matches').insert(nuevos)
    if (error) throw new Error(error.message)
  }

  // Un resultado del Excel distinto del guardado lo corrige: el Excel es la
  // hoja con la que se lleva la quiniela, y corregirlo y volver a subirlo es
  // la forma natural de arreglar un signo mal metido. La base recalcula la
  // jornada sola (0020).
  let conResultado = 0
  for (const p of partidos) {
    const m = porOrden.get(p.orden)
    // Un partido aplazado no recibe resultado: no cuenta, aunque el Excel
    // traiga algo en su fila.
    if (!m || m.estado === 'aplazado' || !p.resultado || m.signo === p.resultado) continue
    const { error } = await supabase.from('matches')
      .update({ signo: p.resultado, estado: 'finalizado' }).eq('id', m.id)
    if (error) throw new Error(error.message)
    conResultado++
  }
  return { creados: nuevos.length, conResultado: conResultado + nuevos.filter(n => n.signo).length }
}

/**
 * Da de alta a quien aparece en el Excel y no existe todavía.
 *
 * El Excel identifica a cada uno por el usuario de su correo, así que con el
 * dominio se reconstruye el correo entero: su cuenta se enlaza sola el día
 * que entre (0012). Sin dominio se dan de alta sin correo: juegan igual y el
 * correo se les puede poner luego en Participantes (y entonces se enlazan
 * solos si ya tenían cuenta). El nombre provisional es ese mismo usuario;
 * para que no salga así en la clasificación, se le pone un apodo después.
 */
export async function altaDesdeExcel(usuarios, dominio = null) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const dom = String(dominio ?? '').trim().replace(/^@/, '')
  if (dom && !/^[^\s@]+\.[^\s@]+$/.test(dom)) throw new Error('Ese dominio no parece válido. Escribe algo como empresa.com, o déjalo vacío para darlos de alta sin correo.')
  const { error } = await supabase.from('players').insert(
    usuarios.map(u => ({ nombre: u, alias: u, email: dom ? `${u}@${dom}` : null }))
  )
  if (error) {
    throw new Error(error.code === '23505'
      ? 'Alguno de ellos ya existe con ese alias o ese correo. Revisa Participantes.'
      : error.message)
  }
}

export async function importarBoletos(roundId, filas, { marcarPagado = false, partidos = null, quitar = [] } = {}) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')

  // Primero los partidos: el trigger de 0017 comprueba la columna contra
  // ellos, y una jornada sin partidos todavía no sabe que el 15 es el pleno.
  const volcado = partidos ? await volcarPartidosDelExcel(roundId, partidos) : null

  const { error } = await supabase.from('bets').upsert(
    filas.map(f => ({
      round_id: roundId,
      player_id: f.jugador.id,
      picks: f.picks,
      estado: 'confirmada',
      origen: 'excel',
    })),
    { onConflict: 'round_id,player_id' }
  )
  if (error) throw new Error(error.message)

  // Lo normal es que quien entrega el boleto ya haya pagado en mano. Se anota
  // el pago ANTES de que exista la cuota (que la crea recalcular_jornada más
  // abajo, y solo cuando estén los 14 signos): al llegar la cuota, se
  // cancelan solas y el saldo queda en 0. No hay restricción de unicidad en
  // la base para 'pago' —a diferencia de cuota y premio—, así que aquí se
  // comprueba a mano quién ya tiene uno anotado, para que reimportar el mismo
  // Excel no duplique el pago.
  if (marcarPagado && filas.length) {
    const { data: round } = await supabase.from('v_rounds_precio')
      .select('precio_cents, numero').eq('id', roundId).single()
    if (round) {
      const { data: yaPagados } = await supabase.from('ledger')
        .select('player_id').eq('round_id', roundId).eq('tipo', 'pago')
      const tienen = new Set((yaPagados ?? []).map(p => p.player_id))
      const pendientes = filas.filter(f => !tienen.has(f.jugador.id))

      if (pendientes.length) {
        const { error: eLedger } = await supabase.from('ledger').insert(
          pendientes.map(f => ({
            player_id: f.jugador.id,
            round_id: roundId,
            tipo: 'pago',
            importe_cents: round.precio_cents,
            nota: `Pago en mano · jornada ${round.numero}`,
          }))
        )
        if (eLedger) throw new Error(eLedger.message)
      }
    }
  }

  // Al corregir: los boletos que venían de un Excel anterior y en el nuevo ya
  // no están. Se va su cuota sola (0015), y también el pago en mano que
  // apuntó aquella importación, que era la otra mitad del mismo apunte. Los
  // pagos anotados a mano en la Caja no se tocan.
  if (quitar.length) {
    const { error: eBorrar } = await supabase.from('bets').delete()
      .eq('round_id', roundId).in('id', quitar.map(b => b.id))
    if (eBorrar) throw new Error(eBorrar.message)
    const { error: ePagos } = await supabase.from('ledger').delete()
      .eq('round_id', roundId).eq('tipo', 'pago')
      .in('player_id', quitar.map(b => b.player_id))
      .like('nota', 'Pago en mano · jornada%')
    if (ePagos) throw new Error(ePagos.message)
  }

  // La liquidación no se hace aquí: se pide a la base, que es la autoridad.
  // Si aún faltan signos oficiales, no repartirá nada y no pasa nada.
  const { data, error: eRpc } = await supabase.rpc('recalcular_jornada', { p_round_id: roundId })
  if (eRpc) throw new Error(eRpc.message)
  return { ...data, volcado }
}

// ---------------------------------------------------------------------------
// Realtime · la clasificación se mueve sola mientras se juega
// ---------------------------------------------------------------------------
export function suscribirseAJornada(roundId, alCambiar) {
  if (MODO_DEMO || !supabase) return () => {}

  const canal = supabase
    .channel(`jornada-${roundId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'matches', filter: `round_id=eq.${roundId}` }, alCambiar)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'round_scores', filter: `round_id=eq.${roundId}` }, alCambiar)
    .subscribe()

  return () => supabase.removeChannel(canal)
}

// ---------------------------------------------------------------------------
// La grada: el chat (0031)
// ---------------------------------------------------------------------------

// En la edición de muestra la conversación vive solo en esta pestaña.
const chatDemo = (() => {
  const j = DEMO.jugadores
  const rondas = [...DEMO.rounds].sort((a, b) => b.numero - a.numero)
  const [actual, anterior] = rondas
  const hace = (min) => new Date(Date.now() - min * 60000).toISOString()
  const m = (i, quien, ronda, min, texto) => ({
    id: `demo-${i}`, player_id: quien.id, round_id: ronda?.id ?? null, created_at: hace(min), texto,
  })
  return [
    m(1, j[1], anterior, 60 * 50, '¿Quién se ha atrevido con la X del Getafe? 👀'),
    m(2, j[2], anterior, 60 * 49, 'Yo. Y no me arrepiento de nada.'),
    m(3, j[0], anterior, 60 * 30, 'Doce aciertos y el pleno al revés. Como siempre 🫠'),
    m(4, j[3], actual, 60 * 20, 'Nueva jornada, nueva ilusión ⚽🔥'),
    m(5, j[1], actual, 60 * 3, 'El bote ya da para cena de equipo, ¿no?'),
    m(6, j[4], actual, 25, 'Si gano invito yo a churros 🍩'),
  ]
})()

function conAutorYJornada(filas, jugadores, rondas) {
  const porJugador = Object.fromEntries(jugadores.map(p => [p.id, p]))
  const porRonda = Object.fromEntries(rondas.map(r => [r.id, r.numero]))
  return filas.map(f => ({
    ...f,
    nombre: nombreVisible(porJugador[f.player_id]),
    avatar_url: porJugador[f.player_id]?.avatar_url ?? null,
    jornada: f.jornada ?? porRonda[f.round_id] ?? null,
  }))
}

/**
 * Los últimos mensajes, del más antiguo al más nuevo. `antesDe` (una fecha)
 * pide los anteriores a esa, para «Ver mensajes anteriores».
 */
export async function getChat({ antesDe = null, limite = 100 } = {}) {
  if (MODO_DEMO) {
    const filas = chatDemo.filter(m => !antesDe || m.created_at < antesDe).slice(-limite)
    return conAutorYJornada(filas, DEMO.jugadores, DEMO.rounds)
  }
  let q = supabase.from('chat_mensajes')
    .select('id, player_id, round_id, texto, created_at, players(nombre, apodo, avatar_url), rounds(numero)')
    .order('created_at', { ascending: false })
    .limit(limite)
  if (antesDe) q = q.lt('created_at', antesDe)
  const { data, error } = await q
  if (error) {
    throw new Error(/chat_mensajes|schema cache/i.test(error.message)
      ? 'Falta ejecutar en Supabase la migración 0031 (la grada).'
      : error.message)
  }
  return data.reverse().map(f => ({
    id: f.id, player_id: f.player_id, round_id: f.round_id, texto: f.texto, created_at: f.created_at,
    nombre: nombreVisible(f.players), avatar_url: f.players?.avatar_url ?? null, jornada: f.rounds?.numero ?? null,
  }))
}

export async function enviarAlChat(playerId, texto) {
  const limpio = String(texto ?? '').trim()
  if (!limpio) return
  if (limpio.length > 500) throw new Error('Como mucho 500 caracteres.')
  if (MODO_DEMO) {
    const ultima = [...DEMO.rounds].sort((a, b) => b.numero - a.numero)[0]
    chatDemo.push({ id: `demo-${Date.now()}`, player_id: playerId, round_id: ultima?.id ?? null, created_at: new Date().toISOString(), texto: limpio })
    return
  }
  const { error } = await supabase.from('chat_mensajes').insert({ player_id: playerId, texto: limpio })
  if (error) throw new Error(error.message)
}

export async function borrarDelChat(id) {
  if (MODO_DEMO) {
    const i = chatDemo.findIndex(m => m.id === id)
    if (i >= 0) chatDemo.splice(i, 1)
    return
  }
  const { error } = await supabase.from('chat_mensajes').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

/** Avisa de cualquier mensaje nuevo o borrado. Devuelve la función para dejar de escuchar. */
export function escucharChat(alCambiar) {
  if (MODO_DEMO) return () => {}
  const canal = supabase
    .channel(`la-grada-${Math.random().toString(36).slice(2)}`)   // uno por quien escucha
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_mensajes' }, alCambiar)
    .subscribe()
  return () => { supabase.removeChannel(canal) }
}

/** Cuántos mensajes de otros hay desde `desde` (para el aviso del menú). */
export async function contarChatDesde(desde, playerId) {
  if (MODO_DEMO) return chatDemo.filter(m => m.created_at > desde && m.player_id !== playerId).length
  let q = supabase.from('chat_mensajes').select('id', { count: 'exact', head: true }).gt('created_at', desde)
  if (playerId) q = q.neq('player_id', playerId)
  const { count, error } = await q
  return error ? 0 : (count ?? 0)
}

// ---------------------------------------------------------------------------
// El muñeco, los puntos y la tienda (0034)
// ---------------------------------------------------------------------------
// En la demo la tienda funciona de verdad, pero solo en memoria: se puede
// comprar y vestir el muñeco para probarlo, y al recargar vuelve a empezar.
const tiendaDemo = {
  puntos: 25,
  tengo: new Set(['gorro_papa_noel', 'playeros']),
  movimientos: [
    { id: 'd2', cantidad: -8, motivo: 'Compra: Gorro de Papá Noel', created_at: '2026-12-27T10:00:00Z' },
    { id: 'd3', cantidad: -5, motivo: 'Compra: Playeros', created_at: '2026-12-27T10:01:00Z' },
    { id: 'd1', cantidad: 38, motivo: 'Regalo de Navidad', created_at: '2026-12-24T09:00:00Z' },
  ],
}

/**
 * Lo que hace falta para la tienda de alguien: sus puntos, lo que tiene y
 * el historial de puntos. Si la base todavía no tiene 0034, `disponible` es
 * false y la pantalla lo explica en vez de romperse.
 */
export async function getMiTienda(playerId) {
  if (MODO_DEMO) {
    return { disponible: true, puntos: tiendaDemo.puntos, tengo: new Set(tiendaDemo.tengo), movimientos: [...tiendaDemo.movimientos] }
  }
  const [puntos, inventario, movimientos] = await Promise.all([
    supabase.from('v_puntos').select('puntos').eq('player_id', playerId).maybeSingle(),
    supabase.from('inventario').select('articulo_id').eq('player_id', playerId),
    supabase.from('puntos_movimientos').select('id, cantidad, motivo, created_at')
      .eq('player_id', playerId).order('created_at', { ascending: false }).limit(50),
  ])
  const falta = [puntos, inventario, movimientos].find(r => r.error)
  if (falta) {
    if (/v_puntos|inventario|puntos_movimientos|does not exist|schema cache/i.test(falta.error.message)) {
      return { disponible: false, puntos: 0, tengo: new Set(), movimientos: [] }
    }
    throw new Error(falta.error.message)
  }
  return {
    disponible: true,
    puntos: puntos.data?.puntos ?? 0,
    tengo: new Set(inventario.data.map(i => i.articulo_id)),
    movimientos: movimientos.data,
  }
}

/** Compra un artículo. Devuelve los puntos que quedan. */
export async function comprarArticulo(articuloId, { nombre, precio } = {}) {
  if (MODO_DEMO) {
    if (tiendaDemo.tengo.has(articuloId)) throw new Error(`Ya tienes «${nombre}»`)
    if (tiendaDemo.puntos < precio) throw new Error(`No te llega: «${nombre}» cuesta ${precio} puntos y tienes ${tiendaDemo.puntos}`)
    tiendaDemo.puntos -= precio
    tiendaDemo.tengo.add(articuloId)
    tiendaDemo.movimientos.unshift({ id: `d${Date.now()}`, cantidad: -precio, motivo: `Compra: ${nombre}`, created_at: new Date().toISOString() })
    return tiendaDemo.puntos
  }
  const { data, error } = await supabase.rpc('comprar_articulo', { p_articulo: articuloId })
  if (error) throw new Error(error.message)
  return data
}

/** Guarda cómo va vestido el muñeco de alguien (solo lo que no es de serie). */
export async function guardarMuneco(playerId, muneco) {
  if (MODO_DEMO) {
    const j = DEMO.jugadores.find(x => x.id === playerId)
    if (j) j.muneco = muneco
    return
  }
  const { error } = await supabase.from('players').update({ muneco }).eq('id', playerId)
  if (error) throw new Error(error.message)
}

/**
 * Todos los participantes activos con su muñeco, en el orden de la
 * clasificación; quien aún no ha jugado ninguna jornada terminada, al final.
 */
export async function getPlantilla(seasonId) {
  const tabla = await getClasificacion(seasonId)
  const jugadores = MODO_DEMO
    ? DEMO.jugadores.map(j => ({ ...j, activo: true }))
    : lanzar(await conMuneco(extra => supabase.from('players').select(`id, nombre, apodo, avatar_url, activo${extra}`)))
  const porId = Object.fromEntries(jugadores.map(j => [j.id, j]))
  const clasificados = tabla
    .filter(f => porId[f.player_id]?.activo !== false)
    .map((f, i) => ({ ...f, puesto: i + 1, muneco: porId[f.player_id]?.muneco ?? null }))
  const vistos = new Set(clasificados.map(f => f.player_id))
  const resto = jugadores
    .filter(j => j.activo && !vistos.has(j.id))
    .map(j => ({ player_id: j.id, nombre: nombreVisible(j), avatar_url: j.avatar_url, muneco: j.muneco ?? null, puesto: null, aciertos_total: 0 }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  return [...clasificados, ...resto]
}

// --- Lo que hace el administrador ------------------------------------------
/** Puntos de todos, para el panel. Vacío si falta 0034. */
export async function getPuntosDeTodos() {
  if (MODO_DEMO) return Object.fromEntries(DEMO.jugadores.map((j, i) => [j.id, i === 0 ? tiendaDemo.puntos : 10 + i * 3]))
  const { data, error } = await supabase.from('v_puntos').select('player_id, puntos')
  if (error) return {}
  return Object.fromEntries(data.map(f => [f.player_id, f.puntos]))
}

/** Da puntos a alguien, o a todos los activos si `playerId` es null. */
export async function darPuntos(playerId, cantidad, motivo) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const { data, error } = await supabase.rpc('admin_dar_puntos', {
    p_player: playerId, p_cantidad: cantidad, p_motivo: motivo,
  })
  if (error) throw new Error(error.message)
  return data
}

export async function regalarArticulo(playerId, articuloId) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const { error } = await supabase.rpc('admin_regalar_articulo', { p_player: playerId, p_articulo: articuloId })
  if (error) throw new Error(error.message)
}

// ---------------------------------------------------------------------------
// Noticias de la portada (0035)
// ---------------------------------------------------------------------------
/**
 * Las noticias, la última primero. Al público solo le llegan las publicadas
 * (lo filtra la base); el administrador recibe también los borradores.
 * Vacío si falta 0035, para que la portada no se rompa.
 */
export async function getNoticias({ limite = 20 } = {}) {
  if (MODO_DEMO) return ok(NOTICIAS_DEMO.slice(0, limite))
  const { data, error } = await supabase.from('noticias')
    .select('id, antetitulo, titulo, cuerpo, publicada, publicada_at, created_at, updated_at')
    .order('publicada_at', { ascending: false, nullsFirst: true })
    .order('created_at', { ascending: false })
    .limit(limite)
  if (error) {
    if (/noticias|does not exist|schema cache/i.test(error.message)) return []
    throw new Error(error.message)
  }
  return data
}

export async function guardarNoticia({ id, antetitulo, titulo, cuerpo, publicada }) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const fila = { antetitulo: antetitulo?.trim() || null, titulo: titulo.trim(), cuerpo, publicada }
  const { error } = id
    ? await supabase.from('noticias').update(fila).eq('id', id)
    : await supabase.from('noticias').insert(fila)
  if (error) throw new Error(error.message)
}

export async function borrarNoticia(id) {
  if (MODO_DEMO) throw new Error('El modo demo no escribe en ninguna base de datos.')
  const { error } = await supabase.from('noticias').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

/** Cómo va vestido el muñeco de alguien. `{}` si falta 0034 o no tiene nada. */
export async function getMuneco(playerId) {
  if (MODO_DEMO) return DEMO.jugadores.find(j => j.id === playerId)?.muneco ?? {}
  const { data, error } = await supabase.from('players').select('muneco').eq('id', playerId).maybeSingle()
  return error ? {} : (data?.muneco ?? {})
}
