import type { CurrencyCode } from '@/types'
import { formatCurrency } from '@/lib/utils'

/* ==========================================================================
   Memberships — plans a customer pays for again and again (every week,
   month, 3 months, 6 months or year), charged to the card they joined
   with, automatically. Written for any business that takes bookings:
   classes, lessons, rentals, tours, sessions, appointments, visits.

   A plan gives members one of three things:
   - a set number of bookings each period (4 classes a month), each one for
     up to `peoplePerBooking` people, with unused ones carried over up to a
     limit;
   - unlimited bookings, optionally capped per day;
   - a percent off every booking.
   On top of that, a plan can give a member price (a percent off) on
   anything it doesn't include: other services, or extra people.

   Members are never charged by hand: each period starts on the same day as
   the first charge (the 11th of every month, every Friday), and that day the
   plan's price goes on their card. A free trial moves the first charge to
   the day the trial ends; members book with the plan during it. A card
   that fails puts the member on "Card problem" until it is charged again.
   Paused members are not charged and cannot book with the plan; cancelling
   members keep it to the end of the period they paid for.

   Every field added after the first version is optional, so plans saved
   in a browser before still load: read them through the helpers below.
   ========================================================================== */

export type BillingEvery = 'week' | 'month' | 'quarter' | 'half' | 'year'
export type MemberPerk = 'credits' | 'unlimited' | 'discount'
export type PlanColor = 'lagoon' | 'coral' | 'sunset' | 'reef' | 'ink'
/** public: listed on the join page and the storefront. link: only for people you send the plan's link to. */
export type PlanVisibility = 'public' | 'link'

export interface MembershipPlan {
  id: string
  name: string
  /** One or two lines for the join page. */
  description: string
  /** A photo for the plan's card: a link, or one uploaded from the device (a data URL). */
  image?: string
  /** A short label on the card, e.g. "Most popular". */
  badge?: string
  /** The card's accent colour. */
  color?: PlanColor
  /** What else members get, one line each: "Free equipment", "Priority booking". */
  benefits?: string[]
  /** Each period, minor units. */
  price: number
  every: BillingEvery
  perk: MemberPerk
  /** credits: bookings each period. */
  credits: number
  /** credits: unused bookings carried into the next period, at most this many. 0: none. */
  rollover: number
  /** credits and unlimited: people one booking covers. 1 when unset. */
  peoplePerBooking?: number
  /** credits and unlimited: bookings a member can make with it on one day. 0 or unset: no limit. */
  perDayLimit?: number
  /** discount: percent off. */
  discount: number
  /** Percent off what the plan doesn't include (other services, extra people). 0 or unset: none. */
  otherDiscount?: number
  /** Services the plan covers. Empty: everything. */
  activitySlugs: string[]
  /** Charged once with the first payment, minor units. */
  joinFee: number
  /** Days free before the first charge. 0 or unset: charged on joining. */
  trialDays?: number
  /** Periods a member stays before they can cancel. 0: any time. */
  minimumPeriods: number
  /** Members can pause their plan; no charges while paused. */
  allowPause: boolean
  /** Most people on it at once. 0 or unset: no limit. */
  memberLimit?: number
  /** Days before each charge the member gets a reminder email. 0 or unset: none. */
  reminderDays?: number
  /** Your own terms, shown where people agree to join. */
  terms?: string
  /** Where it's sold. Unset: public. */
  visibility?: PlanVisibility
  /** On sale. Off: no new members, current ones carry on. */
  active: boolean
}

export type MemberStatus = 'active' | 'past_due' | 'paused' | 'cancelling' | 'cancelled'

export interface MemberUse {
  id: string
  /** The day it was booked, YYYY-MM-DD: it counts against that period. */
  on: string
  activityName: string
  /** Bookings it used from the plan (credits plans), or 1. */
  spots: number
  /** The amount the membership took off, minor units. */
  amount: number
  reference?: string
}

export interface Member {
  id: string
  planId: string
  name: string
  email: string
  phone?: string
  /** Their record in the guest list, when they joined as (or were added from) a known customer. */
  customerId?: string
  /** The first charge, YYYY-MM-DD. Every renewal falls on the same day of the period. */
  startedOn: string
  /** Set when they joined on a free trial: the day they joined. Charges start on `startedOn`. */
  trialFrom?: string
  /** The price they joined at, kept when the plan's price changes. */
  price: number
  card: { brand: string; last4: string }
  status: MemberStatus
  /** paused: from this day, and charges start again on pausedUntil. */
  pausedFrom?: string
  pausedUntil?: string
  /** cancelling: the last day of the plan. cancelled: the day it ended. */
  endsOn?: string
  /** past_due: the renewal the card refused. */
  failedOn?: string
  uses: MemberUse[]
  /** Bookings the team added, on top of the plan, counted in the period they were given. */
  extra?: { on: string; spots: number }[]
  /** Notes for the team, never shown to the member. */
  notes?: string
  source: 'storefront' | 'desk'
}

