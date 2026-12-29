import qrcode from 'qrcode-generator'

/* ==========================================================================
   QR posters — print-ready designs for a QR code.

   Every design is one SVG at A-paper proportions (600 × 848), so the same
   drawing is the on-screen preview, the printed page (any A size or Letter,
   scaled to fit) and the downloaded PNG or SVG. Text uses system fonts so it
   looks the same everywhere it is drawn. The code itself always stays dark
   on white with its three corner squares solid, so it scans from across a
   lobby.
   ========================================================================== */

export const POSTER_W = 600
export const POSTER_H = 848

export interface PosterInput {
  business: string
  headline: string
  subline: string
  /** Optional offer on a badge: "10% off when you book here". */
  offer?: string
  /** Small print at the foot: who it is from, or the link. */
  footer?: string
  /** The short code printed beside the QR, for typing in by hand. */
  code?: string
  accent: string
}

export interface QrMatrix {
  count: number
  dark: boolean[][]
}

export function qrMatrix(value: string): QrMatrix {
  const qr = qrcode(0, 'Q')
  qr.addData(value)
  qr.make()
  const count = qr.getModuleCount()
  const dark = Array.from({ length: count }, (_, row) => Array.from({ length: count }, (_, col) => qr.isDark(row, col)))
  return { count, dark }
}

/* --------------------------------------------------------------------------
   Drawing helpers
   -------------------------------------------------------------------------- */

export const SANS = "'Helvetica Neue', Helvetica, Arial, sans-serif"
export const SERIF = "Georgia, 'Times New Roman', serif"
export const MONO = "'SFMono-Regular', Menlo, Consolas, monospace"

export const escapeXml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char] ?? char)

/** Words into lines of at most `max` characters. */
export function wrap(text: string, max: number): string[] {
  const out: string[] = []
  let line = ''
  for (const word of text.trim().split(/\s+/).filter(Boolean)) {
    if (!line) line = word
    else if ((line + ' ' + word).length <= max) line += ' ' + word
    else {
      out.push(line)
      line = word
    }
  }
  if (line) out.push(line)
  return out
}

/** The biggest size, from `size` down to `min`, at which the text fits `width` in `maxLines` lines. */
export function fit(text: string, width: number, size: number, maxLines: number, min = 18, ratio = 0.54): { size: number; lines: string[] } {
  let current = size
  while (current > min) {
    const lines = wrap(text, Math.max(4, Math.floor(width / (current * ratio))))
    if (lines.length <= maxLines) return { size: current, lines }
    current -= 2
  }
  const lines = wrap(text, Math.max(4, Math.floor(width / (min * ratio))))
  return { size: min, lines: lines.slice(0, maxLines) }
}

export interface TextStyle {
  size: number
  weight?: number | string
  fill?: string
  anchor?: 'start' | 'middle' | 'end'
  family?: string
  spacing?: number
  italic?: boolean
  opacity?: number
  upper?: boolean
}

export function text(x: number, y: number, value: string, style: TextStyle): string {
  const body = escapeXml(style.upper ? value.toUpperCase() : value)
  return `<text x="${x}" y="${y}" font-family="${style.family ?? SANS}" font-size="${style.size}" font-weight="${style.weight ?? 400}" fill="${style.fill ?? '#0b0b12'}" text-anchor="${style.anchor ?? 'start'}"${style.spacing ? ` letter-spacing="${style.spacing}"` : ''}${style.italic ? ' font-style="italic"' : ''}${style.opacity !== undefined ? ` opacity="${style.opacity}"` : ''}>${body}</text>`
}

/** Lines stacked from a first baseline, `lead` apart. */
export function lines(x: number, y: number, list: string[], lead: number, style: TextStyle): string {
  return list.map((line, index) => text(x, y + index * lead, line, style)).join('')
}

