import { NOW_ISO } from '@/lib/data/constants'
import { cleanCode, type Audience } from '@/lib/marketing'
import { DEFAULT_TEMPLATES, rulesOf, type AutomationStep, type MessageTemplate, type TriggerWhen } from '@/lib/messaging'

import { blankFlow } from './catalog'
import type { Condition, ConditionField, ConditionGroup, ConditionOp, Duration, Flow, FlowGoal, FlowStep, FlowTrigger, WaitStep } from './types'

/* ==========================================================================
   Built-in flows — the automations every business starts with, carried over
   from the growth messages (same names, wording and codes), and the bridge
   that turns a business's own older automations into flows.

   Everything here is deterministic: ids come from the template key, so the
   server render, the browser and the simulator all agree on step ids before
   anything is saved.
   ========================================================================== */

/** The growth messages that become built-in flows, in list order. */
const BUILT_IN_KEYS = ['welcome', 'next_trip', 'win_back', 'review_thanks', 'gift_expiry', 'anniversary'] as const

const BUILT_IN_GOAL: Record<(typeof BUILT_IN_KEYS)[number], FlowGoal> = {
  welcome: 'welcome',
  next_trip: 'come_back',
  win_back: 'come_back',
  review_thanks: 'reviews',
  gift_expiry: 'gift_cards',
  anniversary: 'come_back',
}

type FlowActivity = { slug: string; name: string }

export interface FlowFromTemplateOptions {
  nowIso?: string
  /** The business's audiences, so an own audience can become plain conditions. */
  audiences?: Audience[]
  /** Known activities: slugs that no longer exist are dropped. */
  activities?: FlowActivity[]
}

/**
 * The built-in flows, from the growth messages as they stand (pass the edited templates to keep the
 * owner's changes, and their audiences so a message aimed at one of them keeps it).
 */
export function defaultFlows(nowIso: string, activities: FlowActivity[], templates: MessageTemplate[] = DEFAULT_TEMPLATES, audiences: Audience[] = []): Flow[] {
  return BUILT_IN_KEYS.map((key): Flow => {
    const template = templates.find((entry) => entry.key === key) ?? DEFAULT_TEMPLATES.find((entry) => entry.key === key)!
    const flow = flowFromTemplate(template, { nowIso, activities, audiences })
    // Only a "Paused: …" note is worth keeping on a built-in: it says why it isn't live.
    return { ...flow, goal: BUILT_IN_GOAL[key], builtIn: true, history: flow.history.filter((entry) => entry.what.startsWith('Paused:')) }
  }).concat(abandonedCheckoutFlow(nowIso))
}

/* --------------------------------------------------------------------------
   Abandoned checkout — three emails, each only while they still haven't booked
   -------------------------------------------------------------------------- */

export const ABANDONED_CHECKOUT_FLOW_ID = 'flow_cart_recovery'

/**
 * Someone typed their email at checkout and left. An hour later: a reminder with a link back to the
 * same checkout. A day on, if they still haven't booked: a code just for them. Two days after that,
 * a last note. Booking at any point ends it (so no later email goes), and so does the time they
 * picked starting.
 */
