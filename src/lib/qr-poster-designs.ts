import {
  CENTER,
  POSTER_TEMPLATES,
  SERIF,
  fit,
  lines,
  pill,
  qrCard,
  shade,
  svg,
  text,
  wrap,
  type PosterInput,
  type PosterNiche,
  type PosterTemplate,
  type QrMatrix,
} from '@/lib/qr-posters'

/* ==========================================================================
   QR poster designs by niche.

   Each design is built from parts: a colour mood, a layout, and art (a hero
   illustration, a scene along the bottom, a pattern behind), plus an
   optional corner ribbon. The parts are drawn so they never sit on the
   words or the code: heroes live in their own box, scenes below the text,
   patterns faint or in the margins.
   ========================================================================== */

type Mood = 'vivid' | 'dark' | 'light' | 'paper'
type Layout = 'centre' | 'left' | 'split' | 'frame'
type Hero =
  | 'bicycle' | 'scooter' | 'car' | 'jeep' | 'tire' | 'sailboat' | 'speedboat' | 'kayak' | 'surf' | 'jetski' | 'fish' | 'hook' | 'anchor' | 'helm'
  | 'tent' | 'fire' | 'mountains' | 'compass' | 'balloon' | 'palm' | 'cocktail' | 'disco' | 'balloons' | 'music' | 'key' | 'pin' | 'camera'
  | 'snowflake' | 'skis' | 'leaf' | 'sun' | 'wave'
type Scene = 'waves' | 'road' | 'skyline' | 'pines' | 'hills' | 'dunes' | 'reef' | 'slopes' | 'harbour'
type Pattern = 'confetti' | 'topo' | 'stripes' | 'dots' | 'bubbles' | 'stars' | 'tracks' | 'rays' | 'grid' | 'wavelines' | 'bokeh'

interface Design {
  id: string
  name: string
  description: string
  niches: PosterNiche[]
  accent: string
  mood: Mood
  layout: Layout
  hero?: Hero
  scene?: Scene
  pattern?: Pattern
  ribbon?: string
  serif?: boolean
  dots?: boolean
}

interface Palette {
  top: string
  bottom: string
  ink: string
  /** Hero colours: the main shape, a second tone, a highlight, a near-black. */
  main: string
  second: string
  light: string
  dark: string
  /** Patterns and scenes. */
  pattern: string
  scene: string
  sceneSoft: string
  /** The offer badge and ribbon. */
  badge: string
  badgeInk: string
  qr: string
}

function paletteOf(mood: Mood, a: string): Palette {
  switch (mood) {
    case 'vivid':
      return { top: shade(a, 0.08), bottom: shade(a, -0.45), ink: '#ffffff', main: '#ffffff', second: shade(a, -0.55), light: shade(a, 0.62), dark: '#15151c', pattern: '#ffffff', scene: shade(a, -0.62), sceneSoft: shade(a, -0.35), badge: '#ffffff', badgeInk: shade(a, -0.6), qr: '#0b0b12' }
    case 'dark':
      return { top: shade(a, -0.84), bottom: shade(a, -0.62), ink: '#ffffff', main: a, second: shade(a, 0.45), light: '#ffffff', dark: '#05060c', pattern: '#ffffff', scene: shade(a, -0.92), sceneSoft: shade(a, -0.75), badge: a, badgeInk: '#0b0b12', qr: '#0b0b12' }
    case 'light':
      return { top: shade(a, 0.9), bottom: shade(a, 0.7), ink: shade(a, -0.78), main: shade(a, -0.4), second: shade(a, 0.3), light: '#ffffff', dark: shade(a, -0.82), pattern: shade(a, -0.4), scene: shade(a, -0.55), sceneSoft: shade(a, -0.2), badge: shade(a, -0.45), badgeInk: '#ffffff', qr: shade(a, -0.82) }
    case 'paper':
      return { top: '#f6f1e7', bottom: '#ebe2d0', ink: '#1d1a16', main: a, second: shade(a, -0.4), light: '#fffaf0', dark: '#1d1a16', pattern: a, scene: shade(a, -0.45), sceneSoft: shade(a, 0.2), badge: a, badgeInk: '#ffffff', qr: '#1d1a16' }
  }
}

/* --------------------------------------------------------------------------
   Seeded randomness, so a design looks the same every time it is drawn
   -------------------------------------------------------------------------- */

function seeded(seed: string) {
  let h = 1779033703
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 3432918353)
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
  }
}

/* --------------------------------------------------------------------------
   Heroes: each drawn in a 260 × 150 box
   -------------------------------------------------------------------------- */