/** A pill badge centred on x (or starting at x), for an offer. */
export function pill(x: number, y: number, value: string, fill: string, ink: string, anchor: 'middle' | 'start' = 'middle', size = 17): string {
  const width = Math.round(value.length * size * 0.56 + 36)
  const left = anchor === 'middle' ? x - width / 2 : x
  return `<rect x="${left}" y="${y - size - 6}" width="${width}" height="${size + 20}" rx="${(size + 20) / 2}" fill="${fill}"/>${text(left + width / 2, y + 2, value, { size, weight: 700, fill: ink, anchor: 'middle' })}`
}

const inFinder = (row: number, col: number, count: number) =>
  (row < 7 && col < 7) || (row < 7 && col >= count - 7) || (row >= count - 7 && col < 7)

/**
 * The code at (x, y), `size` wide. `square` is the classic look; `dots`
 * draws round modules with rounded corner squares, which still scans.
 */
export function qr(m: QrMatrix, x: number, y: number, size: number, options: { fg?: string; style?: 'square' | 'dots' } = {}): string {
  const fg = options.fg ?? '#0b0b12'
  const style = options.style ?? 'square'
  const unit = size / m.count
  let d = ''
  if (style === 'square') {
    for (let row = 0; row < m.count; row++) {
      let col = 0
      while (col < m.count) {
        if (!m.dark[row]![col]) {
          col++
          continue
        }
        let run = 1
        while (col + run < m.count && m.dark[row]![col + run]) run++
        d += `M${col} ${row}h${run}v1h-${run}z`
        col += run
      }
    }
    return `<g transform="translate(${x} ${y}) scale(${unit})" shape-rendering="crispEdges"><path d="${d}" fill="${fg}"/></g>`
  }
  for (let row = 0; row < m.count; row++) {
    for (let col = 0; col < m.count; col++) {
      if (!m.dark[row]![col] || inFinder(row, col, m.count)) continue
      d += `M${col + 0.08} ${row + 0.5}a0.42 0.42 0 1 0 0.84 0a0.42 0.42 0 1 0 -0.84 0z`
    }
  }
  const eye = (ex: number, ey: number) =>
    `<rect x="${ex + 0.5}" y="${ey + 0.5}" width="6" height="6" rx="1.7" fill="none" stroke="${fg}" stroke-width="1"/><rect x="${ex + 2}" y="${ey + 2}" width="3" height="3" rx="0.9" fill="${fg}"/>`
  return `<g transform="translate(${x} ${y}) scale(${unit})"><path d="${d}" fill="${fg}"/>${eye(0, 0)}${eye(m.count - 7, 0)}${eye(0, m.count - 7)}</g>`
}

/** A white card with the code inside, `pad` of white round it. */
export function qrCard(m: QrMatrix, x: number, y: number, size: number, options: { radius?: number; pad?: number; fg?: string; style?: 'square' | 'dots'; shadow?: boolean; fill?: string } = {}): string {
  const pad = options.pad ?? Math.round(size * 0.08)
  const shadow = options.shadow ? ' filter="url(#shadow)"' : ''
  return `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${options.radius ?? 24}" fill="${options.fill ?? '#ffffff'}"${shadow}/>${qr(m, x + pad, y + pad, size - pad * 2, { fg: options.fg, style: options.style })}`
}

const SHADOW = `<filter id="shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#000" flood-opacity="0.22"/></filter>`

export function svg(body: string, defs = ''): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${POSTER_W} ${POSTER_H}" width="${POSTER_W}" height="${POSTER_H}"><defs>${SHADOW}${defs}</defs>${body}</svg>`
}

/** A colour lighter or darker: amount −1 (black) … 1 (white). */
export function shade(hex: string, amount: number): string {
  const value = hex.replace('#', '')
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value
  const channels = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16))
  const mixed = channels.map((c) => Math.round(amount >= 0 ? c + (255 - c) * amount : c * (1 + amount)))
  return `#${mixed.map((c) => Math.max(0, Math.min(255, c)).toString(16).padStart(2, '0')).join('')}`
}

