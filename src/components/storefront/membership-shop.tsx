'use client'

import * as React from 'react'
import Link from 'next/link'
import { ArrowLeft, CalendarDays, Check, CheckCircle2, ClipboardCheck, Clock, CreditCard, FileSignature, Lock, ShieldCheck, Sparkles, StickyNote, Users } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { KIND_ICON, MembershipPlanCard, PLAN_ACCENT } from '@/components/storefront/membership-plan-card'
import { AnswerField } from '@/components/storefront/checkout-guest-details'
import { useMemberships } from '@/hooks/use-memberships'
import {
  DAY_LONG,
  KIND_META,
  WEEK_ORDER,
  addDaysKey,
  ageLabel,
  ageProblem,
  allowanceLines,
  cardBrand,
  clock,
  dateWords,
  firstChargeDay,
  hoursLines,
  isListed,
  joinProblem,
  needsBirthDate,
  newMemberId,
  periodStart,
  perPeriod,
  placesLeft,
  policyLines,
  priceLabel,
  priceOf,
  renewsOnLabel,
  requirementLines,
  savingOf,
  timetable,
  type Member,
  type MembershipPlan,
  type PlanKind,
  type PlanPrice,
} from '@/lib/memberships'
import { answerProblem } from '@/lib/guest-requirements'
import { cn, formatCurrency } from '@/lib/utils'
import type { CurrencyCode } from '@/types'

/* ==========================================================================
   Memberships on the storefront. The list shows every plan on sale; a plan
   opens its own page with what's included, when it runs, who it's for and
   its policies, then the join form: a price, the member's details (a parent
   signs up a young member), the requirements, the waiver, the card and the
   policies agreed to. A link-only plan shows to whoever opens its link
   (?plan=…). New members land in the store the dashboard reads.
   ========================================================================== */