export interface MemberCharge {
  on: string
  amount: number
  label: string
  status: 'paid' | 'failed'
}

/* --------------------------------------------------------------------------
   Reading a plan — defaults for fields older plans don't have
   -------------------------------------------------------------------------- */

export const peopleOf = (plan: Pick<MembershipPlan, 'peoplePerBooking'>) => Math.max(1, plan.peoplePerBooking ?? 1)
export const otherDiscountOf = (plan: Pick<MembershipPlan, 'otherDiscount'>) => Math.max(0, Math.min(100, plan.otherDiscount ?? 0))
export const trialDaysOf = (plan: Pick<MembershipPlan, 'trialDays'>) => Math.max(0, plan.trialDays ?? 0)
export const benefitsOf = (plan: Pick<MembershipPlan, 'benefits'>) => (plan.benefits ?? []).map((line) => line.trim()).filter(Boolean)
export const isListed = (plan: Pick<MembershipPlan, 'active' | 'visibility'>) => plan.active && (plan.visibility ?? 'public') === 'public'

/** Members on it now: everyone but those whose membership has ended. */
export function membersOn(plan: Pick<MembershipPlan, 'id'>, members: Member[]): Member[] {
  return members.filter((member) => member.planId === plan.id && member.status !== 'cancelled')
}

/** Places left under the member limit, or null when there's no limit. */
export function placesLeft(plan: Pick<MembershipPlan, 'id' | 'memberLimit'>, members: Member[]): number | null {
  if (!plan.memberLimit || plan.memberLimit <= 0) return null
  return Math.max(0, plan.memberLimit - membersOn(plan, members).length)
}

/* --------------------------------------------------------------------------
   Words
   -------------------------------------------------------------------------- */

export const EVERY_LABEL: Record<BillingEvery, string> = { week: 'Week', month: 'Month', quarter: '3 months', half: '6 months', year: 'Year' }
const PERIOD_WORD: Record<BillingEvery, string> = { week: 'week', month: 'month', quarter: '3 months', half: '6 months', year: 'year' }
const MONTHS: Record<Exclude<BillingEvery, 'week'>, number> = { month: 1, quarter: 3, half: 6, year: 12 }

/** "a month", "a week", "every 3 months", "a year". */
export function perPeriod(every: BillingEvery): string {
  return every === 'quarter' || every === 'half' ? `every ${PERIOD_WORD[every]}` : `a ${PERIOD_WORD[every]}`
}

/** "First month", "First 3 months". */
export function firstPeriodLabel(every: BillingEvery): string {
  return `First ${PERIOD_WORD[every]}`
}

/** "$149 a month". */
export function priceLabel(price: number, every: BillingEvery, currency: CurrencyCode): string {
  return `${formatCurrency(price, currency)} ${perPeriod(every)}`
}

/** "4 bookings a month", "Unlimited bookings", "15% off every booking", with "for up to 2 people" when one booking covers more. */
export function perkLabel(plan: Pick<MembershipPlan, 'perk' | 'credits' | 'discount' | 'every' | 'peoplePerBooking'>): string {
  if (plan.perk === 'discount') return `${plan.discount}% off every booking`
  const people = peopleOf(plan)
  const forPeople = people > 1 ? `, up to ${people} people each` : ''
  if (plan.perk === 'unlimited') return `Unlimited bookings${forPeople}`
  return `${plan.credits} ${plan.credits === 1 ? 'booking' : 'bookings'} ${perPeriod(plan.every)}${forPeople}`
}

/** Short lines on everything else the plan does, for cards and the join page. */
export function ruleLines(plan: MembershipPlan, currency: CurrencyCode): string[] {
  const lines: string[] = []
  if (plan.perk === 'credits' && plan.rollover > 0) lines.push(`Up to ${plan.rollover} unused carry over`)
  if (plan.perk !== 'discount' && plan.perDayLimit && plan.perDayLimit > 0) lines.push(`Up to ${plan.perDayLimit} ${plan.perDayLimit === 1 ? 'booking' : 'bookings'} a day`)
  const other = otherDiscountOf(plan)
  if (other > 0 && plan.perk !== 'discount') lines.push(`${other}% off anything else you book`)
  const trial = trialDaysOf(plan)
  if (trial > 0) lines.push(`${trial} ${trial === 1 ? 'day' : 'days'} free, then charged`)
  if (plan.joinFee > 0) lines.push(`${formatCurrency(plan.joinFee, currency)} to join`)
  lines.push(commitmentLabel(plan))
  if (plan.allowPause) lines.push('Pause when you’re away')
  return lines
}

