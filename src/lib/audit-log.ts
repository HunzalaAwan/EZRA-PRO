/* ==========================================================================
   Activity log: who changed what in the workspace, and when.

   Everything the dashboard saves goes through the browser's storage, so one
   recorder (components/dashboard/audit-recorder.tsx) watches those writes,
   waits for a burst of edits to settle, compares the value before and after,
   and files one entry here, signed with the person who made it.

   Store: `ezra:audit:<slug>`, newest first. Only the last 30 days are kept:
   older entries are dropped whenever the log is read or written.
   Browser-only. A real deployment would write the same entries on the server.
   ========================================================================== */

export const AUDIT_EVENT = 'ezra:audit'
export const auditKey = (slug: string) => `ezra:audit:${slug}`
const MAX_ENTRIES = 1500
/** How long an entry is kept. */
export const AUDIT_RETENTION_DAYS = 30
const withinRetention = (entry: AuditEntry) => Date.now() - new Date(entry.at).getTime() <= AUDIT_RETENTION_DAYS * 86_400_000
const MAX_CHANGES = 30

export interface AuditActor {
  id: string
  name: string
  title: string
  role: string
  avatarUrl?: string
}

export type AuditAction = 'created' | 'updated' | 'deleted'

export interface AuditChange {
  /** "Rules › Early bird › Percent". */
  path: string
  kind: 'added' | 'removed' | 'changed'
  before?: string
  after?: string
  /** The list item it belongs to, when it belongs to one: { name: 'Early bird', of: 'Rules' }. */
  item?: { name: string; of: string }
}

export interface AuditEntry {
  id: string
  /** ISO time it happened, on the real clock. */
  at: string
  actor: AuditActor
  /** "Pricing", "Notifications". */
  area: string
  action: AuditAction
  /** What it happened to: "Early bird", "Notification settings". */
  target: string
  /** "Updated price rule Early bird". */
  summary: string
  changes: AuditChange[]
  /** Changes left out of `changes` to keep the entry small. */
  more?: number
  /** Where to see it. */
  href?: string
  /** Seeded so the log isn't empty on a first visit. */
  example?: boolean
}

/* --------------------------------------------------------------------------
   Areas: which saved data belongs to which part of the dashboard
   -------------------------------------------------------------------------- */

export interface AuditArea {
  area: string
  href: string
  /** What the whole store is called when no one item changed: "notification settings". */
  noun: string
  /** The store is a map of items by id (activity edits): what one item is called. */
  item?: string
}

/** Key prefixes (before the business's slug or id) and what they are. Order matters: longest first. */
const AREAS: [prefix: string, area: AuditArea][] = [
  ['ezra:activity-overrides', { area: 'Activities', href: '/dashboard/activities', noun: 'activity details', item: 'activity' }],
  ['ezra:booking-defaults:', { area: 'Booking rules', href: '/dashboard/settings/booking', noun: 'booking rules' }],
  ['ezra:channels:', { area: 'Domains & phone', href: '/dashboard/settings/domains', noun: 'domain and phone settings' }],
  ['ezra:charter-quotes:', { area: 'Charter requests', href: '/dashboard/bookings', noun: 'charter quotes' }],
  ['ezra:charter-requests:', { area: 'Charter requests', href: '/dashboard/bookings', noun: 'charter requests' }],
  ['ezra:custom-invoices:', { area: 'Invoices', href: '/dashboard/bookings', noun: 'invoices' }],
  ['ezra:custom-', { area: 'Categories', href: '/dashboard/activities', noun: 'custom categories' }],
  ['ezra:flows:', { area: 'Automations', href: '/dashboard/marketing/automations', noun: 'automations' }],
  ['ezra:inbox:', { area: 'Inbox', href: '/dashboard/inbox', noun: 'conversations' }],
  ['ezra:ledger:', { area: 'Bookings', href: '/dashboard/bookings', noun: 'bookings' }],
  ['ezra:locations:', { area: 'Locations', href: '/dashboard/settings/locations', noun: 'locations' }],
  ['ezra:marketing:', { area: 'Marketing', href: '/dashboard/marketing', noun: 'marketing settings' }],
  ['ezra:memberships:v2:', { area: 'Memberships', href: '/dashboard/memberships', noun: 'memberships' }],
  ['ezra:message-templates:', { area: 'Message templates', href: '/dashboard/settings/messages', noun: 'message templates' }],
  ['ezra:notifications:', { area: 'Notifications', href: '/dashboard/settings/notifications', noun: 'notification settings' }],
  ['ezra:pickup-drivers:', { area: 'Pickups', href: '/dashboard/settings/pickup', noun: 'pickup drivers' }],
  ['ezra:pickup-zones:', { area: 'Pickups', href: '/dashboard/settings/pickup', noun: 'pickup zones' }],
  ['ezra:pricing:', { area: 'Pricing', href: '/dashboard/pricing', noun: 'pricing' }],
  ['ezra:qr:', { area: 'QR codes & partners', href: '/dashboard/pricing', noun: 'QR codes and partners' }],
  ['ezra:rental-service:', { area: 'Rentals', href: '/dashboard/rentals', noun: 'rental service' }],
  ['ezra:storefront-settings:', { area: 'Storefront', href: '/dashboard/storefront', noun: 'storefront settings' }],
  ['ezra:waivers:', { area: 'Waivers', href: '/dashboard/settings/waivers', noun: 'waivers' }],
  ['ezra:walkins:v2:', { area: 'Walk-in sales', href: '/dashboard/walk-in', noun: 'walk-in sales' }],
  ['ezra:transfer-rides:', { area: 'Transfers', href: '/dashboard/bookings', noun: 'transfer rides' }],
  ['ezra:menu:', { area: 'Menu', href: '/dashboard/menu', noun: 'menu' }],
]