/* --------------------------------------------------------------------------
   The designs
   -------------------------------------------------------------------------- */

export interface PosterTemplate {
  id: string
  name: string
  /** One line on where it works best. */
  description: string
  accent: string
  /** The kinds of business it suits; the studio filters by them. */
  niches: PosterNiche[]
  render: (input: PosterInput, m: QrMatrix) => string
}

export type PosterNiche = 'generic' | 'adventure' | 'rentals' | 'cars' | 'bikes' | 'boats' | 'watersports' | 'fishing' | 'parties' | 'tours' | 'camping' | 'snow' | 'wellness'

export const POSTER_NICHES: { value: PosterNiche; label: string }[] = [
  { value: 'generic', label: 'Any business' },
  { value: 'adventure', label: 'Adventure' },
  { value: 'rentals', label: 'Rentals' },
  { value: 'cars', label: 'Cars & off-road' },
  { value: 'bikes', label: 'Bikes & scooters' },
  { value: 'boats', label: 'Boats & charters' },
  { value: 'watersports', label: 'Watersports' },
  { value: 'fishing', label: 'Fishing' },
  { value: 'parties', label: 'Parties & nightlife' },
  { value: 'tours', label: 'Tours & attractions' },
  { value: 'camping', label: 'Camping & outdoors' },
  { value: 'snow', label: 'Snow' },
  { value: 'wellness', label: 'Wellness' },
]

export const CENTER = POSTER_W / 2

