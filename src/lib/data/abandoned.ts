import { NOW, getActivitiesByTenant, getCustomersByTenant, getUpcomingDepartures } from '@/lib/demo'
import { createRng, rngInt, rngPick, rngWeighted } from '@/lib/utils'
import type { Activity, Customer, Departure, Tenant } from '@/types'

/* ==========================================================================
   Abandoned carts — guests who picked a date and spots, typed their email
   at checkout, and left without paying. Each one carries its trip through
   the "Abandoned checkout" automation: which emails went, which were opened
   and clicked, and, when they came back, what brought them.

   Generated deterministically per tenant from the seeded customers,
   activities and departures, so the page reads the same on every load.
   ========================================================================== */

export type AbandonedStage = 'details' | 'payment' | 'declined'
/** open: the first email isn't due yet · reminded: in the follow-up · recovered: paid · expired: lost. */
export type AbandonedStatus = 'open' | 'reminded' | 'recovered' | 'expired'
export type AbandonedDevice = 'phone' | 'desktop'
export type AbandonedSource = 'storefront' | 'widget' | 'google'
/** What brought them back: one of the three emails, nothing (they came back on their own) or the team. */
export type RecoveredBy = 'email_1' | 'email_2' | 'email_3' | 'own' | 'team'
/** Why a cart was lost. */
export type LostReason = 'no_reply' | 'time_passed' | 'dismissed'

export interface RecoveryEmail {
  step: 1 | 2 | 3
  sentAt: string
  openedAt: string | null
  clickedAt: string | null
}

export interface AbandonedCheckout {
  id: string
  tenantId: string
  customer: Customer
  activity: Activity
  departure: Departure
  partySize: number
  /** Minor units: what the cart was worth including the fee lines. */
  total: number
  /** Where they stopped. */
  stage: AbandonedStage
  device: AbandonedDevice
  source: AbandonedSource
  abandonedAt: string
  status: AbandonedStatus
  /** The automation's emails that went, in order. */
  emails: RecoveryEmail[]
  /** Reminders sent by hand from this page, on top of the automation. */
  manualReminders: number
  remindersSent: number
  lastReminderAt: string | null
  recoveredAt: string | null
  recoveredBy: RecoveredBy | null
  /** Minor units: what they actually paid when they came back (after any code). */
  recoveredTotal: number | null
  /** The code they booked with, when they used one. */
  codeUsed: string | null
  lostReason: LostReason | null
  /** Set when a reminder carried a discount. */
  discountPercent: number | null
  /** The link that reopens their booking with the spots still selected. */
  checkoutUrl: string
}

/* ---------- the follow-up the demo follows: the built-in automation's timing ---------- */

export const RECOVERY_EMAILS: { step: 1 | 2 | 3; key: RecoveredBy; name: string; when: string; afterMinutes: number; offer: boolean }[] = [
  { step: 1, key: 'email_1', name: 'Reminder', when: '1 hour after they leave', afterMinutes: 60, offer: false },
  { step: 2, key: 'email_2', name: '10% off code', when: '1 day later, if not booked', afterMinutes: 60 + 1440, offer: true },
  { step: 3, key: 'email_3', name: 'Last reminder', when: '2 days later, if not booked', afterMinutes: 60 + 1440 * 3, offer: false },
]

/** After the last email, how long the cart stays open before it counts as lost. */
const GRACE_AFTER_LAST_MINUTES = 1440 * 2

export const ABANDONED_STATUS_META: Record<AbandonedStatus, { label: string; tone: string; hint: string }> = {
  open: { label: 'Just left', tone: 'bg-warning', hint: 'The first email isn’t due yet.' },
  reminded: { label: 'In follow-up', tone: 'bg-info', hint: 'The automation is emailing them.' },
  recovered: { label: 'Recovered', tone: 'bg-success', hint: 'They came back and paid.' },
  expired: { label: 'Lost', tone: 'bg-line-strong', hint: 'No booking after the follow-up, or the time passed.' },
}

export const ABANDONED_STAGE_LABEL: Record<AbandonedStage, string> = {
  details: 'Left at details',
  payment: 'Left at payment',
  declined: 'Left at card declined',
}

export const RECOVERED_BY_LABEL: Record<RecoveredBy, string> = {
  email_1: 'Email 1',
  email_2: 'Email 2',
  email_3: 'Email 3',
  own: 'Came back on their own',
  team: 'Your team',
}