/** The area a saved key belongs to, when it is this business's own data worth logging. */
export function areaForKey(key: string, tenant: { slug: string; id: string }): AuditArea | null {
  if (!key.startsWith('ezra:') || key.startsWith('ezra:audit')) return null
  const match = AREAS.find(([prefix]) => key.startsWith(prefix))
  if (!match) return null
  const [prefix, area] = match
  // Shared across businesses (activity edits): always this one's.
  if (!prefix.endsWith(':') && prefix !== 'ezra:custom-') return area
  const owner = key.slice(key.lastIndexOf(':') + 1)
  return owner === tenant.slug || owner === tenant.id ? area : null
}

export const AUDIT_AREAS = [...new Set(AREAS.map(([, area]) => area.area))].sort()

/* --------------------------------------------------------------------------
   Reading and writing the log
   -------------------------------------------------------------------------- */

export function readAudit(slug: string): AuditEntry[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(auditKey(slug))
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(parsed) ? (parsed as AuditEntry[]).filter(withinRetention) : []
  } catch {
    return []
  }
}

/** Writes through `setItem` as given, so the recorder's own patch can pass the original in. */
export function writeAudit(slug: string, entries: AuditEntry[], setItem: (key: string, value: string) => void = (k, v) => window.localStorage.setItem(k, v)) {
  try {
    setItem(auditKey(slug), JSON.stringify(entries.filter(withinRetention).slice(0, MAX_ENTRIES)))
  } catch {
    /* storage full or blocked: the entry is lost, the edit itself is not */
  }
  window.dispatchEvent(new Event(AUDIT_EVENT))
}