export const POSTER_TEMPLATES: PosterTemplate[] = [
  {
    id: 'sunset',
    name: 'Retro sunset',
    description: 'Warm and loud: beach bars, surf shops, hotel pools.',
    accent: '#ff4f81',
    niches: ['watersports', 'parties'],
    render: (input, m) => {
      const head = fit(input.headline, 500, 52, 2, 30)
      const sun = `<circle cx="${CENTER}" cy="225" r="140" fill="#ffd66b"/>` +
        [0, 1, 2, 3, 4].map((i) => `<rect x="150" y="${240 + i * 26}" width="300" height="${6 + i * 3}" fill="url(#bg)"/>`).join('')
      const waves = `<path d="M0 330 Q75 305 150 330 T300 330 T450 330 T600 330 V848 H0Z" fill="#ffffff" opacity="0.14"/><path d="M0 352 Q75 330 150 352 T300 352 T450 352 T600 352 V848 H0Z" fill="#ffffff" opacity="0.1"/>`
      const headY = 420
      const cardY = headY + (head.lines.length - 1) * head.size * 1.05 + 44
      const cardSize = Math.min(270, 790 - cardY - 56)
      return svg(
        `<rect width="600" height="848" fill="url(#bg)"/>${sun}${waves}` +
          text(CENTER, 64, input.business, { size: 15, weight: 700, fill: '#ffffff', anchor: 'middle', spacing: 4, upper: true }) +
          lines(CENTER, headY, head.lines, head.size * 1.05, { size: head.size, weight: 800, fill: '#ffffff', anchor: 'middle' }) +
          qrCard(m, CENTER - cardSize / 2, cardY, cardSize, { radius: 28, shadow: true }) +
          (input.offer ? pill(CENTER, cardY - 4, input.offer, '#ffd66b', '#3b1a00') : '') +
          lines(CENTER, cardY + cardSize + 38, wrap(input.subline, 52).slice(0, 2), 22, { size: 16, fill: '#ffffff', anchor: 'middle', opacity: 0.92 }) +
          (input.footer ? text(CENTER, 828, input.footer, { size: 12, fill: '#ffffff', anchor: 'middle', opacity: 0.75 }) : ''),
        `<linearGradient id="bg" x1="0" y1="0" x2="0" y2="848" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ff9a3c"/><stop offset="0.5" stop-color="${input.accent}"/><stop offset="1" stop-color="${shade(input.accent, -0.55)}"/></linearGradient>`,
      )
    },
  },
  {
    id: 'ocean',
    name: 'Deep ocean',
    description: 'Calm and premium: harbours, dive shops, boat tours.',
    accent: '#0ea5b7',
    niches: ['boats', 'watersports'],
    render: (input, m) => {
      const head = fit(input.headline, 500, 60, 3, 32)
      const sub = wrap(input.subline, 46).slice(0, 2)
      const subY = 150 + (head.lines.length - 1) * head.size * 1.04 + 46
      const cardY = subY + sub.length * 24 + 30
      const cardSize = Math.min(300, 700 - cardY)
      const waves =
        `<path d="M0 700 C120 660 220 740 340 700 S520 660 600 690 V848 H0Z" fill="#ffffff" opacity="0.12"/>` +
        `<path d="M0 735 C140 700 240 770 360 735 S520 705 600 725 V848 H0Z" fill="#ffffff" opacity="0.16"/>` +
        `<path d="M0 772 C150 742 260 800 380 772 S530 748 600 764 V848 H0Z" fill="${shade(input.accent, -0.7)}" opacity="0.55"/>`
      const bubbles = [[520, 120, 14], [548, 176, 8], [500, 210, 5], [560, 260, 11], [470, 92, 6]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="2"/>`).join('')
      return svg(
        `<rect width="600" height="848" fill="url(#bg)"/>${bubbles}${waves}` +
          text(48, 84, input.business, { size: 14, weight: 700, fill: '#ffffff', spacing: 3.5, upper: true, opacity: 0.85 }) +
          `<rect x="48" y="100" width="44" height="4" rx="2" fill="#ffffff" opacity="0.8"/>` +
          lines(48, 150 + head.size * 0.3, head.lines, head.size * 1.04, { size: head.size, weight: 800, fill: '#ffffff' }) +
          lines(48, subY, sub, 24, { size: 17, fill: '#ffffff', opacity: 0.85 }) +
          qrCard(m, 48, cardY, cardSize, { radius: 26, shadow: true, fg: shade(input.accent, -0.75), style: 'dots' }) +
          `<path d="M${48 + cardSize + 26} ${cardY + cardSize / 2} h56 m-14 -12 l14 12 l-14 12" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" transform="rotate(180 ${48 + cardSize + 54} ${cardY + cardSize / 2})"/>` +
          lines(48 + cardSize + 26, cardY + cardSize / 2 + 44, ['Point your', 'camera here'], 22, { size: 17, weight: 700, fill: '#ffffff' }) +
          (input.offer ? pill(48 + cardSize + 26, cardY + 40, input.offer.length > 16 ? `${input.offer.slice(0, 15)}…` : input.offer, '#ffffff', shade(input.accent, -0.6), 'start', 15) : '') +
          (input.footer ? text(CENTER, 822, input.footer, { size: 12, fill: '#ffffff', anchor: 'middle', opacity: 0.85 }) : ''),
        `<linearGradient id="bg" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="${shade(input.accent, -0.72)}"/><stop offset="0.6" stop-color="${shade(input.accent, -0.25)}"/><stop offset="1" stop-color="${shade(input.accent, 0.25)}"/></linearGradient>`,
      )
    },
  },
  {
    id: 'minimal',
    name: 'Clean minimal',
    description: 'Quiet and smart: hotel reception, spas, offices.',
    accent: '#111111',
    niches: ['generic', 'wellness'],
    render: (input, m) => {
      const head = fit(input.headline, 470, 54, 3, 28)
      const headY = 190
      const qrY = headY + (head.lines.length - 1) * head.size * 1.06 + 70
      const qrSize = Math.min(320, 700 - qrY - 40)
      return svg(
        `<rect width="600" height="848" fill="#fafaf7"/><rect x="24" y="24" width="552" height="800" fill="none" stroke="#111111" stroke-width="2"/>` +
          `<circle cx="${CENTER}" cy="92" r="6" fill="${input.accent}"/>` +
          text(CENTER, 130, input.business, { size: 14, weight: 600, fill: '#111111', anchor: 'middle', spacing: 5, upper: true }) +
          lines(CENTER, headY, head.lines, head.size * 1.06, { size: head.size, weight: 700, fill: '#111111', anchor: 'middle', spacing: -1 }) +
          `<rect x="${CENTER - 30}" y="${qrY - 34}" width="60" height="3" fill="${input.accent}"/>` +
          qr(m, CENTER - qrSize / 2, qrY, qrSize) +
          (input.code ? text(CENTER, qrY + qrSize + 34, input.code, { size: 14, family: MONO, fill: '#111111', anchor: 'middle', spacing: 4 }) : '') +
          lines(CENTER, qrY + qrSize + (input.code ? 66 : 40), wrap(input.subline, 56).slice(0, 2), 21, { size: 15, fill: '#444444', anchor: 'middle' }) +
          (input.offer ? text(CENTER, 772, input.offer, { size: 16, weight: 700, fill: input.accent, anchor: 'middle' }) : '') +
          (input.footer ? text(CENTER, 800, input.footer, { size: 11, fill: '#777777', anchor: 'middle', spacing: 1 }) : ''),
      )
    },
  },
  {
    id: 'bold',
    name: 'Bold block',
    description: 'Big and graphic: noticeboards, shop windows, street signs.',
    accent: '#ffcc00',
    niches: ['generic', 'rentals'],
    render: (input, m) => {
      const head = fit(input.headline, 250, 30, 4, 18)
      const ink = '#111111'
      return svg(
        `<rect width="600" height="848" fill="#ffffff"/><rect width="600" height="440" fill="${input.accent}"/>` +
          ['SCAN.', 'BOOK.', 'GO.'].map((word, i) => text(36, 150 + i * 122, word, { size: 128, weight: 900, fill: ink, spacing: -6 })).join('') +
          `<circle cx="520" cy="80" r="40" fill="${ink}"/>` + text(520, 88, '→', { size: 34, weight: 700, fill: input.accent, anchor: 'middle' }) +
          text(36, 492, input.business, { size: 13, weight: 800, fill: ink, spacing: 3, upper: true }) +
          lines(36, 534, head.lines, head.size * 1.12, { size: head.size, weight: 800, fill: ink }) +
          lines(36, 534 + head.lines.length * head.size * 1.12 + 14, wrap(input.subline, 30).slice(0, 3), 20, { size: 14, fill: '#444444' }) +
          `<rect x="318" y="478" width="248" height="248" fill="${ink}"/>` + qrCard(m, 326, 486, 232, { radius: 0, pad: 14 }) +
          (input.offer ? `<rect x="36" y="748" width="528" height="48" fill="${ink}"/>` + text(CENTER, 779, input.offer, { size: 18, weight: 800, fill: input.accent, anchor: 'middle', upper: true, spacing: 1.5 }) : '') +
          (input.footer ? text(CENTER, 826, input.footer, { size: 11, fill: '#555555', anchor: 'middle' }) : ''),
      )
    },
  },
  {
    id: 'tropical',
    name: 'Tropical night',
    description: 'Neon after dark: night tours, rooftop bars, resorts.',
    accent: '#39f3bb',
    niches: ['parties'],
    render: (input, m) => {
      const head = fit(input.headline, 480, 50, 2, 28)
      const leaf = (x: number, y: number, rotate: number, scale: number, fill: string) =>
        `<g transform="translate(${x} ${y}) rotate(${rotate}) scale(${scale})"><path d="M0 0 C40 -60 140 -70 220 -10 C140 -20 60 0 0 0Z" fill="${fill}"/><path d="M0 0 C50 -30 120 -40 200 -14" fill="none" stroke="#04140f" stroke-opacity="0.35" stroke-width="2"/></g>`
      const leaves =
        leaf(-30, 120, -20, 1.2, '#0f5f4a') + leaf(-40, 200, 10, 1, '#0b4a3a') + leaf(630, 90, 200, 1.15, '#0f5f4a') + leaf(640, 180, 170, 0.95, '#0b4a3a') +
        leaf(-30, 840, -35, 1.1, '#0b4a3a') + leaf(640, 830, 215, 1.1, '#0f5f4a')
      const stars = [[120, 70], [470, 60], [380, 130], [210, 150], [520, 220], [80, 260], [300, 40]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 === 0 ? 2.4 : 1.4}" fill="#ffffff" opacity="0.8"/>`).join('')
      const headY = 300
      const cardY = headY + (head.lines.length - 1) * head.size * 1.08 + 50
      const cardSize = Math.min(280, 770 - cardY - 50)
      return svg(
        `<rect width="600" height="848" fill="url(#bg)"/>${stars}<circle cx="${CENTER}" cy="150" r="62" fill="#fff6d6" opacity="0.95"/>${leaves}` +
          text(CENTER, 250, input.business, { size: 14, weight: 700, fill: input.accent, anchor: 'middle', spacing: 5, upper: true }) +
          lines(CENTER, headY, head.lines, head.size * 1.08, { size: head.size, weight: 800, fill: '#ffffff', anchor: 'middle' }) +
          `<rect x="${CENTER - cardSize / 2 - 10}" y="${cardY - 10}" width="${cardSize + 20}" height="${cardSize + 20}" rx="34" fill="none" stroke="${input.accent}" stroke-width="5" filter="url(#glow)"/>` +
          qrCard(m, CENTER - cardSize / 2, cardY, cardSize, { radius: 26 }) +
          (input.offer ? pill(CENTER, cardY + cardSize + 46, input.offer, input.accent, '#04140f') : '') +
          lines(CENTER, cardY + cardSize + (input.offer ? 92 : 50), wrap(input.subline, 50).slice(0, 2), 22, { size: 16, fill: '#e6e9ff', anchor: 'middle', opacity: 0.9 }) +
          (input.footer ? text(CENTER, 828, input.footer, { size: 12, fill: '#c9cdf5', anchor: 'middle', opacity: 0.8 }) : ''),
        `<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0f2c"/><stop offset="1" stop-color="#22104a"/></linearGradient><filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`,
      )
    },
  },
  {
    id: 'editorial',
    name: 'Editorial',
    description: 'Magazine style: boutique hotels, cafés, galleries.',
    accent: '#b4532a',
    niches: ['generic', 'tours'],
    render: (input, m) => {
      const ink = '#1d1a16'
      const head = fit(input.headline, 500, 54, 3, 28, 0.5)
      const headY = 230
      const qrY = headY + (head.lines.length - 1) * head.size * 1.1 + 62
      const qrSize = Math.min(260, 740 - qrY - 30)
      return svg(
        `<rect width="600" height="848" fill="#f3ede2"/>` +
          `<rect x="40" y="48" width="520" height="1.5" fill="${ink}"/><rect x="40" y="54" width="520" height="0.8" fill="${ink}"/>` +
          text(CENTER, 104, input.business, { size: 30, family: SERIF, weight: 400, fill: ink, anchor: 'middle', spacing: 6, upper: true }) +
          `<rect x="40" y="124" width="520" height="0.8" fill="${ink}"/>` +
          text(48, 148, 'No. 01', { size: 12, family: SERIF, italic: true, fill: ink }) +
          text(CENTER, 148, 'The booking edition', { size: 12, family: SERIF, italic: true, fill: ink, anchor: 'middle' }) +
          text(552, 148, 'Scan inside', { size: 12, family: SERIF, italic: true, fill: ink, anchor: 'end' }) +
          `<rect x="40" y="160" width="520" height="0.8" fill="${ink}"/>` +
          lines(CENTER, headY, head.lines, head.size * 1.1, { size: head.size, family: SERIF, italic: true, fill: ink, anchor: 'middle' }) +
          `<rect x="${CENTER - qrSize / 2 + 12}" y="${qrY + 12}" width="${qrSize}" height="${qrSize}" fill="${input.accent}"/>` +
          qrCard(m, CENTER - qrSize / 2, qrY, qrSize, { radius: 0, pad: 16 }) +
          `<rect x="${CENTER - qrSize / 2}" y="${qrY}" width="${qrSize}" height="${qrSize}" fill="none" stroke="${ink}" stroke-width="1.5"/>` +
          lines(CENTER, qrY + qrSize + 52, wrap(input.subline, 54).slice(0, 2), 22, { size: 16, family: SERIF, fill: ink, anchor: 'middle' }) +
          (input.offer ? text(CENTER, 772, `— ${input.offer} —`, { size: 16, family: SERIF, italic: true, fill: input.accent, anchor: 'middle' }) : '') +
          `<rect x="40" y="792" width="520" height="0.8" fill="${ink}"/>` +
          (input.footer ? text(CENTER, 814, input.footer, { size: 11, family: SERIF, fill: ink, anchor: 'middle', spacing: 2, upper: true }) : ''),
      )
    },
  },
  {
    id: 'ticket',
    name: 'Golden ticket',
    description: 'A giant admission ticket: events, attractions, tour desks.',
    accent: '#f5b301',
    niches: ['tours', 'parties'],
    render: (input, m) => {
      const ink = '#141414'
      const head = fit(input.headline, 420, 44, 3, 24)
      const stubY = 560
      const stripes = Array.from({ length: 24 }, (_, i) => `<rect x="${-400 + i * 50}" y="-50" width="18" height="1000" fill="#ffffff" opacity="0.035" transform="rotate(25)"/>`).join('')
      return svg(
        `<rect width="600" height="848" fill="${ink}"/>${stripes}` +
          `<rect x="50" y="60" width="500" height="728" rx="26" fill="${input.accent}"/>` +
          `<circle cx="50" cy="${stubY}" r="26" fill="${ink}"/><circle cx="550" cy="${stubY}" r="26" fill="${ink}"/>` +
          `<line x1="86" y1="${stubY}" x2="514" y2="${stubY}" stroke="${ink}" stroke-width="3" stroke-dasharray="2 12" stroke-linecap="round"/>` +
          `<rect x="74" y="84" width="452" height="452" rx="16" fill="none" stroke="${ink}" stroke-width="2" opacity="0.35"/>` +
          text(CENTER, 140, '★  ADMIT ONE  ★', { size: 16, weight: 800, fill: ink, anchor: 'middle', spacing: 5 }) +
          text(CENTER, 190, input.business, { size: 18, weight: 700, fill: ink, anchor: 'middle', spacing: 2, upper: true }) +
          `<rect x="${CENTER - 40}" y="210" width="80" height="3" fill="${ink}"/>` +
          lines(CENTER, 270, head.lines, head.size * 1.1, { size: head.size, weight: 900, fill: ink, anchor: 'middle' }) +
          lines(CENTER, 270 + head.lines.length * head.size * 1.1 + 20, wrap(input.subline, 44).slice(0, 2), 21, { size: 15, fill: ink, anchor: 'middle', opacity: 0.85 }) +
          (input.offer ? pill(CENTER, 500, input.offer, ink, input.accent, 'middle', 16) : '') +
          qrCard(m, 90, stubY + 30, 180, { radius: 14, pad: 12 }) +
          text(300, stubY + 74, 'SCAN TO BOOK', { size: 22, weight: 900, fill: ink, spacing: 1 }) +
          lines(300, stubY + 104, ['Live times and', 'instant confirmation'], 19, { size: 14, fill: ink, opacity: 0.85 }) +
          (input.code ? text(300, stubY + 172, `No. ${input.code}`, { size: 14, family: MONO, weight: 700, fill: ink, spacing: 2 }) : '') +
          (input.footer ? text(CENTER, 822, input.footer, { size: 11, fill: '#ffffff', anchor: 'middle', opacity: 0.7 }) : ''),
      )
    },
  },
  {
    id: 'mountains',
    name: 'Mountain dawn',
    description: 'Outdoorsy and fresh: trails, ziplines, adventure parks.',
    accent: '#7c5cff',
    niches: ['adventure', 'camping'],
    render: (input, m) => {
      const head = fit(input.headline, 500, 50, 2, 28)
      const peaks =
        `<path d="M0 560 L110 430 L190 500 L300 360 L410 480 L480 420 L600 540 V848 H0Z" fill="${shade(input.accent, -0.35)}" opacity="0.75"/>` +
        `<path d="M0 620 L90 540 L170 590 L260 500 L360 600 L460 520 L600 610 V848 H0Z" fill="${shade(input.accent, -0.55)}"/>` +
        `<path d="M300 360 L330 395 L312 392 L300 410 L288 392 L270 395Z" fill="#ffffff" opacity="0.9"/>` +
        `<path d="M0 690 Q150 650 300 690 T600 690 V848 H0Z" fill="${shade(input.accent, -0.75)}"/>`
      const birds = `<path d="M440 170 q8 -8 16 0 q8 -8 16 0" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round"/><path d="M480 205 q6 -6 12 0 q6 -6 12 0" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.8"/>`
      const cardSize = 250
      const cardY = 470
      return svg(
        `<rect width="600" height="848" fill="url(#bg)"/><circle cx="150" cy="420" r="70" fill="#ffe2a8" opacity="0.9"/>${birds}${peaks}` +
          text(CENTER, 72, input.business, { size: 14, weight: 700, fill: '#ffffff', anchor: 'middle', spacing: 5, upper: true }) +
          lines(CENTER, 150, head.lines, head.size * 1.06, { size: head.size, weight: 800, fill: '#ffffff', anchor: 'middle' }) +
          lines(CENTER, 150 + head.lines.length * head.size * 1.06 + 8, wrap(input.subline, 52).slice(0, 2), 22, { size: 16, fill: '#ffffff', anchor: 'middle', opacity: 0.9 }) +
          qrCard(m, CENTER - cardSize / 2, cardY, cardSize, { radius: 26, shadow: true, style: 'dots', fg: shade(input.accent, -0.7) }) +
          (input.offer ? pill(CENTER, cardY - 6, input.offer, '#ffffff', shade(input.accent, -0.6)) : '') +
          text(CENTER, cardY + cardSize + 44, 'Scan with your phone camera', { size: 15, weight: 700, fill: '#ffffff', anchor: 'middle' }) +
          (input.footer ? text(CENTER, 826, input.footer, { size: 12, fill: '#ffffff', anchor: 'middle', opacity: 0.7 }) : ''),
        `<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${input.accent}"/><stop offset="0.55" stop-color="${shade(input.accent, 0.35)}"/><stop offset="1" stop-color="#ffb37a"/></linearGradient>`,
      )
    },
  },
]

/** Colours offered on every design, after its own. */
export const POSTER_ACCENTS = ['#ff4f81', '#0ea5b7', '#7c5cff', '#22c55e', '#f5b301', '#ef4444', '#111111']

export type PaperSize = 'A3' | 'A4' | 'A5' | 'Letter'
export const PAPER_SIZES: { value: PaperSize; label: string; css: string }[] = [
  { value: 'A4', label: 'A4 · 210 × 297 mm', css: 'A4' },
  { value: 'A3', label: 'A3 · 297 × 420 mm', css: 'A3' },
  { value: 'A5', label: 'A5 · 148 × 210 mm', css: 'A5' },
  { value: 'Letter', label: 'US Letter · 8.5 × 11 in', css: 'letter' },
]
