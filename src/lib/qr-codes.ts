import qrcode from 'qrcode-generator'

/* ==========================================================================
   QR CODES AND PARTNERS
   A business makes as many QR codes as it likes: one at a hotel's front desk,
   one on a beach sign, one on a flyer. Each opens the storefront with
   ?qr=<code>. The storefront counts the scan and remembers the code for 30
   days; when that visitor books, the booking is credited to the code and to
   the partner behind it, with the partner's commission worked out then.
   Kept per business in the browser for the demo.
   ========================================================================== */

export type PartnerKind = 'hotel' | 'tour_desk' | 'shop' | 'concierge' | 'other'

export const PARTNER_KINDS: { value: PartnerKind; label: string }[] = [
  { value: 'hotel', label: 'Hotel or stay' },
  { value: 'tour_desk', label: 'Tour or visitor desk' },
  { value: 'concierge', label: 'Concierge or agent' },
  { value: 'shop', label: 'Shop, café or restaurant' },
  { value: 'other', label: 'Other' },
]

export type CommissionType = 'percent' | 'per_booking' | 'per_guest'

export interface Commission {
  type: CommissionType
  /** A percentage for `percent`; minor units for the fixed kinds. */
  value: number
}

export interface Partner {
  id: string
  name: string
  kind: PartnerKind
  contactName: string
  email: string
  phone: string
  commission: Commission
  active: boolean
  createdAt: string
}

export type Placement = 'front_desk' | 'room' | 'sign' | 'flyer' | 'vehicle' | 'counter' | 'other'

export const PLACEMENTS: { value: Placement; label: string }[] = [
  { value: 'front_desk', label: 'Front desk or lobby' },
  { value: 'room', label: 'Guest rooms' },
  { value: 'sign', label: 'Sign or poster at a spot' },
  { value: 'counter', label: 'Shop or café counter' },
  { value: 'flyer', label: 'Flyer or brochure' },
  { value: 'vehicle', label: 'Vehicle or boat' },
  { value: 'other', label: 'Somewhere else' },
]

export interface QrCode {
  id: string
  /** In the link: ?qr=<code>. */
  code: string
  label: string
  placement: Placement
  /** Who earns commission on its bookings; empty for your own spots. */
  partnerId: string
  /** The whole storefront, or one activity's page. */
  activitySlug: string
  active: boolean
  createdAt: string
}

export interface QrBooking {
  reference: string
  codeId: string
  partnerId: string
  activityName: string
  party: number
  total: number
  commission: number
  at: string
}

export interface PartnerPayout {
  id: string
  partnerId: string
  amount: number
  at: string
  note: string
}

export interface QrStore {
  partners: Partner[]
  codes: QrCode[]
  /** Scans per code id. */
  scans: Record<string, number>
  bookings: QrBooking[]
  payouts: PartnerPayout[]
}

const storeKey = (slug: string) => `ezra:qr:${slug}`
const attributionKey = (slug: string) => `ezra:qr-visit:${slug}`
const scannedKey = (slug: string, code: string) => `ezra:qr-scanned:${slug}:${code}`
export const QR_EVENT = 'ezra:qr'
/** How long after a scan a booking still counts for the code. */
export const ATTRIBUTION_DAYS = 30

const empty = (): QrStore => ({ partners: [], codes: [], scans: {}, bookings: [], payouts: [] })

export function readQrStore(slug: string): QrStore | null {
  try {
    const raw = window.localStorage.getItem(storeKey(slug))
    if (!raw) return null
    const saved = JSON.parse(raw) as Partial<QrStore>
    return { ...empty(), ...saved }
  } catch {
    return null
  }
}

