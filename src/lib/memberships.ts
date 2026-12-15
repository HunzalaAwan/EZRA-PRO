import type { CurrencyCode } from '@/types'
import { formatCurrency } from '@/lib/utils'

/* ==========================================================================
   Memberships — plans people buy and pay for again and again, on their own,
   separate from anything booked. Written for gyms, clubs, studios, lessons,
   coaching, academies, schools and camps.

   A plan is one of three kinds:
   - access: members come in whenever you're open (a gym, a club, a pool);
   - classes: a set number of sessions each period, or unlimited (lessons,
     classes, coaching, tutoring), on a timetable or by arrangement;
   - course: runs between set dates on a fixed timetable (an academy term,
     a camp, a programme), paid in full or in instalments.

   Each plan carries what a customer needs to decide: highlights, when it
   runs (opening hours or a weekly timetable, and term dates), who can join
   (ages, what they need, a waiver), one or more prices (monthly, yearly,
   pay in full), and its policies: minimum term, notice to cancel, refunds,
   pausing and transfers.

   Members are charged automatically on the same day each period, to the
   card they joined with. The desk checks them in; each visit counts against
   the plan's sessions and daily limit.

   Plans are stored whole, but read through `normalizePlan`, so anything
   saved before a field existed still loads.
   ========================================================================== */

export type PlanKind = 'access' | 'classes' | 'course'
export type BillingEvery = 'week' | 'month' | 'quarter' | 'half' | 'year' | 'once'
export type PlanColor = 'lagoon' | 'coral' | 'sunset' | 'reef' | 'ink'
/** public: listed on the join page. link: only for people you send its link to. */
export type PlanVisibility = 'public' | 'link'
/** none: no refunds. cooling_off: a full refund when they cancel within the first days. prorated: the unused part back. */
export type RefundRule = 'none' | 'cooling_off' | 'prorated'
export type ScheduleMode = 'anytime' | 'hours' | 'timetable'

export interface PlanPrice {
  id: string
  /** "Monthly", "Pay for the term", "Yearly, save 2 months". */
  label: string
  /** Minor units, each period (or once). */
  amount: number
  every: BillingEvery
}

export interface ScheduleSlot {
  id: string
  /** 0 = Sunday. */
  day: number
  /** "HH:MM". */
  from: string
  to: string
  /** Timetable: what it is, e.g. "Beginners", "Squad training". */
  label: string
}

export interface PlanSchedule {
  /** anytime: no set times. hours: open these hours. timetable: these sessions each week. */
  mode: ScheduleMode
  slots: ScheduleSlot[]
  /** Term or season dates, YYYY-MM-DD. Required for a course; optional otherwise. */
  startsOn: string
  endsOn: string
  /** "Closed on public holidays", "No sessions in the half-term week". */
  note: string
}

export interface PlanRequirements {
  /** 0: no minimum. */
  minAge: number
  /** 0: no maximum. */
  maxAge: number
  /** One line each: "Able to swim 50 m", "An induction before your first visit". */
  items: string[]
  /** They sign a waiver when they join. */
  waiver: boolean
  waiverText: string
}

export interface PlanPolicy {
  /** Billing periods they stay before they can cancel. 0: any time. */
  minimumPeriods: number
  /** Days' notice to cancel. The plan ends at the end of the period the notice runs into. */
  noticeDays: number
  refund: RefundRule
  /** cooling_off: days from joining with a full refund. */
  coolingOffDays: number
  /** Members can freeze their plan; no charges while paused. */
  pause: boolean
  /** Longest pause at a time, weeks. */
  pauseMaxWeeks: number
  /** Charged once for each pause, minor units. 0: free. */
  pauseFee: number
  /** A member can hand the rest of their plan to someone else. */
  transfer: boolean
  /** Anything else, in your own words. */
  text: string
}

export interface MembershipPlan {
  id: string
  name: string
  kind: PlanKind
  /** One line under the name. */
  tagline: string
  /** A paragraph or two for the plan's page. */
  description: string
  /** A link, or a photo uploaded from the device (a data URL). */
  image?: string
  /** "Most popular". */
  badge: string
  color: PlanColor
  /** What members get, one line each. */
  highlights: string[]
  /** Visits (access) or sessions (classes) each period; for a course, sessions over the course. 0: unlimited. */
  sessions: number
  /** Visits or sessions in one day. 0: no limit. */
  perDay: number
  /** Guests a member can bring each period. 0: none. */
  guestPasses: number
  /** At least one. The first is shown first. */
  prices: PlanPrice[]
  /** Charged once with the first payment, minor units. */
  joinFee: number
  /** Days free before the first charge. Not for a course. */
  trialDays: number
  schedule: PlanSchedule
  requirements: PlanRequirements
  policy: PlanPolicy
  /** Most members at once. 0: no limit. */
  memberLimit: number
  /** Days before each charge they get a reminder email. 0: none. */
  reminderDays: number
  visibility: PlanVisibility
  /** On sale. Off: no new members; current ones carry on. */
  active: boolean
}

export type MemberStatus = 'active' | 'past_due' | 'paused' | 'cancelling' | 'cancelled'

export interface Visit {
  id: string
  /** YYYY-MM-DD. */
  on: string
  /** "HH:MM". */
  at?: string
  /** What they came for: a timetable session, "Open gym". */
  what: string
  /** A guest they brought: uses a guest pass, not a session. */
  guest?: string
}

export interface MemberRefund {
  on: string
  amount: number
  reason: string
}

export interface Member {
  id: string
  planId: string
  /** The price they chose when they joined. */
  priceId: string
  name: string
  email: string
  phone?: string
  /** Their record in the guest list. */
  customerId?: string
  /** For a young member: the parent or guardian who signed them up (the email and phone are theirs). */
  guardian?: string
  /** YYYY-MM-DD, when the plan has an age rule. */
  birthDate?: string
  /** The day they signed up. */
  joinedOn: string
  /** The first charge; every renewal falls on the same day of the period. */
  startedOn: string
  /** Joined on a free trial: the day it started. */
  trialFrom?: string
  /** Kept as it was when they joined, even if the plan's price changes. */
  price: number
  every: BillingEvery
  card: { brand: string; last4: string }
  status: MemberStatus
  pausedFrom?: string
  pausedUntil?: string
  /** cancelling: the last day. cancelled: the day it ended. */
  endsOn?: string
  /** When they asked to cancel. */
  cancelledOn?: string
  /** past_due: the charge the card refused. */
  failedOn?: string
  visits: Visit[]
  /** Sessions the team added on top of the plan, in the period they were given. */
  extra?: { on: string; sessions: number }[]
  refunds?: MemberRefund[]
  waiverSignedOn?: string
  /** For the team only. */
  notes?: string
  source: 'storefront' | 'desk'
}

export interface MemberCharge {
  on: string
  amount: number
  label: string
  status: 'paid' | 'failed' | 'refund'
}

/* --------------------------------------------------------------------------
   Words about kinds, billing and statuses
   -------------------------------------------------------------------------- */

export const KIND_META: Record<PlanKind, { label: string; short: string; suits: string; help: string; unit: [string, string] }> = {
  access: {
    label: 'Access membership',
    short: 'Access',
    suits: 'Gyms, clubs, pools, studios, coworking',
    help: 'Members come in whenever you’re open, as often as the plan allows.',
    unit: ['visit', 'visits'],
  },
  classes: {
    label: 'Classes or lessons',
    short: 'Classes',
    suits: 'Lessons, classes, coaching, tutoring',
    help: 'A set number of sessions each period, or unlimited, on your timetable.',
    unit: ['session', 'sessions'],
  },
  course: {
    label: 'Course or term',
    short: 'Course',
    suits: 'Academies, schools, camps, programmes',
    help: 'Runs between set dates on a fixed timetable. Paid in full or in instalments.',
    unit: ['session', 'sessions'],
  },
}