export function MembershipShop({
  tenantSlug,
  tenantName,
  currency,
  todayKey,
  initialPlan,
}: {
  tenantSlug: string
  tenantName: string
  currency: CurrencyCode
  todayKey: string
  initialPlan?: string
}) {
  const { plans, members, addMember } = useMemberships(tenantSlug, todayKey)
  // Listed plans, plus a link-only one when its link brought them here.
  const onSale = plans.filter((plan) => isListed(plan) || (plan.active && plan.id === initialPlan))
  const [planId, setPlanId] = React.useState<string | null>(initialPlan ?? null)
  const [kind, setKind] = React.useState<PlanKind | 'all'>('all')
  const [joined, setJoined] = React.useState<{ member: Member; plan: MembershipPlan } | null>(null)
  const plan = onSale.find((entry) => entry.id === planId) ?? null

  const open = (id: string | null) => {
    setPlanId(id)
    const url = new URL(window.location.href)
    if (id) url.searchParams.set('plan', id)
    else url.searchParams.delete('plan')
    window.history.replaceState(null, '', url)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (joined) return <Welcome member={joined.member} plan={joined.plan} currency={currency} tenantSlug={tenantSlug} tenantName={tenantName} />

  if (plan) {
    return (
      <PlanPage
        plan={plan}
        members={members}
        currency={currency}
        todayKey={todayKey}
        tenantName={tenantName}
        onBack={() => open(null)}
        onJoin={(member) => {
          addMember(member)
          setJoined({ member, plan })
          window.scrollTo({ top: 0 })
        }}
      />
    )
  }

  const kinds = [...new Set(onSale.map((entry) => entry.kind))]
  const shown = kind === 'all' ? onSale : onSale.filter((entry) => entry.kind === kind)

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-28 pb-24 sm:px-6">
      <p className="text-xs font-semibold tracking-[0.12em] text-faint uppercase">Memberships</p>
      <h1 className="mt-1 max-w-3xl font-display text-4xl font-semibold tracking-tight text-balance sm:text-5xl">Become a member of {tenantName}</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">Pick the plan that fits how often you come. You pay automatically, check in at the desk, and the rules are all here before you join.</p>

      {kinds.length > 1 ? (
        <div role="group" aria-label="Show plans" className="mt-8 flex flex-wrap gap-2">
          {(['all', ...kinds] as const).map((entry) => {
            const on = kind === entry
            const Icon = entry === 'all' ? Sparkles : KIND_ICON[entry]
            return (
              <button
                key={entry}
                type="button"
                aria-pressed={on}
                onClick={() => setKind(entry)}
                className={cn('inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors', on ? 'border-foreground bg-foreground text-background' : 'border-line text-muted hover:border-line-strong hover:text-foreground')}
              >
                <Icon className="size-4" aria-hidden="true" />
                {entry === 'all' ? 'All plans' : KIND_META[entry].label}
              </button>
            )
          })}
        </div>
      ) : null}

      {onSale.length === 0 ? (
        <p className="mt-10 rounded-2xl border border-line px-5 py-8 text-center text-muted">
          There are no memberships on sale right now.{' '}
          <Link className="font-medium text-primary underline-offset-4 hover:underline" href={`/book/${tenantSlug}`}>
            Back to {tenantName}
          </Link>
          .
        </p>
      ) : (
        <ul className="mt-8 grid list-none gap-5 p-0 md:grid-cols-2 lg:grid-cols-3">
          {shown.map((entry) => {
            const places = placesLeft(entry, members, todayKey)
            const problem = joinProblem(entry, members, todayKey)
            return (
              <li key={entry.id}>
                <MembershipPlanCard
                  plan={entry}
                  currency={currency}
                  note={problem ?? (places !== null && places <= 10 ? `${places} ${places === 1 ? 'place' : 'places'} left` : entry.trialDays > 0 ? `${entry.trialDays}-day free trial` : undefined)}
                  action={
                    <Button className="w-full" variant="secondary" onClick={() => open(entry.id)}>
                      See the plan
                    </Button>
                  }
                />
              </li>
            )
          })}
        </ul>
      )}

      <ol className="mt-16 grid list-none gap-4 rounded-3xl bg-surface-sunken p-6 sm:grid-cols-3 sm:p-8">
        {[
          { icon: ClipboardCheck, title: 'Choose a plan', text: 'Every plan shows what’s included, when it runs, who it’s for and how cancelling works.' },
          { icon: CreditCard, title: 'Join online', text: 'Pay by card. It renews automatically on the same day each period, with a reminder first.' },
          { icon: CheckCircle2, title: 'Check in and go', text: 'Give your name at the desk. Pause or cancel by replying to any of our emails.' },
        ].map((step, index) => (
          <li key={step.title} className="flex gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface text-sm font-semibold text-foreground shadow-sm tabular-nums">{index + 1}</span>
            <span>
              <span className="flex items-center gap-1.5 font-semibold text-foreground">
                <step.icon className="size-4 text-primary" aria-hidden="true" />
                {step.title}
              </span>
              <span className="mt-1 block text-sm text-muted">{step.text}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/* ==========================================================================
   One plan, in full, with the join form
   ========================================================================== */

function PlanPage({
  plan,
  members,
  currency,
  todayKey,
  tenantName,
  onBack,
  onJoin,
}: {
  plan: MembershipPlan
  members: Member[]
  currency: CurrencyCode
  todayKey: string
  tenantName: string
  onBack: () => void
  onJoin: (member: Member) => void
}) {
  const accent = PLAN_ACCENT[plan.color]
  const Icon = KIND_ICON[plan.kind]
  const [priceId, setPriceId] = React.useState(plan.prices[0].id)
  const price = priceOf(plan, priceId)
  const problem = joinProblem(plan, members, todayKey)
  const places = placesLeft(plan, members, todayKey)
  const policies = policyLines(plan, currency, price.every)
  const requirements = requirementLines(plan)
  const formRef = React.useRef<HTMLDivElement>(null)
  const [showForm, setShowForm] = React.useState(false)

  const trial = plan.trialDays > 0 && price.every !== 'once'
  const firstCharge = firstChargeDay(plan, todayKey)
  const dueToday = trial ? 0 : price.amount + plan.joinFee

  const goJoin = () => {
    setShowForm(true)
    window.requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-24 pb-24 sm:px-6">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" />
        All memberships
      </button>

      <div className="mt-5 grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          {/* ---------- top ---------- */}
          <div className="relative aspect-[21/9] overflow-hidden rounded-3xl" style={{ background: `color-mix(in oklab, ${accent} 16%, transparent)` }}>
            {plan.image ? (
              // eslint-disable-next-line @next/next/no-img-element -- links and uploaded photos of any size
              <img src={plan.image} alt="" className="size-full object-cover" />
            ) : (
              <span className="grid size-full place-items-center" style={{ color: accent }}>
                <Icon className="size-14" aria-hidden="true" />
              </span>
            )}
            {plan.badge.trim() ? (
              <span className="absolute top-4 left-4 rounded-full px-3 py-1 text-xs font-semibold text-white shadow-sm" style={{ background: accent }}>
                {plan.badge}
              </span>
            ) : null}
          </div>
          <p className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium" style={{ color: accent }}>
            <Icon className="size-4" aria-hidden="true" />
            {KIND_META[plan.kind].label}
          </p>
          <h1 className="mt-1 font-display text-4xl font-semibold tracking-tight text-balance">{plan.name}</h1>
          {plan.tagline ? <p className="mt-2 text-lg text-muted">{plan.tagline}</p> : null}
          {plan.description ? <p className="mt-4 max-w-2xl whitespace-pre-line text-foreground/90">{plan.description}</p> : null}

          {/* ---------- what's included ---------- */}
          <Section icon={Sparkles} title="What’s included">
            <ul className="grid list-none gap-2.5 p-0 sm:grid-cols-2">
              {[...plan.highlights.filter((line) => line.trim()), ...allowanceLines(plan, price.every)].map((line, index) => (
                <li key={`${index}-${line}`} className="flex gap-2.5 rounded-xl border border-line-subtle bg-surface px-3.5 py-3 text-sm">
                  <Check className="mt-0.5 size-4 shrink-0" style={{ color: accent }} aria-hidden="true" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </Section>

          {/* ---------- when ---------- */}
          <Section icon={CalendarDays} title={plan.schedule.mode === 'timetable' ? 'Timetable' : plan.schedule.mode === 'hours' ? 'Opening hours' : 'When'}>
            {plan.schedule.startsOn && plan.schedule.endsOn ? (
              <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-surface-sunken px-3 py-1.5 text-sm font-medium">
                <CalendarDays className="size-4 text-muted" aria-hidden="true" />
                {dateWords(plan.schedule.startsOn)} to {dateWords(plan.schedule.endsOn)}
              </p>
            ) : null}
            <Schedule plan={plan} />
            {plan.schedule.note ? <p className="mt-3 text-sm text-muted">{plan.schedule.note}</p> : null}
          </Section>

          {/* ---------- who ---------- */}
          {requirements.length > 0 ? (
            <Section icon={Users} title="Who can join">
              <ul className="flex list-none flex-col gap-2 p-0 text-sm">
                {requirements.map((line) => (
                  <li key={line} className="flex gap-2.5">
                    <ShieldCheck className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
                    {line}
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          {/* ---------- policies ---------- */}
          <Section icon={FileSignature} title="Cancellation, refunds and pausing">
            <dl className="grid gap-3 sm:grid-cols-2">
              {policies.map((group) => (
                <div key={group.title} className="rounded-2xl border border-line-subtle p-4">
                  <dt className="text-sm font-semibold">{group.title}</dt>
                  {group.lines.map((line) => (
                    <dd key={line} className="mt-1 text-sm text-muted">
                      {line}
                    </dd>
                  ))}
                </div>
              ))}
            </dl>
          </Section>

          {/* ---------- notes ---------- */}
          {plan.notes.trim() ? (
            <Section icon={StickyNote} title="Good to know">
              <p className="text-sm leading-relaxed whitespace-pre-line text-muted">{plan.notes.trim()}</p>
            </Section>
          ) : null}

          {/* ---------- join ---------- */}
          <div ref={formRef} className="scroll-mt-24">
            {showForm && !problem ? (
              <JoinForm plan={plan} price={price} members={members} currency={currency} todayKey={todayKey} tenantName={tenantName} onJoin={onJoin} />
            ) : null}
          </div>
        </div>

        {/* ---------- price rail ---------- */}
        <aside className="lg:sticky lg:top-24 lg:h-fit">
          <div className="rounded-3xl border border-line bg-surface p-5 shadow-sm">
            <p className="text-sm font-semibold">Choose how to pay</p>
            <div role="radiogroup" aria-label="Price" className="mt-3 flex flex-col gap-2">
              {plan.prices.map((entry) => {
                const on = entry.id === price.id
                const saving = savingOf(plan, entry)
                return (
                  <button
                    key={entry.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setPriceId(entry.id)}
                    className={cn('flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-colors', on ? 'ring-2' : 'border-line hover:border-line-strong')}
                    style={on ? ({ borderColor: accent, '--tw-ring-color': accent } as React.CSSProperties) : undefined}
                  >
                    <span className={cn('grid size-4 shrink-0 place-items-center rounded-full border', on ? 'border-transparent' : 'border-line-strong')} style={on ? { background: accent } : undefined}>
                      {on ? <span className="size-1.5 rounded-full bg-white" /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{entry.label}</span>
                      <span className="block text-sm text-muted tabular-nums">{priceLabel(entry.amount, entry.every, currency)}</span>
                    </span>
                    {saving ? <span className="rounded-full bg-success-soft px-2 py-0.5 text-xs font-semibold text-success">{saving}</span> : null}
                  </button>
                )
              })}
            </div>
            <dl className="mt-4 flex flex-col gap-1.5 border-t border-line-subtle pt-4 text-sm">
              {trial ? <Row label="Free trial" value={`${plan.trialDays} days`} /> : null}
              <Row label={price.every === 'once' ? 'Course' : 'First payment'} value={formatCurrency(price.amount, currency)} />
              {plan.joinFee > 0 ? <Row label="Joining fee, once" value={formatCurrency(plan.joinFee, currency)} /> : null}
              <Row label="Due today" value={formatCurrency(dueToday, currency)} strong />
            </dl>
            <p className="mt-3 text-xs text-muted">
              {trial
                ? `Free until ${dateWords(addDaysKey(firstCharge, -1))}, then ${formatCurrency(price.amount + plan.joinFee, currency)} on ${dateWords(firstCharge)}.`
                : price.every === 'once'
                  ? 'One payment for the whole course.'
                  : `Then ${priceLabel(price.amount, price.every, currency)}, next on ${dateWords(periodStart(firstCharge, price.every, 1))}.`}
            </p>
            <Button className="mt-4 w-full" size="lg" disabled={Boolean(problem)} onClick={goJoin}>
              {problem ? 'Not available' : trial ? `Start ${plan.trialDays} days free` : 'Join now'}
            </Button>
            {problem ? <p className="mt-2 text-center text-xs font-medium text-danger">{problem}</p> : places !== null && places <= 10 ? <p className="mt-2 text-center text-xs font-medium text-warning">Only {places} {places === 1 ? 'place' : 'places'} left</p> : null}
          </div>
        </aside>
      </div>
    </div>
  )
}

function Section({ icon: Icon, title, children }: { icon: React.ComponentType<{ className?: string }>; title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="mb-4 flex items-center gap-2 font-display text-xl font-semibold">
        <Icon className="size-5 text-muted" aria-hidden="true" />
        {title}
      </h2>
      {children}
    </section>
  )
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn('flex justify-between gap-3', strong && 'mt-1 border-t border-line-subtle pt-2 font-semibold')}>
      <dt className={strong ? undefined : 'text-muted'}>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  )
}

/** Opening hours as a week, or the timetable by day. */
export function Schedule({ plan }: { plan: MembershipPlan }) {
  const { mode, slots } = plan.schedule
  if (mode === 'anytime') {
    return <p className="text-sm text-muted">{plan.kind === 'access' ? 'Come any time, as often as your plan allows.' : 'Times are arranged with you, to suit your week.'}</p>
  }
  if (slots.length === 0) return <p className="text-sm text-muted">The times will be shared when you join.</p>
  if (mode === 'hours') {
    return (
      <ul className="grid list-none gap-1 p-0 text-sm sm:max-w-md">
        {WEEK_ORDER.map((day) => {
          const open = slots.filter((entry) => entry.day === day)
          return (
            <li key={day} className="flex justify-between gap-4 border-b border-line-subtle py-2 last:border-0">
              <span className="font-medium">{DAY_LONG[day]}</span>
              <span className={cn('tabular-nums', open.length === 0 ? 'text-subtle' : 'text-muted')}>{open.length === 0 ? 'Closed' : open.map((entry) => `${clock(entry.from)}–${clock(entry.to)}`).join(', ')}</span>
            </li>
          )
        })}
      </ul>
    )
  }
  const sorted = timetable(slots)
  const days = WEEK_ORDER.filter((day) => sorted.some((entry) => entry.day === day))
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {days.map((day) => (
        <div key={day} className="rounded-2xl border border-line-subtle p-4">
          <p className="text-sm font-semibold">{DAY_LONG[day]}</p>
          <ul className="mt-2 flex list-none flex-col gap-2 p-0">
            {sorted
              .filter((entry) => entry.day === day)
              .map((entry) => (
                <li key={entry.id} className="text-sm">
                  <span className="flex items-center gap-1.5 text-muted tabular-nums">
                    <Clock className="size-3.5" aria-hidden="true" />
                    {clock(entry.from)}–{clock(entry.to)}
                  </span>
                  {entry.label ? <span className="block font-medium">{entry.label}</span> : null}
                </li>
              ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

/* ---------- the join form ---------- */

function JoinForm({
  plan,
  price,
  members,
  currency,
  todayKey,
  tenantName,
  onJoin,
}: {
  plan: MembershipPlan
  price: PlanPrice
  members: Member[]
  currency: CurrencyCode
  todayKey: string
  tenantName: string
  onJoin: (member: Member) => void
}) {
  const young = plan.requirements.maxAge > 0 && plan.requirements.maxAge < 18
  const [form, setForm] = React.useState({ name: '', birthDate: '', guardian: '', email: '', phone: '', card: '', expiry: '', cvc: '' })
  const [meets, setMeets] = React.useState(false)
  const [signed, setSigned] = React.useState(false)
  const [agreed, setAgreed] = React.useState(false)
  const [answers, setAnswers] = React.useState<Record<string, string>>({})
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [paying, setPaying] = React.useState(false)
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }))
  const requirements = requirementLines(plan).filter((line) => line !== ageLabel(plan.requirements) && line !== 'Sign a waiver when you join')
  const trial = plan.trialDays > 0 && price.every !== 'once'
  const firstCharge = firstChargeDay(plan, todayKey)
  const dueToday = trial ? 0 : price.amount + plan.joinFee

  const join = () => {
    const found: Record<string, string> = {}
    const digits = form.card.replace(/\D/g, '')
    if (form.name.trim().length < 2) found.name = young ? 'Their name' : 'Your name'
    const age = ageProblem(plan, form.birthDate, todayKey)
    if (age) found.birthDate = age
    if (young && form.guardian.trim().length < 2) found.guardian = 'Your name'
    if (!/^\S+@\S+\.\S+$/.test(form.email)) found.email = 'For receipts and reminders'
    else if (members.some((member) => member.planId === plan.id && member.email.toLowerCase() === form.email.trim().toLowerCase() && member.name.toLowerCase() === form.name.trim().toLowerCase() && member.status !== 'cancelled')) found.email = `${form.name.trim()} is already on ${plan.name}`
    if (digits.length < 13) found.card = 'Card number'
    if (!/^\d{2}\s?\/\s?\d{2}$/.test(form.expiry.trim())) found.expiry = 'MM / YY'
    if (!/^\d{3,4}$/.test(form.cvc)) found.cvc = '3 or 4 digits'
    for (const question of plan.questions) {
      const problem = answerProblem(question, answers[question.id])
      if (problem) found[`q_${question.id}`] = problem
    }
    if (requirements.length > 0 && !meets) found.meets = 'Confirm the requirements'
    if (plan.requirements.waiver && !signed) found.signed = 'Sign the waiver to join'
    if (!agreed) found.agreed = 'Agree to the payments and policies'
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setPaying(true)
    window.setTimeout(() => {
      onJoin({
        id: newMemberId(),
        planId: plan.id,
        priceId: price.id,
        name: form.name.trim(),
        guardian: young ? form.guardian.trim() : undefined,
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        birthDate: form.birthDate || undefined,
        joinedOn: todayKey,
        startedOn: firstCharge,
        trialFrom: trial ? todayKey : undefined,
        price: price.amount,
        every: price.every,
        card: { brand: cardBrand(digits), last4: digits.slice(-4) },
        status: 'active',
        visits: [],
        waiverSignedOn: plan.requirements.waiver ? todayKey : undefined,
        answers: Object.fromEntries(plan.questions.map((question) => [question.id, (answers[question.id] ?? '').trim()]).filter(([, value]) => value)),
        source: 'storefront',
      })
      setPaying(false)
    }, 1100)
  }

  return (
    <form
      className="mt-12 rounded-3xl border border-line bg-surface p-5 sm:p-7"
      onSubmit={(event) => {
        event.preventDefault()
        join()
      }}
    >
      <h2 className="font-display text-2xl font-semibold tracking-tight">Join {plan.name}</h2>
      <p className="mt-1 text-sm text-muted">
        {price.label} · {priceLabel(price.amount, price.every, currency)}
      </p>

      <fieldset className="mt-6 grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-sm font-semibold">{young ? 'Who’s joining' : 'Your details'}</legend>
        <Field label={young ? 'Their full name' : 'Full name'} required error={errors.name}>
          {(control) => <Input {...control} autoComplete={young ? 'off' : 'name'} value={form.name} onChange={(e) => set({ name: e.target.value })} />}
        </Field>
        {needsBirthDate(plan) ? (
          <Field label="Date of birth" required description={ageLabel(plan.requirements) ?? undefined} error={errors.birthDate}>
            {(control) => <Input {...control} type="date" max={todayKey} value={form.birthDate} onChange={(e) => set({ birthDate: e.target.value })} />}
          </Field>
        ) : null}
      </fieldset>

      <fieldset className="mt-6 grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-sm font-semibold">{young ? 'Parent or guardian' : 'How we reach you'}</legend>
        {young ? (
          <Field label="Your full name" required error={errors.guardian}>
            {(control) => <Input {...control} autoComplete="name" value={form.guardian} onChange={(e) => set({ guardian: e.target.value })} />}
          </Field>
        ) : null}
        <Field label="Email" required error={errors.email}>
          {(control) => <Input {...control} type="email" autoComplete="email" value={form.email} onChange={(e) => set({ email: e.target.value })} />}
        </Field>
        <Field label="Mobile" optional>
          {(control) => <Input {...control} type="tel" autoComplete="tel" value={form.phone} onChange={(e) => set({ phone: e.target.value })} />}
        </Field>
      </fieldset>

      {plan.questions.length > 0 ? (
        <fieldset className="mt-6 grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-sm font-semibold">A few questions</legend>
          {plan.questions.map((question) => (
            <AnswerField
              key={question.id}
              question={question}
              value={answers[question.id] ?? ''}
              onChange={(value) => setAnswers((current) => ({ ...current, [question.id]: value }))}
              error={errors[`q_${question.id}`]}
            />
          ))}
        </fieldset>
      ) : null}

      <fieldset className="mt-6 flex flex-col gap-4">
        <legend className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <CreditCard className="size-4" aria-hidden="true" />
          Card
        </legend>
        <Field label="Card number" required error={errors.card}>
          {(control) => <Input {...control} inputMode="numeric" autoComplete="cc-number" placeholder="4242 4242 4242 4242" value={form.card} onChange={(e) => set({ card: e.target.value.replace(/[^\d ]/g, '').slice(0, 23) })} />}
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Expiry" required error={errors.expiry}>
            {(control) => <Input {...control} autoComplete="cc-exp" placeholder="MM / YY" value={form.expiry} onChange={(e) => set({ expiry: e.target.value.slice(0, 7) })} />}
          </Field>
          <Field label="CVC" required error={errors.cvc}>
            {(control) => <Input {...control} inputMode="numeric" autoComplete="cc-csc" placeholder="123" value={form.cvc} onChange={(e) => set({ cvc: e.target.value.replace(/\D/g, '').slice(0, 4) })} />}
          </Field>
        </div>
      </fieldset>

      <div className="mt-6 flex flex-col gap-4">
        {requirements.length > 0 ? (
          <Agree checked={meets} onChange={setMeets} error={errors.meets}>
            {young ? 'They meet' : 'I meet'} the requirements: {requirements.join('; ')}.
          </Agree>
        ) : null}
        {plan.requirements.waiver ? (
          <div className="rounded-2xl border border-line bg-surface-sunken p-4">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <FileSignature className="size-4" aria-hidden="true" />
              Waiver
            </p>
            <p className="mt-1 text-sm whitespace-pre-line text-muted">{plan.requirements.waiverText.trim() || `I take part at my own risk and will follow ${tenantName}’s safety rules and staff instructions.`}</p>
            <div className="mt-3">
              <Agree checked={signed} onChange={setSigned} error={errors.signed}>
                I’ve read the waiver and sign it{young ? ' on their behalf' : ''}.
              </Agree>
            </div>
          </div>
        ) : null}
        <Agree checked={agreed} onChange={setAgreed} error={errors.agreed}>
          {price.every === 'once'
            ? `I agree to pay ${formatCurrency(price.amount + plan.joinFee, currency)} today for the whole course.`
            : trial
              ? `I agree to be charged ${formatCurrency(price.amount + plan.joinFee, currency)} on ${dateWords(firstCharge)} when the free trial ends, then ${priceLabel(price.amount, price.every, currency)} on ${renewsOnLabel(firstCharge, price.every)}, automatically, until I cancel.`
              : `I agree to be charged ${priceLabel(price.amount, price.every, currency)} on ${renewsOnLabel(firstCharge, price.every)}, automatically, until I cancel${plan.kind === 'course' && plan.schedule.endsOn ? ` or the course ends on ${dateWords(plan.schedule.endsOn)}` : ''}.`}{' '}
          I accept the cancellation, refund and pausing policies above.
        </Agree>
      </div>

      <Button type="submit" size="lg" loading={paying} leftIcon={<Lock aria-hidden="true" />} className="mt-6 w-full sm:w-fit">
        {trial ? 'Start my free trial' : `Join and pay ${formatCurrency(dueToday, currency)}`}
      </Button>
      <p className="mt-3 text-xs text-subtle">Payments are secured. {plan.reminderDays > 0 && price.every !== 'once' ? `We email you ${plan.reminderDays} ${plan.reminderDays === 1 ? 'day' : 'days'} before each charge.` : ''}</p>
    </form>
  )
}

function Agree({ checked, onChange, error, children }: { checked: boolean; onChange: (next: boolean) => void; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="flex items-start gap-3 text-sm">
        <Checkbox checked={checked} onCheckedChange={(next) => onChange(next === true)} aria-invalid={error ? true : undefined} className="mt-0.5" />
        <span>{children}</span>
      </label>
      {error ? <p className="mt-1.5 ml-7 text-xs font-medium text-danger">{error}</p> : null}
    </div>
  )
}

/* ---------- after joining ---------- */

function Welcome({ member, plan, currency, tenantSlug, tenantName }: { member: Member; plan: MembershipPlan; currency: CurrencyCode; tenantSlug: string; tenantName: string }) {
  const trialing = Boolean(member.trialFrom)
  const next = trialing ? member.startedOn : member.every === 'once' ? null : periodStart(member.startedOn, member.every, 1)
  const first = member.name.split(' ')[0]
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-28 pb-24 sm:px-6">
      <p className="flex items-center gap-2 text-sm font-semibold text-success">
        <CheckCircle2 className="size-5" aria-hidden="true" />
        {member.guardian ? `${first} is a member` : 'You’re a member'}
      </p>
      <h1 className="mt-1 font-display text-4xl font-semibold tracking-tight">Welcome to {plan.name}{member.guardian ? '' : `, ${first}`}</h1>
      <p className="mt-3 text-muted">
        {trialing
          ? `The ${plan.trialDays}-day free trial has started and nothing is charged today. We saved the ${member.card.brand} ending ${member.card.last4} and emailed the details to ${member.email}.`
          : `We charged ${formatCurrency(member.price + plan.joinFee, currency)} to the ${member.card.brand} ending ${member.card.last4} and emailed the receipt to ${member.email}.`}
      </p>
      <dl className="mt-6 grid grid-cols-[8.5rem_minmax(0,1fr)] gap-x-4 gap-y-3 rounded-2xl border border-line p-5 text-sm">
        <dt className="text-muted">Included</dt>
        <dd className="font-medium">{allowanceLines(plan, member.every).join(' · ')}</dd>
        <dt className="text-muted">When</dt>
        <dd>{plan.schedule.mode === 'hours' && plan.schedule.slots.length > 0 ? hoursLines(plan.schedule.slots).join('; ') : plan.schedule.mode === 'timetable' ? `${plan.schedule.slots.length} sessions a week, see the timetable` : 'Any time'}</dd>
        {plan.kind === 'course' && plan.schedule.startsOn ? (
          <>
            <dt className="text-muted">Course</dt>
            <dd>
              {dateWords(plan.schedule.startsOn)} to {dateWords(plan.schedule.endsOn)}
            </dd>
          </>
        ) : null}
        <dt className="text-muted">{trialing ? 'First charge' : 'Next charge'}</dt>
        <dd>{next ? `${formatCurrency(member.price + (trialing ? plan.joinFee : 0), currency)} on ${dateWords(next)}, then ${perPeriod(member.every)}` : 'Nothing more: paid in full'}</dd>
      </dl>
      <div className="mt-6 rounded-2xl bg-surface-sunken p-5 text-sm">
        <p className="font-semibold">Your first visit</p>
        <p className="mt-1 text-muted">
          Give {member.guardian ? `${first}’s` : 'your'} name at the desk and we’ll check {member.guardian ? 'them' : 'you'} in.{' '}
          {plan.requirements.items.length > 0 ? `Remember: ${plan.requirements.items.join('; ').toLowerCase()}.` : ''}
        </p>
      </div>
      <Button asChild variant="secondary" className="mt-6">
        <Link href={`/book/${tenantSlug}`}>Back to {tenantName}</Link>
      </Button>
    </div>
  )
}