export function writeQrStore(slug: string, store: QrStore) {
  try {
    window.localStorage.setItem(storeKey(slug), JSON.stringify(store))
    window.setTimeout(() => window.dispatchEvent(new Event(QR_EVENT)), 0)
  } catch {
    /* storage blocked: lives until reload */
  }
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function newQrCode(taken: string[]): string {
  for (;;) {
    const code = Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('')
    if (!taken.includes(code)) return code
  }
}

export const newId = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 10)}`

export function commissionFor(commission: Commission, total: number, party: number): number {
  if (commission.type === 'percent') return Math.round((total * commission.value) / 100)
  if (commission.type === 'per_guest') return commission.value * Math.max(1, party)
  return commission.value
}

/** The link a QR code opens. */
export function qrLink(origin: string, tenantSlug: string, code: QrCode): string {
  return `${origin}/book/${tenantSlug}${code.activitySlug ? `/${code.activitySlug}` : ''}?qr=${code.code}`
}

/* --------------------------------------------------------------------------
   The storefront side: count the scan, remember it, credit the booking.
   -------------------------------------------------------------------------- */

/** A visit with ?qr=: counted once per browser session, and remembered for 30 days. */
export function recordQrVisit(tenantSlug: string, rawCode: string) {
  const code = rawCode.trim().toUpperCase()
  if (!code) return
  const store = readQrStore(tenantSlug)
  const match = store?.codes.find((entry) => entry.code === code && entry.active)
  if (!store || !match) return
  try {
    window.localStorage.setItem(attributionKey(tenantSlug), JSON.stringify({ code, ts: Date.now() }))
    if (window.sessionStorage.getItem(scannedKey(tenantSlug, code))) return
    window.sessionStorage.setItem(scannedKey(tenantSlug, code), '1')
  } catch {
    return
  }
  writeQrStore(tenantSlug, { ...store, scans: { ...store.scans, [match.id]: (store.scans[match.id] ?? 0) + 1 } })
}

/** After a storefront booking: credit it to the code scanned in the last 30 days, if any. */
export function creditQrBooking(tenantSlug: string, booking: { reference: string; activityName: string; party: number; total: number; at: string }) {
  try {
    const raw = window.localStorage.getItem(attributionKey(tenantSlug))
    if (!raw) return
    const visit = JSON.parse(raw) as { code: string; ts: number }
    // Measured on the browser's own clock, scan to booking.
    const age = (Date.now() - visit.ts) / 86_400_000
    if (!(age >= 0 && age <= ATTRIBUTION_DAYS)) return
    const store = readQrStore(tenantSlug)
    const code = store?.codes.find((entry) => entry.code === visit.code)
    if (!store || !code || store.bookings.some((entry) => entry.reference === booking.reference)) return
    const partner = store.partners.find((entry) => entry.id === code.partnerId)
    const commission = partner && partner.active ? commissionFor(partner.commission, booking.total, booking.party) : 0
    writeQrStore(tenantSlug, {
      ...store,
      bookings: [{ reference: booking.reference, codeId: code.id, partnerId: code.partnerId, activityName: booking.activityName, party: booking.party, total: booking.total, commission, at: booking.at }, ...store.bookings],
    })
  } catch {
    /* nothing to credit */
  }
}

/* --------------------------------------------------------------------------
   A starting set, so the screen shows how it works on a first visit.
   -------------------------------------------------------------------------- */

export function seedQrStore(activities: { slug: string; name: string; basePrice: number }[], todayKey: string): QrStore {
  const day = (back: number) => {
    const date = new Date(`${todayKey}T12:00:00`)
    date.setDate(date.getDate() - back)
    return date.toISOString().slice(0, 19)
  }
  const partners: Partner[] = [
    { id: 'ptn_seaview', name: 'Seaview Hotel', kind: 'hotel', contactName: 'Front desk manager', email: 'frontdesk@seaview.example', phone: '', commission: { type: 'percent', value: 10 }, active: true, createdAt: day(60) },
    { id: 'ptn_visitor', name: 'Old Town Visitor Centre', kind: 'tour_desk', contactName: 'Desk lead', email: 'desk@visitor.example', phone: '', commission: { type: 'per_booking', value: 500 }, active: true, createdAt: day(45) },
    { id: 'ptn_cafe', name: 'Harbour Corner Café', kind: 'shop', contactName: 'Owner', email: 'hello@harbourcafe.example', phone: '', commission: { type: 'per_guest', value: 200 }, active: true, createdAt: day(30) },
  ]
  const first = activities[0]?.slug ?? ''
  const codes: QrCode[] = [
    { id: 'qr_lobby', code: 'SVLOBY', label: 'Seaview lobby, by the lifts', placement: 'front_desk', partnerId: 'ptn_seaview', activitySlug: '', active: true, createdAt: day(60) },
    { id: 'qr_rooms', code: 'SVROOM', label: 'Seaview guest rooms, in the welcome book', placement: 'room', partnerId: 'ptn_seaview', activitySlug: '', active: true, createdAt: day(58) },
    { id: 'qr_desk', code: 'OTDESK', label: 'Visitor Centre counter', placement: 'counter', partnerId: 'ptn_visitor', activitySlug: first, active: true, createdAt: day(45) },
    { id: 'qr_cafe', code: 'HCTABL', label: 'Café table cards', placement: 'counter', partnerId: 'ptn_cafe', activitySlug: '', active: true, createdAt: day(30) },
    { id: 'qr_sign', code: 'BEACH1', label: 'Sign at the beach car park', placement: 'sign', partnerId: '', activitySlug: '', active: true, createdAt: day(20) },
  ]
  const scans = { qr_lobby: 214, qr_rooms: 96, qr_desk: 158, qr_cafe: 61, qr_sign: 132 }
  const plan: [string, number, number][] = [
    ['qr_lobby', 2, 3], ['qr_lobby', 4, 2], ['qr_lobby', 6, 4], ['qr_lobby', 9, 2], ['qr_lobby', 13, 5], ['qr_lobby', 18, 2],
    ['qr_rooms', 3, 2], ['qr_rooms', 11, 4],
    ['qr_desk', 1, 2], ['qr_desk', 5, 3], ['qr_desk', 8, 1], ['qr_desk', 15, 2], ['qr_desk', 22, 4],
    ['qr_cafe', 2, 2], ['qr_cafe', 12, 3],
    ['qr_sign', 1, 4], ['qr_sign', 7, 2], ['qr_sign', 10, 3],
  ]
  const bookings: QrBooking[] = plan.map(([codeId, back, party], index) => {
    const code = codes.find((entry) => entry.id === codeId)!
    const activity = (code.activitySlug ? activities.find((entry) => entry.slug === code.activitySlug) : activities[index % Math.max(1, activities.length)]) ?? { name: 'Booking', basePrice: 9900 }
    const total = activity.basePrice * party
    const partner = partners.find((entry) => entry.id === code.partnerId)
    return {
      reference: `EZR-Q${String(1000 + index * 37).slice(-4)}`,
      codeId,
      partnerId: code.partnerId,
      activityName: activity.name,
      party,
      total,
      commission: partner ? commissionFor(partner.commission, total, party) : 0,
      at: day(back),
    }
  })
  const payouts: PartnerPayout[] = [{ id: 'pay_seaview_1', partnerId: 'ptn_seaview', amount: bookings.filter((entry) => entry.partnerId === 'ptn_seaview' && entry.at <= day(13)).reduce((sum, entry) => sum + entry.commission, 0), at: day(12), note: 'Bank transfer' }]
  return { partners, codes, scans, bookings, payouts }
}

/* --------------------------------------------------------------------------
   The code itself, as an SVG for screens, downloads and posters.
   -------------------------------------------------------------------------- */

export function qrSvg(value: string, size = 512, color = '#0b0b12'): string {
  const qr = qrcode(0, 'M')
  qr.addData(value)
  qr.make()
  const count = qr.getModuleCount()
  let d = ''
  for (let row = 0; row < count; row++) for (let col = 0; col < count; col++) if (qr.isDark(row, col)) d += `M${col} ${row}h1v1h-1z`
  const quiet = 3
  const box = count + quiet * 2
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-quiet} ${-quiet} ${box} ${box}" shape-rendering="crispEdges"><rect x="${-quiet}" y="${-quiet}" width="${box}" height="${box}" fill="#ffffff"/><path d="${d}" fill="${color}"/></svg>`
}