const HEROES: Record<Hero, (p: Palette) => string> = {
  bicycle: (p) =>
    `<g fill="none" stroke="${p.main}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><circle cx="60" cy="104" r="38"/><circle cx="200" cy="104" r="38"/><path d="M60 104 L125 104 L110 48 Z"/><path d="M110 48 L182 56 L125 104"/><path d="M182 56 L200 104"/><path d="M98 44 h26"/><path d="M172 38 l10 18 h18"/></g><circle cx="125" cy="104" r="7" fill="${p.main}"/>`,
  scooter: (p) =>
    `<g fill="none" stroke="${p.main}" stroke-width="8" stroke-linecap="round"><path d="M44 118 H172"/><path d="M172 118 L204 26"/><path d="M190 24 h32"/></g><circle cx="52" cy="128" r="16" fill="none" stroke="${p.main}" stroke-width="7"/><circle cx="198" cy="128" r="16" fill="none" stroke="${p.main}" stroke-width="7"/><rect x="70" y="104" width="70" height="8" rx="4" fill="${p.second}"/>`,
  car: (p) =>
    `<path d="M18 110 Q20 88 48 84 L84 60 Q94 52 112 52 H166 Q183 52 195 64 L216 84 Q242 88 244 108 V120 H18Z" fill="${p.main}"/><path d="M92 66 Q98 60 110 60 H140 V84 H78Z" fill="${p.light}" opacity="0.85"/><path d="M148 60 H163 Q172 60 180 68 L194 84 H148Z" fill="${p.light}" opacity="0.85"/><rect x="228" y="96" width="14" height="8" rx="3" fill="${p.light}"/><circle cx="72" cy="120" r="22" fill="${p.dark}"/><circle cx="72" cy="120" r="9" fill="${p.light}"/><circle cx="192" cy="120" r="22" fill="${p.dark}"/><circle cx="192" cy="120" r="9" fill="${p.light}"/>`,
  jeep: (p) =>
    `<path d="M28 112 V70 Q28 60 38 60 H82 L98 34 H172 Q180 34 182 42 V60 H226 Q236 60 236 70 V112Z" fill="${p.main}"/><path d="M104 42 H172 V62 H92Z" fill="${p.light}" opacity="0.85"/><path d="M98 28 H178" stroke="${p.main}" stroke-width="5" stroke-linecap="round"/><circle cx="20" cy="84" r="16" fill="${p.dark}"/><circle cx="20" cy="84" r="6" fill="${p.light}"/><circle cx="72" cy="118" r="26" fill="${p.dark}"/><circle cx="72" cy="118" r="10" fill="${p.light}"/><circle cx="196" cy="118" r="26" fill="${p.dark}"/><circle cx="196" cy="118" r="10" fill="${p.light}"/>`,
  tire: (p) => {
    const lugs = Array.from({ length: 16 }, (_, i) => `<rect x="124" y="4" width="12" height="16" rx="3" fill="${p.second}" transform="rotate(${i * 22.5} 130 75)"/>`).join('')
    return `<circle cx="130" cy="75" r="70" fill="${p.dark}"/>${lugs}<circle cx="130" cy="75" r="44" fill="${p.main}"/><circle cx="130" cy="75" r="16" fill="${p.dark}"/>${[0, 72, 144, 216, 288].map((r) => `<circle cx="130" cy="47" r="5" fill="${p.light}" transform="rotate(${r} 130 75)"/>`).join('')}`
  },
  sailboat: (p) =>
    `<path d="M126 12 L126 104 L54 104Z" fill="${p.light}"/><path d="M134 28 L134 104 L198 104Z" fill="${p.second}"/><path d="M130 6 V108" stroke="${p.main}" stroke-width="4"/><path d="M130 6 l18 6 l-18 6z" fill="${p.main}"/><path d="M38 110 H222 L198 134 H62Z" fill="${p.main}"/><path d="M8 146 q20 -10 40 0 t40 0 t40 0 t40 0 t40 0 t40 0" fill="none" stroke="${p.main}" stroke-width="4" stroke-linecap="round"/>`,
  speedboat: (p) =>
    `<path d="M24 96 H208 Q244 96 250 110 L236 126 H44Z" fill="${p.main}"/><path d="M92 96 L122 68 H170 L182 96Z" fill="${p.light}" opacity="0.85"/><path d="M44 112 H238" stroke="${p.second}" stroke-width="5"/><path d="M6 134 h46 M2 118 h26 M22 146 h64" stroke="${p.main}" stroke-width="4" stroke-linecap="round" opacity="0.7"/>`,
  kayak: (p) =>
    `<path d="M70 28 L192 140" stroke="${p.second}" stroke-width="6" stroke-linecap="round"/><ellipse cx="64" cy="22" rx="10" ry="20" fill="${p.second}" transform="rotate(-48 64 22)"/><ellipse cx="198" cy="144" rx="10" ry="20" fill="${p.second}" transform="rotate(-48 198 144)"/><path d="M12 100 Q130 66 248 100 Q130 126 12 100Z" fill="${p.main}"/><ellipse cx="130" cy="96" rx="24" ry="7" fill="${p.dark}"/>`,
  surf: (p) =>
    `<g transform="rotate(-18 100 75)"><ellipse cx="100" cy="75" rx="26" ry="72" fill="${p.main}"/><path d="M100 8 V142" stroke="${p.second}" stroke-width="5"/></g><g transform="rotate(14 168 78)"><ellipse cx="168" cy="78" rx="24" ry="68" fill="${p.second}"/><path d="M168 14 V142" stroke="${p.main}" stroke-width="5"/></g>`,
  jetski: (p) =>
    `<path d="M22 110 Q42 92 92 92 H172 L230 104 Q246 108 240 120 H32Z" fill="${p.main}"/><path d="M102 92 Q112 76 142 76 H160 L170 92Z" fill="${p.dark}"/><path d="M178 92 L188 64 h18" fill="none" stroke="${p.dark}" stroke-width="5" stroke-linecap="round"/><path d="M60 112 H226" stroke="${p.second}" stroke-width="4"/><path d="M14 98 q-6 -18 6 -30 M8 122 q-6 -10 0 -22 M30 136 q-14 -2 -22 4" fill="none" stroke="${p.main}" stroke-width="4" stroke-linecap="round" opacity="0.6"/>`,
  fish: (p) =>
    `<path d="M178 75 L230 38 L218 75 L230 112Z" fill="${p.main}"/><path d="M110 40 Q132 22 152 46Z" fill="${p.second}"/><path d="M38 75 Q100 18 182 75 Q100 132 38 75Z" fill="${p.main}"/><path d="M102 52 Q90 75 102 98" fill="none" stroke="${p.second}" stroke-width="4"/><circle cx="74" cy="68" r="6" fill="${p.dark}"/>`,
  hook: (p) =>
    `<path d="M150 0 V60" stroke="${p.main}" stroke-width="3"/><circle cx="150" cy="22" r="14" fill="${p.second}"/><path d="M136 22 A14 14 0 0 1 164 22Z" fill="${p.light}"/><path d="M150 60 V110 Q150 140 122 140 Q96 140 96 116 L110 108" fill="none" stroke="${p.main}" stroke-width="8" stroke-linecap="round"/><path d="M60 120 q12 -16 24 0" fill="none" stroke="${p.main}" stroke-width="3" opacity="0.5"/><path d="M190 132 q12 -16 24 0" fill="none" stroke="${p.main}" stroke-width="3" opacity="0.5"/>`,
  anchor: (p) =>
    `<g fill="none" stroke="${p.main}" stroke-width="8" stroke-linecap="round"><circle cx="130" cy="20" r="12"/><path d="M130 32 V138"/><path d="M98 52 H162"/><path d="M62 98 Q72 138 130 138 Q188 138 198 98"/></g><path d="M50 102 l16 -12 l6 18z" fill="${p.main}"/><path d="M210 102 l-16 -12 l-6 18z" fill="${p.main}"/>`,
  helm: (p) => {
    const spokes = Array.from({ length: 8 }, (_, i) => `<g transform="rotate(${i * 45} 130 75)"><path d="M130 63 V17" stroke="${p.main}" stroke-width="7" stroke-linecap="round"/><circle cx="130" cy="12" r="7" fill="${p.main}"/></g>`).join('')
    return `${spokes}<circle cx="130" cy="75" r="40" fill="none" stroke="${p.main}" stroke-width="10"/><circle cx="130" cy="75" r="13" fill="${p.second}" stroke="${p.main}" stroke-width="5"/>`
  },
  tent: (p) =>
    `<path d="M130 20 V6" stroke="${p.main}" stroke-width="4"/><path d="M130 6 l16 5 l-16 5z" fill="${p.second}"/><path d="M28 136 L130 20 L232 136Z" fill="${p.main}"/><path d="M108 136 L130 72 L152 136Z" fill="${p.dark}"/><path d="M130 20 L130 72" stroke="${p.second}" stroke-width="3"/><path d="M0 138 H260" stroke="${p.main}" stroke-width="4" stroke-linecap="round"/>`,
  fire: () =>
    `<path d="M76 138 L184 112 M76 112 L184 138" stroke="#7a4a2a" stroke-width="13" stroke-linecap="round"/><path d="M130 14 Q174 66 164 98 Q154 124 130 124 Q106 124 96 98 Q88 72 116 48 Q114 74 130 80 Q138 48 130 14Z" fill="#ff7a1a"/><path d="M130 56 Q154 86 146 104 Q140 118 130 118 Q120 118 114 104 Q110 90 124 76 Q124 92 132 94 Q136 76 130 56Z" fill="#ffd166"/>`,
  mountains: (p) =>
    `<path d="M0 140 L62 92 L116 140Z" fill="${p.second}"/><path d="M12 140 L92 40 L132 90 L172 30 L252 140Z" fill="${p.main}"/><path d="M92 40 L106 58 L96 54 L86 62 L78 56Z" fill="${p.light}"/><path d="M172 30 L188 52 L176 48 L166 56 L158 50Z" fill="${p.light}"/>`,
  compass: (p) =>
    `<circle cx="130" cy="75" r="66" fill="none" stroke="${p.main}" stroke-width="6"/><circle cx="130" cy="75" r="52" fill="none" stroke="${p.main}" stroke-width="2" opacity="0.5"/>${[0, 90, 180, 270].map((r) => `<path d="M130 13 V25" stroke="${p.main}" stroke-width="4" transform="rotate(${r} 130 75)"/>`).join('')}<path d="M130 22 L144 75 L130 75Z" fill="${p.main}"/><path d="M130 22 L116 75 L130 75Z" fill="${p.second}"/><path d="M130 128 L144 75 L116 75Z" fill="${p.light}" opacity="0.9"/><circle cx="130" cy="75" r="6" fill="${p.dark}"/>`,
  balloon: (p) =>
    `<path d="M130 6 C192 6 202 70 160 100 L148 112 H112 L100 100 C58 70 68 6 130 6Z" fill="${p.main}"/><path d="M130 6 C152 30 152 80 140 110 M130 6 C108 30 108 80 120 110" fill="none" stroke="${p.second}" stroke-width="6"/><path d="M112 112 L118 124 M148 112 L142 124" stroke="${p.main}" stroke-width="2"/><rect x="114" y="124" width="32" height="20" rx="3" fill="${p.second}"/>`,
  palm: (p) =>
    `<circle cx="196" cy="48" r="32" fill="${p.light}" opacity="0.85"/><path d="M120 140 Q128 92 112 50" fill="none" stroke="${p.main}" stroke-width="9" stroke-linecap="round"/><g fill="${p.main}"><path d="M112 50 Q80 28 48 50 Q80 40 112 50Z"/><path d="M112 50 Q100 12 68 8 Q100 24 112 50Z"/><path d="M112 50 Q140 14 174 22 Q140 28 112 50Z"/><path d="M112 50 Q152 40 178 72 Q146 52 112 50Z"/><path d="M112 50 Q80 62 64 94 Q90 62 112 50Z"/></g><path d="M56 144 Q130 122 204 144Z" fill="${p.main}"/>`,
  cocktail: (p) =>
    `<path d="M150 40 L188 4" stroke="${p.main}" stroke-width="4" stroke-linecap="round"/><path d="M70 22 H190 L130 92Z" fill="${p.second}" opacity="0.6" stroke="${p.main}" stroke-width="6" stroke-linejoin="round"/><path d="M88 34 H172 L130 82Z" fill="${p.second}"/><path d="M130 92 V132 M100 136 H160" stroke="${p.main}" stroke-width="6" stroke-linecap="round"/><circle cx="184" cy="24" r="15" fill="${p.light}" stroke="${p.main}" stroke-width="3"/>`,
  disco: (p) => {
    const rows = [50, 66, 84, 102, 118].map((y) => {
      const w = Math.sqrt(Math.max(0, 60 * 60 - (y - 84) * (y - 84)))
      return `<path d="M${130 - w} ${y} H${130 + w}" stroke="${p.second}" stroke-width="2" opacity="0.7"/>`
    }).join('')
    const spark = (x: number, y: number, s: number) => `<path d="M${x} ${y - s} L${x + s * 0.25} ${y - s * 0.25} L${x + s} ${y} L${x + s * 0.25} ${y + s * 0.25} L${x} ${y + s} L${x - s * 0.25} ${y + s * 0.25} L${x - s} ${y} L${x - s * 0.25} ${y - s * 0.25}Z" fill="${p.light}"/>`
    return `<path d="M130 0 V24" stroke="${p.main}" stroke-width="3"/><circle cx="130" cy="84" r="60" fill="${p.main}"/>${rows}<ellipse cx="130" cy="84" rx="22" ry="60" fill="none" stroke="${p.second}" stroke-width="2" opacity="0.7"/><ellipse cx="130" cy="84" rx="44" ry="60" fill="none" stroke="${p.second}" stroke-width="2" opacity="0.7"/>${spark(44, 40, 14)}${spark(222, 60, 18)}${spark(206, 132, 10)}${spark(52, 120, 9)}`
  },
  balloons: (p) =>
    `<path d="M90 86 Q100 120 138 146 M152 80 Q146 116 140 146 M204 96 Q180 126 142 146" fill="none" stroke="${p.main}" stroke-width="2"/><ellipse cx="90" cy="48" rx="30" ry="38" fill="${p.main}"/><ellipse cx="152" cy="40" rx="32" ry="40" fill="${p.second}"/><ellipse cx="204" cy="62" rx="27" ry="34" fill="${p.light}"/><path d="M86 86 h8 l-4 7z M148 80 h8 l-4 7z M200 96 h8 l-4 7z" fill="${p.main}"/>`,
  music: (p) =>
    `<path d="M104 30 L196 12 V34 L104 52Z" fill="${p.main}"/><path d="M104 30 V116 M196 12 V100" stroke="${p.main}" stroke-width="7"/><ellipse cx="84" cy="118" rx="24" ry="17" fill="${p.main}" transform="rotate(-20 84 118)"/><ellipse cx="176" cy="102" rx="24" ry="17" fill="${p.main}" transform="rotate(-20 176 102)"/><path d="M30 60 q10 -10 20 0 t20 0" fill="none" stroke="${p.second}" stroke-width="4" stroke-linecap="round"/>`,
  key: (p) =>
    `<circle cx="62" cy="75" r="40" fill="none" stroke="${p.main}" stroke-width="16"/><rect x="98" y="67" width="142" height="16" rx="4" fill="${p.main}"/><rect x="202" y="83" width="14" height="26" rx="2" fill="${p.main}"/><rect x="224" y="83" width="14" height="18" rx="2" fill="${p.main}"/><circle cx="62" cy="75" r="14" fill="${p.second}"/>`,
  pin: (p) =>
    `<path d="M0 124 Q50 100 96 132" fill="none" stroke="${p.main}" stroke-width="4" stroke-dasharray="4 9" stroke-linecap="round" opacity="0.7"/><path d="M164 136 Q214 104 260 116" fill="none" stroke="${p.main}" stroke-width="4" stroke-dasharray="4 9" stroke-linecap="round" opacity="0.7"/><path d="M130 146 C130 146 80 90 80 60 A50 50 0 1 1 180 60 C180 90 130 146 130 146Z" fill="${p.main}"/><circle cx="130" cy="60" r="18" fill="${p.light}"/>`,
  camera: (p) =>
    `<rect x="90" y="22" width="60" height="26" rx="8" fill="${p.main}"/><rect x="38" y="40" width="184" height="104" rx="18" fill="${p.main}"/><circle cx="130" cy="92" r="36" fill="${p.dark}"/><circle cx="130" cy="92" r="22" fill="${p.second}"/><circle cx="120" cy="82" r="6" fill="${p.light}"/><rect x="184" y="54" width="24" height="12" rx="3" fill="${p.light}"/>`,
  snowflake: (p) =>
    Array.from({ length: 6 }, (_, i) => `<path d="M130 75 V11 M130 32 l-14 -14 M130 32 l14 -14 M130 52 l-10 -10 M130 52 l10 -10" fill="none" stroke="${p.main}" stroke-width="7" stroke-linecap="round" transform="rotate(${i * 60} 130 75)"/>`).join('') + `<circle cx="130" cy="75" r="9" fill="${p.second}"/>`,
  skis: (p) =>
    `<g transform="rotate(-24 130 75)"><rect x="122" y="2" width="16" height="146" rx="8" fill="${p.main}"/></g><g transform="rotate(24 130 75)"><rect x="122" y="2" width="16" height="146" rx="8" fill="${p.second}"/></g><path d="M70 20 L190 140 M190 20 L70 140" stroke="${p.light}" stroke-width="4" stroke-linecap="round" opacity="0.8"/><circle cx="182" cy="132" r="7" fill="none" stroke="${p.light}" stroke-width="3"/><circle cx="78" cy="132" r="7" fill="none" stroke="${p.light}" stroke-width="3"/>`,
  leaf: (p) =>
    `<path d="M60 142 Q130 92 202 18" fill="none" stroke="${p.main}" stroke-width="5" stroke-linecap="round"/>${[[92, 112, -60, p.main], [114, 100, 30, p.second], [132, 80, -60, p.main], [156, 70, 30, p.second], [170, 48, -60, p.main], [192, 40, 30, p.second]]
      .map(([x, y, r, c]) => `<ellipse cx="${x}" cy="${y}" rx="22" ry="10" fill="${c}" transform="rotate(${r} ${x} ${y})"/>`)
      .join('')}`,
  sun: (p) =>
    Array.from({ length: 12 }, (_, i) => `<path d="M130 22 V8" stroke="${p.main}" stroke-width="6" stroke-linecap="round" transform="rotate(${i * 30} 130 80)"/>`).join('') + `<circle cx="130" cy="80" r="42" fill="${p.main}"/><circle cx="130" cy="80" r="30" fill="${p.second}" opacity="0.35"/>`,
  wave: (p) =>
    `<path d="M10 144 C40 62 120 20 192 50 C232 66 242 100 216 118 C198 130 178 120 182 104 C186 90 202 92 206 100 C212 70 162 54 122 70 C72 90 62 130 62 144Z" fill="${p.main}"/>${[[214, 36, 6], [232, 54, 4], [200, 24, 3], [244, 76, 3]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${p.light}"/>`).join('')}`,
}

/* --------------------------------------------------------------------------
   Scenes along the bottom (y 690–848) and patterns behind
   -------------------------------------------------------------------------- */

/** Scenes, and whether the small print over them reads in white. */
const SCENES: Record<Scene, { draw: (p: Palette, seed: string) => string; lightFooter: boolean }> = {
  waves: {
    lightFooter: true,
    draw: (p) =>
      `<path d="M0 724 C120 690 220 760 340 722 S520 690 600 712 V848 H0Z" fill="${p.sceneSoft}" opacity="0.55"/><path d="M0 760 C140 728 240 792 360 758 S520 734 600 750 V848 H0Z" fill="${p.sceneSoft}"/><path d="M0 794 C150 768 260 818 380 792 S530 774 600 786 V848 H0Z" fill="${p.scene}"/>`,
  },
  road: {
    lightFooter: true,
    draw: (p) =>
      `<path d="M0 742 H600 V848 H0Z" fill="${p.scene}"/><path d="M0 748 H600 M0 840 H600" stroke="#ffffff" stroke-opacity="0.55" stroke-width="3"/><path d="M0 794 H600" stroke="#ffd34d" stroke-width="6" stroke-dasharray="42 30"/>`,
  },
  skyline: {
    lightFooter: true,
    draw: (p, seed) => {
      const random = seeded(seed)
      let x = 0
      let body = ''
      while (x < 600) {
        const w = 34 + Math.round(random() * 46)
        const h = 60 + Math.round(random() * 110)
        body += `<rect x="${x}" y="${848 - h}" width="${w}" height="${h}" fill="${random() > 0.5 ? p.scene : p.sceneSoft}"/>`
        for (let wy = 848 - h + 14; wy < 820; wy += 18) for (let wx = x + 8; wx < x + w - 8; wx += 14) if (random() > 0.55) body += `<rect x="${wx}" y="${wy}" width="5" height="7" fill="#ffffff" opacity="0.35"/>`
        x += w + 2
      }
      return body
    },
  },
  pines: {
    lightFooter: true,
    draw: (p, seed) => {
      const random = seeded(seed)
      const row = (base: number, fill: string, step: number, height: number) => {
        let out = ''
        for (let x = -20; x < 640; x += step) {
          const h = height * (0.7 + random() * 0.5)
          out += `<path d="M${x} 848 L${x + step * 0.7} ${base - h} L${x + step * 1.4} 848Z" fill="${fill}"/>`
        }
        return out
      }
      return row(820, p.sceneSoft, 46, 110) + row(848, p.scene, 54, 120)
    },
  },
  hills: {
    lightFooter: true,
    draw: (p) => `<path d="M0 742 Q150 690 300 736 T600 724 V848 H0Z" fill="${p.sceneSoft}"/><path d="M0 786 Q180 742 340 786 T600 770 V848 H0Z" fill="${p.scene}"/>`,
  },
  dunes: {
    lightFooter: true,
    draw: (p) =>
      `<path d="M0 744 Q120 704 260 738 Q380 766 600 716 V848 H0Z" fill="${p.sceneSoft}"/><path d="M0 790 Q200 744 360 784 Q470 808 600 772 V848 H0Z" fill="${p.scene}"/><path d="M120 724 Q170 714 210 726" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="3"/>`,
  },
  reef: {
    lightFooter: true,
    draw: (p, seed) => {
      const random = seeded(seed)
      let body = `<path d="M0 790 Q150 770 300 790 T600 786 V848 H0Z" fill="${p.scene}"/>`
      for (let i = 0; i < 9; i++) {
        const x = 30 + i * 68 + random() * 20
        const h = 50 + random() * 60
        body += i % 2 === 0
          ? `<path d="M${x} 800 q-14 -${h / 2} 0 -${h} q14 ${h / 2} 0 ${h}" fill="none" stroke="${p.sceneSoft}" stroke-width="8" stroke-linecap="round"/><path d="M${x} ${800 - h * 0.5} q16 -14 22 -30" fill="none" stroke="${p.sceneSoft}" stroke-width="6" stroke-linecap="round"/>`
          : `<circle cx="${x}" cy="${790 - h * 0.3}" r="${14 + random() * 10}" fill="${p.sceneSoft}"/><circle cx="${x + 16}" cy="${798 - h * 0.2}" r="${10 + random() * 8}" fill="${p.sceneSoft}" opacity="0.8"/>`
      }
      return body
    },
  },
  slopes: {
    lightFooter: false,
    draw: () => `<path d="M0 746 L190 700 L380 744 L600 690 V848 H0Z" fill="#dbeafe"/><path d="M0 792 L220 742 L400 786 L600 748 V848 H0Z" fill="#ffffff"/>`,
  },
  harbour: {
    lightFooter: true,
    draw: (p) => {
      const boat = (x: number, s: number) => `<path d="M${x} ${778} h${60 * s} l-${10 * s} ${14 * s} h-${40 * s}Z" fill="${p.scene}"/><path d="M${x + 30 * s} ${778} V${728 - 10 * s}" stroke="${p.scene}" stroke-width="2.5"/><path d="M${x + 32 * s} ${734 - 10 * s} V${774} H${x + 54 * s}Z" fill="${p.sceneSoft}"/>`
      return `${boat(60, 1)}${boat(220, 0.8)}${boat(400, 1.1)}<path d="M0 792 H600 V848 H0Z" fill="${p.scene}"/><path d="M0 808 q30 -8 60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0" fill="none" stroke="#ffffff" stroke-opacity="0.3" stroke-width="3"/>`
    },
  },
}

const CONFETTI = ['#ff4f81', '#ffd166', '#39f3bb', '#7c5cff', '#ff8a3c', '#4cc9f0']

const PATTERNS: Record<Pattern, (p: Palette, seed: string) => string> = {
  confetti: (_p, seed) => {
    const random = seeded(seed)
    let out = ''
    for (let i = 0; i < 70; i++) {
      const x = random() * 600
      const y = random() * 848
      // Only the margins: never across the words or the code.
      if (!(x < 52 || x > 548 || y < 40)) continue
      const color = CONFETTI[Math.floor(random() * CONFETTI.length)]
      out += random() > 0.5
        ? `<rect x="${x}" y="${y}" width="${6 + random() * 6}" height="${10 + random() * 8}" rx="2" fill="${color}" transform="rotate(${random() * 180} ${x} ${y})"/>`
        : `<circle cx="${x}" cy="${y}" r="${3 + random() * 4}" fill="${color}"/>`
    }
    return out
  },
  topo: (p, seed) => {
    const random = seeded(seed)
    const loops = (cx: number, cy: number) =>
      Array.from({ length: 9 }, (_, ring) => {
        const r = 40 + ring * 34
        const d = Array.from({ length: 14 }, (_, k) => {
          const angle = (k / 14) * Math.PI * 2
          const wobble = r * (0.85 + random() * 0.3)
          const x = cx + Math.cos(angle) * wobble
          const y = cy + Math.sin(angle) * wobble * 0.8
          return `${k === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`
        }).join('') + 'Z'
        return `<path d="${d}" fill="none" stroke="${p.pattern}" stroke-opacity="0.13" stroke-width="1.6" stroke-linejoin="round"/>`
      }).join('')
    return loops(120, 160) + loops(500, 700)
  },
  stripes: (p) => Array.from({ length: 30 }, (_, i) => `<rect x="${-500 + i * 46}" y="-60" width="18" height="1100" fill="${p.pattern}" opacity="0.06" transform="rotate(28)"/>`).join(''),
  dots: (p) => {
    let out = ''
    for (let y = 20; y < 848; y += 28) for (let x = 20; x < 600; x += 28) out += `<circle cx="${x}" cy="${y}" r="2" fill="${p.pattern}" opacity="0.16"/>`
    return out
  },
  bubbles: (p, seed) => {
    const random = seeded(seed)
    return Array.from({ length: 22 }, () => `<circle cx="${random() * 600}" cy="${random() * 848}" r="${4 + random() * 16}" fill="none" stroke="${p.pattern}" stroke-opacity="0.22" stroke-width="2"/>`).join('')
  },
  stars: (p, seed) => {
    const random = seeded(seed)
    const color = p.pattern === '#ffffff' ? '#ffffff' : p.pattern
    return Array.from({ length: 60 }, () => `<circle cx="${random() * 600}" cy="${random() * 848}" r="${0.8 + random() * 1.8}" fill="${color}" opacity="${0.35 + random() * 0.5}"/>`).join('')
  },
  tracks: (p) => {
    const track = (offset: number) => Array.from({ length: 34 }, (_, i) => `<rect x="${offset}" y="${-40 + i * 30}" width="34" height="12" rx="3" fill="${p.pattern}" opacity="0.08" transform="rotate(-22 300 424)"/>`).join('')
    return track(40) + track(88) + track(470) + track(518)
  },
  rays: (p) => Array.from({ length: 18 }, (_, i) => (i % 2 === 0 ? `<path d="M300 -120 L${300 + Math.cos((i / 18) * Math.PI) * 1400} ${-120 + Math.sin((i / 18) * Math.PI) * 1400} L${300 + Math.cos(((i + 1) / 18) * Math.PI) * 1400} ${-120 + Math.sin(((i + 1) / 18) * Math.PI) * 1400}Z" fill="${p.pattern}" opacity="0.07"/>` : '')).join(''),
  grid: (p) => {
    let out = ''
    for (let x = 0; x <= 600; x += 24) out += `<path d="M${x} 0 V848" stroke="${p.pattern}" stroke-opacity="${x % 96 === 0 ? 0.14 : 0.06}" stroke-width="1"/>`
    for (let y = 0; y <= 848; y += 24) out += `<path d="M0 ${y} H600" stroke="${p.pattern}" stroke-opacity="${y % 96 === 0 ? 0.14 : 0.06}" stroke-width="1"/>`
    return out
  },
  wavelines: (p) => Array.from({ length: 22 }, (_, i) => `<path d="M0 ${20 + i * 40} q25 -10 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0" fill="none" stroke="${p.pattern}" stroke-opacity="0.09" stroke-width="2"/>`).join(''),
  bokeh: (p, seed) => {
    const random = seeded(seed)
    const tones = [p.main, p.second, p.light, '#ff4f81', '#4cc9f0']
    return `<g filter="url(#soft)">${Array.from({ length: 9 }, () => `<circle cx="${random() * 600}" cy="${random() * 848}" r="${70 + random() * 110}" fill="${tones[Math.floor(random() * tones.length)]}" opacity="0.38"/>`).join('')}</g>`
  },
}

/* --------------------------------------------------------------------------
   Putting a design together
   -------------------------------------------------------------------------- */

function heroAt(hero: Hero, p: Palette, x: number, y: number, scale: number): string {
  return `<g transform="translate(${x} ${y}) scale(${scale})">${HEROES[hero](p)}</g>`
}

function ribbonOf(label: string, p: Palette): string {
  return `<path d="M0 66 L66 0 L108 0 L0 108Z" fill="${p.badge}"/><text x="44" y="49" font-family="'Helvetica Neue', Arial, sans-serif" font-size="13" font-weight="800" letter-spacing="2" fill="${p.badgeInk}" text-anchor="middle" transform="rotate(-45 44 44)">${label.toUpperCase().slice(0, 12)}</text>`
}

function compose(design: Design, input: PosterInput, m: QrMatrix): string {
  const p = paletteOf(design.mood, input.accent)
  const seed = design.id
  const headFamily = design.serif ? SERIF : undefined
  const scene = design.layout !== 'split' && design.scene ? SCENES[design.scene] : undefined
  const style = design.dots ? ('dots' as const) : ('square' as const)
  const defs = `<linearGradient id="bg" x1="0" y1="0" x2="0.25" y2="1"><stop offset="0" stop-color="${p.top}"/><stop offset="1" stop-color="${p.bottom}"/></linearGradient><filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="40"/></filter>`
  let body = `<rect width="600" height="848" fill="url(#bg)"/>`
  if (design.pattern) body += PATTERNS[design.pattern](p, seed)

  const footerInk = scene?.lightFooter ? '#ffffff' : p.ink
  const footer = input.footer ? text(CENTER, 828, input.footer, { size: 12, fill: footerInk, anchor: 'middle', opacity: 0.8 }) : ''
  const offerPill = (x: number, y: number, anchor: 'middle' | 'start' = 'middle') => (input.offer ? pill(x, y, input.offer, p.badge, p.badgeInk, anchor, 16) : '')

  if (design.layout === 'split') {
    const panel = design.mood === 'paper' ? '#fffaf0' : '#ffffff'
    const inkLow = design.mood === 'paper' ? '#1d1a16' : '#16161d'
    const head = fit(input.headline, 520, 42, 2, 24)
    body +=
      `<rect y="440" width="600" height="408" fill="${panel}"/>` +
      text(CENTER, 56, input.business, { size: 14, weight: 700, fill: p.ink, anchor: 'middle', spacing: 5, upper: true }) +
      (design.hero ? heroAt(design.hero, p, CENTER - 150, 80, 1.15) : '') +
      lines(CENTER, 306 + (head.lines.length === 1 ? 24 : 0), head.lines, head.size * 1.1, { size: head.size, weight: 800, fill: p.ink, anchor: 'middle', family: headFamily }) +
      `<rect x="318" y="472" width="248" height="248" rx="20" fill="${inkLow}"/>` +
      qrCard(m, 326, 480, 232, { radius: 14, pad: 14, fg: '#0b0b12', style }) +
      text(40, 500, 'Scan to book', { size: 24, weight: 800, fill: inkLow }) +
      lines(40, 534, wrap(input.subline, 24).slice(0, 4), 22, { size: 16, fill: inkLow, opacity: 0.75 }) +
      `<path d="M40 650 h180 m-14 -10 l14 10 l-14 10" fill="none" stroke="${inkLow}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity="0.8"/>` +
      (input.offer ? pill(40, 708, input.offer.length > 22 ? `${input.offer.slice(0, 21)}…` : input.offer, input.accent, '#ffffff', 'start', 15) : '') +
      (input.code ? text(442, 748, input.code, { size: 13, weight: 700, fill: inkLow, anchor: 'middle', spacing: 3 }) : '') +
      (input.footer ? text(CENTER, 828, input.footer, { size: 12, fill: inkLow, anchor: 'middle', opacity: 0.6 }) : '')
    if (design.ribbon) body += ribbonOf(design.ribbon, p)
    return svg(body, defs)
  }

  if (scene) body += scene.draw(p, seed)
  const limit = scene ? 690 : 780

  if (design.layout === 'left') {
    const head = fit(input.headline, 500, 56, 3, 30)
    const headY = 150 + head.size * 0.25
    const sub = wrap(input.subline, 46).slice(0, 2)
    const subY = headY + (head.lines.length - 1) * head.size * 1.05 + 44
    const cardY = subY + sub.length * 24 + 26
    const cardSize = Math.max(190, Math.min(300, limit - cardY))
    const sideX = 48 + cardSize + 28
    const sideW = 600 - sideX - 36
    body +=
      text(48, 80, input.business, { size: 14, weight: 700, fill: p.ink, spacing: 3.5, upper: true, opacity: 0.9 }) +
      `<rect x="48" y="96" width="44" height="4" rx="2" fill="${p.ink}" opacity="0.8"/>` +
      lines(48, headY, head.lines, head.size * 1.05, { size: head.size, weight: 800, fill: p.ink, family: headFamily }) +
      lines(48, subY, sub, 24, { size: 17, fill: p.ink, opacity: 0.82 }) +
      qrCard(m, 48, cardY, cardSize, { radius: 24, shadow: design.mood !== 'paper', fg: p.qr, style })
    if (design.hero) {
      const scale = Math.min(1, sideW / 260)
      body += heroAt(design.hero, p, sideX, cardY + 6, scale)
      body += lines(sideX, cardY + 6 + 150 * scale + 34, ['Scan to', 'book'], 22, { size: 19, weight: 800, fill: p.ink })
    } else {
      body += `<path d="M${sideX} ${cardY + cardSize / 2} h56 m-14 -12 l14 12 l-14 12" fill="none" stroke="${p.ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" transform="rotate(180 ${sideX + 28} ${cardY + cardSize / 2})"/>`
      body += lines(sideX, cardY + cardSize / 2 + 44, ['Point your', 'camera here'], 22, { size: 17, weight: 700, fill: p.ink })
    }
    if (input.offer) body += pill(sideX, cardY + cardSize - 6, input.offer.length > 18 ? `${input.offer.slice(0, 17)}…` : input.offer, p.badge, p.badgeInk, 'start', 15)
    body += footer
    if (design.ribbon) body += ribbonOf(design.ribbon, p)
    return svg(body, defs)
  }

  // Centre and frame.
  const framed = design.layout === 'frame'
  if (framed) body += `<rect x="22" y="22" width="556" height="804" rx="26" fill="none" stroke="${p.ink}" stroke-opacity="0.35" stroke-width="2"/><rect x="32" y="32" width="536" height="784" rx="20" fill="none" stroke="${p.ink}" stroke-opacity="0.15" stroke-width="1"/>`
  const businessY = design.hero ? 56 : 82
  body += text(CENTER, businessY, input.business, { size: 14, weight: 700, fill: p.ink, anchor: 'middle', spacing: 5, upper: true })
  if (design.hero) body += heroAt(design.hero, p, CENTER - 130, 74, 1)
  const head = fit(input.headline, framed ? 470 : 500, design.hero ? 46 : 56, design.hero ? 2 : 3, 26, design.serif ? 0.5 : 0.54)
  const headY = design.hero ? 270 : 166
  const sub = wrap(input.subline, 50).slice(0, 2)
  const cardY = headY + (head.lines.length - 1) * head.size * 1.06 + 40
  const cardSize = Math.max(170, Math.min(290, limit - cardY - sub.length * 22 - 34))
  body +=
    lines(CENTER, headY, head.lines, head.size * 1.06, { size: head.size, weight: design.serif ? 400 : 800, fill: p.ink, anchor: 'middle', family: headFamily, italic: design.serif }) +
    qrCard(m, CENTER - cardSize / 2, cardY, cardSize, { radius: 24, shadow: design.mood !== 'paper', fg: p.qr, style }) +
    offerPill(CENTER, cardY - 2) +
    lines(CENTER, cardY + cardSize + 34, sub, 22, { size: 16, fill: p.ink, anchor: 'middle', opacity: 0.85 }) +
    footer
  if (design.ribbon) body += ribbonOf(design.ribbon, p)
  return svg(body, defs)
}

