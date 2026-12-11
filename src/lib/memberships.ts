import type { CurrencyCode } from '@/types'
import { formatCurrency } from '@/lib/utils'

/* ==========================================================================
   Memberships — plans a guest pays for again and again (every week, month,
   3 months or year), charged to the card they joined with, automatically.

   A plan gives members one of three things:
   - a set number of bookings each period (4 lessons a month), each booking
     covering one person, with unused ones carried over up to a limit;
   - unlimited bookings for the member;
   - a percent off every booking.

   Members are never charged by hand: each period starts on the same day as
   the first charge (the 11th of every month, every Friday), and that day the
   plan's price goes on their card. A card that fails puts the member on
   "Card problem" until it is charged again. Paused members are not charged
   and cannot book with the plan; cancelling members keep it to the end of the
   period they paid for.
   ========================================================================== */

export type BillingEvery = 'week' | 'month' | 'quarter' | 'year'
export type MemberPerk = 'credits' | 'unlimited' | 'discount'

export interface MembershipPlan {
  id: string
  name: string
  /** One or two lines for the storefront. */
  description: string
  /** Each period, minor units. */
  price: number
  every: BillingEvery
  perk: MemberPerk
  /** credits: bookings each period (one person each). */
  credits: number
  /** credits: unused bookings carried into the next period, at most this many. 0: none. */
  rollover: number
  /** discount: percent off. */
  discount: number
  /** Activities the plan covers. Empty: every activity. */
  activitySlugs: string[]
  /** Charged once with the first period, minor units. */
  joinFee: number
  /** Periods a member stays before they can cancel. 0: any time. */
  minimumPeriods: number
  /** Members can pause their plan; no charges while paused. */
  allowPause: boolean
  /** Sold on the storefront. Off: no new members, current ones carry on. */
  active: boolean
}

export type MemberStatus = 'active' | 'past_due' | 'paused' | 'cancelling' | 'cancelled'

export interface MemberUse {
  id: string
  /** The day it was booked, YYYY-MM-DD: it counts against that period. */
  on: string
  activityName: string
  /** People covered (credits plans), or 1. */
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
  /** The first charge, YYYY-MM-DD. Every renewal falls on the same day of the period. */
  startedOn: string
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
  source: 'storefront' | 'desk'
}

export interface MemberCharge {
  on: string
  amount: number
  label: string
  status: 'paid' | 'failed'
}

/* --------------------------------------------------------------------------
   Words
   -------------------------------------------------------------------------- */

export const EVERY_LABEL: Record<BillingEvery, string> = { week: 'Week', month: 'Month', quarter: '3 months', year: 'Year' }
const PERIOD_WORD: Record<BillingEvery, string> = { week: 'week', month: 'month', quarter: '3 months', year: 'year' }

/** "a month", "a week", "every 3 months", "a year". */
export function perPeriod(every: BillingEvery): string {
  return every === 'quarter' ? 'every 3 months' : `a ${PERIOD_WORD[every]}`
}

/** "$149 a month". */
export function priceLabel(price: number, every: BillingEvery, currency: CurrencyCode): string {
  return `${formatCurrency(price, currency)} ${perPeriod(every)}`
}

/** "4 bookings a month", "Unlimited bookings", "15% off every booking". */
export function perkLabel(plan: Pick<MembershipPlan, 'perk' | 'credits' | 'discount' | 'every'>): string {
  if (plan.perk === 'unlimited') return 'Unlimited bookings'
  if (plan.perk === 'discount') return `${plan.discount}% off every booking`
  return `${plan.credits} ${plan.credits === 1 ? 'booking' : 'bookings'} ${perPeriod(plan.every)}`
}

/** "Cancel any time", "Cancel any time after 3 months". */
export function commitmentLabel(plan: Pick<MembershipPlan, 'minimumPeriods' | 'every'>): string {
  if (plan.minimumPeriods <= 0) return 'Cancel any time'
  const n = plan.minimumPeriods
  const unit = plan.every === 'quarter' ? `${n * 3} months` : `${n} ${PERIOD_WORD[plan.every]}${n === 1 ? '' : 's'}`
  return `Cancel any time after ${unit}`
}