export function abandonedCheckoutFlow(nowIso: string): Flow {
  const id = ABANDONED_CHECKOUT_FLOW_ID
  const ids = idsFor(id)
  const stillNotBooked = (yes: FlowStep[]): FlowStep => ({
    id: ids.step(),
    type: 'branch',
    label: 'Still not booked?',
    when: { match: 'all', conditions: [{ id: ids.condition(), field: 'flow.booked', op: 'no' }] },
    yes,
    no: [],
  })
  const trigger: FlowTrigger = { type: 'checkout_abandoned', offset: { amount: 1, unit: 'hours' }, stages: [] }
  const base = blankFlow({ trigger, purpose: 'booking', name: 'Abandoned checkout', nowIso, goal: 'recover' })

  const steps: FlowStep[] = [
    {
      id: ids.step(),
      type: 'email',
      subject: 'Your spots on {activity} are still open',
      preheader: 'Pick up right where you left off.',
      body: 'Hi {first_name},\n\nYou were nearly done booking {activity} for {party} on {date} at {time}. We have kept your details, so it only takes a minute to finish.\n\nFinish your booking: {checkout_link}\n\nIf something got in the way, just reply to this email and we will help.\n\nSee you soon,\n{business}',
    },
    { id: ids.step(), type: 'wait', mode: 'for', duration: { amount: 1, unit: 'days' } },
    stillNotBooked([
      { id: ids.step(), type: 'action', action: 'give_code', code: { percent: 10, validDays: 3, prefix: 'COMEBACK' } },
      {
        id: ids.step(),
        type: 'email',
        subject: '{offer_percent} off to finish your booking',
        preheader: 'Your code is good for 3 days.',
        body: 'Hi {first_name},\n\nStill thinking about {activity} on {date}? Here is {offer_percent} off to help you decide. Use code {offer_code} at checkout in the next 3 days.\n\nFinish your booking: {checkout_link}\n\nSee you soon,\n{business}',
      },
    ]),
    { id: ids.step(), type: 'wait', mode: 'for', duration: { amount: 2, unit: 'days' } },
    stillNotBooked([
      {
        id: ids.step(),
        type: 'email',
        subject: 'Last reminder: {activity} on {date}',
        preheader: 'Your code ends soon.',
        body: 'Hi {first_name},\n\nThis is our last note about your booking for {activity} on {date} at {time}. Spots are limited, and your code {offer_code} ends soon.\n\nFinish your booking: {checkout_link}\n\nNot the right date? Pick another one here: {book_link}\n\nSee you soon,\n{business}',
      },
    ]),
  ]

  return {
    ...base,
    id,
    description: 'Three emails to people who left checkout. Each one only goes if they still haven’t booked.',
    status: 'live',
    steps,
    // Booking ends it straight away; leaving checkout again within a week doesn't start it over.
    exit: { ...base.exit, onBooked: true, onCancelled: false },
    settings: { ...base.settings, reentry: 'every', reentryDays: 7 },
    builtIn: true,
    history: [],
  }
}

/* --------------------------------------------------------------------------
   One older automation → one flow
   -------------------------------------------------------------------------- */

/** Ids made from the flow id and a counter, so the same template always gives the same flow. */
function idsFor(flowId: string) {
  let step = 0
  let condition = 0
  return { step: () => `${flowId}_s${++step}`, condition: () => `${flowId}_c${++condition}` }
}

function hoursAsDuration(hours: number): Duration {
  return hours >= 24 && hours % 24 === 0 ? { amount: hours / 24, unit: 'days' } : { amount: hours, unit: 'hours' }
}

/** For triggers that only count in days (time since the last trip, gift card expiry): whole days, at least one. */
function hoursAsDays(hours: number): Duration {
  return { amount: Math.max(1, Math.round(hours / 24)), unit: 'days' }
}

/** Moments that are about a booking: booking conditions apply there. */
const BOOKING_MOMENTS: TriggerWhen[] = ['on_booking', 'before', 'after', 'review']

/** The old moment as a trigger, plus a wait before the first message where the trigger itself has no offset. */
function triggerFor(timing: MessageTemplate['timing']): { trigger: FlowTrigger; leadWait?: Duration } {
  const offset = hoursAsDuration(Math.max(0, timing.hours))
  const lead = timing.hours > 0 ? offset : undefined
  switch (timing.when) {
    case 'on_booking':
      return { trigger: { type: 'booking_made' }, leadWait: lead }
    case 'before':
      return { trigger: { type: 'before_start', offset } }
    case 'after':
      return { trigger: { type: 'after_end', offset } }
    case 'signup':
      return { trigger: { type: 'joined_list' }, leadWait: lead }
    // Viewing without booking is closest to leaving checkout.
    case 'browse':
      return { trigger: { type: 'checkout_abandoned', offset } }
    case 'since_last':
      return { trigger: { type: 'lapsed', offset: hoursAsDays(timing.hours) } }
    case 'anniversary':
      return { trigger: { type: 'trip_anniversary', offset: { amount: 0, unit: 'days' } } }
    case 'review':
      return { trigger: { type: 'review_left', ratings: [4, 5] }, leadWait: lead }
    case 'gift_expiry':
      return { trigger: { type: 'gift_card_expiring', offset: hoursAsDays(timing.hours) } }
    // No matching moment (birthdays, waitlists): started by your team.
    case 'birthday':
    case 'waitlist':
    case 'manual':
      return { trigger: { type: 'manual' } }
  }
}