/** "Cancel any time", "Cancel any time after 3 months". */
export function commitmentLabel(plan: Pick<MembershipPlan, 'minimumPeriods' | 'every'>): string {
  if (plan.minimumPeriods <= 0) return 'Cancel any time'
  const n = plan.minimumPeriods
  const unit = plan.every === 'week' ? `${n} week${n === 1 ? '' : 's'}` : plan.every === 'year' ? `${n} year${n === 1 ? '' : 's'}` : `${n * MONTHS[plan.every]} month${n * MONTHS[plan.every] === 1 ? '' : 's'}`
  return `Cancel any time after ${unit}`
}

/** "Everything you book", "Private lesson and Group class", "A, B and 3 more". */
export function coversLabel(plan: Pick<MembershipPlan, 'activitySlugs'>, activities: { slug: string; name: string }[]): string {
  if (plan.activitySlugs.length === 0) return 'Everything you book'
  const names = plan.activitySlugs.map((slug) => activities.find((entry) => entry.slug === slug)?.name).filter((name): name is string => Boolean(name))
  if (names.length === 0) return 'Nothing chosen yet'
  if (names.length <= 2) return names.join(' and ')
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`
}

export const STATUS_LABEL: Record<MemberStatus, string> = {
  active: 'Active',
  past_due: 'Card problem',
  paused: 'Paused',
  cancelling: 'Ending',
  cancelled: 'Ended',
}

export function covers(plan: Pick<MembershipPlan, 'activitySlugs'>, activitySlug: string): boolean {
  return plan.activitySlugs.length === 0 || plan.activitySlugs.includes(activitySlug)
}

/** Does the plan do anything for a booking of this? Its own services, or a member price on others. */
export function appliesTo(plan: Pick<MembershipPlan, 'activitySlugs' | 'otherDiscount' | 'perk'>, activitySlug: string): boolean {
  return covers(plan, activitySlug) || (plan.perk !== 'discount' && otherDiscountOf(plan) > 0)
}

/** On a free trial today: joined, first charge still to come. */
export function onTrial(member: Pick<Member, 'trialFrom' | 'startedOn'>, todayKey: string): boolean {
  return Boolean(member.trialFrom && member.trialFrom <= todayKey && member.startedOn > todayKey)
}

/* --------------------------------------------------------------------------
   Dates — YYYY-MM-DD strings, worked in UTC so no time zone moves a day.
   -------------------------------------------------------------------------- */

const toDate = (key: string) => new Date(`${key}T00:00:00Z`)
const toKey = (date: Date) => date.toISOString().slice(0, 10)

export function addDaysKey(key: string, days: number): string {
  const date = toDate(key)
  date.setUTCDate(date.getUTCDate() + days)
  return toKey(date)
}

/** The start of period n: the same weekday, or the same day of the month (the 31st falls back to the month's last day). */
export function periodStart(startedOn: string, every: BillingEvery, n: number): string {
  if (every === 'week') return addDaysKey(startedOn, 7 * n)
  const months = MONTHS[every] * n
  const start = toDate(startedOn)
  const day = start.getUTCDate()
  const target = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months, 1))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(day, lastDay))
  return toKey(target)
}

/** Which period a day falls in (0 for the first), or -1 before the start. */
export function periodIndex(startedOn: string, every: BillingEvery, on: string): number {
  if (on < startedOn) return -1
  let n = 0
  while (n < 2000 && periodStart(startedOn, every, n + 1) <= on) n++
  return n
}

const paused = (member: Member, on: string) => Boolean(member.pausedFrom && member.pausedUntil && on >= member.pausedFrom && on < member.pausedUntil)

/** Every charge from the first up to today: the joining fee with the first, none while paused, the refused one marked. */
export function chargesOf(member: Member, plan: MembershipPlan, todayKey: string): MemberCharge[] {
  const charges: MemberCharge[] = []
  const last = member.status === 'cancelled' && member.endsOn && member.endsOn < todayKey ? member.endsOn : todayKey
  for (let n = 0; n < 2000; n++) {
    const on = periodStart(member.startedOn, plan.every, n)
    if (on > last) break
    if (paused(member, on)) continue
    const failed = member.failedOn === on && member.status === 'past_due'
    const fee = n === 0 ? plan.joinFee : 0
    const first = member.trialFrom ? 'First charge after the free trial' : 'Joined'
    charges.push({
      on,
      amount: member.price + fee,
      label: n === 0 ? (fee > 0 ? `${first}, with the joining fee` : first) : 'Renewed',
      status: failed ? 'failed' : 'paid',
    })
  }
  return charges.reverse()
}

/** The next automatic charge: the day and amount, or null when nothing more is charged. */
export function nextChargeOf(member: Member, plan: MembershipPlan, todayKey: string): { on: string; amount: number; retry?: boolean } | null {
  if (member.status === 'cancelled' || member.status === 'cancelling') return null
  if (member.status === 'past_due') {
    // Tried again three days after it was refused, then every three days.
    const failed = member.failedOn ?? todayKey
    let retry = addDaysKey(failed, 3)
    while (retry <= todayKey) retry = addDaysKey(retry, 3)
    return { on: retry, amount: member.price, retry: true }
  }
  let n = Math.max(0, periodIndex(member.startedOn, plan.every, todayKey) + 1)
  // Still before the first charge (a free trial): that first charge is next.
  if (member.startedOn > todayKey) n = 0
  let on = periodStart(member.startedOn, plan.every, n)
  while (paused(member, on) && n < 2000) on = periodStart(member.startedOn, plan.every, ++n)
  return { on, amount: member.price + (n === 0 ? plan.joinFee : 0) }
}

/** The day the current period ends (the day before the next renewal). During a free trial: the day before the first charge. */
export function periodEndOf(member: Member, plan: MembershipPlan, todayKey: string): string {
  if (member.startedOn > todayKey) return addDaysKey(member.startedOn, -1)
  const n = Math.max(0, periodIndex(member.startedOn, plan.every, todayKey))
  return addDaysKey(periodStart(member.startedOn, plan.every, n + 1), -1)
}

/** The first day the member can cancel without breaking the minimum stay, or null when they can now. */
export function minimumUntil(member: Member, plan: MembershipPlan, todayKey: string): string | null {
  if (plan.minimumPeriods <= 0) return null
  const until = periodStart(member.startedOn, plan.every, plan.minimumPeriods)
  return until > todayKey ? until : null
}

/** Bookings in the current period, for a plan with a set number: what they have, used and left. A free trial counts as the first period. */
export function allowanceOf(member: Member, plan: MembershipPlan, todayKey: string): { allowance: number; used: number; left: number; carried: number } {
  if (plan.perk !== 'credits') return { allowance: 0, used: 0, left: 0, carried: 0 }
  const current = Math.max(0, periodIndex(member.startedOn, plan.every, todayKey))
  let carried = 0
  let result = { allowance: plan.credits, used: 0, left: plan.credits, carried: 0 }
  for (let n = 0; n <= current; n++) {
    // The first period reaches back to the start of a free trial.
    const from = n === 0 && member.trialFrom && member.trialFrom < member.startedOn ? member.trialFrom : periodStart(member.startedOn, plan.every, n)
    const to = periodStart(member.startedOn, plan.every, n + 1)
    const inPeriod = (on: string) => on >= from && on < to
    // A paused period gives nothing new.
    const fresh = paused(member, from) ? 0 : plan.credits
    const extra = (member.extra ?? []).filter((entry) => inPeriod(entry.on)).reduce((sum, entry) => sum + entry.spots, 0)
    const allowance = fresh + carried + extra
    const used = member.uses.filter((use) => inPeriod(use.on)).reduce((sum, use) => sum + use.spots, 0)
    result = { allowance, used, left: Math.max(0, allowance - used), carried }
    carried = Math.min(plan.rollover, Math.max(0, allowance - used))
  }
  return result
}

/** Why a member cannot book with the plan today, or null when they can. */
export function memberProblem(member: Member, plan: MembershipPlan | undefined, todayKey: string): string | null {
  if (!plan) return 'That membership is no longer offered.'
  if (member.status === 'past_due') return 'Your last payment did not go through. Update your card and try again.'
  if (member.status === 'paused') return `Your ${plan.name} membership is paused until ${dateWords(member.pausedUntil ?? todayKey)}.`
  if (member.status === 'cancelled') return `Your ${plan.name} membership has ended.`
  if (member.status === 'cancelling' && member.endsOn && member.endsOn < todayKey) return `Your ${plan.name} membership has ended.`
  if (member.startedOn > todayKey && !onTrial(member, todayKey)) return `Your ${plan.name} membership starts on ${dateWords(member.startedOn)}.`
  return null
}

/**
 * What a membership takes off a booking: the plan's bookings it uses and the
 * amount. A bookings plan uses one booking per `peoplePerBooking` people;
 * unlimited covers up to that many people; a discount comes off the tickets.
 * People it doesn't cover, and services it doesn't include, get the plan's
 * member price when it has one.
 */
export function memberCover(
  member: Member,
  plan: MembershipPlan | undefined,
  todayKey: string,
  booking: { activitySlug: string; party: number; ticketSubtotal: number },
): { spots: number; amount: number; note: string } | { problem: string } {
  const problem = memberProblem(member, plan, todayKey)
  if (problem || !plan) return { problem: problem ?? 'That membership is no longer offered.' }
  const party = Math.max(1, booking.party)
  const each = booking.ticketSubtotal / party
  const other = plan.perk === 'discount' ? 0 : otherDiscountOf(plan)

  if (!covers(plan, booking.activitySlug)) {
    if (other <= 0) return { problem: `Your ${plan.name} membership does not include this.` }
    return { spots: 0, amount: Math.round((booking.ticketSubtotal * other) / 100), note: `${other}% member price` }
  }
  if (plan.perk === 'discount') {
    const amount = Math.round((booking.ticketSubtotal * plan.discount) / 100)
    return { spots: 0, amount, note: `${plan.discount}% off` }
  }
  if (plan.perDayLimit && plan.perDayLimit > 0) {
    const today = member.uses.filter((use) => use.on === todayKey).length
    if (today >= plan.perDayLimit) return { problem: `You’ve made your ${plan.perDayLimit} ${plan.perDayLimit === 1 ? 'booking' : 'bookings'} for today with ${plan.name}. Book again tomorrow.` }
  }
  const people = peopleOf(plan)
  /** The rest pay, at the member price when there is one. */
  const rest = (covered: number) => {
    const left = party - covered
    if (left <= 0) return { amount: 0, text: '' }
    const off = other > 0 ? Math.round((each * left * other) / 100) : 0
    return { amount: off, text: `; ${left} more ${left === 1 ? 'pays' : 'pay'}${other > 0 ? ` with ${other}% off` : ''}` }
  }
  if (plan.perk === 'unlimited') {
    const covered = Math.min(party, people)
    const extra = rest(covered)
    return { spots: 1, amount: Math.round(each * covered) + extra.amount, note: `Covers ${covered === 1 ? 'you' : `${covered} people`}${extra.text}` }
  }
  const { left } = allowanceOf(member, plan, todayKey)
  if (left <= 0) {
    const next = nextChargeOf(member, plan, todayKey)
    return { problem: `No bookings left on your ${plan.name} membership${next ? ` until ${dateWords(next.on)}` : ''}.` }
  }
  const used = Math.min(left, Math.ceil(party / people))
  const covered = Math.min(party, used * people)
  const extra = rest(covered)
  return {
    spots: used,
    amount: Math.round(each * covered) + extra.amount,
    note: `Uses ${used} of your ${left} ${left === 1 ? 'booking' : 'bookings'} left${extra.text}`,
  }
}

/** The membership for an email that does the most for this booking, or the reason none can. */
export function findMembership(
  members: Member[],
  plans: MembershipPlan[],
  email: string,
  todayKey: string,
  booking: { activitySlug: string; party: number; ticketSubtotal: number },
): { member: Member; plan: MembershipPlan; spots: number; amount: number; note: string } | { problem: string } {
  const address = email.trim().toLowerCase()
  const mine = members.filter((member) => member.email.toLowerCase() === address && member.status !== 'cancelled')
  if (mine.length === 0) return { problem: 'We could not find a membership for that email.' }
  let best: { member: Member; plan: MembershipPlan; spots: number; amount: number; note: string } | null = null
  let firstProblem: string | null = null
  for (const member of mine) {
    const plan = plans.find((entry) => entry.id === member.planId)
    const cover = memberCover(member, plan, todayKey, booking)
    if ('problem' in cover) {
      firstProblem ??= cover.problem
      continue
    }
    if (plan && (!best || cover.amount > best.amount)) best = { member, plan, ...cover }
  }
  return best ?? { problem: firstProblem ?? 'We could not find a membership for that email.' }
}

/** Memberships for a customer, by their guest record or their email. */
export function membershipsOf(members: Member[], guest: { id?: string; email: string }): Member[] {
  const address = guest.email.trim().toLowerCase()
  return members.filter((member) => (guest.id && member.customerId === guest.id) || (address && member.email.toLowerCase() === address))
}

/** What a plan brings in each month, for a rough total across plans. */
export function monthlyValue(price: number, every: BillingEvery): number {
  if (every === 'week') return Math.round((price * 52) / 12)
  return Math.round(price / MONTHS[every])
}

export function dateWords(key: string): string {
  return toDate(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

/** "the 11th of every month", "every Friday", "11 Sep every year". */
export function renewsOnLabel(startedOn: string, every: BillingEvery): string {
  const date = toDate(startedOn)
  if (every === 'week') return `every ${date.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })}`
  const day = date.getUTCDate()
  const suffix = day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th'
  if (every === 'month') return `the ${day}${suffix} of every month`
  if (every === 'quarter' || every === 'half') return `the ${day}${suffix} every ${PERIOD_WORD[every]}`
  return `${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })} every year`
}

/** "Visa", from the first digit of a card number. */
export function cardBrand(number: string): string {
  const digits = number.replace(/\D/g, '')
  if (digits.startsWith('4')) return 'Visa'
  if (/^5[1-5]/.test(digits) || /^2[2-7]/.test(digits)) return 'Mastercard'
  if (/^3[47]/.test(digits)) return 'Amex'
  if (digits.startsWith('6')) return 'Discover'
  return 'Card'
}

export function newMemberId(): string {
  return `mbr_${Math.random().toString(36).slice(2, 10)}`
}

export function newPlanId(): string {
  return `plan_${Math.random().toString(36).slice(2, 8)}`
}

/** A new member's first charge day: today, or the end of the plan's free trial. */
export function firstChargeDay(plan: Pick<MembershipPlan, 'trialDays'>, todayKey: string): string {
  return addDaysKey(todayKey, trialDaysOf(plan))
}

export const BLANK_PLAN: MembershipPlan = {
  id: '',
  name: '',
  description: '',
  image: undefined,
  badge: '',
  color: 'lagoon',
  benefits: [],
  price: 9900,
  every: 'month',
  perk: 'credits',
  credits: 4,
  rollover: 0,
  peoplePerBooking: 1,
  perDayLimit: 0,
  discount: 10,
  otherDiscount: 0,
  activitySlugs: [],
  joinFee: 0,
  trialDays: 0,
  minimumPeriods: 0,
  allowPause: true,
  memberLimit: 0,
  reminderDays: 3,
  terms: '',
  visibility: 'public',
  active: true,
}

/* --------------------------------------------------------------------------
   Starting points — the usual kinds of plan, in words any business can use.
   -------------------------------------------------------------------------- */

export interface PlanTemplate {
  id: string
  title: string
  /** Who it suits, in a few words. */
  suits: string
  plan: Partial<MembershipPlan>
}

export const PLAN_TEMPLATES: PlanTemplate[] = [
  {
    id: 'pack',
    title: 'Monthly bundle',
    suits: 'Classes, lessons, sessions, appointments',
    plan: { name: 'Monthly bundle', description: 'A set number of bookings every month, at a better price than paying each time.', perk: 'credits', credits: 4, rollover: 1, every: 'month', price: 9900, benefits: ['Book online any time', 'Unused bookings carry over'] },
  },
  {
    id: 'unlimited',
    title: 'Unlimited pass',
    suits: 'Rentals, open sessions, regular visitors',
    plan: { name: 'Unlimited pass', description: 'Book as often as you like, one booking a day.', perk: 'unlimited', perDayLimit: 1, every: 'month', price: 7900, otherDiscount: 10, benefits: ['No booking fees', 'Member price on everything else'] },
  },
  {
    id: 'club',
    title: 'Members’ club',
    suits: 'Any business with repeat customers',
    plan: { name: 'Members’ club', description: 'A lower price on everything you book, all year.', perk: 'discount', discount: 15, every: 'year', price: 4900, allowPause: false, benefits: ['Early access to new dates', 'Members-only offers'] },
  },
  {
    id: 'family',
    title: 'Family or group plan',
    suits: 'Households, couples, small teams',
    plan: { name: 'Family plan', description: 'Bookings for the whole household, every month.', perk: 'credits', credits: 4, peoplePerBooking: 4, every: 'month', price: 19900, benefits: ['Each booking covers up to 4 people'] },
  },
  {
    id: 'season',
    title: 'Season pass',
    suits: 'Seasonal businesses, summer or winter',
    plan: { name: 'Season pass', description: 'Unlimited bookings for six months. Paid once a season.', perk: 'unlimited', every: 'half', price: 34900, allowPause: false, minimumPeriods: 1, benefits: ['Priority on busy days'] },
  },
]

/* --------------------------------------------------------------------------
   Demo — Blue Horizon sells three plans, with members in every state.
   -------------------------------------------------------------------------- */

const DEMO_PLANS: Record<string, MembershipPlan[]> = {
  'blue-horizon': [
    {
      id: 'plan_surf',
      name: 'Surf club',
      description: 'Four surf or SUP yoga lessons every month, board and rash guard included. Unused lessons carry over.',
      image: '/photos/sol-floaters.jpg',
      badge: 'Most popular',
      color: 'lagoon',
      benefits: ['Board and rash guard included', 'Book up to 30 days ahead', 'Bring a friend at 20% off'],
      price: 14900,
      every: 'month',
      perk: 'credits',
      credits: 4,
      rollover: 2,
      peoplePerBooking: 1,
      discount: 0,
      otherDiscount: 20,
      activitySlugs: ['beginner-surf-lesson', 'sunrise-sup-yoga'],
      joinFee: 2500,
      minimumPeriods: 3,
      allowPause: true,
      reminderDays: 3,
      visibility: 'public',
      active: true,
    },
    {
      id: 'plan_paddle',
      name: 'Paddle unlimited',
      description: 'Take a kayak or paddleboard out whenever you like.',
      image: '/photos/hero-kayak-bay.jpg',
      color: 'reef',
      benefits: ['Skip the queue at the rental desk', 'Free dry bag'],
      price: 7900,
      every: 'month',
      perk: 'unlimited',
      credits: 0,
      rollover: 0,
      perDayLimit: 1,
      discount: 0,
      activitySlugs: ['kayak-sup-rental'],
      joinFee: 0,
      trialDays: 7,
      minimumPeriods: 0,
      allowPause: true,
      reminderDays: 3,
      visibility: 'public',
      active: true,
    },
    {
      id: 'plan_ocean',
      name: 'Ocean pass',
      description: '15% off every trip, rental and lesson for a whole year.',
      image: '/photos/sol-sailing-bay.jpg',
      color: 'sunset',
      benefits: ['Members-only sunset sails', 'Early access to new trips'],
      price: 29900,
      every: 'year',
      perk: 'discount',
      credits: 0,
      rollover: 0,
      discount: 15,
      activitySlugs: [],
      joinFee: 0,
      minimumPeriods: 0,
      allowPause: false,
      reminderDays: 14,
      visibility: 'public',
      active: true,
    },
  ],
}

export function defaultPlans(slug: string): MembershipPlan[] {
  return DEMO_PLANS[slug] ?? []
}

const PEOPLE: [string, string, string][] = [
  ['Kalani Akana', 'kalani.akana@gmail.com', 'Visa'],
  ['Maya Lindqvist', 'maya.lindqvist@outlook.com', 'Mastercard'],
  ['Jordan Reyes', 'jordan.reyes@icloud.com', 'Visa'],
  ['Priya Natarajan', 'priya.n@gmail.com', 'Amex'],
  ['Ben Okafor', 'ben.okafor@yahoo.com', 'Visa'],
  ['Leilani Kahale', 'leilani.kahale@gmail.com', 'Visa'],
  ['Tom Fischer', 'tom.fischer@gmail.com', 'Mastercard'],
  ['Sofia Moreno', 'sofia.moreno@hotmail.com', 'Visa'],
  ['Kai Nakamura', 'kai.nakamura@gmail.com', 'Discover'],
  ['Hannah Brooks', 'hannah.brooks@gmail.com', 'Visa'],
  ['Noa Kealoha', 'noa.kealoha@gmail.com', 'Mastercard'],
  ['Ethan Walsh', 'ethan.walsh@outlook.com', 'Visa'],
  ['Ava Thompson', 'ava.thompson@gmail.com', 'Visa'],
  ['Lucas Silva', 'lucas.silva@gmail.com', 'Amex'],
]

/**
 * Demo members, dated from today so renewals always fall around now:
 * [person, plan, months (or years) ago they joined, days offset, status, lessons used this period].
 */
const DEMO_MEMBERS: [number, string, number, number, MemberStatus, number][] = [
  [0, 'plan_surf', 7, 4, 'active', 3],
  [1, 'plan_surf', 4, -2, 'active', 1],
  [2, 'plan_surf', 2, 6, 'active', 4],
  [3, 'plan_surf', 1, -9, 'past_due', 2],
  [4, 'plan_surf', 5, 10, 'paused', 0],
  [5, 'plan_surf', 9, -3, 'cancelling', 2],
  [6, 'plan_paddle', 3, 1, 'active', 5],
  [7, 'plan_paddle', 6, -6, 'active', 2],
  [8, 'plan_paddle', 2, 12, 'active', 7],
  [9, 'plan_paddle', 8, 3, 'cancelled', 0],
  [10, 'plan_ocean', 0, -40, 'active', 2],
  [11, 'plan_ocean', 0, -200, 'active', 1],
  [12, 'plan_surf', 0, -5, 'active', 1],
  [13, 'plan_ocean', 0, -320, 'active', 3],
]

const SURF_NAMES = ['Beginner Surf Lesson', 'Sunrise SUP & Yoga']

export function defaultMembers(slug: string, todayKey: string): Member[] {
  const plans = defaultPlans(slug)
  if (plans.length === 0) return []
  const members = DEMO_MEMBERS.map(([person, planId, ago, offset, status, used], index) => {
    const plan = plans.find((entry) => entry.id === planId)!
    const [name, email, brand] = PEOPLE[person]
    // Joined `ago` periods back (months, or years for a yearly plan), moved by `offset` days.
    const back = plan.every === 'year' ? 0 : ago
    const anchor = periodStart(todayKey, 'month', -back)
    let startedOn = addDaysKey(anchor, offset)
    if (startedOn > todayKey) startedOn = addDaysKey(startedOn, -28)
    const member: Member = {
      id: `mbr_demo_${index + 1}`,
      planId,
      name,
      email,
      startedOn,
      price: plan.price,
      card: { brand, last4: String(4242 + index * 137).slice(-4) },
      status,
      uses: [],
      source: index % 3 === 0 ? 'desk' : 'storefront',
    }
    const current = Math.max(0, periodIndex(startedOn, plan.every, todayKey))
    const periodFrom = periodStart(startedOn, plan.every, current)
    if (status === 'past_due') member.failedOn = periodFrom
    if (status === 'paused') {
      member.pausedFrom = addDaysKey(todayKey, -12)
      member.pausedUntil = addDaysKey(todayKey, 24)
    }
    if (status === 'cancelling') member.endsOn = periodEndOf(member, plan, todayKey)
    if (status === 'cancelled') member.endsOn = addDaysKey(todayKey, -35)
    // Bookings this period, spread over the days since it started.
    const span = Math.max(1, Math.round((toDate(todayKey).getTime() - toDate(periodFrom).getTime()) / 86_400_000))
    for (let u = 0; u < used; u++) {
      const on = addDaysKey(periodFrom, Math.min(span, Math.floor(((u + 1) * span) / (used + 1))))
      const activityName = planId === 'plan_surf' ? SURF_NAMES[(index + u) % 2] : planId === 'plan_paddle' ? 'Kayak & Paddleboard Rental' : ['Turtle Town Kayak & Snorkel', 'Sunset Catamaran Sail & Snorkel', 'Jet Ski Safari'][(index + u) % 3]
      const amount = planId === 'plan_surf' ? (activityName === SURF_NAMES[0] ? 9900 : 8900) : planId === 'plan_paddle' ? 4500 : Math.round(12900 * 0.15)
      member.uses.push({ id: `use_${index}_${u}`, on, activityName, spots: 1, amount, reference: `BH-${(48210 + index * 31 + u * 7).toString()}` })
    }
    // Earlier periods, so carried-over lessons have something to come from.
    if (planId === 'plan_surf' && current > 0) {
      const before = periodStart(startedOn, plan.every, current - 1)
      for (let u = 0; u < 3; u++) {
        member.uses.push({ id: `use_${index}_p${u}`, on: addDaysKey(before, 3 + u * 8), activityName: SURF_NAMES[u % 2], spots: 1, amount: u % 2 ? 8900 : 9900, reference: `BH-${(47100 + index * 13 + u).toString()}` })
      }
    }
    return member
  })
  // One newcomer on the paddle plan's free trial.
  members.push({
    id: 'mbr_demo_trial',
    planId: 'plan_paddle',
    name: 'Mia Hoffmann',
    email: 'mia.hoffmann@gmail.com',
    trialFrom: addDaysKey(todayKey, -2),
    startedOn: addDaysKey(todayKey, 5),
    price: 7900,
    card: { brand: 'Visa', last4: '1881' },
    status: 'active',
    uses: [{ id: 'use_trial_1', on: addDaysKey(todayKey, -1), activityName: 'Kayak & Paddleboard Rental', spots: 1, amount: 4500, reference: 'BH-49120' }],
    source: 'storefront',
  })
  return members
}