/* --------------------------------------------------------------------------
   The catalogue
   -------------------------------------------------------------------------- */

const DESIGNS: Design[] = [
  // Rentals
  { id: 'key-drop', name: 'Key drop', description: 'Bold and friendly for any rental desk.', niches: ['rentals'], accent: '#14b8a6', mood: 'vivid', layout: 'centre', hero: 'key', pattern: 'dots', ribbon: 'For rent' },
  { id: 'by-the-hour', name: 'By the hour', description: 'Clear and calm for hourly hire.', niches: ['rentals'], accent: '#f59e0b', mood: 'light', layout: 'left', hero: 'key', pattern: 'grid' },
  { id: 'board-rental', name: 'Board rental', description: 'Surfboards and paddleboards to go.', niches: ['rentals', 'watersports'], accent: '#f97316', mood: 'dark', layout: 'split', hero: 'surf', pattern: 'stripes' },
  { id: 'scooter-hire', name: 'Scooter hire', description: 'Zippy, for scooter and e-scooter hire.', niches: ['rentals', 'bikes'], accent: '#84cc16', mood: 'vivid', layout: 'centre', hero: 'scooter', scene: 'road' },
  { id: 'rental-desk', name: 'Rental desk', description: 'Neat and printed-paper simple.', niches: ['rentals', 'generic'], accent: '#0f766e', mood: 'paper', layout: 'frame', hero: 'key', pattern: 'stripes' },
  { id: 'pick-up-go', name: 'Pick up & go', description: 'Car hire at the hotel door.', niches: ['rentals', 'cars'], accent: '#3b82f6', mood: 'light', layout: 'centre', hero: 'car', scene: 'road', ribbon: 'Rent me' },
  // Cars and off-road
  { id: 'open-road', name: 'Open road', description: 'Sunset drives and road trips.', niches: ['cars'], accent: '#f97316', mood: 'vivid', layout: 'centre', hero: 'car', scene: 'road', pattern: 'rays' },
  { id: 'off-road', name: 'Off-road', description: 'Jeep safaris and 4x4 trails.', niches: ['cars', 'adventure'], accent: '#facc15', mood: 'dark', layout: 'split', hero: 'jeep', pattern: 'tracks' },
  { id: 'dune-bash', name: 'Dune bash', description: 'Desert safaris and dune drives.', niches: ['cars', 'adventure'], accent: '#d97706', mood: 'vivid', layout: 'centre', hero: 'jeep', scene: 'dunes' },
  { id: 'road-trip', name: 'Road trip', description: 'A map-style poster for drive tours.', niches: ['cars', 'tours'], accent: '#b45309', mood: 'paper', layout: 'left', hero: 'car', pattern: 'topo' },
  { id: 'quad-tours', name: 'Quad tours', description: 'ATVs, buggies and mud.', niches: ['cars', 'adventure'], accent: '#a3e635', mood: 'dark', layout: 'centre', hero: 'tire', pattern: 'tracks', ribbon: 'ATV' },
  // Bikes
  { id: 'pedal-power', name: 'Pedal power', description: 'Bike hire and cycle tours.', niches: ['bikes'], accent: '#16a34a', mood: 'vivid', layout: 'centre', hero: 'bicycle', pattern: 'dots' },
  { id: 'city-cruiser', name: 'City cruiser', description: 'Bike tours through town.', niches: ['bikes', 'tours'], accent: '#10b981', mood: 'light', layout: 'centre', hero: 'bicycle', scene: 'skyline' },
  { id: 'e-bike', name: 'E-bike', description: 'Electric bikes, electric blue.', niches: ['bikes', 'rentals'], accent: '#3b82f6', mood: 'dark', layout: 'split', hero: 'bicycle', pattern: 'grid', ribbon: 'Electric' },
  { id: 'trail-ride', name: 'Trail ride', description: 'Mountain biking, map style.', niches: ['bikes', 'adventure'], accent: '#c2410c', mood: 'paper', layout: 'left', hero: 'bicycle', pattern: 'topo' },
  { id: 'scoot-around', name: 'Scoot around', description: 'Playful scooter and moped hire.', niches: ['bikes', 'rentals'], accent: '#ec4899', mood: 'vivid', layout: 'left', hero: 'scooter', pattern: 'stripes' },
  // Boats
  { id: 'set-sail', name: 'Set sail', description: 'Night sails and starry cruises.', niches: ['boats'], accent: '#38bdf8', mood: 'dark', layout: 'centre', hero: 'sailboat', scene: 'waves', pattern: 'stars' },
  { id: 'harbour-cruise', name: 'Harbour cruise', description: 'Sightseeing boats from the harbour.', niches: ['boats', 'tours'], accent: '#0284c7', mood: 'light', layout: 'centre', hero: 'helm', scene: 'harbour' },
  { id: 'speedboat', name: 'Speedboat', description: 'Fast boats and island runs.', niches: ['boats', 'watersports'], accent: '#06b6d4', mood: 'vivid', layout: 'split', hero: 'speedboat', pattern: 'stripes' },
  { id: 'yacht-charter', name: 'Yacht charter', description: 'Refined, for private charters.', niches: ['boats'], accent: '#1e3a8a', mood: 'paper', layout: 'frame', hero: 'anchor', pattern: 'wavelines', ribbon: 'Charter', serif: true },
  { id: 'sunset-sail', name: 'Sunset sail', description: 'Golden-hour cruises.', niches: ['boats', 'parties'], accent: '#fb7185', mood: 'vivid', layout: 'centre', hero: 'sailboat', scene: 'waves', pattern: 'rays' },
  { id: 'captains-table', name: "Captain's table", description: 'Deck dinners and private boats.', niches: ['boats'], accent: '#14b8a6', mood: 'dark', layout: 'left', hero: 'helm', pattern: 'wavelines' },
  // Watersports
  { id: 'make-a-splash', name: 'Make a splash', description: 'All-round watersports.', niches: ['watersports'], accent: '#06b6d4', mood: 'vivid', layout: 'centre', hero: 'wave', scene: 'waves', pattern: 'bubbles', dots: true },
  { id: 'surf-school', name: 'Surf school', description: 'Lessons and board hire.', niches: ['watersports', 'rentals'], accent: '#f59e0b', mood: 'light', layout: 'centre', hero: 'surf', scene: 'waves' },
  { id: 'jet-ski', name: 'Jet ski', description: 'Loud, fast and fun.', niches: ['watersports'], accent: '#d946ef', mood: 'dark', layout: 'split', hero: 'jetski', pattern: 'stripes', ribbon: 'Ride' },
  { id: 'paddle-out', name: 'Paddle out', description: 'Kayaks and paddleboards.', niches: ['watersports', 'rentals'], accent: '#0d9488', mood: 'light', layout: 'left', hero: 'kayak', pattern: 'wavelines' },
  { id: 'reef-dive', name: 'Reef dive', description: 'Snorkelling and diving trips.', niches: ['watersports', 'boats'], accent: '#2563eb', mood: 'dark', layout: 'centre', hero: 'fish', scene: 'reef', pattern: 'bubbles', dots: true },
  // Fishing
  { id: 'catch-of-the-day', name: 'Catch of the day', description: 'Fishing charters, all day.', niches: ['fishing', 'boats'], accent: '#14b8a6', mood: 'dark', layout: 'centre', hero: 'fish', scene: 'waves', pattern: 'bubbles' },
  { id: 'reel-it-in', name: 'Reel it in', description: 'Bright and punchy for fishing trips.', niches: ['fishing'], accent: '#f97316', mood: 'vivid', layout: 'left', hero: 'hook', pattern: 'wavelines' },
  { id: 'deep-sea', name: 'Deep sea', description: 'Big-game and deep-sea fishing.', niches: ['fishing', 'boats'], accent: '#0ea5e9', mood: 'dark', layout: 'split', hero: 'fish', pattern: 'bubbles' },
  { id: 'fly-fishing', name: 'Fly fishing', description: 'Rivers and lakes, classic style.', niches: ['fishing', 'adventure'], accent: '#15803d', mood: 'paper', layout: 'frame', hero: 'hook', pattern: 'topo', serif: true },
  // Adventure
  { id: 'find-your-trail', name: 'Find your trail', description: 'Hikes and guided treks.', niches: ['adventure'], accent: '#ea580c', mood: 'paper', layout: 'centre', hero: 'compass', pattern: 'topo' },
  { id: 'peak-bagger', name: 'Peak bagger', description: 'Mountain days and summit tours.', niches: ['adventure'], accent: '#7c3aed', mood: 'vivid', layout: 'centre', hero: 'mountains', scene: 'hills' },
  { id: 'zip-and-climb', name: 'Zip & climb', description: 'Ziplines, ropes and climbing.', niches: ['adventure'], accent: '#22c55e', mood: 'dark', layout: 'split', hero: 'mountains', pattern: 'stripes' },
  { id: 'wild-side', name: 'Wild side', description: 'Outdoor days for every level.', niches: ['adventure', 'generic'], accent: '#65a30d', mood: 'light', layout: 'left', hero: 'compass', pattern: 'dots' },
  { id: 'sky-high', name: 'Sky high', description: 'Balloon rides and scenic flights.', niches: ['adventure', 'tours'], accent: '#0ea5e9', mood: 'vivid', layout: 'centre', hero: 'balloon', pattern: 'dots' },
  // Parties and nightlife
  { id: 'lets-party', name: "Let's party", description: 'Birthdays, groups and celebrations.', niches: ['parties'], accent: '#a855f7', mood: 'dark', layout: 'centre', hero: 'balloons', pattern: 'confetti' },
  { id: 'disco-night', name: 'Disco night', description: 'Club nights and dance cruises.', niches: ['parties'], accent: '#e879f9', mood: 'dark', layout: 'centre', hero: 'disco', pattern: 'rays' },
  { id: 'sunset-cocktails', name: 'Sunset cocktails', description: 'Bars, sundowners and beach clubs.', niches: ['parties'], accent: '#fb7185', mood: 'vivid', layout: 'centre', hero: 'cocktail', scene: 'waves' },
  { id: 'boat-party', name: 'Boat party', description: 'Music on the water.', niches: ['parties', 'boats'], accent: '#6366f1', mood: 'dark', layout: 'split', hero: 'music', pattern: 'confetti' },
  { id: 'vip', name: 'VIP', description: 'Black and gold for the good tables.', niches: ['parties'], accent: '#eab308', mood: 'dark', layout: 'frame', hero: 'disco', pattern: 'stars', ribbon: 'VIP' },
  { id: 'celebrate', name: 'Celebrate', description: 'Bright for any big day.', niches: ['parties', 'generic'], accent: '#ec4899', mood: 'vivid', layout: 'left', hero: 'balloons', pattern: 'confetti' },
  // Tours and attractions
  { id: 'see-the-city', name: 'See the city', description: 'City tours and walks.', niches: ['tours'], accent: '#f97316', mood: 'light', layout: 'centre', hero: 'pin', scene: 'skyline' },
  { id: 'snap-and-explore', name: 'Snap & explore', description: 'Photo tours and sightseeing.', niches: ['tours'], accent: '#6366f1', mood: 'vivid', layout: 'split', hero: 'camera', pattern: 'dots' },
  { id: 'island-hopping', name: 'Island hopping', description: 'Island tours and beach days.', niches: ['tours', 'boats'], accent: '#14b8a6', mood: 'vivid', layout: 'centre', hero: 'palm', scene: 'waves' },
  { id: 'walking-tour', name: 'Walking tour', description: 'A map for guided walks.', niches: ['tours'], accent: '#dc2626', mood: 'paper', layout: 'left', hero: 'pin', pattern: 'grid' },
  // Camping and outdoors
  { id: 'under-the-stars', name: 'Under the stars', description: 'Campsites and night hikes.', niches: ['camping', 'adventure'], accent: '#818cf8', mood: 'dark', layout: 'centre', hero: 'tent', scene: 'pines', pattern: 'stars' },
  { id: 'campfire-stories', name: 'Campfire stories', description: 'Cosy evenings outdoors.', niches: ['camping'], accent: '#f97316', mood: 'dark', layout: 'centre', hero: 'fire', scene: 'pines' },
  { id: 'glamping', name: 'Glamping', description: 'Soft and stylish for glamping.', niches: ['camping', 'wellness'], accent: '#65a30d', mood: 'light', layout: 'frame', hero: 'tent', pattern: 'dots', serif: true },
  // Snow
  { id: 'fresh-powder', name: 'Fresh powder', description: 'Ski and snowboard days.', niches: ['snow'], accent: '#0ea5e9', mood: 'light', layout: 'centre', hero: 'snowflake', scene: 'slopes', pattern: 'dots' },
  { id: 'ski-school', name: 'Ski school', description: 'Lessons and ski hire.', niches: ['snow', 'rentals'], accent: '#2563eb', mood: 'vivid', layout: 'split', hero: 'skis', pattern: 'stripes' },
  { id: 'apres', name: 'Après', description: 'After-ski evenings.', niches: ['snow', 'parties'], accent: '#c084fc', mood: 'dark', layout: 'centre', hero: 'snowflake', scene: 'slopes', pattern: 'stars' },
  // Wellness
  { id: 'breathe', name: 'Breathe', description: 'Yoga, retreats and calm.', niches: ['wellness'], accent: '#4d7c0f', mood: 'light', layout: 'centre', hero: 'leaf', pattern: 'bokeh', serif: true },
  { id: 'sunrise-yoga', name: 'Sunrise yoga', description: 'Morning classes outdoors.', niches: ['wellness'], accent: '#fb923c', mood: 'vivid', layout: 'centre', hero: 'sun', scene: 'hills', serif: true },
  { id: 'spa-day', name: 'Spa day', description: 'Quiet luxury for spas.', niches: ['wellness'], accent: '#be185d', mood: 'paper', layout: 'frame', hero: 'leaf', serif: true },
  // Any business
  { id: 'aurora', name: 'Aurora', description: 'Glowing colour for anything.', niches: ['generic'], accent: '#22d3ee', mood: 'dark', layout: 'centre', pattern: 'bokeh' },
  { id: 'sunburst', name: 'Sunburst', description: 'Cheerful and impossible to miss.', niches: ['generic'], accent: '#f59e0b', mood: 'vivid', layout: 'centre', hero: 'sun', pattern: 'rays' },
  { id: 'graph-paper', name: 'Graph paper', description: 'Tidy and technical.', niches: ['generic'], accent: '#2563eb', mood: 'paper', layout: 'left', pattern: 'grid' },
  { id: 'polka', name: 'Polka', description: 'Soft dots, friendly feel.', niches: ['generic'], accent: '#ec4899', mood: 'light', layout: 'centre', pattern: 'dots', dots: true },
  { id: 'starry', name: 'Starry', description: 'Dark and starry, with a ribbon.', niches: ['generic'], accent: '#a78bfa', mood: 'dark', layout: 'centre', pattern: 'stars', ribbon: 'Book now' },
]