function goalFor(template: MessageTemplate): FlowGoal {
  const growth = (template.group ?? 'booking') === 'growth'
  switch (template.timing.when) {
    case 'signup':
      return 'welcome'
    case 'review':
      return 'reviews'
    case 'gift_expiry':
      return 'gift_cards'
    case 'browse':
      return 'recover'
    case 'waitlist':
      return 'fill_seats'
    case 'before':
      return growth ? 'sell_more' : 'prepare_guests'
    case 'on_booking':
      return growth ? 'sell_more' : 'prepare_guests'
    // A booking message after the trip is the review ask.
    case 'after':
      return growth ? 'come_back' : 'reviews'
    default:
      return 'come_back'
  }
}

/** The built-in audiences, as plain conditions. */
function builtInAudience(id: string, make: (field: ConditionField, op: ConditionOp, value?: Condition['value']) => Condition): Condition[] | null {
  switch (id) {
    case 'aud_all':
      return []
    case 'aud_new':
      return [make('guest.segment', 'any_of', ['new'])]
    case 'aud_repeat':
      return [make('guest.bookings', 'at_least', 2)]
    case 'aud_vip':
      return [make('guest.segment', 'any_of', ['vip'])]
    case 'aud_lapsed':
      return [make('guest.daysSinceLastTrip', 'at_least', 120)]
    case 'aud_local':
      return [make('guest.local', 'yes')]
    default:
      return null
  }
}

/**
 * An own audience's filter (or its rules), as plain conditions. Null when its rules only need one of
 * them to hold ("any"): "who can enter" here is a list where every condition must hold, so they
 * can't be carried over as they are.
 */
function audienceConditions(audience: Audience, make: (field: ConditionField, op: ConditionOp, value?: Condition['value']) => Condition): Condition[] | null {
  const rules: ConditionGroup | undefined = audience.rules ?? audience.filter.rules
  if (rules) {
    if (rules.match === 'all' || rules.conditions.length <= 1) return rules.conditions.map((entry) => make(entry.field, entry.op, entry.value))
    return null
  }
  const { filter } = audience
  const out: Condition[] = []
  if (filter.segments.length > 0) out.push(make('guest.segment', 'any_of', [...filter.segments]))
  if (filter.activitySlugs.length > 0) out.push(make('guest.bookedActivity', 'any_of', [...filter.activitySlugs]))
  if (filter.lastTrip) out.push(make('guest.daysSinceLastTrip', filter.lastTrip.op === 'over' ? 'at_least' : 'at_most', filter.lastTrip.days))
  if (filter.minBookings) out.push(make('guest.bookings', 'at_least', filter.minBookings))
  // Audiences keep spend in major units; flows use minor units.
  if (filter.minSpend) out.push(make('guest.spend', 'at_least', Math.round(filter.minSpend * 100)))
  if (filter.countries.length > 0) out.push(make('guest.country', 'any_of', [...filter.countries]))
  if (filter.tags.length > 0) out.push(make('guest.tags', 'any_of', [...filter.tags]))
  const subscription = filter.subscription ?? 'subscribed'
  if (subscription === 'subscribed') {
    if (filter.consent === 'email') out.push(make('guest.emailOptIn', 'yes'))
    if (filter.consent === 'sms') out.push(make('guest.smsOptIn', 'yes'))
  } else if (subscription === 'not_subscribed') {
    // They said yes to neither.
    out.push(make('guest.emailOptIn', 'no'))
    out.push(make('guest.smsOptIn', 'no'))
  }
  return out
}

