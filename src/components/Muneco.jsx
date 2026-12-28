import { useId } from 'react'
import {
  normalizarMuneco, PIELES, COLORES_PELO, CAMISETAS,
} from '../lib/tienda.js'

// ===========================================================================
// El muñeco: dibujado en SVG, sin imágenes de fuera.
//
// Todo está en un mismo sistema de coordenadas (la cabeza, un círculo de
// radio 21 con centro en 50,34; los pies, sobre y=150) y cada complemento
// es un trozo de SVG que se pinta en su capa: lo de la espalda detrás de
// todo; el sombrero, encima de todo.
//
//   cabeza  centro (50,34) r 21 · ojos (42,35) y (58,35) · nariz (50,40)
//   torso   x 31–69, y 58–100 · brazos x 21–31 y 69–79 · manos (26,100) (74,100)
//   piernas x 36–47 y 53–64, y 112–147 · pies alrededor de (41,148) y (59,148)
// ===========================================================================

const VISTA = { x: -12, y: -16, an: 124, al: 180 }

const color = (lista, id) => (lista.find(x => x.id === id) ?? lista[0]).color

// --- Formas que se repiten ---------------------------------------------------
const TORSO = 'M31 66 Q31 58 39 58 L61 58 Q69 58 69 66 L69 100 L31 100 Z'
const SHORTS = 'M31 97 L69 97 L69 115 L52 115 L50 107 L48 115 L31 115 Z'
const LARGOS = 'M31 97 L69 97 L67 147 L52.5 147 L50 108 L47.5 147 L33 147 Z'
const espejo = 'translate(100 0) scale(-1 1)'

const Torso = ({ fill, stroke }) => <path d={TORSO} fill={fill} stroke={stroke} strokeWidth={stroke ? 0.8 : 0} />
const MangasCortas = ({ fill, borde }) => (
  <>
    {[20.5, 67.5].map(x => <rect key={x} x={x} y={59} width={12} height={16} rx={4.5} fill={fill} />)}
    {borde && [20.5, 67.5].map(x => <rect key={`b${x}`} x={x} y={72} width={12} height={3} fill={borde} />)}
  </>
)
const MangasLargas = ({ fill, puno }) => (
  <>
    {[20.5, 67.5].map(x => <rect key={x} x={x} y={59} width={12} height={38} rx={5} fill={fill} />)}
    {puno && [20.5, 67.5].map(x => <rect key={`p${x}`} x={x} y={92} width={12} height={5} rx={2} fill={puno} />)}
  </>
)
const CuelloRedondo = ({ piel, ribete }) => (
  <path d="M43.5 58 Q50 66 56.5 58 Z" fill={piel} stroke={ribete} strokeWidth={ribete ? 1.4 : 0} />
)

/** Un pie mirando a la izquierda; el derecho es su reflejo. */
const Pie = ({ children }) => (
  <>
    <g>{children}</g>
    <g transform={espejo}>{children}</g>
  </>
)
const ZAPATO = 'M48 151 L48 145.5 Q48 142.5 45 142.5 L38 142.5 Q32 144 31.5 148.5 L31.5 151 Z'

/** Lo que se pinta dentro de la forma de algo (rayas, cuadros…). */
const Recortado = ({ id, forma, children }) => (
  <>
    <clipPath id={id}><path d={forma} /></clipPath>
    <g clipPath={`url(#${id})`}>{children}</g>
  </>
)

const corazon = (cx, cy, s) =>
  `M${cx} ${cy + s * 0.9} C${cx - s * 1.6} ${cy - s * 0.2} ${cx - s * 0.7} ${cy - s * 1.3} ${cx} ${cy - s * 0.4} ` +
  `C${cx + s * 0.7} ${cy - s * 1.3} ${cx + s * 1.6} ${cy - s * 0.2} ${cx} ${cy + s * 0.9} Z`

const flor = (x, y, c, r = 2.2) => (
  <g key={`${x}-${y}`}>
    {[0, 72, 144, 216, 288].map(g => (
      <circle key={g} cx={x + Math.cos(g * Math.PI / 180) * r} cy={y + Math.sin(g * Math.PI / 180) * r} r={r * 0.75} fill={c} />
    ))}
    <circle cx={x} cy={y} r={r * 0.5} fill="#f6d34a" />
  </g>
)

// --- Los peinados: lo que va detrás de la cabeza y lo que va delante ---------
const FLEQUILLO = 'M28.5 34 C27 18 38 11 50 11 C62 11 73 18 71.5 34 C68 26 60 22 50 22 C40 22 32 26 28.5 34 Z'
const PEINADOS = {
  corto:   { delante: (c) => <path d={FLEQUILLO} fill={c} /> },
  pinchos: { delante: (c) => <path d="M29 33 L28 19 L35 22 L36 9 L43 16 L50 5 L57 16 L64 9 L65 22 L72 19 L71 33 C66 25 60 22 50 22 C40 22 34 25 29 33 Z" fill={c} /> },
  raya:    { delante: (c) => <path d="M28.5 36 C26 17 38 10 52 11 C64 12 74 20 71.5 36 C70 28 66 24 60 23 C52 22 44 25 38 21 C34 26 31 30 28.5 36 Z" fill={c} /> },
  rizos: {
    delante: (c) => (
      <g fill={c}>
        <path d="M30 30 Q50 4 70 30 Z" />
        {[190, 210, 230, 250, 270, 290, 310, 330, 350].map(g => (
          <circle key={g} cx={50 + Math.cos(g * Math.PI / 180) * 21} cy={32 + Math.sin(g * Math.PI / 180) * 20} r={6.5} />
        ))}
      </g>
    ),
  },
  largo: {
    atras: (c) => <path d="M27 32 C27 12 73 12 73 32 L76 70 Q50 76 24 70 Z" fill={c} />,
    delante: (c) => <path d="M28 36 C26 16 38 10 50 10 C62 10 74 16 72 36 L72 52 L68 52 L68 32 C62 24 56 22 50 22 C44 22 38 24 32 32 L32 52 L28 52 Z" fill={c} />,
  },
  coleta: {
    atras: (c) => (
      <g>
        <ellipse cx={76} cy={34} rx={7} ry={13} transform="rotate(25 76 34)" fill={c} />
        <circle cx={70} cy={26} r={2.6} fill="#c4382a" />
      </g>
    ),
    delante: (c) => <path d={FLEQUILLO} fill={c} />,
  },
  mono: {
    delante: (c) => (
      <g fill={c}>
        <circle cx={50} cy={9} r={8} />
        <path d={FLEQUILLO} />
      </g>
    ),
  },
  calvo: { delante: () => <ellipse cx={43} cy={19} rx={5} ry={2} fill="#fff" opacity={0.35} /> },
}