const NICHE_TEMPLATES: PosterTemplate[] = DESIGNS.map((design) => ({
  id: design.id,
  name: design.name,
  description: design.description,
  accent: design.accent,
  niches: design.niches,
  render: (input, m) => compose(design, input, m),
}))

/** Every design: the hand-drawn eight first, then the niche designs. */
export const ALL_POSTER_TEMPLATES: PosterTemplate[] = [...POSTER_TEMPLATES, ...NICHE_TEMPLATES]

/** A first guess at a niche from what the code opens, so the studio starts in the right place. */
export function guessNiche(words: string): PosterNiche | null {
  const value = words.toLowerCase()
  const rules: [RegExp, PosterNiche][] = [
    [/fish|angl|catch/, 'fishing'],
    [/jet ?ski|surf|paddle|kayak|snorkel|dive|diving|parasail|wake/, 'watersports'],
    [/boat|sail|yacht|cruise|catamaran|charter|ferry/, 'boats'],
    [/e-?bike|bike|cycl|scooter|moped/, 'bikes'],
    [/car|jeep|4x4|atv|quad|buggy|safari|drive/, 'cars'],
    [/rent|hire/, 'rentals'],
    [/party|club|night|bar|cocktail|disco|dj/, 'parties'],
    [/camp|tent|glamp/, 'camping'],
    [/ski|snow|board/, 'snow'],
    [/yoga|spa|wellness|retreat|massage/, 'wellness'],
    [/hike|trek|zip|climb|canyon|raft|adventure|balloon/, 'adventure'],
    [/tour|city|walk|museum|island|sightsee/, 'tours'],
  ]
  return rules.find(([pattern]) => pattern.test(value))?.[1] ?? null
}
