// ===========================================================================
// El muñeco de cada participante y la tienda de complementos.
//
// Cada uno tiene un muñeco que de serie lleva camiseta y pantalón corto negro.
// Lo básico —tono de piel, peinado, color de pelo, color de la camiseta,
// barba— se elige gratis. Todo lo demás se compra en la tienda con puntos:
// sombreros y coronas (que salen también encima de la foto en el ranking),
// gafas, jerséis, pantalones, playeros, algo en la mano y algo a la espalda.
//
// Este catálogo es la fuente de verdad de la web. La base de datos tiene una
// copia (0034, tabla `tienda_articulos`) porque es ella la que cobra y la que
// comprueba que nadie se ponga algo que no ha comprado; un test vigila que
// las dos digan lo mismo. Los dibujos están en src/components/Muneco.jsx.
// ===========================================================================

/** Los huecos del muñeco, en el orden en que se enseñan en la tienda. */
export const HUECOS = [
  { id: 'cabeza',  txt: 'Cabeza',   nota: 'Sale también encima de tu foto' },
  { id: 'cara',    txt: 'Cara' },
  { id: 'torso',   txt: 'Arriba' },
  { id: 'piernas', txt: 'Abajo' },
  { id: 'pies',    txt: 'Pies' },
  { id: 'mano',    txt: 'En la mano' },
  { id: 'espalda', txt: 'A la espalda' },
]

const a = (id, hueco, nombre, precio, nota) => ({ id, hueco, nombre, precio, nota })

/**
 * Los precios están pensados para el reparto de puntos que vendrá (uno por
 * jugar, más por quedar arriba): lo corriente cuesta un par de jornadas; lo
 * legendario, media temporada.
 */
export const ARTICULOS = [
  // --- Cabeza -------------------------------------------------------------
  a('gorro_lana',        'cabeza', 'Gorro de lana con pompón', 4),
  a('orejas_gato',       'cabeza', 'Orejas de gato', 5),
  a('diadema_flores',    'cabeza', 'Diadema de flores', 6),
  a('gorra_helice',      'cabeza', 'Gorra con hélice', 7, 'Para pensar las X más deprisa'),
  a('cono',              'cabeza', 'Cono de obra', 6, 'Zona en obras: no molestar el domingo'),
  a('gorro_cocinero',    'cabeza', 'Gorro de cocinero', 8, 'El que cocina las columnas'),
  a('gorro_papa_noel',   'cabeza', 'Gorro de Papá Noel', 8),
  a('cuernos_reno',      'cabeza', 'Cuernos de reno', 9),
  a('bombilla',          'cabeza', 'Bombilla de idea', 9, 'Se enciende con cada acierto'),
  a('gorra_quiniela',    'cabeza', 'Gorra de la Quiniela', 10),
  a('nube_lluvia',       'cabeza', 'Nube con lluvia', 10, 'Para los domingos de tres aciertos'),
  a('chistera',          'cabeza', 'Chistera', 12),
  a('casco_vikingo',     'cabeza', 'Casco vikingo', 14),
  a('cuerno_unicornio',  'cabeza', 'Cuerno de unicornio', 15, 'Tan raro como un pleno'),
  a('laurel',            'cabeza', 'Corona de laurel', 18, 'Para quien gana una jornada'),
  a('aureola',           'cabeza', 'Aureola', 20, 'Nunca ha fallado un 1 fijo'),
  a('corona',            'cabeza', 'Corona de oro', 30, 'La de quien manda en la oficina'),

  // --- Cara ---------------------------------------------------------------
  a('nariz_payaso',      'cara', 'Nariz de payaso', 3),
  a('gafas_pasta',       'cara', 'Gafas de pasta', 4, 'Para ver mejor los partidos'),
  a('pintura_hincha',    'cara', 'Pintura de hincha', 5),
  a('gafas_sol',         'cara', 'Gafas de sol', 6),
  a('parche_pirata',     'cara', 'Parche de pirata', 7),
  a('gafas_corazon',     'cara', 'Gafas de corazón', 8),
  a('antifaz',           'cara', 'Antifaz', 9),
  a('monoculo',          'cara', 'Monóculo', 12),

  // --- Arriba -------------------------------------------------------------
  a('marinero',          'torso', 'Camiseta de rayas', 4),
  a('arbitro',           'torso', 'Camiseta de árbitro', 5, 'Para pitar los fueras de juego de la oficina'),
  a('equipacion_15',     'torso', 'Equipación de la Quiniela', 6),
  a('sudadera',          'torso', 'Sudadera con capucha', 7),
  a('chandal_chaqueta',  'torso', 'Chaqueta de chándal', 8),
  a('jersey_rombos',     'torso', 'Jersey de rombos', 8),
  a('hawaiana',          'torso', 'Camisa hawaiana', 9),
  a('jersey_navideno',   'torso', 'Jersey navideño', 10),
  a('bata',              'torso', 'Bata de científico', 11, 'Estudia las estadísticas'),
  a('traje',             'torso', 'Chaqueta y corbata', 14),
  a('camiseta_bote',     'torso', 'Camiseta dorada del bote', 25, 'Solo para quien sueña con el pleno'),

  // --- Abajo --------------------------------------------------------------
  a('bermudas_flores',   'piernas', 'Bermudas de flores', 4),
  a('vaqueros',          'piernas', 'Vaqueros', 5),
  a('chandal',           'piernas', 'Pantalón de chándal', 5),
  a('pijama',            'piernas', 'Pantalón de pijama', 6, 'Para ver el partido del domingo'),
  a('traje_pantalon',    'piernas', 'Pantalón de traje', 8),
  a('falda_escocesa',    'piernas', 'Falda escocesa', 9),
  a('mallas_arcoiris',   'piernas', 'Mallas arcoíris', 12),

  // --- Pies ---------------------------------------------------------------
  a('chanclas',          'pies', 'Chanclas con calcetines', 3),
  a('playeros',          'pies', 'Playeros', 5),
  a('botas_agua',        'pies', 'Botas de agua', 6),
  a('zapatos',           'pies', 'Zapatos de domingo', 7),
  a('botas_futbol',      'pies', 'Botas de fútbol', 8),
  a('zapatillas_conejo', 'pies', 'Zapatillas de conejito', 10),

  // --- En la mano ---------------------------------------------------------
  a('boleto',            'mano', 'Boleto de la quiniela', 3),
  a('taza_cafe',         'mano', 'Taza de café', 4, 'La de la máquina, el lunes'),
  a('turron',            'mano', 'Tableta de turrón', 5),
  a('balon',             'mano', 'Balón', 6),
  a('megafono',          'mano', 'Megáfono', 9, 'Para recordar quién ganó'),
  a('copa',              'mano', 'Copa de campeón', 20),

  // --- A la espalda -------------------------------------------------------
  a('capa',              'espalda', 'Capa de superhéroe', 12),
  a('alas_angel',        'espalda', 'Alas de ángel', 16),
  a('capa_oro',          'espalda', 'Capa dorada', 28),
]