const BARBAS = {
  ninguna: () => null,
  bigote:  (c) => <path d="M42 42.5 Q46 39.5 50 41.5 Q54 39.5 58 42.5 Q54 44.5 50 43 Q46 44.5 42 42.5 Z" fill={c} />,
  perilla: (c) => <path d="M46 48 Q50 51 54 48 L53 53 Q50 56 47 53 Z" fill={c} />,
  barba:   (c) => <path d="M29.5 36 Q30 52 40 54 Q50 58 60 54 Q70 52 70.5 36 Q68 46 60 47 Q55 44 50 46 Q45 44 40 47 Q32 46 29.5 36 Z" fill={c} />,
}

// ===========================================================================
// Los complementos de la tienda. La clave es el id de src/lib/tienda.js; un
// test comprueba que no falte ninguno. `x` trae los colores del muñeco
// (piel, pelo) y un id único para los recortes.
// ===========================================================================
const DIBUJOS = {
  // --- Cabeza ---------------------------------------------------------------
  gorro_lana: () => (
    <g>
      <path d="M28 30 Q28 8 50 8 Q72 8 72 30 Z" fill="#2f5fb3" />
      {[36, 43, 50, 57, 64].map(x => <line key={x} x1={x} y1={12} x2={x} y2={26} stroke="#24497f" strokeWidth={1.2} />)}
      <rect x={27} y={24} width={46} height={8} rx={3.5} fill="#24497f" />
      <circle cx={50} cy={6} r={5.5} fill="#f4f2ec" />
    </g>
  ),
  orejas_gato: (x) => (
    <g>
      <path d="M30 24 L32 3 L46 15 Z" fill={x.pelo} />
      <path d="M70 24 L68 3 L54 15 Z" fill={x.pelo} />
      <path d="M33.5 19 L34.5 9 L42 15 Z" fill="#f1a7b8" />
      <path d="M66.5 19 L65.5 9 L58 15 Z" fill="#f1a7b8" />
    </g>
  ),
  diadema_flores: () => (
    <g>
      <path d="M29 27 Q50 4 71 27" stroke="#7aa35a" strokeWidth={2.6} fill="none" />
      {flor(35, 17, '#ef8fb1', 2.6)}{flor(43, 11, '#ffffff', 2.6)}{flor(50, 9, '#b38bd9', 2.8)}
      {flor(57, 11, '#ffffff', 2.6)}{flor(65, 17, '#ef8fb1', 2.6)}
    </g>
  ),
  gorra_helice: () => (
    <g>
      <rect x={49} y={-2} width={2} height={12} fill="#555" />
      <ellipse cx={41} cy={-2} rx={9} ry={2.2} fill="#2f5fb3" />
      <ellipse cx={59} cy={-2} rx={9} ry={2.2} fill="#c4382a" />
      <circle cx={50} cy={-2} r={1.8} fill="#e8b931" />
      <path d="M28 28 Q28 9 50 9 Q72 9 72 28 Z" fill="#e8b931" />
      <path d="M50 9 Q62 9 72 28 L50 28 Z" fill="#c4382a" />
      <path d="M28 28 Q50 24 72 28 Q50 33 28 28 Z" fill="#2f5fb3" />
    </g>
  ),
  cono: () => (
    <g>
      <path d="M37 18 L47 -14 L53 -14 L63 18 Z" fill="#f2781e" />
      <path d="M41.5 4 L58.5 4 L60.3 10 L39.7 10 Z" fill="#fff" />
      <path d="M45 -7 L55 -7 L56.3 -2.5 L43.7 -2.5 Z" fill="#fff" />
      <rect x={29} y={16} width={42} height={5} rx={1.5} fill="#d95f12" />
    </g>
  ),
  gorro_cocinero: () => (
    <g fill="#fff" stroke="#d9d6cf" strokeWidth={0.8}>
      <circle cx={38} cy={3} r={9} />
      <circle cx={62} cy={3} r={9} />
      <circle cx={50} cy={-2} r={10.5} />
      <rect x={32} y={6} width={36} height={14} rx={2} />
    </g>
  ),
  gorro_papa_noel: () => (
    <g>
      <path d="M29 25 Q38 -4 62 1 Q78 4 82 17 Q72 10 64 12 Q70 18 71 25 Z" fill="#c4382a" />
      <rect x={27} y={20} width={46} height={9} rx={4.5} fill="#fbfaf7" />
      <circle cx={82} cy={18} r={5.5} fill="#fbfaf7" />
    </g>
  ),
  cuernos_reno: () => {
    const asta = 'M39 16 L31 -1 M34 6 L24 4 M32 2 L33 -9 M36 11 L42 2'
    return (
      <g stroke="#8a5a32" strokeWidth={3} strokeLinecap="round" fill="none">
        <path d={asta} />
        <path d={asta} transform={espejo} />
      </g>
    )
  },
  bombilla: () => (
    <g>
      {[[-14, -6], [-12, -14], [0, -20], [12, -14], [14, -6]].map(([dx, dy]) => (
        <line key={`${dx}${dy}`} x1={50 + dx * 0.75} y1={-2 + dy * 0.75} x2={50 + dx} y2={-2 + dy}
              stroke="#f2c230" strokeWidth={1.6} strokeLinecap="round" />
      ))}
      <circle cx={50} cy={-3} r={8.5} fill="#ffe680" stroke="#e0b400" strokeWidth={1} />
      <path d="M48 -2 L50 1 L52 -2" stroke="#e0a000" strokeWidth={0.9} fill="none" />
      <rect x={46} y={5} width={8} height={5} rx={1} fill="#9aa0a6" />
    </g>
  ),
  gorra_quiniela: () => (
    <g>
      <path d="M28 27 Q28 9 50 9 Q72 9 72 27 Z" fill="#a8321e" />
      <path d="M50 23 Q76 20 85 27 Q74 31 50 29 Z" fill="#7e2416" />
      <text x={45} y={23} textAnchor="middle" fontSize={9} fontWeight={800} fill="#fff"
            style={{ fontFamily: 'system-ui, sans-serif' }}>15</text>
    </g>
  ),
  nube_lluvia: () => (
    <g>
      {[38, 45, 52, 59].map((x, i) => (
        <line key={x} x1={x + 2} y1={4 + (i % 2) * 3} x2={x} y2={10 + (i % 2) * 3} stroke="#3a6bd0" strokeWidth={1.6} strokeLinecap="round" />
      ))}
      <g fill="#9aa3ad">
        <circle cx={38} cy={-4} r={7} /><circle cx={50} cy={-8} r={9.5} /><circle cx={62} cy={-4} r={7} />
        <rect x={38} y={-4} width={24} height={7} />
      </g>
    </g>
  ),
  chistera: () => (
    <g>
      <rect x={36} y={-15} width={28} height={31} rx={1.5} fill="#1d1d1f" />
      <rect x={36} y={8} width={28} height={5} fill="#a8321e" />
      <ellipse cx={50} cy={16} rx={24} ry={4} fill="#1d1d1f" />
    </g>
  ),
  casco_vikingo: () => {
    const cuerno = 'M31 20 Q17 17 14 -1 Q22 9 33 12 Z'
    return (
      <g>
        <path d={cuerno} fill="#f1e6c8" stroke="#c9b98f" strokeWidth={0.8} />
        <path d={cuerno} transform={espejo} fill="#f1e6c8" stroke="#c9b98f" strokeWidth={0.8} />
        <path d="M28 26 Q28 5 50 5 Q72 5 72 26 Z" fill="#a3a8ae" />
        <rect x={48} y={5} width={4} height={21} fill="#868b91" />
        <rect x={27} y={22} width={46} height={6} rx={1} fill="#868b91" />
        {[32, 41, 59, 68].map(x => <circle key={x} cx={x} cy={25} r={1.1} fill="#d8dbde" />)}
      </g>
    )
  },
  cuerno_unicornio: () => (
    <g>
      <path d="M44.5 15 L50 -15 L55.5 15 Z" fill="#f6dcf3" stroke="#c98bc4" strokeWidth={0.9} />
      <path d="M45.5 10 L54.5 6.5 M46.6 3.5 L53.4 0.5 M47.6 -3 L52.4 -5.5 M48.6 -9 L51.4 -10.5" stroke="#c98bc4" strokeWidth={1.1} />
      {flor(41, 16, '#9ad0f5', 2)}{flor(59, 16, '#f5b3d6', 2)}
    </g>
  ),
  laurel: () => (
    <g fill="#4f8a3c">
      {[200, 214, 228, 242, 256, 284, 298, 312, 326, 340].map(g => {
        const r = g * Math.PI / 180
        const cx = 50 + Math.cos(r) * 22
        const cy = 31 + Math.sin(r) * 19
        return <ellipse key={g} cx={cx} cy={cy} rx={4.6} ry={2.1} transform={`rotate(${g + 90 + (g < 270 ? -25 : 25)} ${cx} ${cy})`} />
      })}
      <circle cx={50} cy={12} r={2} fill="#c9a227" />
    </g>
  ),
  aureola: () => (
    <g>
      <ellipse cx={50} cy={-1} rx={17} ry={5} fill="none" stroke="#fff3b0" strokeWidth={6} opacity={0.6} />
      <ellipse cx={50} cy={-1} rx={17} ry={5} fill="none" stroke="#f2c94c" strokeWidth={3} />
    </g>
  ),
  corona: () => (
    <g>
      <path d="M32 19 L32 2 L41 10 L50 -3 L59 10 L68 2 L68 19 Z" fill="#f2c230" stroke="#b8860b" strokeWidth={1} />
      <rect x={32} y={15} width={36} height={4} fill="#d9a514" />
      {[[32, 2], [50, -3], [68, 2]].map(([x, y]) => <circle key={x} cx={x} cy={y} r={2.2} fill="#f2c230" stroke="#b8860b" strokeWidth={0.8} />)}
      <circle cx={50} cy={10} r={2.8} fill="#c4382a" />
      <circle cx={40} cy={13} r={1.8} fill="#2f5fb3" />
      <circle cx={60} cy={13} r={1.8} fill="#2f7a52" />
    </g>
  ),

  // --- Cara -----------------------------------------------------------------
  nariz_payaso: () => (
    <g>
      <circle cx={50} cy={40} r={4.6} fill="#e0302a" />
      <circle cx={48.5} cy={38.5} r={1.3} fill="#fff" opacity={0.8} />
    </g>
  ),
  gafas_pasta: () => (
    <g stroke="#1d1d1f" strokeWidth={2.2} fill="rgba(255,255,255,.25)">
      <rect x={34.5} y={30} width={14} height={10} rx={3} />
      <rect x={51.5} y={30} width={14} height={10} rx={3} />
      <path d="M48.5 34 L51.5 34 M34.5 33 L29.5 32 M65.5 33 L70.5 32" fill="none" />
    </g>
  ),
  pintura_hincha: () => (
    <g>
      {[33, 60].map(x => (
        <g key={x}>
          <rect x={x} y={39} width={7} height={2.2} rx={1} fill="#c4382a" />
          <rect x={x} y={42.4} width={7} height={2.2} rx={1} fill="#f2c230" />
        </g>
      ))}
    </g>
  ),
  gafas_sol: () => (
    <g>
      <rect x={34} y={30.5} width={15} height={9.5} rx={3.5} fill="#111" />
      <rect x={51} y={30.5} width={15} height={9.5} rx={3.5} fill="#111" />
      <path d="M49 33.5 L51 33.5 M34 33 L29.5 32 M66 33 L70.5 32" stroke="#111" strokeWidth={2} />
      <path d="M37 33 L40 32 M54 33 L57 32" stroke="#fff" strokeWidth={1.1} strokeLinecap="round" opacity={0.7} />
    </g>
  ),
  parche_pirata: () => (
    <g>
      <path d="M30 30 L70 22 M36 39 L29.5 41" stroke="#111" strokeWidth={1.4} />
      <ellipse cx={42} cy={35} rx={6.2} ry={5.6} fill="#111" />
    </g>
  ),
  gafas_corazon: () => (
    <g>
      <path d={corazon(42, 35, 5)} fill="#e0302a" opacity={0.92} />
      <path d={corazon(58, 35, 5)} fill="#e0302a" opacity={0.92} />
      <path d="M47 33 Q50 31.5 53 33 M37 33 L29.5 32 M63 33 L70.5 32" stroke="#a51f1a" strokeWidth={1.5} fill="none" />
    </g>
  ),
  antifaz: (x) => (
    <g>
      <path d="M30 33 Q36 27.5 46 30.5 Q50 32.5 54 30.5 Q64 27.5 70 33 Q69 41 58 40.5 Q52 40 50 37 Q48 40 42 40.5 Q31 41 30 33 Z" fill="#1d1d1f" />
      <ellipse cx={42} cy={35} rx={3.4} ry={2.6} fill={x.piel} />
      <ellipse cx={58} cy={35} rx={3.4} ry={2.6} fill={x.piel} />
      <circle cx={42} cy={35} r={1.6} fill="#2a211d" />
      <circle cx={58} cy={35} r={1.6} fill="#2a211d" />
    </g>
  ),
  monoculo: () => (
    <g>
      <circle cx={58} cy={35} r={5.6} fill="rgba(255,255,255,.25)" stroke="#c9a227" strokeWidth={1.8} />
      <path d="M62 39.5 Q67 50 61 58" stroke="#c9a227" strokeWidth={0.9} fill="none" />
    </g>
  ),

  // --- Arriba ---------------------------------------------------------------
  marinero: (x) => (
    <g>
      <MangasCortas fill="#f4f2ec" borde="#23407a" />
      <Torso fill="#f4f2ec" />
      <Recortado id={`${x.id}-rayas`} forma={TORSO}>
        {[63, 70, 77, 84, 91, 98].map(y => <rect key={y} x={30} y={y} width={40} height={3} fill="#23407a" />)}
      </Recortado>
      <CuelloRedondo piel={x.piel} ribete="#23407a" />
    </g>
  ),
  arbitro: (x) => (
    <g>
      <MangasCortas fill="#1d1d1f" borde="#f4f2ec" />
      <Torso fill="#1d1d1f" />
      <path d="M43 58 L50 66 L57 58 Z" fill={x.piel} />
      <path d="M41 58 L50 68 L59 58 L56 58 L50 64.5 L44 58 Z" fill="#f4f2ec" />
      <rect x={55} y={70} width={8} height={7} fill="none" stroke="#555" strokeWidth={0.8} />
      <circle cx={59} cy={71.5} r={1} fill="#e8b931" />
    </g>
  ),
  equipacion_15: (x) => (
    <g>
      <MangasCortas fill="#a8321e" borde="#f4f2ec" />
      <Torso fill="#a8321e" />
      <path d="M43 58 L50 65 L57 58 Z" fill={x.piel} stroke="#f4f2ec" strokeWidth={1.5} />
      <text x={50} y={88} textAnchor="middle" fontSize={15} fontWeight={800} fill="#f4f2ec"
            style={{ fontFamily: 'system-ui, sans-serif' }}>15</text>
    </g>
  ),
  sudadera: () => (
    <g>
      <MangasLargas fill="#8a9096" puno="#757b81" />
      <Torso fill="#8a9096" />
      <path d="M37 59 Q50 72 63 59 Q63 53 50 53 Q37 53 37 59 Z" fill="#757b81" />
      <path d="M39 86 L61 86 L59 97 L41 97 Z" fill="#7d838a" />
      <path d="M46 65 L45 76 M54 65 L55 76" stroke="#f4f2ec" strokeWidth={1} strokeLinecap="round" />
    </g>
  ),
  chandal_chaqueta: () => (
    <g>
      <MangasLargas fill="#2f5fb3" puno="#24497f" />
      {[23.5, 27, 70.5, 74].map(xx => <line key={xx} x1={xx} y1={61} x2={xx} y2={92} stroke="#f4f2ec" strokeWidth={1.2} />)}
      <Torso fill="#2f5fb3" />
      <path d="M42 58 L50 63 L58 58 L58 56 L42 56 Z" fill="#24497f" />
      <line x1={50} y1={63} x2={50} y2={100} stroke="#d7dbe0" strokeWidth={1.2} />
    </g>
  ),
  jersey_rombos: (x) => (
    <g>
      <MangasLargas fill="#2b3a67" puno="#1f2a4c" />
      <Torso fill="#2b3a67" />
      <Recortado id={`${x.id}-rombos`} forma={TORSO}>
        {[[40, 70], [60, 70], [50, 82], [40, 94], [60, 94]].map(([cx, cy], i) => (
          <path key={i} d={`M${cx} ${cy - 7} L${cx + 6} ${cy} L${cx} ${cy + 7} L${cx - 6} ${cy} Z`} fill={i % 2 ? '#e8b931' : '#c4382a'} />
        ))}
      </Recortado>
      <path d="M43 58 L50 66 L57 58 Z" fill={x.piel} stroke="#1f2a4c" strokeWidth={1.5} />
    </g>
  ),
  hawaiana: (x) => (
    <g>
      <MangasCortas fill="#1fa5a8" />
      <Torso fill="#1fa5a8" />
      <Recortado id={`${x.id}-flores`} forma={TORSO}>
        {flor(37, 70, '#f6a6c1', 2.6)}{flor(60, 66, '#fff', 2.4)}{flor(52, 84, '#f6a6c1', 2.6)}
        {flor(38, 92, '#fff', 2.4)}{flor(64, 92, '#f6a6c1', 2.6)}
      </Recortado>
      {[22, 69].map(xx => <g key={xx}>{flor(xx + 4.5, 66, '#fff', 1.8)}</g>)}
      <path d="M43 58 L50 72 L57 58 Z" fill={x.piel} />
      <path d="M42 58 L50 72 L46 58 Z M58 58 L50 72 L54 58 Z" fill="#178a8c" />
    </g>
  ),
  jersey_navideno: (x) => (
    <g>
      <MangasLargas fill="#b3262b" puno="#f4f2ec" />
      <Torso fill="#b3262b" />
      <Recortado id={`${x.id}-navidad`} forma={TORSO}>
        <rect x={30} y={72} width={40} height={9} fill="#f4f2ec" />
        {[31, 37, 43, 49, 55, 61, 67].map(xx => <path key={xx} d={`M${xx} 80 L${xx + 3} 74 L${xx + 6} 80 Z`} fill="#2f7a52" />)}
        {[[36, 64], [46, 67], [58, 63], [64, 68], [38, 90], [50, 94], [62, 89]].map(([cx, cy]) => <circle key={`${cx}${cy}`} cx={cx} cy={cy} r={1.1} fill="#f4f2ec" />)}
      </Recortado>
      <CuelloRedondo piel={x.piel} ribete="#f4f2ec" />
    </g>
  ),
  bata: () => (
    <g>
      <MangasLargas fill="#fafafa" />
      <rect x={30} y={60} width={40} height={30} fill="#7fa6d9" />
      <path d="M31 66 Q31 58 39 58 L61 58 Q69 58 69 66 L70.5 116 L29.5 116 Z" fill="#fafafa" stroke="#d7d7d7" strokeWidth={0.8} />
      <path d="M43 58 L50 72 L57 58 Z" fill="#7fa6d9" />
      <path d="M42 58 L48 76 L50 72 Z M58 58 L52 76 L50 72 Z" fill="#ececec" />
      <line x1={50} y1={72} x2={50} y2={116} stroke="#d7d7d7" strokeWidth={0.8} />
      <rect x={35} y={96} width={9} height={8} fill="none" stroke="#d7d7d7" strokeWidth={0.8} />
      <rect x={56} y={96} width={9} height={8} fill="none" stroke="#d7d7d7" strokeWidth={0.8} />
      <path d="M58 66 L58 72 M60 66 L60 72" stroke="#2f5fb3" strokeWidth={1.1} />
    </g>
  ),
  traje: () => (
    <g>
      <MangasLargas fill="#273150" puno="#f4f2ec" />
      <Torso fill="#273150" />
      <path d="M42.5 58 L50 76 L57.5 58 Z" fill="#f4f2ec" />
      <path d="M48.6 60 L51.4 60 L52.4 73 L50 77 L47.6 73 Z" fill="#a8321e" />
      <path d="M41 58 L48 78 L45 66 Z M59 58 L52 78 L55 66 Z" fill="#1c2440" />
      {[83, 91].map(y => <circle key={y} cx={50} cy={y} r={1.1} fill="#cfd3dc" />)}
    </g>
  ),
  camiseta_bote: (x) => (
    <g>
      <MangasCortas fill="#e3b52c" borde="#c4951a" />
      <Torso fill="#e3b52c" />
      <path d="M38 62 L39 65 L42 66 L39 67 L38 70 L37 67 L34 66 L37 65 Z" fill="#fff6c9" />
      <path d="M62 88 L62.8 90.5 L65 91.2 L62.8 92 L62 94.5 L61.2 92 L59 91.2 L61.2 90.5 Z" fill="#fff6c9" />
      <text x={50} y={84} textAnchor="middle" fontSize={8.5} fontWeight={800} fill="#7a5a08"
            style={{ fontFamily: 'system-ui, sans-serif', letterSpacing: '.06em' }}>BOTE</text>
      <CuelloRedondo piel={x.piel} ribete="#c4951a" />
    </g>
  ),

  // --- Abajo ----------------------------------------------------------------
  bermudas_flores: (x) => {
    const forma = 'M31 97 L69 97 L68 125 L52 125 L50 108 L48 125 L32 125 Z'
    return (
      <g>
        <path d={forma} fill="#f0a43a" />
        <Recortado id={`${x.id}-bermudas`} forma={forma}>
          {flor(38, 104, '#fff', 2.4)}{flor(60, 102, '#c4382a', 2.4)}{flor(41, 118, '#c4382a', 2.4)}{flor(60, 118, '#fff', 2.4)}
        </Recortado>
      </g>
    )
  },
  vaqueros: () => (
    <g>
      <path d={LARGOS} fill="#3d5f93" />
      <path d="M31 101 L69 101" stroke="#2c4a77" strokeWidth={1} />
      <path d="M36 101 Q38 106 43 106 M64 101 Q62 106 57 106" stroke="#e8b931" strokeWidth={0.8} fill="none" />
      <path d="M40 112 L39 146 M60 112 L61 146" stroke="#2c4a77" strokeWidth={0.8} />
    </g>
  ),
  chandal: () => (
    <g>
      <path d={LARGOS} fill="#23407a" />
      <path d="M32.2 102 L34 146 M67.8 102 L66 146" stroke="#f4f2ec" strokeWidth={1.6} />
      <rect x={33} y={142} width={14.5} height={5} fill="#1b3262" />
      <rect x={52.5} y={142} width={14.5} height={5} fill="#1b3262" />
    </g>
  ),
  pijama: (x) => (
    <g>
      <path d={LARGOS} fill="#e9e3f5" />
      <Recortado id={`${x.id}-pijama`} forma={LARGOS}>
        {[102, 110, 118, 126, 134, 142].map(y => <rect key={y} x={30} y={y} width={40} height={2.2} fill="#c4382a" opacity={0.55} />)}
        {[34, 40, 46, 54, 60, 66].map(xx => <rect key={xx} x={xx} y={96} width={2.2} height={52} fill="#2f5fb3" opacity={0.45} />)}
      </Recortado>
    </g>
  ),
  traje_pantalon: () => (
    <g>
      <path d={LARGOS} fill="#273150" />
      <path d="M40.5 110 L40.5 146 M59.5 110 L59.5 146" stroke="#1c2440" strokeWidth={0.9} />
      <rect x={31} y={97} width={38} height={4} fill="#1d1d1f" />
      <rect x={47.5} y={97.5} width={5} height={3} rx={0.6} fill="#c9a227" />
    </g>
  ),
  falda_escocesa: (x) => {
    const forma = 'M31 97 L69 97 L72 127 L28 127 Z'
    return (
      <g>
        <path d={forma} fill="#2f6b4f" />
        <Recortado id={`${x.id}-escocesa`} forma={forma}>
          {[103, 112, 121].map(y => <rect key={y} x={26} y={y} width={48} height={3} fill="#c4382a" opacity={0.8} />)}
          {[35, 44, 53, 62].map(xx => <rect key={xx} x={xx} y={96} width={2.5} height={32} fill="#e8b931" opacity={0.7} />)}
          {[30, 38, 46, 54, 62, 70].map(xx => <line key={xx} x1={xx} y1={110} x2={xx + 1} y2={128} stroke="#1f4a36" strokeWidth={0.7} />)}
        </Recortado>
        <rect x={45} y={101} width={10} height={9} rx={2} fill="#8a5a32" />
      </g>
    )
  },
  mallas_arcoiris: (x) => (
    <g>
      <path d={LARGOS} fill="#c4382a" />
      <Recortado id={`${x.id}-arcoiris`} forma={LARGOS}>
        {['#c4382a', '#f2781e', '#e8b931', '#2f7a52', '#2f5fb3', '#6250d6'].map((c, i) => (
          <rect key={c} x={30} y={97 + i * 8.5} width={40} height={8.6} fill={c} />
        ))}
      </Recortado>
    </g>
  ),

  // --- Pies -----------------------------------------------------------------
  chanclas: () => (
    <Pie>
      <rect x={36} y={132} width={11} height={14} fill="#fbfaf7" />
      <path d="M47.5 149 L47.5 144.5 Q47.5 142 45 142 L38.5 142 Q33.5 143.5 33 147.5 L33 149 Z" fill="#fbfaf7" />
      <rect x={31} y={149} width={18} height={3} rx={1.5} fill="#2f5fb3" />
      <path d="M36 149 L42 143.5 L46 149" stroke="#2f5fb3" strokeWidth={1.8} fill="none" />
    </Pie>
  ),
  playeros: () => (
    <Pie>
      <path d={ZAPATO} fill="#fbfaf7" stroke="#c9c6be" strokeWidth={0.7} />
      <path d="M35 147 Q40 144 46 146" stroke="#c4382a" strokeWidth={1.6} fill="none" />
      <rect x={31} y={150} width={17.5} height={2.6} rx={1.2} fill="#9aa0a6" />
    </Pie>
  ),
  botas_agua: () => (
    <Pie>
      <path d="M35.5 128 L47.5 128 L48 151 L31.5 151 L31.5 148.5 Q32 144 35.5 143 Z" fill="#f2c230" />
      <rect x={35} y={128} width={13} height={3} fill="#d9a514" />
      <rect x={31} y={150} width={17.5} height={2.6} rx={1} fill="#7a5a08" />
    </Pie>
  ),
  zapatos: () => (
    <Pie>
      <path d={ZAPATO} fill="#6b3a1e" />
      <path d="M38 144.5 Q41 146 44 144.5" stroke="#d8c3a5" strokeWidth={0.9} fill="none" />
      <ellipse cx={37} cy={146} rx={2.2} ry={1} fill="#fff" opacity={0.35} />
      <rect x={31} y={150.5} width={17.5} height={2} rx={1} fill="#3b1f10" />
    </Pie>
  ),
  botas_futbol: () => (
    <Pie>
      <path d={ZAPATO} fill="#1d1d1f" />
      <path d="M37 145 L39 150 M40 144.5 L42 150 M43 144.5 L45 150" stroke="#f4f2ec" strokeWidth={0.9} />
      {[33, 38, 43, 47].map(xx => <rect key={xx} x={xx} y={151} width={1.8} height={2.4} fill="#9aa0a6" />)}
    </Pie>
  ),
  zapatillas_conejo: () => (
    <Pie>
      <ellipse cx={39} cy={147} rx={10} ry={5.6} fill="#f3b6c9" />
      <ellipse cx={34} cy={139} rx={1.9} ry={5.5} transform="rotate(-20 34 139)" fill="#f3b6c9" />
      <ellipse cx={38.5} cy={138.5} rx={1.9} ry={5.5} transform="rotate(10 38.5 138.5)" fill="#f3b6c9" />
      <circle cx={33.5} cy={145.5} r={0.9} fill="#2a211d" />
      <circle cx={30} cy={147.5} r={1.1} fill="#e07a9c" />
    </Pie>
  ),

  // --- En la mano (la mano derecha del muñeco, a la derecha del dibujo) ------
  boleto: () => (
    <g transform="rotate(-12 80 94)">
      <rect x={72} y={84} width={15} height={20} rx={1} fill="#fffbea" stroke="#c9b98f" strokeWidth={0.7} />
      {[88, 92, 96, 100].map(y => (
        <g key={y}>
          {[75, 79, 83].map(xx => <rect key={xx} x={xx} y={y} width={2.6} height={2.2} fill="none" stroke="#a8321e" strokeWidth={0.5} />)}
        </g>
      ))}
      <path d="M79 92 L81.6 94.2 M81.6 92 L79 94.2 M75 96 L77.6 98.2 M77.6 96 L75 98.2" stroke="#2f5fb3" strokeWidth={0.6} />
    </g>
  ),
  taza_cafe: () => (
    <g>
      <path d="M78 84 Q76 80 78 77 M82 84 Q80 80 82 77" stroke="#9aa0a6" strokeWidth={0.9} fill="none" strokeLinecap="round" />
      <path d="M85 91 Q91 91 91 96 Q91 101 85 101" stroke="#f4f2ec" strokeWidth={2.4} fill="none" />
      <rect x={73} y={87} width={13} height={15} rx={2} fill="#f4f2ec" stroke="#c9c6be" strokeWidth={0.7} />
      <rect x={73} y={92} width={13} height={3} fill="#a8321e" />
    </g>
  ),
  turron: () => (
    <g transform="rotate(-20 80 96)">
      <rect x={70} y={92} width={22} height={9} rx={1} fill="#ecd9a6" />
      {[74, 79, 84, 88].map((xx, i) => <ellipse key={xx} cx={xx} cy={95 + (i % 2) * 3} rx={1.6} ry={1.1} fill="#b98a4a" />)}
      <rect x={80} y={91.5} width={12.5} height={10} rx={1} fill="#a8321e" />
      <rect x={80} y={91.5} width={1.5} height={10} fill="#e8b931" />
    </g>
  ),
  balon: () => (
    <g>
      <circle cx={81} cy={99} r={7.5} fill="#fbfaf7" stroke="#1d1d1f" strokeWidth={0.8} />
      <path d="M81 95.5 L84.2 97.8 L83 101.5 L79 101.5 L77.8 97.8 Z" fill="#1d1d1f" />
      <path d="M81 95.5 L81 91.6 M84.2 97.8 L88 96.5 M83 101.5 L85.4 105 M79 101.5 L76.6 105 M77.8 97.8 L74 96.5" stroke="#1d1d1f" strokeWidth={0.7} />
    </g>
  ),
  megafono: () => (
    <g>
      <path d="M74 96 L90 88 L90 110 L74 102 Z" fill="#e8b931" />
      <ellipse cx={90} cy={99} rx={2.6} ry={11} fill="#c4951a" />
      <rect x={70} y={95} width={6} height={8} rx={1.5} fill="#a8321e" />
      <path d="M94 92 Q98 99 94 106 M97 88 Q103 99 97 110" stroke="#9aa0a6" strokeWidth={1} fill="none" />
    </g>
  ),
  copa: () => (
    <g>
      <path d="M74 80 Q70 80 70 85 Q70 90 76 91" stroke="#c99a12" strokeWidth={1.8} fill="none" />
      <path d="M90 80 Q94 80 94 85 Q94 90 88 91" stroke="#c99a12" strokeWidth={1.8} fill="none" />
      <path d="M73 77 L91 77 Q91 92 82 94 Q73 92 73 77 Z" fill="#f2c230" stroke="#c99a12" strokeWidth={0.8} />
      <rect x={80.5} y={93} width={3} height={6} fill="#d9a514" />
      <rect x={76} y={98.5} width={12} height={4.5} rx={1} fill="#8a5a32" />
      <path d="M77 80 Q78 86 80 88" stroke="#fff6c9" strokeWidth={1.2} fill="none" />
    </g>
  ),

  // --- A la espalda (se pinta detrás de todo) ---------------------------------
  capa: () => <path d="M34 57 L66 57 L80 140 Q50 148 20 140 Z" fill="#c4382a" />,
  alas_angel: () => {
    const ala = 'M34 66 Q14 50 4 62 Q8 70 14 72 Q6 78 10 86 Q18 86 22 84 Q18 94 26 96 Q32 90 36 80 Z'
    return (
      <g fill="#ffffff" stroke="#bdb6aa" strokeWidth={0.9}>
        <path d={ala} />
        <path d={ala} transform={espejo} />
      </g>
    )
  },
  capa_oro: () => (
    <g>
      <path d="M34 57 L66 57 L80 140 Q50 148 20 140 Z" fill="#e3b52c" />
      <path d="M22 136 Q50 144 78 136 L80 140 Q50 148 20 140 Z" fill="#b8860b" />
      {[[30, 110], [68, 118], [50, 130]].map(([cx, cy]) => (
        <path key={cx} d={`M${cx} ${cy - 3} L${cx + 1} ${cy - 1} L${cx + 3} ${cy} L${cx + 1} ${cy + 1} L${cx} ${cy + 3} L${cx - 1} ${cy + 1} L${cx - 3} ${cy} L${cx - 1} ${cy - 1} Z`} fill="#fff6c9" />
      ))}
    </g>
  ),
} // fin de DIBUJOS