/** "All activities", "Beginner Surf Lesson and Sunrise SUP & Yoga". */
export function coversLabel(plan: Pick<MembershipPlan, 'activitySlugs'>, activities: { slug: string; name: string }[]): string {
  if (plan.activitySlugs.length === 0) return 'Every activity'
  const names = plan.activitySlugs.map((slug) => activities.find((entry) => entry.slug === slug)?.name).filter((name): name is string => Boolean(name))
  if (names.length === 0) return 'No activities chosen'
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
  const months = every === 'month' ? n : every === 'quarter' ? 3 * n : 12 * n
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
    charges.push({
      on,
      amount: member.price + fee,
      label: n === 0 ? (fee > 0 ? 'Joined, with the joining fee' : 'Joined') : 'Renewed',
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
  let on = periodStart(member.startedOn, plan.every, n)
  while (paused(member, on) && n < 2000) on = periodStart(member.startedOn, plan.every, ++n)
  return { on, amount: member.price }
}

/** The day the current period ends (the day before the next renewal). */
export function periodEndOf(member: Member, plan: MembershipPlan, todayKey: string): string {
  const n = Math.max(0, periodIndex(member.startedOn, plan.every, todayKey))
  return addDaysKey(periodStart(member.startedOn, plan.every, n + 1), -1)
}

/** The first day the member can cancel without breaking the minimum stay, or null when they can now. */
export function minimumUntil(member: Member, plan: MembershipPlan, todayKey: string): string | null {
  if (plan.minimumPeriods <= 0) return null
  const until = periodStart(member.startedOn, plan.every, plan.minimumPeriods)
  return until > todayKey ? until : null
}

/** Bookings in the current period, for a plan with a set number: what they have, used and left. */
export function allowanceOf(member: Member, plan: MembershipPlan, todayKey: string): { allowance: number; used: number; left: number; carried: number } {
  if (plan.perk !== 'credits') return { allowance: 0, used: 0, left: 0, carried: 0 }
  const current = Math.max(0, periodIndex(member.startedOn, plan.every, todayKey))
  let carried = 0
  let result = { allowance: plan.credits, used: 0, left: plan.credits, carried: 0 }
  for (let n = 0; n <= current; n++) {
    const from = periodStart(member.startedOn, plan.every, n)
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
  if (member.startedOn > todayKey) return `Your ${plan.name} membership starts on ${dateWords(member.startedOn)}.`
  return null
}

/**
 * What a membership takes off a booking: the people it covers and the amount.
 * Bookings plans pay for one person per booking left; unlimited pays for the
 * member; a discount comes off the tickets.
 */
export function memberCover(
  member: Member,
  plan: MembershipPlan | undefined,
  todayKey: string,
  booking: { activitySlug: string; party: number; ticketSubtotal: number },
): { spots: number; amount: number; note: string } | { problem: string } {
  const problem = memberProblem(member, plan, todayKey)
  if (problem || !plan) return { problem: problem ?? 'That membership is no longer offered.' }
  if (!covers(plan, booking.activitySlug)) return { problem: `Your ${plan.name} membership does not include this activity.` }
  const party = Math.max(1, booking.party)
  const each = booking.ticketSubtotal / party
  if (plan.perk === 'discount') {
    const amount = Math.round((booking.ticketSubtotal * plan.discount) / 100)
    return { spots: 0, amount, note: `${plan.discount}% off` }
  }
  if (plan.perk === 'unlimited') {
    return { spots: 1, amount: Math.round(each), note: party > 1 ? 'Covers you; the others pay' : 'Covers you' }
  }
  const { left } = allowanceOf(member, plan, todayKey)
  if (left <= 0) {
    const next = nextChargeOf(member, plan, todayKey)
    return { problem: `No bookings left on your ${plan.name} membership${next ? ` until ${dateWords(next.on)}` : ''}.` }
  }
  const spots = Math.min(party, left)
  return {
    spots,
    amount: Math.round(each * spots),
    note: `Uses ${spots} of your ${left} ${left === 1 ? 'booking' : 'bookings'} left${spots < party ? `; ${party - spots} more ${party - spots === 1 ? 'pays' : 'pay'}` : ''}`,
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

/** What a plan brings in each month, for a rough total across plans. */
export function monthlyValue(price: number, every: BillingEvery): number {
  if (every === 'week') return Math.round((price * 52) / 12)
  if (every === 'quarter') return Math.round(price / 3)
  if (every === 'year') return Math.round(price / 12)
  return price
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
  if (every === 'quarter') return `the ${day}${suffix} every 3 months`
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

export const BLANK_PLAN: MembershipPlan = {
  id: '',
  name: '',
  description: '',
  price: 9900,
  every: 'month',
  perk: 'credits',
  credits: 4,
  rollover: 0,
  discount: 10,
  activitySlugs: [],
  joinFee: 0,
  minimumPeriods: 0,
  allowPause: true,
  active: true,
}

/* --------------------------------------------------------------------------
   Demo — Blue Horizon sells three plans, with members in every state.
   -------------------------------------------------------------------------- */

const DEMO_PLANS: Record<string, MembershipPlan[]> = {
  'blue-horizon': [
    {
      id: 'plan_surf',
      name: 'Surf club',
      description: 'Four surf or SUP yoga lessons every month, board and rash guard included. Unused lessons carry over.',
      price: 14900,
      every: 'month',
      perk: 'credits',
      credits: 4,
      rollover: 2,
      discount: 0,
      activitySlugs: ['beginner-surf-lesson', 'sunrise-sup-yoga'],
      joinFee: 2500,
      minimumPeriods: 3,
      allowPause: true,
      active: true,
    },
    {
      id: 'plan_paddle',
      name: 'Paddle unlimited',
      description: 'Take a kayak or paddleboard out whenever you like.',
      price: 7900,
      every: 'month',
      perk: 'unlimited',
      credits: 0,
      rollover: 0,
      discount: 0,
      activitySlugs: ['kayak-sup-rental'],
      joinFee: 0,
      minimumPeriods: 0,
      allowPause: true,
      active: true,
    },
    {
      id: 'plan_ocean',
      name: 'Ocean pass',
      description: '15% off every trip, rental and lesson for a whole year.',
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
  return DEMO_MEMBERS.map(([person, planId, ago, offset, status, used], index) => {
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
}