export const EVERY_LABEL: Record<BillingEvery, string> = { week: 'Weekly', month: 'Monthly', quarter: 'Every 3 months', half: 'Every 6 months', year: 'Yearly', once: 'Paid once' }
const PERIOD_WORD: Record<BillingEvery, string> = { week: 'week', month: 'month', quarter: '3 months', half: '6 months', year: 'year', once: 'course' }
const MONTHS: Record<Exclude<BillingEvery, 'week' | 'once'>, number> = { month: 1, quarter: 3, half: 6, year: 12 }

export const STATUS_LABEL: Record<MemberStatus, string> = {
  active: 'Active',
  past_due: 'Card problem',
  paused: 'Paused',
  cancelling: 'Ending',
  cancelled: 'Ended',
}

export const REFUND_LABEL: Record<RefundRule, string> = {
  none: 'No refunds',
  cooling_off: 'Full refund within a cooling-off period',
  prorated: 'Unused part refunded',
}

export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/** Monday first, the way most timetables read. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** "a month", "a week", "every 3 months", "once". */
export function perPeriod(every: BillingEvery): string {
  if (every === 'once') return 'once'
  return every === 'quarter' || every === 'half' ? `every ${PERIOD_WORD[every]}` : `a ${PERIOD_WORD[every]}`
}

/** "$49 a month", "$420 once". */
export function priceLabel(amount: number, every: BillingEvery, currency: CurrencyCode): string {
  return `${formatCurrency(amount, currency)} ${perPeriod(every)}`
}