export const LOST_REASON_LABEL: Record<LostReason, string> = {
  no_reply: 'No booking after 3 emails',
  time_passed: 'Their time slot passed',
  dismissed: 'Dismissed',
}

/** The email that's next for a cart still in the follow-up, or null when none is left. */
export function nextRecoveryEmail(cart: Pick<AbandonedCheckout, 'status' | 'emails' | 'abandonedAt'>): { step: 1 | 2 | 3; dueAt: string } | null {
  if (cart.status !== 'open' && cart.status !== 'reminded') return null
  const next = RECOVERY_EMAILS[cart.emails.length]
  if (!next) return null
  return { step: next.step, dueAt: new Date(new Date(cart.abandonedAt).getTime() + next.afterMinutes * 60_000).toISOString() }
}

const hash = (value: string) => [...value].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7)

const cache = new Map<string, AbandonedCheckout[]>()

const OPEN_RATE = [0.64, 0.52, 0.46]
const CLICK_RATE = [0.46, 0.42, 0.34]

export function getAbandonedCheckouts(tenant: Tenant): AbandonedCheckout[] {
  const cached = cache.get(tenant.id)
  if (cached) return cached

  const rng = createRng(hash(`${tenant.id}:abandoned`))
  const customers = getCustomersByTenant(tenant.id).filter((customer) => Boolean(customer.email))
  const activities = getActivitiesByTenant(tenant.id).filter((a) => a.status === 'live')
  const departures = getUpcomingDepartures(tenant.id, 80).filter((d) => d.status !== 'cancelled')
  const byActivity = new Map(activities.map((a) => [a.id, a]))
  const usable = departures.filter((d) => byActivity.has(d.activityId))

  if (customers.length === 0 || usable.length === 0) {
    cache.set(tenant.id, [])
    return []
  }

  const nowMs = NOW.getTime()
  const count = Math.min(64, Math.max(30, Math.round(customers.length / 80)))
  const seen = new Set<string>()
  const rows: AbandonedCheckout[] = []
  const at = (ms: number) => new Date(ms).toISOString()

  for (let i = 0; rows.length < count && i < count * 4; i++) {
    const customer = rngPick(rng, customers)
    if (seen.has(customer.id)) continue
    seen.add(customer.id)

    const departure = rngPick(rng, usable)
    const activity = byActivity.get(departure.activityId)!
    const partySize = rngWeighted(rng, [
      [1, 2],
      [2, 5],
      [3, 2],
      [4, 2],
      [6, 1],
    ])
    const subtotal = (departure.priceOverride ?? activity.basePrice) * partySize
    const total = Math.round(subtotal * 1.085)

    // Spread over the last 30 days, with more in the last week.
    const minutesAgo = rngWeighted(rng, [
      [rngInt(rng, 4, 55), 3],
      [rngInt(rng, 60, 60 * 20), 4],
      [rngInt(rng, 60 * 20, 60 * 24 * 4), 6],
      [rngInt(rng, 60 * 24 * 4, 60 * 24 * 12), 6],
      [rngInt(rng, 60 * 24 * 12, 60 * 24 * 30), 6],
    ])
    const leftMs = nowMs - minutesAgo * 60_000
    const startMs = new Date(departure.startsAt).getTime()
    const stage = rngWeighted<AbandonedStage>(rng, [
      ['payment', 5],
      ['declined', 1],
      ['details', 4],
    ])

    // Who comes back, and what brings them: card declines and payment-step exits come back more often.
    const willRecover = rng() < (stage === 'declined' ? 0.5 : stage === 'payment' ? 0.42 : 0.3)
    const plannedBy: RecoveredBy = rngWeighted<RecoveredBy>(rng, [
      ['own', 2],
      ['email_1', 6],
      ['email_2', 5],
      ['email_3', 2],
      ['team', 1],
    ])

    const emails: RecoveryEmail[] = []
    let recoveredAt: number | null = null
    let recoveredBy: RecoveredBy | null = null

    if (willRecover && plannedBy === 'own') {
      const back = leftMs + rngInt(rng, 8, 55) * 60_000
      if (back <= nowMs) {
        recoveredAt = back
        recoveredBy = 'own'
      }
    }

    for (const plan of RECOVERY_EMAILS) {
      if (recoveredAt !== null) break
      const sentMs = leftMs + plan.afterMinutes * 60_000
      // Not due yet, or their time has started: nothing more goes.
      if (sentMs > nowMs || sentMs >= startMs) break
      const index = plan.step - 1
      const converts = willRecover && plannedBy === plan.key
      const opened = converts || rng() < OPEN_RATE[index]
      const openedMs = opened ? sentMs + rngInt(rng, 4, 60 * 9) * 60_000 : null
      const clicked = opened && (converts || rng() < CLICK_RATE[index])
      const clickedMs = clicked && openedMs !== null ? openedMs + rngInt(rng, 0, 12) * 60_000 : null
      const email: RecoveryEmail = {
        step: plan.step,
        sentAt: at(sentMs),
        openedAt: openedMs !== null && openedMs <= nowMs ? at(openedMs) : null,
        clickedAt: clickedMs !== null && clickedMs <= nowMs ? at(clickedMs) : null,
      }
      emails.push(email)
      if (converts && clickedMs !== null) {
        const paid = clickedMs + rngInt(rng, 3, 25) * 60_000
        if (paid <= nowMs) {
          recoveredAt = paid
          recoveredBy = plan.key
        }
      }
    }

    // The team followed up by hand and they booked.
    if (willRecover && plannedBy === 'team' && recoveredAt === null && emails.length > 0) {
      const back = new Date(emails[emails.length - 1].sentAt).getTime() + rngInt(rng, 60 * 3, 60 * 20) * 60_000
      if (back <= nowMs && back < startMs) {
        recoveredAt = back
        recoveredBy = 'team'
      }
    }

    let status: AbandonedStatus
    let lostReason: LostReason | null = null
    if (recoveredAt !== null) status = 'recovered'
    else if (startMs <= nowMs) {
      status = 'expired'
      lostReason = 'time_passed'
    } else if (emails.length === 0) status = minutesAgo < RECOVERY_EMAILS[0].afterMinutes ? 'open' : 'expired'
    else if (emails.length === RECOVERY_EMAILS.length && nowMs - new Date(emails[emails.length - 1].sentAt).getTime() > GRACE_AFTER_LAST_MINUTES * 60_000) {
      status = 'expired'
      lostReason = rng() < 0.15 ? 'dismissed' : 'no_reply'
    } else status = 'reminded'
    if (status === 'expired' && !lostReason) lostReason = 'time_passed'

    const codeSent = emails.some((email) => email.step >= 2)
    const usedCode = recoveredBy === 'email_2' || recoveredBy === 'email_3'
    const code = `COMEBACK-${hash(`${customer.id}:${departure.id}`).toString(36).slice(0, 4).toUpperCase()}`
    const manualReminders = recoveredBy === 'team' ? 1 : 0
    const lastEmail = emails[emails.length - 1]

    rows.push({
      id: `cart_${hash(`${tenant.id}:${customer.id}:${departure.id}`).toString(36)}`,
      tenantId: tenant.id,
      customer,
      activity,
      departure,
      partySize,
      total,
      stage,
      device: rngWeighted(rng, [
        ['phone', 7],
        ['desktop', 3],
      ]),
      source: rngWeighted(rng, [
        ['storefront', 6],
        ['widget', 3],
        ['google', 1],
      ]),
      abandonedAt: at(leftMs),
      status,
      emails,
      manualReminders,
      remindersSent: emails.length + manualReminders,
      lastReminderAt: lastEmail ? lastEmail.sentAt : null,
      recoveredAt: recoveredAt !== null ? at(recoveredAt) : null,
      recoveredBy,
      recoveredTotal: recoveredAt !== null ? (usedCode ? Math.round(total * 0.9) : total) : null,
      codeUsed: usedCode ? code : null,
      lostReason: status === 'expired' ? lostReason : null,
      discountPercent: codeSent ? 10 : null,
      checkoutUrl: `/book/${tenant.slug}/checkout?activity=${activity.slug}&d=${departure.id}&t=${activity.priceTiers[0]?.id ?? 'adult'}:${partySize}`,
    })
  }

  rows.sort((a, b) => b.abandonedAt.localeCompare(a.abandonedAt))
  cache.set(tenant.id, rows)
  return rows
}

/** The count the sidebar shows: carts still worth a nudge. */
export function countOpenAbandoned(tenant: Tenant): number {
  return getAbandonedCheckouts(tenant).filter((row) => row.status === 'open' || row.status === 'reminded').length
}