export const newAuditId = () => `aud_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/* --------------------------------------------------------------------------
   What changed: a readable comparison of two saved values
   -------------------------------------------------------------------------- */

type Json = null | boolean | number | string | Json[] | { [key: string]: Json }

/** Fields that change on every save and say nothing about what someone did. */
const NOISE = new Set(['updatedAt', 'createdAt', 'savedAt', 'ts', 'lastSeenAt', 'version', 'v'])
const ID_FIELDS = ['id', 'code', 'slug', 'key', 'tierId', 'email']
const NAME_FIELDS = ['name', 'label', 'title', 'code', 'subject', 'reference', 'email', 'phone', 'id']

const isRecord = (value: unknown): value is { [key: string]: Json } => typeof value === 'object' && value !== null && !Array.isArray(value)

/** The field a list of records is keyed by, when every entry has one. */
function idFieldOf(list: Json[]): string | null {
  if (list.length === 0 || !list.every(isRecord)) return null
  return ID_FIELDS.find((field) => list.every((item) => typeof (item as Record<string, Json>)[field] === 'string' || typeof (item as Record<string, Json>)[field] === 'number')) ?? null
}

/** "giftCards" → "Gift cards"; "soldPercent" → "Sold percent". */
export function humanize(field: string): string {
  const words = field
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim()
    .toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** "Gift cards" → "gift card". */
function singular(label: string): string {
  const lower = label.toLowerCase()
  if (lower.endsWith('ies')) return `${lower.slice(0, -3)}y`
  if (lower.endsWith('ses') || lower.endsWith('xes')) return lower.slice(0, -2)
  return lower.endsWith('s') && !lower.endsWith('ss') ? lower.slice(0, -1) : lower
}

function nameOf(item: Json, fallback: string): string {
  if (isRecord(item)) {
    for (const field of NAME_FIELDS) {
      const value = item[field]
      if (typeof value === 'string' && value.trim()) return value.trim().slice(0, 60)
      if (typeof value === 'number') return String(value)
    }
  }
  return fallback
}

/** A value as a short phrase: "On", "12", "“Sunset sail”", "Mon, Tue, Sat", "3 items". */
export function show(value: Json | undefined): string {
  if (value === undefined || value === null || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'On' : 'Off'
  if (typeof value === 'number') return String(Math.round(value * 1000) / 1000)
  if (typeof value === 'string') return value.length > 90 ? `${value.slice(0, 87)}…` : value
  if (Array.isArray(value)) {
    if (value.length === 0) return 'None'
    if (value.every((item) => typeof item !== 'object' || item === null)) {
      const shown = value.slice(0, 5).map((item) => show(item)).join(', ')
      return value.length > 5 ? `${shown} +${value.length - 5} more` : shown
    }
    return `${value.length} ${value.length === 1 ? 'item' : 'items'}`
  }
  const keys = Object.keys(value).filter((key) => !NOISE.has(key))
  return keys.length === 0 ? '—' : `${keys.length} ${keys.length === 1 ? 'setting' : 'settings'}`
}

/** A path step: an entry keyed by its id (an activity's saved edits) goes by its own name; anything else by its field. */
function segmentOf(key: string, value: Json | undefined): string {
  if (isRecord(value)) {
    for (const field of ['name', 'label', 'title']) {
      const named = value[field]
      if (typeof named === 'string' && named.trim()) return named.trim().slice(0, 60)
    }
  }
  return humanize(key)
}

/** Every difference between two values, as readable lines. Depth-limited, so a huge store stays quick. */
export function diffValues(before: Json | undefined, after: Json | undefined, path: string[] = [], depth = 0, out: AuditChange[] = [], item?: AuditChange['item']): AuditChange[] {
  if (JSON.stringify(before) === JSON.stringify(after)) return out
  const at = path.join(' › ') || 'Value'

  if (isRecord(before) && isRecord(after) && depth < 5) {
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (NOISE.has(key)) continue
      const value = after[key] ?? before[key]
      const segment = segmentOf(key, value)
      // An entry kept under its id that goes by a name is an item of its own.
      const named = !item && segment !== humanize(key) ? { name: segment, of: path[path.length - 1] ?? '' } : item
      if (named && !item && (before[key] === undefined || after[key] === undefined)) {
        out.push(before[key] === undefined
          ? { path: [...path, segment].join(' › '), kind: 'added', after: summaryOf(after[key]!), item: named }
          : { path: [...path, segment].join(' › '), kind: 'removed', before: summaryOf(before[key]!), item: named })
        continue
      }
      diffValues(before[key], after[key], [...path, segment], depth + 1, out, named)
    }
    return out
  }

  if (Array.isArray(before) && Array.isArray(after) && depth < 5) {
    const id = idFieldOf([...before, ...after])
    if (id) {
      const keyOf = (item: Json) => String((item as Record<string, Json>)[id])
      const old = new Map(before.map((item) => [keyOf(item), item]))
      const now = new Map(after.map((item) => [keyOf(item), item]))
      const list = path[path.length - 1] ?? ''
      const within = (entry: Json, key: string) => item ?? { name: nameOf(entry, key), of: list }
      for (const [key, entry] of now) {
        if (!old.has(key)) out.push({ path: [...path, nameOf(entry, key)].join(' › '), kind: 'added', after: summaryOf(entry), item: within(entry, key) })
        else diffValues(old.get(key), entry, [...path, nameOf(entry, key)], depth + 1, out, within(entry, key))
      }
      for (const [key, entry] of old) {
        if (!now.has(key)) out.push({ path: [...path, nameOf(entry, key)].join(' › '), kind: 'removed', before: summaryOf(entry), item: within(entry, key) })
      }
      return out
    }
  }

  if (before === undefined || before === null) out.push({ path: at, kind: 'added', after: show(after), item })
  else if (after === undefined || after === null) out.push({ path: at, kind: 'removed', before: show(before), item })
  else out.push({ path: at, kind: 'changed', before: show(before), after: show(after), item })
  return out
}

/** A record in a few words, for "added" and "removed" lines. */
function summaryOf(item: Json): string {
  if (!isRecord(item)) return show(item)
  const bits = Object.entries(item)
    .filter(([key, value]) => !NOISE.has(key) && !ID_FIELDS.includes(key) && !NAME_FIELDS.includes(key) && (typeof value !== 'object' || value === null))
    .slice(0, 3)
    .map(([key, value]) => `${humanize(key)}: ${show(value)}`)
  return bits.length > 0 ? bits.join(' · ') : show(item)
}

const parse = (raw: string | null): Json | undefined => {
  if (raw === null) return undefined
  try {
    return JSON.parse(raw) as Json
  } catch {
    return raw
  }
}

/**
 * One entry for a saved key going from `beforeRaw` to `afterRaw`, or null when
 * nothing that matters changed. A first save has no value before: it is
 * compared with `baseline` (the defaults the page was showing) when there is
 * one, and otherwise only lists what was set at the top, so a whole store of
 * defaults doesn't read as dozens of additions.
 */
export function describeWrite(area: AuditArea, beforeRaw: string | null, afterRaw: string | null, actor: AuditActor, baseline?: unknown): AuditEntry | null {
  let before = parse(beforeRaw)
  const after = parse(afterRaw)
  let firstSave = false
  if (before === undefined && baseline !== undefined && baseline !== null) {
    const base = JSON.parse(JSON.stringify(baseline)) as Json
    // A store saved a part at a time ({ rules } of the pricing) is compared part for part.
    before = isRecord(base) && isRecord(after) ? Object.fromEntries(Object.keys(after).filter((key) => key in base).map((key) => [key, base[key]!])) : base
    if (isRecord(before) && isRecord(after) && Object.keys(after).some((key) => !(key in (before as Record<string, Json>)))) firstSave = true
  }
  let changes: AuditChange[]
  if (before === undefined && afterRaw !== null) {
    firstSave = true
    changes = isRecord(after)
      ? Object.entries(after)
          .filter(([key]) => !NOISE.has(key))
          .map(([key, value]) => ({ path: humanize(key), kind: 'added' as const, after: show(value) }))
      : [{ path: humanize(area.noun), kind: 'added', after: show(after) }]
  } else {
    changes = diffValues(before, after)
  }
  if (changes.length === 0) return null

  // One item touched: name it ("rule Early bird"). Otherwise the area's own noun.
  const first = changes[0]!
  const oneItem = first.item && changes.every((change) => change.item?.name === first.item!.name && change.item?.of === first.item!.of) ? first.item : undefined
  const target = oneItem ? oneItem.name : area.noun
  const itemWord = oneItem ? (oneItem.of ? singular(oneItem.of) : (area.item ?? '')) : ''
  // The item itself came or went (not one of its fields).
  const whole = Boolean(oneItem) && changes.length === 1 && first.kind !== 'changed' && first.path.endsWith(oneItem!.name)
  const action: AuditAction = afterRaw === null ? 'deleted' : whole && changes[0]!.kind === 'added' ? 'created' : whole && changes[0]!.kind === 'removed' ? 'deleted' : 'updated'
  const verb = action === 'created' ? 'Added' : action === 'deleted' ? 'Removed' : 'Updated'
  const what = target === area.noun ? area.noun : itemWord ? `${itemWord} ${target}` : target
  const summary = afterRaw === null ? `Reset ${area.noun}` : firstSave && target === area.noun ? `Saved ${area.noun} for the first time` : `${verb} ${what}`

  return {
    id: newAuditId(),
    at: new Date().toISOString(),
    actor,
    area: area.area,
    action: afterRaw === null ? 'deleted' : firstSave && target === area.noun ? 'updated' : action,
    target,
    summary,
    changes: changes.slice(0, MAX_CHANGES),
    more: changes.length > MAX_CHANGES ? changes.length - MAX_CHANGES : undefined,
    href: area.href,
  }
}

/* --------------------------------------------------------------------------
   Example history: a team's last fortnight, so the page means something on
   a first visit. Marked as examples and removable in one click.
   -------------------------------------------------------------------------- */

interface ExampleSeed {
  hoursAgo: number
  who: number
  area: string
  action: AuditAction
  target: string
  summary: string
  changes: AuditChange[]
  href: string
}

const EXAMPLES: ExampleSeed[] = [
  { hoursAgo: 1.2, who: 1, area: 'Pricing', action: 'updated', target: 'Early bird', summary: 'Updated rule Early bird', href: '/dashboard/pricing', changes: [{ path: 'Rules › Early bird › Percent', kind: 'changed', before: '-10', after: '-15' }, { path: 'Rules › Early bird › Days ahead', kind: 'changed', before: '30', after: '21' }] },
  { hoursAgo: 3.5, who: 2, area: 'Bookings', action: 'updated', target: 'Booking BH-48213', summary: 'Cancelled booking BH-48213', href: '/dashboard/bookings', changes: [{ path: 'Status', kind: 'changed', before: 'confirmed', after: 'cancelled' }, { path: 'Refund', kind: 'added', after: '$178.00 to the card' }] },
  { hoursAgo: 7, who: 0, area: 'Notifications', action: 'updated', target: 'notification settings', summary: 'Updated notification settings', href: '/dashboard/settings/notifications', changes: [{ path: 'Channels › Sms › On', kind: 'changed', before: 'Off', after: 'On' }, { path: 'Quiet hours › From', kind: 'changed', before: '22:00', after: '21:00' }] },
  { hoursAgo: 26, who: 1, area: 'Pricing', action: 'created', target: 'LOCALS20', summary: 'Added promo LOCALS20', href: '/dashboard/pricing', changes: [{ path: 'Promos › LOCALS20', kind: 'added', after: 'Kind: percent · Value: 20 · Max uses: 300' }] },
  { hoursAgo: 30, who: 3, area: 'Activities', action: 'updated', target: 'Sunset Catamaran Sail & Snorkel', summary: 'Updated activity Sunset Catamaran Sail & Snorkel', href: '/dashboard/activities', changes: [{ path: 'Meeting point', kind: 'changed', before: 'Slip 12, Kaanapali Harbor', after: 'Slip 4, Kaanapali Harbor' }, { path: 'Highlights', kind: 'changed', before: 'Snorkel gear, Drinks', after: 'Snorkel gear, Drinks, Reef-safe sunscreen' }] },
  { hoursAgo: 52, who: 0, area: 'Booking rules', action: 'updated', target: 'booking rules', summary: 'Updated booking rules', href: '/dashboard/settings/booking', changes: [{ path: 'Cancellation › Free until hours', kind: 'changed', before: '24', after: '48' }] },
  { hoursAgo: 75, who: 2, area: 'Walk-in sales', action: 'created', target: 'Walk-in sale', summary: 'Added walk-in sale for 4 guests', href: '/dashboard/walk-in', changes: [{ path: 'Sales › WI-2207', kind: 'added', after: 'Total: $356 · Payment: cash' }] },
  { hoursAgo: 98, who: 3, area: 'Pickups', action: 'updated', target: 'Kaanapali hotels', summary: 'Updated pickup zone Kaanapali hotels', href: '/dashboard/settings/pickup', changes: [{ path: 'Zones › Kaanapali hotels › Fee', kind: 'changed', before: '$0', after: '$15' }] },
  { hoursAgo: 120, who: 1, area: 'QR codes & partners', action: 'updated', target: 'Westin Maui concierge', summary: 'Updated partner Westin Maui concierge', href: '/dashboard/pricing', changes: [{ path: 'Partners › Westin Maui concierge › Rate', kind: 'changed', before: '10', after: '12' }] },
  { hoursAgo: 146, who: 0, area: 'Storefront', action: 'updated', target: 'storefront settings', summary: 'Updated storefront settings', href: '/dashboard/storefront', changes: [{ path: 'Brand colour', kind: 'changed', before: '#0E7490', after: '#0F766E' }, { path: 'Announcement', kind: 'added', after: 'Whale season is here: book early.' }] },
  { hoursAgo: 170, who: 2, area: 'Pricing', action: 'deleted', target: 'SUMMER24', summary: 'Removed promo SUMMER24', href: '/dashboard/pricing', changes: [{ path: 'Promos › SUMMER24', kind: 'removed', before: 'Kind: percent · Value: 20 · Max uses: 1000' }] },
  { hoursAgo: 220, who: 3, area: 'Waivers', action: 'updated', target: 'Watersports release', summary: 'Updated waiver Watersports release', href: '/dashboard/settings/waivers', changes: [{ path: 'Waivers › Watersports release › Minimum age', kind: 'changed', before: '16', after: '18' }] },
  { hoursAgo: 290, who: 0, area: 'Memberships', action: 'created', target: 'Reef Club', summary: 'Added plan Reef Club', href: '/dashboard/memberships', changes: [{ path: 'Plans › Reef Club', kind: 'added', after: 'Price: $49 · Interval: month' }] },
]

export function exampleEntries(team: AuditActor[]): AuditEntry[] {
  if (team.length === 0) return []
  const now = Date.now()
  return EXAMPLES.map((seed, index) => ({
    id: `aud_example_${index}`,
    at: new Date(now - seed.hoursAgo * 3_600_000).toISOString(),
    actor: team[seed.who % team.length]!,
    area: seed.area,
    action: seed.action,
    target: seed.target,
    summary: seed.summary,
    changes: seed.changes,
    href: seed.href,
    example: true,
  }))
}