const dibujo = (id, x) => (id && DIBUJOS[id] ? DIBUJOS[id](x) : null)

/**
 * El muñeco entero. `muneco` es lo guardado en la ficha (puede venir vacío:
 * sale de serie). `alto` es la altura en píxeles.
 */
export default function Muneco({ muneco, alto = 160, titulo, className, style }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const m = normalizarMuneco(muneco)
  const piel = color(PIELES, m.piel)
  const pelo = color(COLORES_PELO, m.colorPelo)
  const camiseta = color(CAMISETAS, m.camiseta)
  const x = { piel, pelo, id: `m${uid}` }
  const peinado = PEINADOS[m.pelo] ?? PEINADOS.corto
  const ancho = Math.round(alto * VISTA.an / VISTA.al)
  // Una camiseta blanca sobre papel blanco necesita un borde para verse.
  const bordeCamiseta = m.camiseta === 'blanca' ? '#d9d6cf' : undefined

  return (
    <svg viewBox={`${VISTA.x} ${VISTA.y} ${VISTA.an} ${VISTA.al}`} width={ancho} height={alto}
         className={className} style={style} role="img" aria-label={titulo ?? 'Muñeco'}>
      {titulo && <title>{titulo}</title>}
      <ellipse cx={50} cy={153} rx={24} ry={3.5} fill="rgba(0,0,0,.12)" />

      {dibujo(m.espalda, x)}
      {peinado.atras?.(pelo)}

      {/* Piernas y pies */}
      <rect x={36} y={110} width={11} height={37} rx={3} fill={piel} />
      <rect x={53} y={110} width={11} height={37} rx={3} fill={piel} />
      {m.piernas ? dibujo(m.piernas, x) : <path d={SHORTS} fill="#1d1d1f" />}
      {m.pies ? dibujo(m.pies, x) : (
        <>
          <ellipse cx={40.5} cy={148.5} rx={7} ry={3.6} fill={piel} />
          <ellipse cx={59.5} cy={148.5} rx={7} ry={3.6} fill={piel} />
        </>
      )}

      {/* Brazos, manos y lo de arriba */}
      <rect x={21} y={60} width={10} height={38} rx={5} fill={piel} />
      <rect x={69} y={60} width={10} height={38} rx={5} fill={piel} />
      <circle cx={26} cy={100} r={5.5} fill={piel} />
      <circle cx={74} cy={100} r={5.5} fill={piel} />
      <rect x={45} y={50} width={10} height={10} fill={piel} />
      {m.torso ? dibujo(m.torso, x) : (
        <g>
          <MangasCortas fill={camiseta} />
          {bordeCamiseta && [20.5, 67.5].map(xx => <rect key={xx} x={xx} y={59} width={12} height={16} rx={4.5} fill="none" stroke={bordeCamiseta} strokeWidth={0.8} />)}
          <Torso fill={camiseta} stroke={bordeCamiseta} />
          <CuelloRedondo piel={piel} />
        </g>
      )}
      {dibujo(m.mano, x)}

      {/* La cabeza */}
      <circle cx={29.5} cy={37} r={4} fill={piel} />
      <circle cx={70.5} cy={37} r={4} fill={piel} />
      <circle cx={50} cy={34} r={21} fill={piel} />
      <ellipse cx={42} cy={35} rx={2.2} ry={2.9} fill="#2a211d" />
      <ellipse cx={58} cy={35} rx={2.2} ry={2.9} fill="#2a211d" />
      <circle cx={42.7} cy={34} r={0.7} fill="#fff" />
      <circle cx={58.7} cy={34} r={0.7} fill="#fff" />
      <circle cx={37} cy={42} r={3} fill="#e86a6a" opacity={0.22} />
      <circle cx={63} cy={42} r={3} fill="#e86a6a" opacity={0.22} />
      {(BARBAS[m.barba] ?? BARBAS.ninguna)(pelo)}
      <path d="M44.5 45.5 Q50 50 55.5 45.5" stroke={m.barba === 'barba' ? '#f4f2ec' : '#7a3b2e'} strokeWidth={1.5} fill="none" strokeLinecap="round" />
      {peinado.delante(pelo)}
      {dibujo(m.cara, x)}
      {dibujo(m.cabeza, x)}
    </svg>
  )
}