export const ARTICULO = Object.fromEntries(ARTICULOS.map(x => [x.id, x]))

// ---------------------------------------------------------------------------
// Lo que se elige gratis
// ---------------------------------------------------------------------------
export const PIELES = [
  { id: 'p1', color: '#f6dcc8' }, { id: 'p2', color: '#efc4a2' }, { id: 'p3', color: '#dca582' },
  { id: 'p4', color: '#b97f58' }, { id: 'p5', color: '#8d5c3e' }, { id: 'p6', color: '#5f3c28' },
]

export const PEINADOS = [
  { id: 'corto', txt: 'Corto' }, { id: 'pinchos', txt: 'De punta' }, { id: 'raya', txt: 'Con raya' },
  { id: 'rizos', txt: 'Rizos' }, { id: 'largo', txt: 'Largo' }, { id: 'coleta', txt: 'Coleta' },
  { id: 'mono', txt: 'Moño' }, { id: 'calvo', txt: 'Sin pelo' },
]

export const COLORES_PELO = [
  { id: 'negro', color: '#2a211d' }, { id: 'castano', color: '#6a4127' }, { id: 'rubio', color: '#d8b05a' },
  { id: 'pelirrojo', color: '#b4522a' }, { id: 'canoso', color: '#a7a39c' }, { id: 'azul', color: '#3a6bd0' },
  { id: 'rosa', color: '#de78a4' },
]

export const CAMISETAS = [
  { id: 'blanca', color: '#f4f2ec' }, { id: 'gris', color: '#9aa0a6' }, { id: 'roja', color: '#c4382a' },
  { id: 'azul', color: '#2f5fb3' }, { id: 'verde', color: '#2f7a52' }, { id: 'amarilla', color: '#e8b931' },
  { id: 'negra', color: '#2b2b2b' },
]

export const BARBAS = [
  { id: 'ninguna', txt: 'Nada' }, { id: 'bigote', txt: 'Bigote' },
  { id: 'perilla', txt: 'Perilla' }, { id: 'barba', txt: 'Barba' },
]

/** Lo que lleva un muñeco que nadie ha tocado. */
export const MUNECO_BASE = {
  piel: 'p2', pelo: 'corto', colorPelo: 'castano', camiseta: 'blanca', barba: 'ninguna',
}

const idsDe = (lista) => new Set(lista.map(x => x.id))
const OPCIONES_GRATIS = {
  piel: idsDe(PIELES), pelo: idsDe(PEINADOS), colorPelo: idsDe(COLORES_PELO),
  camiseta: idsDe(CAMISETAS), barba: idsDe(BARBAS),
}

/**
 * El muñeco tal como se dibuja: lo guardado encima de lo de serie, y fuera
 * todo lo que no se entienda (un artículo que ya no existe, un hueco
 * equivocado). Nunca falla: un muñeco raro en la base sale de serie, no
 * rompe la portada.
 */
export function normalizarMuneco(guardado) {
  const m = { ...MUNECO_BASE }
  if (!guardado || typeof guardado !== 'object') return m
  for (const [clave, ids] of Object.entries(OPCIONES_GRATIS)) {
    if (ids.has(guardado[clave])) m[clave] = guardado[clave]
  }
  for (const { id: hueco } of HUECOS) {
    const art = ARTICULO[guardado[hueco]]
    if (art && art.hueco === hueco) m[hueco] = art.id
  }
  return m
}

/**
 * Lo que se guarda: solo lo que no es de serie y solo artículos que se
 * tienen. `tengo` es un Set de ids de artículos comprados.
 */
export function paraGuardar(muneco, tengo) {
  const m = normalizarMuneco(muneco)
  const fuera = {}
  for (const clave of Object.keys(OPCIONES_GRATIS)) {
    if (m[clave] !== MUNECO_BASE[clave]) fuera[clave] = m[clave]
  }
  for (const { id: hueco } of HUECOS) {
    const art = ARTICULO[m[hueco]]
    if (art && (art.precio === 0 || tengo.has(art.id))) fuera[hueco] = art.id
  }
  return fuera
}

/** Qué se puede hacer con un artículo en la tienda. */
export function estadoEnTienda(articulo, { tengo, puntos }) {
  if (tengo.has(articulo.id)) return 'tuyo'
  if (puntos >= articulo.precio) return 'comprable'
  return 'caro'
}