/** "9:00 AM" from "09:00". */
export function clock(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  if (!Number.isFinite(h)) return hhmm
  const hour = ((h + 11) % 12) + 1
  return `${hour}:${String(m || 0).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/* --------------------------------------------------------------------------
   Reading a plan
   -------------------------------------------------------------------------- */

export const BLANK_SCHEDULE: PlanSchedule = { mode: 'anytime', slots: [], startsOn: '', endsOn: '', note: '' }
export const BLANK_REQUIREMENTS: PlanRequirements = { minAge: 0, maxAge: 0, items: [], waiver: false, waiverText: '' }
export const BLANK_POLICY: PlanPolicy = { minimumPeriods: 0, noticeDays: 0, refund: 'none', coolingOffDays: 14, pause: true, pauseMaxWeeks: 8, pauseFee: 0, transfer: false, text: '' }

export const BLANK_PLAN: MembershipPlan = {
  id: '',
  name: '',
  kind: 'access',
  tagline: '',
  description: '',
  badge: '',
  color: 'lagoon',
  highlights: [],
  sessions: 0,
  perDay: 0,
  guestPasses: 0,
  prices: [{ id: 'price_main', label: 'Monthly', amount: 4900, every: 'month' }],
  joinFee: 0,
  trialDays: 0,
  schedule: BLANK_SCHEDULE,
  requirements: BLANK_REQUIREMENTS,
  policy: BLANK_POLICY,
  memberLimit: 0,
  reminderDays: 3,
  visibility: 'public',
  active: true,
}

const num = (value: unknown, fallback = 0) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback)
const text = (value: unknown, fallback = '') => (typeof value === 'string' ? value : fallback)
const lines = (value: unknown) => (Array.isArray(value) ? value.filter((line): line is string => typeof line === 'string') : [])

/** A plan with every field filled, whatever was saved. */
export function normalizePlan(input: Record<string, unknown>): MembershipPlan {
  const raw = input as Partial<MembershipPlan> & Record<string, unknown>
  const schedule = (raw.schedule ?? {}) as Partial<PlanSchedule>
  const requirements = (raw.requirements ?? {}) as Partial<PlanRequirements>
  const policy = (raw.policy ?? {}) as Partial<PlanPolicy>
  const prices = Array.isArray(raw.prices) ? raw.prices.filter((price) => price && typeof price.amount === 'number') : []
  const kind: PlanKind = raw.kind === 'classes' || raw.kind === 'course' ? raw.kind : 'access'
  return {
    ...BLANK_PLAN,
    id: text(raw.id),
    name: text(raw.name),
    kind,
    tagline: text(raw.tagline),
    description: text(raw.description),
    image: typeof raw.image === 'string' && raw.image ? raw.image : undefined,
    badge: text(raw.badge),
    color: (['lagoon', 'coral', 'sunset', 'reef', 'ink'] as const).includes(raw.color as PlanColor) ? (raw.color as PlanColor) : 'lagoon',
    highlights: lines(raw.highlights),
    sessions: Math.max(0, num(raw.sessions)),
    perDay: Math.max(0, num(raw.perDay)),
    guestPasses: Math.max(0, num(raw.guestPasses)),
    prices: prices.length > 0 ? prices.map((price, index) => ({ id: text(price.id, `price_${index}`), label: text(price.label, EVERY_LABEL[price.every] ?? 'Price'), amount: Math.max(0, price.amount), every: price.every in EVERY_LABEL ? price.every : 'month' })) : BLANK_PLAN.prices,
    joinFee: Math.max(0, num(raw.joinFee)),
    trialDays: kind === 'course' ? 0 : Math.max(0, num(raw.trialDays)),
    schedule: {
      mode: schedule.mode === 'hours' || schedule.mode === 'timetable' ? schedule.mode : 'anytime',
      slots: Array.isArray(schedule.slots) ? schedule.slots.filter((slot) => slot && typeof slot.day === 'number') : [],
      startsOn: text(schedule.startsOn),
      endsOn: text(schedule.endsOn),
      note: text(schedule.note),
    },
    requirements: {
      minAge: Math.max(0, num(requirements.minAge)),
      maxAge: Math.max(0, num(requirements.maxAge)),
      items: lines(requirements.items),
      waiver: Boolean(requirements.waiver),
      waiverText: text(requirements.waiverText),
    },
    policy: {
      minimumPeriods: Math.max(0, num(policy.minimumPeriods)),
      noticeDays: Math.max(0, num(policy.noticeDays)),
      refund: policy.refund === 'cooling_off' || policy.refund === 'prorated' ? policy.refund : 'none',
      coolingOffDays: Math.max(1, num(policy.coolingOffDays, 14)),
      pause: policy.pause !== false,
      pauseMaxWeeks: Math.max(1, num(policy.pauseMaxWeeks, 8)),
      pauseFee: Math.max(0, num(policy.pauseFee)),
      transfer: Boolean(policy.transfer),
      text: text(policy.text),
    },
    memberLimit: Math.max(0, num(raw.memberLimit)),
    reminderDays: Math.max(0, num(raw.reminderDays, 3)),
    visibility: raw.visibility === 'link' ? 'link' : 'public',
    active: raw.active !== false,
  }
}

export const isListed = (plan: Pick<MembershipPlan, 'active' | 'visibility'>) => plan.active && plan.visibility === 'public'

export function priceOf(plan: MembershipPlan, priceId: string | undefined): PlanPrice {
  return plan.prices.find((price) => price.id === priceId) ?? plan.prices[0]
}

/** About how long a plan runs, in months: the course dates, or a year for a one-off price. */
function lengthMonths(plan: MembershipPlan): number {
  if (plan.kind === 'course' && plan.schedule.startsOn && plan.schedule.endsOn) {
    const days = (toDate(plan.schedule.endsOn).getTime() - toDate(plan.schedule.startsOn).getTime()) / 86_400_000 + 1
    return Math.max(1, days / 30.44)
  }
  return 12
}

/** What a price comes to each month, to compare prices and total the recurring income. */
export function monthlyOf(plan: MembershipPlan, amount: number, every: BillingEvery): number {
  if (every === 'week') return Math.round((amount * 52) / 12)
  if (every === 'once') return Math.round(amount / lengthMonths(plan))
  return Math.round(amount / MONTHS[every])
}

/** "Save 17%" against the plan's dearest price per month, or null. */
export function savingOf(plan: MembershipPlan, price: PlanPrice): string | null {
  if (plan.prices.length < 2) return null
  const top = Math.max(...plan.prices.map((entry) => monthlyOf(plan, entry.amount, entry.every)))
  const mine = monthlyOf(plan, price.amount, price.every)
  const off = top > 0 ? Math.round(((top - mine) / top) * 100) : 0
  return off >= 3 ? `Save ${off}%` : null
}

/** The cheapest way in, per month. */
export function fromPrice(plan: MembershipPlan): PlanPrice {
  return plan.prices.reduce((best, price) => (monthlyOf(plan, price.amount, price.every) < monthlyOf(plan, best.amount, best.every) ? price : best), plan.prices[0])
}

/** "Unlimited visits", "8 sessions a month", "24 sessions over the course". */
export function allowanceLabel(plan: MembershipPlan, every: BillingEvery = plan.prices[0]?.every ?? 'month'): string {
  const [one, many] = KIND_META[plan.kind].unit
  if (plan.kind === 'course') return plan.sessions > 0 ? `${plural(plan.sessions, one, many)} over the course` : 'Every session of the course'
  if (plan.sessions <= 0) return `Unlimited ${many}`
  return `${plural(plan.sessions, one, many)} ${every === 'once' ? 'in all' : perPeriod(every)}`
}

/** Short lines about limits and extras. */
export function allowanceLines(plan: MembershipPlan, every: BillingEvery = plan.prices[0]?.every ?? 'month'): string[] {
  const out = [allowanceLabel(plan, every)]
  const [one, many] = KIND_META[plan.kind].unit
  if (plan.perDay > 0) out.push(`Up to ${plural(plan.perDay, one, many)} a day`)
  if (plan.guestPasses > 0) out.push(`${plural(plan.guestPasses, 'guest pass', 'guest passes')} ${every === 'once' ? 'in all' : perPeriod(every)}`)
  return out
}

/* ---------- when ---------- */

/** "Mon–Fri", "Sat, Sun", "Every day". */
function daysWords(days: number[]): string {
  const order = WEEK_ORDER.filter((day) => days.includes(day))
  if (order.length === 7) return 'Every day'
  // Runs of consecutive days in Monday-first order.
  const runs: number[][] = []
  for (const day of order) {
    const last = runs[runs.length - 1]
    if (last && WEEK_ORDER.indexOf(day) === WEEK_ORDER.indexOf(last[last.length - 1]) + 1) last.push(day)
    else runs.push([day])
  }
  return runs.map((run) => (run.length >= 3 ? `${DAY_SHORT[run[0]]}–${DAY_SHORT[run[run.length - 1]]}` : run.map((day) => DAY_SHORT[day]).join(', '))).join(', ')
}

/** Opening hours grouped by days that share them: "Mon–Fri 6:00 AM–10:00 PM". */
export function hoursLines(slots: ScheduleSlot[]): string[] {
  const byTime = new Map<string, number[]>()
  for (const slot of [...slots].sort((a, b) => WEEK_ORDER.indexOf(a.day) - WEEK_ORDER.indexOf(b.day))) {
    const key = `${slot.from}-${slot.to}`
    byTime.set(key, [...(byTime.get(key) ?? []), slot.day])
  }
  return [...byTime.entries()].map(([key, days]) => {
    const [from, to] = key.split('-')
    return `${daysWords(days)} ${clock(from)}–${clock(to)}`
  })
}

/** Timetable slots in week order. */
export function timetable(slots: ScheduleSlot[]): ScheduleSlot[] {
  return [...slots].sort((a, b) => WEEK_ORDER.indexOf(a.day) - WEEK_ORDER.indexOf(b.day) || a.from.localeCompare(b.from))
}

/** One line on when it runs, for cards. */
export function scheduleSummary(plan: MembershipPlan): string {
  const { mode, slots, startsOn, endsOn } = plan.schedule
  const dates = startsOn && endsOn ? `${dateWords(startsOn, false)} – ${dateWords(endsOn)}` : ''
  let when = ''
  if (mode === 'anytime') when = plan.kind === 'access' ? 'Any time' : 'Times to suit you'
  else if (mode === 'hours') when = slots.length > 0 ? hoursLines(slots)[0] + (hoursLines(slots).length > 1 ? ' and more' : '') : 'Opening hours'
  else {
    const days = [...new Set(slots.map((slot) => slot.day))]
    when = slots.length === 0 ? 'Weekly timetable' : `${plural(slots.length, 'session')} a week · ${daysWords(days)}`
  }
  return dates ? `${dates} · ${when}` : when
}

/* ---------- who ---------- */

export function ageLabel(requirements: PlanRequirements): string | null {
  const { minAge, maxAge } = requirements
  if (minAge > 0 && maxAge > 0) return `Ages ${minAge} to ${maxAge}`
  if (minAge > 0) return `${minAge} and over`
  if (maxAge > 0) return `Up to age ${maxAge}`
  return null
}

export function requirementLines(plan: MembershipPlan): string[] {
  const out: string[] = []
  const age = ageLabel(plan.requirements)
  if (age) out.push(age)
  out.push(...plan.requirements.items.map((line) => line.trim()).filter(Boolean))
  if (plan.requirements.waiver) out.push('Sign a waiver when you join')
  return out
}

export const needsBirthDate = (plan: MembershipPlan) => plan.requirements.minAge > 0 || plan.requirements.maxAge > 0

export function ageOn(birthDate: string, todayKey: string): number {
  const [by, bm, bd] = birthDate.split('-').map(Number)
  const [ty, tm, td] = todayKey.split('-').map(Number)
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0)
}

/** Why someone born on this day can't join, or null. */
export function ageProblem(plan: MembershipPlan, birthDate: string | undefined, todayKey: string): string | null {
  if (!needsBirthDate(plan)) return null
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return 'Date of birth'
  const age = ageOn(birthDate, todayKey)
  if (plan.requirements.minAge > 0 && age < plan.requirements.minAge) return `${plan.name} is for ${ageLabel(plan.requirements)?.toLowerCase()}`
  if (plan.requirements.maxAge > 0 && age > plan.requirements.maxAge) return `${plan.name} is for ${ageLabel(plan.requirements)?.toLowerCase()}`
  return null
}

/* ---------- policies ---------- */

/** "3 months", "6 weeks", "1 year". */
function spanOf(n: number, every: BillingEvery): string {
  if (every === 'week') return plural(n, 'week')
  if (every === 'year') return plural(n, 'year')
  if (every === 'once') return 'the course'
  return plural(n * MONTHS[every], 'month')
}

/** "Cancel any time", "Minimum 3 months". */
export function commitmentLabel(plan: MembershipPlan, every: BillingEvery = plan.prices[0]?.every ?? 'month'): string {
  if (every === 'once') return 'Paid in full for the course'
  if (plan.kind === 'course') return 'Instalments run to the end of the course'
  if (plan.policy.minimumPeriods <= 0) return 'Cancel any time'
  return `Minimum ${spanOf(plan.policy.minimumPeriods, every)}`
}

export function refundLine(plan: MembershipPlan): string {
  const { refund, coolingOffDays } = plan.policy
  if (refund === 'cooling_off') return `Full refund if you cancel within ${plural(coolingOffDays, 'day')} of joining`
  if (refund === 'prorated') return 'If you leave early, the unused part is refunded'
  return 'Payments aren’t refundable'
}

/** The policies in plain lines, for the plan's page and the join form. */
export function policyLines(plan: MembershipPlan, currency: CurrencyCode, every: BillingEvery = plan.prices[0]?.every ?? 'month'): { title: string; lines: string[] }[] {
  const { policy } = plan
  const cancelling: string[] = [commitmentLabel(plan, every)]
  if (every !== 'once' && plan.kind !== 'course') {
    if (policy.noticeDays > 0) cancelling.push(`${plural(policy.noticeDays, 'day')}’ notice to cancel. Your plan runs to the end of the period the notice ends in.`)
    else cancelling.push('Your plan runs to the end of the period you’ve paid for.')
  }
  const refunds = [refundLine(plan)]
  const pausing: string[] = []
  if (plan.kind !== 'course' && every !== 'once') {
    if (policy.pause) pausing.push(`Pause for up to ${plural(policy.pauseMaxWeeks, 'week')} at a time${policy.pauseFee > 0 ? `, ${formatCurrency(policy.pauseFee, currency)} each time` : ', free'}. No charges while paused.`)
    else pausing.push('This plan can’t be paused.')
  }
  if (policy.transfer) pausing.push('You can hand the rest of your plan to someone else.')
  const out = [
    { title: 'Cancelling', lines: cancelling },
    { title: 'Refunds', lines: refunds },
  ]
  if (pausing.length > 0) out.push({ title: plan.kind === 'course' || every === 'once' ? 'Transfers' : 'Pausing', lines: pausing })
  if (policy.text.trim()) out.push({ title: 'Also', lines: [policy.text.trim()] })
  return out
}

/* --------------------------------------------------------------------------
   Dates — YYYY-MM-DD strings, worked in UTC so no time zone moves a day
   -------------------------------------------------------------------------- */

const toDate = (key: string) => new Date(`${key}T00:00:00Z`)
const toKey = (date: Date) => date.toISOString().slice(0, 10)

export function addDaysKey(key: string, days: number): string {
  const date = toDate(key)
  date.setUTCDate(date.getUTCDate() + days)
  return toKey(date)
}

export const daysBetween = (from: string, to: string) => Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000)

/** "Mar 4, 2027", or "Mar 4" without the year. */
export function dateWords(key: string, year = true): string {
  if (!key) return ''
  return toDate(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' })
}

/** The start of period n: the same weekday, or the same day of the month (the 31st falls back to the month's last day). */
export function periodStart(startedOn: string, every: BillingEvery, n: number): string {
  if (every === 'once') return n <= 0 ? startedOn : '9999-12-31'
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
  if (every === 'once') return 0
  let n = 0
  while (n < 2000 && periodStart(startedOn, every, n + 1) <= on) n++
  return n
}

/** "the 11th of every month", "every Friday". */
export function renewsOnLabel(startedOn: string, every: BillingEvery): string {
  if (every === 'once') return 'once'
  const date = toDate(startedOn)
  if (every === 'week') return `every ${date.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })}`
  const day = date.getUTCDate()
  const suffix = day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th'
  if (every === 'month') return `the ${day}${suffix} of every month`
  if (every === 'quarter' || every === 'half') return `the ${day}${suffix} every ${PERIOD_WORD[every]}`
  return `${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })} every year`
}

/* --------------------------------------------------------------------------
   A member over time
   -------------------------------------------------------------------------- */

const pausedOn = (member: Member, on: string) => Boolean(member.pausedFrom && member.pausedUntil && on >= member.pausedFrom && on < member.pausedUntil)

/** The last day the plan can run: the course's end, a year for a one-off price, or open. */
export function fixedEndOf(member: Pick<Member, 'every' | 'startedOn'>, plan: MembershipPlan): string | null {
  if (plan.kind === 'course' && plan.schedule.endsOn) return plan.schedule.endsOn
  if (member.every === 'once') return addDaysKey(periodStart(member.startedOn, 'year', 1), -1)
  return null
}

/** The day it ends or ended, if it does. */
export function endOf(member: Member, plan: MembershipPlan): string | null {
  const fixed = fixedEndOf(member, plan)
  if (member.endsOn && (!fixed || member.endsOn < fixed)) return member.endsOn
  return fixed
}

/** What a member is, today: their status, with an ended course or plan counted as ended. */
export function statusOn(member: Member, plan: MembershipPlan | undefined, todayKey: string): MemberStatus {
  if (!plan) return member.status
  const end = endOf(member, plan)
  if (end && end < todayKey && member.status !== 'cancelled') return 'cancelled'
  if (member.status === 'paused' && member.pausedUntil && member.pausedUntil <= todayKey) return 'active'
  return member.status
}

export function onTrial(member: Pick<Member, 'trialFrom' | 'startedOn'>, todayKey: string): boolean {
  return Boolean(member.trialFrom && member.trialFrom <= todayKey && member.startedOn > todayKey)
}

/** Every charge from the first up to today, newest first, with refunds. */
export function chargesOf(member: Member, plan: MembershipPlan, todayKey: string): MemberCharge[] {
  const out: MemberCharge[] = []
  const end = endOf(member, plan)
  const last = end && end < todayKey ? end : todayKey
  for (let n = 0; n < 2000; n++) {
    const on = periodStart(member.startedOn, member.every, n)
    if (on > last) break
    if (pausedOn(member, on)) continue
    const fee = n === 0 ? plan.joinFee : 0
    const failed = member.failedOn === on && member.status === 'past_due'
    const first = member.trialFrom ? 'First charge after the free trial' : member.every === 'once' ? 'Paid in full' : 'Joined'
    out.push({ on, amount: member.price + fee, label: n === 0 ? (fee > 0 ? `${first}, with the joining fee` : first) : 'Renewed', status: failed ? 'failed' : 'paid' })
  }
  for (const refund of member.refunds ?? []) out.push({ on: refund.on, amount: -refund.amount, label: `Refund · ${refund.reason}`, status: 'refund' })
  return out.sort((a, b) => b.on.localeCompare(a.on))
}

export const paidTotal = (member: Member, plan: MembershipPlan, todayKey: string) => chargesOf(member, plan, todayKey).reduce((sum, charge) => sum + (charge.status === 'failed' ? 0 : charge.amount), 0)

/** The next automatic charge, or null when nothing more is charged. */
export function nextChargeOf(member: Member, plan: MembershipPlan, todayKey: string): { on: string; amount: number; retry?: boolean } | null {
  const status = statusOn(member, plan, todayKey)
  if (status === 'cancelled' || status === 'cancelling') return null
  if (status === 'past_due') {
    // Tried again three days after it was refused, then every three days.
    let retry = addDaysKey(member.failedOn ?? todayKey, 3)
    while (retry <= todayKey) retry = addDaysKey(retry, 3)
    return { on: retry, amount: member.price, retry: true }
  }
  let n = member.startedOn > todayKey ? 0 : Math.max(0, periodIndex(member.startedOn, member.every, todayKey) + 1)
  let on = periodStart(member.startedOn, member.every, n)
  while (pausedOn(member, on) && n < 2000) on = periodStart(member.startedOn, member.every, ++n)
  const end = endOf(member, plan)
  if (on === '9999-12-31' || (end && on > end)) return null
  return { on, amount: member.price + (n === 0 ? plan.joinFee : 0) }
}

/** The last day of the period a day falls in (a trial counts as the first). */
export function periodEndOf(member: Member, plan: MembershipPlan, on: string): string {
  const end = fixedEndOf(member, plan)
  if (member.startedOn > on) return addDaysKey(member.startedOn, -1)
  const n = Math.max(0, periodIndex(member.startedOn, member.every, on))
  const next = periodStart(member.startedOn, member.every, n + 1)
  const close = next === '9999-12-31' ? (end ?? '9999-12-30') : addDaysKey(next, -1)
  return end && close > end ? end : close
}

/** The first and last day of the period a day is in, for counting visits. */
function periodRange(member: Member, plan: MembershipPlan, on: string): { from: string; to: string } {
  if (member.startedOn > on) return { from: member.trialFrom ?? member.joinedOn, to: addDaysKey(member.startedOn, -1) }
  const n = Math.max(0, periodIndex(member.startedOn, member.every, on))
  // The first period reaches back to a free trial.
  const from = n === 0 && member.trialFrom ? member.trialFrom : periodStart(member.startedOn, member.every, n)
  return { from, to: periodEndOf(member, plan, on) }
}

/** Sessions or visits this period: allowed (null: unlimited), used and left, plus guest passes. */
export function usageOf(member: Member, plan: MembershipPlan, todayKey: string): { allowed: number | null; used: number; left: number | null; guestsUsed: number; guestsLeft: number; today: number; from: string; to: string } {
  // A course counts everything from its start.
  const range = plan.kind === 'course' ? { from: member.joinedOn, to: endOf(member, plan) ?? todayKey } : periodRange(member, plan, todayKey)
  const inRange = (on: string) => on >= range.from && on <= range.to
  const mine = member.visits.filter((visit) => inRange(visit.on))
  const used = mine.filter((visit) => !visit.guest).length
  const guestsUsed = mine.filter((visit) => visit.guest).length
  const extra = (member.extra ?? []).filter((entry) => inRange(entry.on)).reduce((sum, entry) => sum + entry.sessions, 0)
  const allowed = plan.sessions > 0 ? plan.sessions + extra : null
  return {
    allowed,
    used,
    left: allowed === null ? null : Math.max(0, allowed - used),
    guestsUsed,
    guestsLeft: Math.max(0, plan.guestPasses - guestsUsed),
    today: member.visits.filter((visit) => visit.on === todayKey && !visit.guest).length,
    from: range.from,
    to: range.to,
  }
}

/** Why a member can't come in today, or null when they can. */
export function checkInProblem(member: Member, plan: MembershipPlan | undefined, todayKey: string, guest = false): string | null {
  if (!plan) return 'That plan no longer exists.'
  const status = statusOn(member, plan, todayKey)
  if (status === 'past_due') return 'Their last payment didn’t go through.'
  if (status === 'paused') return `Paused until ${dateWords(member.pausedUntil ?? todayKey)}.`
  if (status === 'cancelled') return 'Their membership has ended.'
  if (member.startedOn > todayKey && !onTrial(member, todayKey)) return `Starts on ${dateWords(member.startedOn)}.`
  if (plan.kind === 'course' && plan.schedule.startsOn && plan.schedule.startsOn > todayKey) return `The course starts on ${dateWords(plan.schedule.startsOn)}.`
  const usage = usageOf(member, plan, todayKey)
  const [one, many] = KIND_META[plan.kind].unit
  if (guest) return usage.guestsLeft > 0 ? null : plan.guestPasses > 0 ? 'No guest passes left this period.' : 'This plan has no guest passes.'
  if (plan.perDay > 0 && usage.today >= plan.perDay) return `Already ${plural(plan.perDay, one, many)} today.`
  if (usage.left !== null && usage.left <= 0) return `No ${many} left this period.`
  return null
}

/* ---------- leaving ---------- */

export interface CancelQuote {
  /** Last day they're a member. */
  endsOn: string
  /** Minor units back to their card. */
  refund: number
  /** Charges still to come before it ends (notice or minimum term). */
  chargesLeft: number
  /** Why, in short lines. */
  reasons: string[]
}

/** What happens if they cancel today, under the plan's policies. */
export function cancelQuote(member: Member, plan: MembershipPlan, todayKey: string): CancelQuote {
  const paid = paidTotal(member, plan, todayKey)
  const { policy } = plan
  const reasons: string[] = []

  // Inside the cooling-off period, or still on a free trial: it ends now, with everything back.
  if (onTrial(member, todayKey)) return { endsOn: todayKey, refund: 0, chargesLeft: 0, reasons: ['Still on the free trial: it ends today and nothing is charged.'] }
  if (policy.refund === 'cooling_off' && daysBetween(member.joinedOn, todayKey) < policy.coolingOffDays) {
    return { endsOn: todayKey, refund: paid, chargesLeft: 0, reasons: [`Within the ${plural(policy.coolingOffDays, 'day')} cooling-off period: it ends today and everything paid is refunded.`] }
  }

  const fixed = fixedEndOf(member, plan)
  // Paid in full, or a course: it runs to its end unless refunded for the unused part.
  if (member.every === 'once' || plan.kind === 'course') {
    const end = fixed ?? todayKey
    if (policy.refund === 'prorated' && end > todayKey) {
      const start = plan.kind === 'course' && plan.schedule.startsOn ? plan.schedule.startsOn : member.startedOn
      const total = Math.max(1, daysBetween(start, end) + 1)
      const left = Math.max(0, daysBetween(todayKey, end))
      const share = member.every === 'once' ? member.price : paid
      reasons.push(`Ends today. ${Math.round((left / total) * 100)}% of the course is left, so that part is refunded.`)
      return { endsOn: todayKey, refund: Math.round((share * left) / total), chargesLeft: 0, reasons }
    }
    if (member.every === 'once') {
      reasons.push('Paid in full and not refundable: it runs to the end of the course.')
      return { endsOn: end, refund: 0, chargesLeft: 0, reasons }
    }
    reasons.push('Instalments stop, and it ends at the end of the period paid for.')
    return { endsOn: periodEndOf(member, plan, todayKey), refund: 0, chargesLeft: 0, reasons }
  }

  // Recurring: notice, then the minimum term, then the end of that period.
  let from = addDaysKey(todayKey, policy.noticeDays)
  if (policy.noticeDays > 0) reasons.push(`${plural(policy.noticeDays, 'day')}’ notice runs to ${dateWords(from)}.`)
  if (policy.minimumPeriods > 0) {
    const minimum = addDaysKey(periodStart(member.startedOn, member.every, policy.minimumPeriods), -1)
    if (minimum > from) {
      from = minimum
      reasons.push(`The minimum term runs to ${dateWords(minimum)}.`)
    }
  }
  const endsOn = periodEndOf(member, plan, from)
  reasons.push(`It ends on ${dateWords(endsOn)}, the last day of the period paid for.`)
  let chargesLeft = 0
  for (let n = 0; n < 200; n++) {
    const on = periodStart(member.startedOn, member.every, n)
    if (on > endsOn) break
    if (on > todayKey && !pausedOn(member, on)) chargesLeft++
  }
  if (chargesLeft > 0) reasons.push(`${plural(chargesLeft, 'more charge')} before then.`)
  return { endsOn, refund: 0, chargesLeft, reasons }
}

/* --------------------------------------------------------------------------
   Lists and ids
   -------------------------------------------------------------------------- */

/** Members on it now: everyone whose plan hasn't ended. */
export function membersOn(plan: MembershipPlan, members: Member[], todayKey: string): Member[] {
  return members.filter((member) => member.planId === plan.id && statusOn(member, plan, todayKey) !== 'cancelled')
}

/** Places left under the limit, or null when there's no limit. */
export function placesLeft(plan: MembershipPlan, members: Member[], todayKey: string): number | null {
  if (plan.memberLimit <= 0) return null
  return Math.max(0, plan.memberLimit - membersOn(plan, members, todayKey).length)
}

/** Memberships for a customer, by their guest record or their email. */
export function membershipsOf(members: Member[], guest: { id?: string; email: string }): Member[] {
  const address = guest.email.trim().toLowerCase()
  return members.filter((member) => (guest.id && member.customerId === guest.id) || (address && member.email.toLowerCase() === address))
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

const shortId = () => Math.random().toString(36).slice(2, 10)
export const newMemberId = () => `mbr_${shortId()}`
export const newPlanId = () => `plan_${shortId()}`
export const newId = (prefix: string) => `${prefix}_${shortId()}`

/** The first charge for someone joining today: after a free trial, at a course's start, or today. */
export function firstChargeDay(plan: MembershipPlan, todayKey: string, withTrial = true): string {
  if (plan.kind === 'course' && plan.schedule.startsOn && plan.schedule.startsOn > todayKey) return todayKey
  return withTrial && plan.trialDays > 0 ? addDaysKey(todayKey, plan.trialDays) : todayKey
}

/** Why the plan can't take someone new today, or null. */
export function joinProblem(plan: MembershipPlan, members: Member[], todayKey: string): string | null {
  if (!plan.active) return `${plan.name} isn’t taking new members.`
  if (placesLeft(plan, members, todayKey) === 0) return `${plan.name} is full.`
  if (plan.kind === 'course' && plan.schedule.endsOn && plan.schedule.endsOn < todayKey) return 'This course has finished.'
  return null
}

/* --------------------------------------------------------------------------
   Starting points, by kind of business
   -------------------------------------------------------------------------- */

export interface PlanTemplate {
  id: string
  title: string
  suits: string
  make: (todayKey: string) => Partial<MembershipPlan>
}

const slot = (day: number, from: string, to: string, label = ''): ScheduleSlot => ({ id: newId('slot'), day, from, to, label })
const weekdays = (from: string, to: string) => [1, 2, 3, 4, 5].map((day) => slot(day, from, to))
const weekend = (from: string, to: string) => [6, 0].map((day) => slot(day, from, to))

export const PLAN_TEMPLATES: PlanTemplate[] = [
  {
    id: 'gym',
    title: 'Gym membership',
    suits: 'Gyms, fitness centres, climbing walls',
    make: () => ({
      name: 'Gym membership',
      kind: 'access',
      tagline: 'Full access to the gym floor, every day we’re open.',
      description: 'Train whenever suits you, with the full gym floor, free weights and changing rooms. Start with an induction and a training plan from our team.',
      highlights: ['Full gym floor and free weights', 'Induction and a training plan', 'Changing rooms and lockers', 'Bring a friend once a month'],
      sessions: 0,
      guestPasses: 1,
      prices: [
        { id: newId('price'), label: 'Monthly', amount: 4900, every: 'month' },
        { id: newId('price'), label: 'Yearly', amount: 49000, every: 'year' },
      ],
      joinFee: 2500,
      schedule: { ...BLANK_SCHEDULE, mode: 'hours', slots: [...weekdays('06:00', '22:00'), ...weekend('08:00', '20:00')], note: 'Reduced hours on public holidays.' },
      requirements: { ...BLANK_REQUIREMENTS, minAge: 16, items: ['An induction before your first visit'], waiver: true, waiverText: 'I am fit to exercise and will follow the gym rules and staff instructions.' },
      policy: { ...BLANK_POLICY, minimumPeriods: 3, noticeDays: 30, refund: 'cooling_off', coolingOffDays: 14, pause: true, pauseMaxWeeks: 8 },
    }),
  },
  {
    id: 'club',
    title: 'Members’ club',
    suits: 'Sports clubs, social clubs, golf, tennis, sailing',
    make: () => ({
      name: 'Club membership',
      kind: 'access',
      tagline: 'A year of club life, the facilities and members’ events.',
      description: 'Use the club’s facilities all year, join members’ events and bring guests along.',
      highlights: ['Use of all club facilities', 'Members’ events and socials', 'Guest passes every year', 'Members’ prices at the bar and shop'],
      sessions: 0,
      guestPasses: 6,
      prices: [
        { id: newId('price'), label: 'Yearly', amount: 60000, every: 'year' },
        { id: newId('price'), label: 'Monthly', amount: 5500, every: 'month' },
      ],
      joinFee: 15000,
      schedule: { ...BLANK_SCHEDULE, mode: 'hours', slots: [...weekdays('08:00', '22:00'), ...weekend('08:00', '23:00')] },
      requirements: { ...BLANK_REQUIREMENTS, minAge: 18, items: ['Proposed by a current member'] },
      policy: { ...BLANK_POLICY, minimumPeriods: 12, noticeDays: 30, refund: 'none', pause: false, transfer: false },
    }),
  },
  {
    id: 'lessons',
    title: 'Weekly lessons',
    suits: 'Music, swimming, language, driving, tutoring',
    make: () => ({
      name: 'Weekly lessons',
      kind: 'classes',
      tagline: 'A lesson a week with the same teacher.',
      description: 'Four lessons a month at a time that suits you, with progress notes after each one.',
      highlights: ['Same teacher every week', 'Progress notes after each lesson', 'Reschedule with 24 hours’ notice'],
      sessions: 4,
      perDay: 1,
      prices: [{ id: newId('price'), label: 'Monthly', amount: 12000, every: 'month' }],
      schedule: { ...BLANK_SCHEDULE, mode: 'anytime', note: 'Lesson times are agreed with your teacher.' },
      policy: { ...BLANK_POLICY, noticeDays: 14, refund: 'prorated', pause: true, pauseMaxWeeks: 4 },
    }),
  },
  {
    id: 'unlimited',
    title: 'Unlimited classes',
    suits: 'Yoga, pilates, martial arts, dance, spin',
    make: () => ({
      name: 'Unlimited classes',
      kind: 'classes',
      tagline: 'Every class on the timetable, as often as you like.',
      description: 'Come to any class on the weekly timetable. Book your spot ahead or just turn up.',
      highlights: ['Every class on the timetable', 'Mats and equipment provided', 'Members-only workshops'],
      sessions: 0,
      perDay: 2,
      prices: [
        { id: newId('price'), label: 'Monthly', amount: 15900, every: 'month' },
        { id: newId('price'), label: 'Every 3 months', amount: 42900, every: 'quarter' },
      ],
      trialDays: 7,
      schedule: {
        ...BLANK_SCHEDULE,
        mode: 'timetable',
        slots: [slot(1, '07:00', '08:00', 'Morning flow'), slot(1, '18:30', '19:30', 'Strength'), slot(3, '18:30', '19:30', 'Beginners'), slot(5, '07:00', '08:00', 'Morning flow'), slot(6, '09:00', '10:30', 'Weekend class')],
      },
      requirements: { ...BLANK_REQUIREMENTS, items: ['Tell us about any injuries before your first class'] },
      policy: { ...BLANK_POLICY, noticeDays: 0, refund: 'none', pause: true, pauseMaxWeeks: 6 },
    }),
  },
  {
    id: 'academy',
    title: 'Academy term',
    suits: 'Academies, schools, kids’ clubs, coaching programmes',
    make: (todayKey) => ({
      name: 'Junior academy',
      kind: 'course',
      tagline: 'A term of coached sessions for young people.',
      description: 'Twelve weeks of coaching in small groups, grouped by age and level, with a progress report at the end of term.',
      highlights: ['Small groups by age and level', 'Qualified, background-checked coaches', 'Progress report at the end of term', 'Kit provided'],
      sessions: 24,
      prices: [
        { id: newId('price'), label: 'Pay for the term', amount: 36000, every: 'once' },
        { id: newId('price'), label: 'Monthly', amount: 13000, every: 'month' },
      ],
      schedule: { ...BLANK_SCHEDULE, mode: 'timetable', slots: [slot(3, '16:00', '17:30', 'After-school session'), slot(6, '09:00', '11:00', 'Saturday session')], startsOn: addDaysKey(todayKey, 14), endsOn: addDaysKey(todayKey, 14 + 83) },
      requirements: { ...BLANK_REQUIREMENTS, minAge: 6, maxAge: 16, items: ['A parent or guardian signs up', 'Medical details given before the first session'], waiver: true, waiverText: 'As parent or guardian I agree to my child taking part and to the academy’s safeguarding policy.' },
      policy: { ...BLANK_POLICY, refund: 'cooling_off', coolingOffDays: 7, pause: false, transfer: true },
    }),
  },
]

/* --------------------------------------------------------------------------
   Demo — Blue Horizon sells three plans, with members in every state
   -------------------------------------------------------------------------- */

function demoPlans(todayKey: string): MembershipPlan[] {
  const today = todayKey || '2026-01-01'
  return [
    normalizePlan({
      id: 'plan_surf',
      name: 'Surf club',
      kind: 'classes',
      tagline: 'Eight coached surf sessions a month, all year round.',
      description: 'Join our coaches three times a week for small-group sessions on the right break for the day. Boards and wetsuits are included, and you’ll get video feedback every month.',
      image: '/photos/sol-floaters.jpg',
      badge: 'Most popular',
      color: 'lagoon',
      highlights: ['8 coached sessions a month', 'Board and wetsuit included', 'Monthly video feedback', 'Bring a friend once a month'],
      sessions: 8,
      perDay: 1,
      guestPasses: 1,
      prices: [
        { id: 'price_surf_m', label: 'Monthly', amount: 14900, every: 'month' },
        { id: 'price_surf_q', label: 'Every 3 months', amount: 39900, every: 'quarter' },
      ],
      joinFee: 2500,
      schedule: {
        mode: 'timetable',
        slots: [
          { id: 'slot_s1', day: 2, from: '17:30', to: '19:00', label: 'After-work session' },
          { id: 'slot_s2', day: 4, from: '17:30', to: '19:00', label: 'After-work session' },
          { id: 'slot_s3', day: 6, from: '07:00', to: '09:00', label: 'Saturday dawn patrol' },
        ],
        startsOn: '',
        endsOn: '',
        note: 'If the sea is too rough, we move the session to the next calm day.',
      },
      requirements: { minAge: 16, maxAge: 0, items: ['Able to swim 50 m in the sea', 'Some surfing before, or our beginner lesson'], waiver: true, waiverText: 'I can swim, I am fit to surf, and I will follow the coaches’ safety instructions.' },
      policy: { minimumPeriods: 3, noticeDays: 14, refund: 'cooling_off', coolingOffDays: 14, pause: true, pauseMaxWeeks: 8, pauseFee: 0, transfer: false, text: '' },
      reminderDays: 3,
    }),
    normalizePlan({
      id: 'plan_paddle',
      name: 'Paddle unlimited',
      kind: 'access',
      tagline: 'Take a kayak or paddleboard out whenever we’re open.',
      description: 'Walk up to the rental desk, show your name and head out. Any kayak or paddleboard, every day, with a guest pass to share.',
      image: '/photos/hero-kayak-bay.jpg',
      color: 'reef',
      highlights: ['Any kayak or paddleboard', 'Skip the queue at the desk', 'Free dry bag', '2 guest passes a month'],
      sessions: 0,
      perDay: 1,
      guestPasses: 2,
      prices: [
        { id: 'price_paddle_m', label: 'Monthly', amount: 7900, every: 'month' },
        { id: 'price_paddle_y', label: 'Yearly', amount: 79000, every: 'year' },
      ],
      trialDays: 7,
      schedule: { mode: 'hours', slots: [1, 2, 3, 4, 5, 6, 0].map((day) => ({ id: `slot_p${day}`, day, from: '07:00', to: '18:00', label: '' })), startsOn: '', endsOn: '', note: 'Boards go out until an hour before closing.' },
      requirements: { minAge: 12, maxAge: 0, items: ['Under 16s paddle with an adult'], waiver: true, waiverText: 'I will wear a buoyancy aid and stay inside the marked area.' },
      policy: { minimumPeriods: 0, noticeDays: 0, refund: 'none', coolingOffDays: 14, pause: true, pauseMaxWeeks: 12, pauseFee: 0, transfer: false, text: '' },
      reminderDays: 3,
    }),
    normalizePlan({
      id: 'plan_academy',
      name: 'Junior surf academy',
      kind: 'course',
      tagline: 'A 12-week term of coaching for young surfers.',
      description: 'Two sessions a week in small groups by age and ability, from first waves to confident surfing. Ends with a family session and a progress report.',
      image: '/photos/sol-sailing-bay.jpg',
      badge: 'Term starts soon',
      color: 'sunset',
      highlights: ['24 coached sessions', 'Groups of 6 at most', 'Wetsuit and board included', 'Progress report and family session'],
      sessions: 24,
      prices: [
        { id: 'price_academy_once', label: 'Pay for the term', amount: 42000, every: 'once' },
        { id: 'price_academy_m', label: 'Monthly', amount: 15000, every: 'month' },
      ],
      schedule: {
        mode: 'timetable',
        slots: [
          { id: 'slot_a1', day: 3, from: '16:00', to: '17:30', label: 'After-school session' },
          { id: 'slot_a2', day: 6, from: '09:00', to: '11:00', label: 'Saturday session' },
        ],
        startsOn: addDaysKey(today, -21),
        endsOn: addDaysKey(today, 62),
        note: 'No sessions on public holidays; they’re made up at the end of term.',
      },
      requirements: { minAge: 8, maxAge: 14, items: ['A parent or guardian signs up', 'Able to swim 25 m'], waiver: true, waiverText: 'As parent or guardian I agree to my child taking part and confirm they can swim 25 m.' },
      policy: { minimumPeriods: 0, noticeDays: 0, refund: 'cooling_off', coolingOffDays: 7, pause: false, pauseMaxWeeks: 8, pauseFee: 0, transfer: true, text: 'Missed sessions can be made up in another group the same week.' },
      memberLimit: 18,
      reminderDays: 5,
    }),
  ]
}

export function defaultPlans(slug: string, todayKey: string): MembershipPlan[] {
  return slug === 'blue-horizon' ? demoPlans(todayKey) : []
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
  ['Mia Hoffmann', 'mia.hoffmann@gmail.com', 'Visa'],
  ['Isla Kapule', 'isla.kapule@gmail.com', 'Visa'],
]

/** [person, plan, price, months ago they joined, day offset, status, visits this period, birth year]. */
const DEMO_MEMBERS: [number, string, string, number, number, MemberStatus, number, number][] = [
  [0, 'plan_surf', 'price_surf_m', 7, 4, 'active', 6, 1991],
  [1, 'plan_surf', 'price_surf_q', 4, -2, 'active', 3, 1988],
  [2, 'plan_surf', 'price_surf_m', 2, 6, 'active', 8, 1996],
  [3, 'plan_surf', 'price_surf_m', 1, -9, 'past_due', 2, 1993],
  [4, 'plan_surf', 'price_surf_m', 5, 10, 'paused', 0, 1985],
  [5, 'plan_surf', 'price_surf_m', 9, -3, 'cancelling', 4, 1990],
  [6, 'plan_paddle', 'price_paddle_m', 3, 1, 'active', 9, 1979],
  [7, 'plan_paddle', 'price_paddle_y', 6, -6, 'active', 4, 1999],
  [8, 'plan_paddle', 'price_paddle_m', 2, 12, 'active', 12, 2001],
  [9, 'plan_paddle', 'price_paddle_m', 8, 3, 'cancelled', 0, 1987],
  [10, 'plan_academy', 'price_academy_once', 0, -22, 'active', 6, 2014],
  [11, 'plan_academy', 'price_academy_m', 0, -21, 'active', 5, 2016],
  [12, 'plan_academy', 'price_academy_once', 0, -24, 'active', 6, 2013],
  [13, 'plan_academy', 'price_academy_m', 0, -20, 'active', 4, 2015],
]

const SURF_SLOTS = ['After-work session', 'Saturday dawn patrol']
const ACADEMY_SLOTS = ['After-school session', 'Saturday session']

export function defaultMembers(slug: string, todayKey: string): Member[] {
  const plans = defaultPlans(slug, todayKey)
  if (plans.length === 0 || !todayKey) return []
  const members = DEMO_MEMBERS.map(([person, planId, priceId, ago, offset, status, visits, born], index) => {
    const plan = plans.find((entry) => entry.id === planId)!
    const price = priceOf(plan, priceId)
    const [name, email, brand] = PEOPLE[person]
    let startedOn = addDaysKey(periodStart(todayKey, 'month', -ago), offset)
    if (startedOn > todayKey) startedOn = addDaysKey(startedOn, -28)
    const member: Member = {
      id: `mbr_demo_${index + 1}`,
      planId,
      priceId: price.id,
      name,
      email,
      birthDate: `${born}-${String((index % 12) + 1).padStart(2, '0')}-${String((index % 27) + 1).padStart(2, '0')}`,
      joinedOn: startedOn,
      startedOn,
      price: price.amount,
      every: price.every,
      card: { brand, last4: String(4242 + index * 137).slice(-4) },
      status,
      visits: [],
      waiverSignedOn: plan.requirements.waiver ? startedOn : undefined,
      source: index % 3 === 0 ? 'desk' : 'storefront',
    }
    if (status === 'past_due') member.failedOn = periodStart(startedOn, member.every, Math.max(0, periodIndex(startedOn, member.every, todayKey)))
    if (status === 'paused') {
      member.pausedFrom = addDaysKey(todayKey, -12)
      member.pausedUntil = addDaysKey(todayKey, 24)
    }
    if (status === 'cancelling') {
      member.cancelledOn = addDaysKey(todayKey, -6)
      member.endsOn = periodEndOf(member, plan, addDaysKey(todayKey, 8))
    }
    if (status === 'cancelled') {
      member.cancelledOn = addDaysKey(todayKey, -50)
      member.endsOn = addDaysKey(todayKey, -35)
    }
    // Visits this period, spread over the days since it began, on the plan's own days.
    const from = plan.kind === 'course' ? member.joinedOn : periodStart(startedOn, member.every, Math.max(0, periodIndex(startedOn, member.every, todayKey)))
    const span = Math.max(1, daysBetween(from, todayKey))
    for (let v = 0; v < visits; v++) {
      const on = addDaysKey(from, Math.min(span, Math.floor(((v + 1) * span) / (visits + 1))))
      const what = planId === 'plan_surf' ? SURF_SLOTS[(index + v) % 2] : planId === 'plan_academy' ? ACADEMY_SLOTS[(index + v) % 2] : 'Board out'
      const at = planId === 'plan_paddle' ? `${String(8 + ((index + v) % 8)).padStart(2, '0')}:${v % 2 ? '30' : '00'}` : what.startsWith('Saturday') ? '07:00' : '17:30'
      member.visits.push({ id: `visit_${index}_${v}`, on, at, what })
    }
    if (planId === 'plan_paddle' && index % 2 === 0) member.visits.push({ id: `visit_${index}_g`, on: addDaysKey(todayKey, -3), at: '10:00', what: 'Board out', guest: 'Guest of ' + name.split(' ')[0] })
    return member
  })
  // A newcomer on the paddle plan's free trial.
  members.push({
    id: 'mbr_demo_trial',
    planId: 'plan_paddle',
    priceId: 'price_paddle_m',
    name: PEOPLE[14][0],
    email: PEOPLE[14][1],
    birthDate: '1994-06-02',
    joinedOn: addDaysKey(todayKey, -2),
    trialFrom: addDaysKey(todayKey, -2),
    startedOn: addDaysKey(todayKey, 5),
    price: 7900,
    every: 'month',
    card: { brand: 'Visa', last4: '1881' },
    status: 'active',
    visits: [{ id: 'visit_trial_1', on: addDaysKey(todayKey, -1), at: '09:30', what: 'Board out' }],
    waiverSignedOn: addDaysKey(todayKey, -2),
    source: 'storefront',
  })
  return members
}

/** A saved member with every field filled. */
export function normalizeMember(input: Record<string, unknown>, plans: MembershipPlan[]): Member | null {
  const raw = input as Partial<Member> & Record<string, unknown>
  if (typeof raw.id !== 'string' || typeof raw.planId !== 'string' || typeof raw.email !== 'string') return null
  const plan = plans.find((entry) => entry.id === raw.planId)
  const price = plan ? priceOf(plan, typeof raw.priceId === 'string' ? raw.priceId : undefined) : null
  const startedOn = text(raw.startedOn)
  if (!startedOn) return null
  return {
    ...(raw as Member),
    priceId: text(raw.priceId, price?.id ?? ''),
    name: text(raw.name, raw.email),
    joinedOn: text(raw.joinedOn, text(raw.trialFrom, startedOn)),
    startedOn,
    price: num(raw.price, price?.amount ?? 0),
    every: raw.every && raw.every in EVERY_LABEL ? raw.every : (price?.every ?? 'month'),
    card: raw.card ?? { brand: 'Card', last4: '0000' },
    status: raw.status ?? 'active',
    visits: Array.isArray(raw.visits) ? raw.visits : [],
    source: raw.source === 'desk' ? 'desk' : 'storefront',
  }
}