/**
 * Turns a stored message automation (a growth message, or one of the
 * business's own custom_… automations with follow-ups and rules) into a flow:
 * the moment becomes the trigger, follow-ups become waits and "only if"
 * questions, the offer becomes a code, and the rules become who can enter
 * and the settings.
 */
export function flowFromTemplate(template: MessageTemplate, options: FlowFromTemplateOptions = {}): Flow {
  const nowIso = options.nowIso ?? NOW_ISO
  const flowId = `flow_${template.key}`
  const ids = idsFor(flowId)
  const make = (field: ConditionField, op: ConditionOp, value?: Condition['value']): Condition => ({ id: ids.condition(), field, op, value })

  const growth = (template.group ?? 'booking') === 'growth'
  const purpose = growth ? 'marketing' : 'booking'
  const rules = rulesOf(template)
  const { trigger, leadWait } = triggerFor(template.timing)
  const aboutBooking = BOOKING_MOMENTS.includes(template.timing.when)
  const known = options.activities && options.activities.length > 0 ? new Set(options.activities.map((activity) => activity.slug)) : null
  const keep = (slugs: string[] | undefined) => (slugs ?? []).filter((slug) => !known || known.has(slug))

  /* ---- who can enter ---- */
  const who: Condition[] = []
  let lostAudience: string | null = null
  if (template.audienceId) {
    const own = options.audiences?.find((audience) => audience.id === template.audienceId)
    const builtIn = builtInAudience(template.audienceId, make)
    const ownConditions = !builtIn && own ? audienceConditions(own, make) : null
    // "Not back in 4 months" says the same as a lapsed trigger; do not say it twice.
    if (builtIn && !(template.audienceId === 'aud_lapsed' && trigger.type === 'lapsed')) who.push(...builtIn)
    else if (ownConditions) who.push(...ownConditions)
    else if (!builtIn) {
      // An audience we cannot read (or carry over) here stays on the trigger, and the flow waits to be checked: without it, it would reach everyone.
      trigger.audienceId = template.audienceId
      lostAudience = own
        ? `Paused: the “${own.name}” audience matches guests on any one of its rules, which can’t be carried over. Set who can enter.`
        : 'Paused: the audience it was for could not be found'
    }
  }
  // Activities that no longer exist are dropped, but never so far that "only these" turns into "all of them".
  const wanted = keep(template.activitySlugs)
  const only = wanted.length > 0 ? wanted : [...(template.activitySlugs ?? [])]
  const skip = keep(template.excludeSlugs)
  const activityField: ConditionField = aboutBooking ? 'booking.activity' : 'guest.bookedActivity'
  if (only.length > 0) who.push(make(activityField, 'any_of', only))
  if (skip.length > 0) who.push(make(activityField, 'none_of', skip))
  if (rules.excludeTags.length > 0) who.push(make('guest.tags', 'none_of', [...rules.excludeTags]))
  // "Skip guests who booked recently" is closest to "already has a trip coming up".
  if (rules.skipBookedWithinDays > 0) who.push(make('guest.hasUpcomingTrip', 'no'))
  if (rules.minPartySize > 0 && aboutBooking) who.push(make('booking.partySize', 'at_least', rules.minPartySize))
  if (rules.countries.length > 0) who.push(make('guest.country', 'any_of', [...rules.countries]))

  /* ---- steps ---- */
  const holdUntil = (): WaitStep[] => (rules.sendAt ? [{ id: ids.step(), type: 'wait', mode: 'until_time', time: rules.sendAt, days: [...rules.days] }] : [])
  const message = (channel: MessageTemplate['channel'], subject: string, body: string, extra: { design?: MessageTemplate['design']; subjectB?: string } = {}): FlowStep[] => {
    const out: FlowStep[] = []
    if (channel !== 'sms') out.push({ id: ids.step(), type: 'email', subject, body, ...(extra.design ? { design: extra.design } : {}), ...(extra.subjectB ? { subjectB: extra.subjectB } : {}) })
    if (channel !== 'email') out.push({ id: ids.step(), type: 'sms', body })
    return out
  }

  const steps: FlowStep[] = []
  if (leadWait) steps.push({ id: ids.step(), type: 'wait', mode: 'for', duration: leadWait })
  const offer = template.offer
  if (offer?.enabled && cleanCode(offer.code)) {
    // Stored offers can carry odd numbers from older versions: keep them to a usable code.
    const percent = Number.isFinite(offer.percent) ? Math.min(100, Math.max(1, Math.round(offer.percent))) : 10
    const validDays = Number.isFinite(offer.validDays) && offer.validDays > 0 ? Math.round(offer.validDays) : 14
    steps.push({ id: ids.step(), type: 'action', action: 'give_code', code: { percent, validDays, prefix: cleanCode(offer.code) } })
  }
  steps.push(
    ...holdUntil(),
    ...message(template.channel, template.subject, template.body, {
      design: template.design,
      subjectB: template.abTest?.enabled && template.abTest.subjectB.trim() ? template.abTest.subjectB : undefined,
    }),
  )

  const ONLY_IF: Record<Exclude<AutomationStep['onlyIf'], 'always'>, { field: ConditionField; label: string }> = {
    not_opened: { field: 'flow.opened', label: 'Still not opened?' },
    not_clicked: { field: 'flow.clicked', label: 'Still not clicked?' },
    not_booked: { field: 'flow.booked', label: 'Still not booked?' },
  }
  for (const follow of template.steps ?? []) {
    if (follow.waitDays > 0) steps.push({ id: ids.step(), type: 'wait', mode: 'for', duration: { amount: follow.waitDays, unit: 'days' } })
    const send = [...holdUntil(), ...message(follow.channel, follow.subject, follow.body, { design: follow.design })]
    const checks: Condition[] = []
    let label = ''
    if (follow.onlyIf !== 'always') {
      checks.push(make(ONLY_IF[follow.onlyIf].field, 'no'))
      label = ONLY_IF[follow.onlyIf].label
    }
    // "Ends when they click" used to stop the whole sequence: every later message now asks first.
    if (rules.exitOn === 'clicked' && follow.onlyIf !== 'not_clicked') {
      checks.push(make('flow.clicked', 'no'))
      label ||= 'Still not clicked?'
    }
    if (checks.length > 0) steps.push({ id: ids.step(), type: 'branch', label, when: { match: 'all', conditions: checks }, yes: send, no: [] })
    else steps.push(...send)
  }

  /* ---- exit and settings ---- */
  const base = blankFlow({ trigger, purpose, name: template.name, nowIso })
  const reentry: Flow['settings']['reentry'] = rules.repeat === 'once' ? 'once' : rules.repeat === 'every' && aboutBooking ? 'per_booking' : 'every'
  const cooldown = Number.isFinite(rules.cooldownDays) ? Math.round(rules.cooldownDays) : base.settings.reentryDays
  const reentryDays = rules.repeat === 'cooldown' ? Math.max(1, cooldown) : rules.repeat === 'every' ? 1 : base.settings.reentryDays
  const history: Flow['history'] = [{ at: nowIso, what: 'Moved over from your earlier automations' }]
  if (lostAudience && template.enabled) history.unshift({ at: nowIso, what: lostAudience })

  return {
    ...base,
    id: flowId,
    name: template.name,
    description: template.purpose,
    goal: goalFor(template),
    purpose,
    status: template.enabled && !lostAudience ? 'live' : 'paused',
    trigger,
    who: { match: 'all', conditions: who },
    steps,
    exit: { ...base.exit, onBooked: rules.exitOn === 'booked' },
    settings: { ...base.settings, reentry, reentryDays, sendDays: [...rules.days], channelFallback: rules.fallback },
    builtIn: false,
    createdAt: nowIso,
    updatedAt: nowIso,
    history,
  }
}

/** The business's own growth automations (custom_…), ready to move over. */
export function customGrowthTemplates(templates: MessageTemplate[]): MessageTemplate[] {
  return templates.filter((template) => template.key.startsWith('custom_') && (template.group ?? 'booking') === 'growth' && Boolean(template.name))
}