/**
 * Solo un complemento, para enseñarlo suelto en la tienda: se encuadra en su
 * hueco y se pinta sobre una silueta tenue para que se entienda dónde va.
 */
const ENCUADRE = {
  cabeza:  '18 -20 64 60',
  cara:    '26 18 48 40',
  torso:   '14 50 72 70',
  piernas: '22 92 56 64',
  pies:    '24 120 52 38',
  mano:    '62 72 40 42',
  espalda: '0 48 100 102',
}

export function ArticuloSuelto({ id, hueco, tamano = 64 }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const x = { piel: '#e9ded2', pelo: '#b9b2a8', id: `a${uid}` }
  return (
    <svg viewBox={ENCUADRE[hueco] ?? ENCUADRE.cabeza} width={tamano} height={tamano} aria-hidden="true">
      {hueco === 'cabeza' || hueco === 'cara' ? <circle cx={50} cy={34} r={21} fill="#ece7df" /> : null}
      {hueco === 'cara' && (
        <>
          <ellipse cx={42} cy={35} rx={2.2} ry={2.9} fill="#bdb5aa" />
          <ellipse cx={58} cy={35} rx={2.2} ry={2.9} fill="#bdb5aa" />
        </>
      )}
      {hueco === 'mano' && <circle cx={74} cy={100} r={5.5} fill="#ece7df" />}
      {hueco === 'pies' && (
        <>
          <rect x={36} y={120} width={11} height={27} fill="#ece7df" />
          <rect x={53} y={120} width={11} height={27} fill="#ece7df" />
        </>
      )}
      {dibujo(id, x)}
    </svg>
  )
}

/**
 * El complemento de la cabeza encima de la foto redonda del ranking. La foto
 * hace el papel de la cabeza del muñeco (centro 50,34, radio 21), así que el
 * dibujo se coloca escalado para que encaje sobre ella.
 */
export function AdornoSobreFoto({ id, tamano }) {
  if (!id || !DIBUJOS[id]) return null
  const k = tamano / 42
  const v = { x: 12, y: -18, an: 76, al: 54 }
  return (
    <svg viewBox={`${v.x} ${v.y} ${v.an} ${v.al}`} aria-hidden="true"
         style={{
           position: 'absolute', pointerEvents: 'none', overflow: 'visible',
           left: (v.x - 29) * k, top: (v.y - 13) * k, width: v.an * k, height: v.al * k,
         }}>
      {DIBUJOS[id]({ piel: 'transparent', pelo: '#2a211d', id: 'sobre-foto' })}
    </svg>
  )
}
