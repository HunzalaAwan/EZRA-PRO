'use client'

import * as React from 'react'
import Link from 'next/link'
import { Check, CheckCircle2, CreditCard, Lock, Repeat } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useMemberships } from '@/hooks/use-memberships'
import {
  cardBrand,
  commitmentLabel,
  coversLabel,
  dateWords,
  newMemberId,
  periodStart,
  perPeriod,
  perkLabel,
  priceLabel,
  renewsOnLabel,
  type Member,
} from '@/lib/memberships'
import { cn, formatCurrency } from '@/lib/utils'
import type { CurrencyCode } from '@/types'

/* ==========================================================================
   Memberships on the storefront: pick a plan, add a card, agree to the
   charge every period. The member lands in the same store the dashboard
   and checkout read, so they can book with it straight away.
   ========================================================================== */

export function MembershipShop({
  tenantSlug,
  tenantName,
  currency,
  todayKey,
  activities,
  initialPlan,
}: {
  tenantSlug: string
  tenantName: string
  currency: CurrencyCode
  todayKey: string
  activities: { slug: string; name: string }[]
  initialPlan?: string
}) {
  const { plans, members, addMember } = useMemberships(tenantSlug, todayKey)
  const onSale = plans.filter((plan) => plan.active)
  const [planId, setPlanId] = React.useState<string | null>(initialPlan ?? null)
  const plan = onSale.find((entry) => entry.id === planId) ?? null
  const [form, setForm] = React.useState({ name: '', email: '', phone: '', card: '', expiry: '', cvc: '' })
  const [agreed, setAgreed] = React.useState(false)
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [paying, setPaying] = React.useState(false)
  const [joined, setJoined] = React.useState<Member | null>(null)
  const formRef = React.useRef<HTMLFormElement>(null)

  const choose = (id: string) => {
    setPlanId(id)
    window.requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  const join = () => {
    if (!plan) return
    const found: Record<string, string> = {}
    const digits = form.card.replace(/\D/g, '')
    if (form.name.trim().length < 2) found.name = 'Your name'
    if (!/^\S+@\S+\.\S+$/.test(form.email)) found.email = 'For receipts and to book with your membership'
    else if (members.some((member) => member.planId === plan.id && member.email.toLowerCase() === form.email.trim().toLowerCase() && member.status !== 'cancelled')) found.email = `You already have ${plan.name} with this email`
    if (digits.length < 13) found.card = 'Card number'
    if (!/^\d{2}\s?\/\s?\d{2}$/.test(form.expiry.trim())) found.expiry = 'MM / YY'
    if (!/^\d{3,4}$/.test(form.cvc)) found.cvc = '3 or 4 digits'
    if (!agreed) found.agreed = 'Tick to agree to the charge every period'
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setPaying(true)
    window.setTimeout(() => {
      const member: Member = {
        id: newMemberId(),
        planId: plan.id,
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        startedOn: todayKey,
        price: plan.price,
        card: { brand: cardBrand(digits), last4: digits.slice(-4) },
        status: 'active',
        uses: [],
        source: 'storefront',
      }
      addMember(member)
      setJoined(member)
      setPaying(false)
      window.scrollTo({ top: 0 })
    }, 1100)
  }

  if (joined && plan) {
    const next = periodStart(joined.startedOn, plan.every, 1)
    return (
      <div className="mx-auto w-full max-w-xl px-4 pb-24 pt-28 sm:px-6">
        <p className="flex items-center gap-2 text-sm font-semibold text-success">
          <CheckCircle2 className="size-5" aria-hidden="true" />
          You&rsquo;re a member
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">Welcome to {plan.name}, {joined.name.split(' ')[0]}</h1>
        <p className="mt-2 text-muted">
          We charged {formatCurrency(plan.price + plan.joinFee, currency)} to your {joined.card.brand} ending {joined.card.last4} and emailed your receipt to {joined.email}.
        </p>
        <dl className="mt-6 grid grid-cols-[8rem_minmax(0,1fr)] gap-x-4 gap-y-3 rounded-2xl border border-line p-5 text-sm">
          <dt className="text-muted">You get</dt>
          <dd className="font-medium">{perkLabel(plan)}</dd>
          <dt className="text-muted">For</dt>
          <dd>{coversLabel(plan, activities)}</dd>
          <dt className="text-muted">Next charge</dt>
          <dd>{formatCurrency(plan.price, currency)} on {dateWords(next)}, then on {renewsOnLabel(joined.startedOn, plan.every)}</dd>
          <dt className="text-muted">Cancelling</dt>
          <dd>{commitmentLabel(plan)}. Reply to any of our emails or call us.</dd>
        </dl>
        <div className="mt-6 rounded-2xl bg-surface-sunken p-5 text-sm">
          <p className="font-semibold">How to book with it</p>
          <p className="mt-1 text-muted">Pick a time as usual. At checkout, choose <span className="font-medium text-foreground">Book with my membership</span> and enter {joined.email}.</p>
        </div>
        <Button asChild className="mt-6">
          <Link href={plan.activitySlugs.length === 1 ? `/book/${tenantSlug}/${plan.activitySlugs[0]}` : `/book/${tenantSlug}#experiences`}>Book now</Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-24 pt-28 sm:px-6">
      <p className="text-xs font-semibold tracking-[0.12em] text-faint uppercase">Memberships</p>
      <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Come back every month</h1>
      <p className="mt-2 max-w-2xl text-muted">Join {tenantName} and pay once a period instead of every time. Your card is charged automatically, and you book with your membership at checkout.</p>

      {onSale.length === 0 ? (
        <p className="mt-10 rounded-2xl border border-line px-5 py-8 text-center text-muted">There are no memberships right now. <Link className="font-medium text-primary underline-offset-4 hover:underline" href={`/book/${tenantSlug}`}>See what you can book</Link>.</p>
      ) : (
        <ul className="mt-8 grid list-none gap-4 p-0 md:grid-cols-2 lg:grid-cols-3">
          {onSale.map((entry) => {
            const selected = entry.id === planId
            return (
              <li key={entry.id}>
                <div className={cn('flex h-full flex-col rounded-2xl border bg-surface p-5 transition-colors', selected ? 'border-primary ring-1 ring-primary' : 'border-line')}>
                  <h2 className="font-display text-xl font-semibold">{entry.name}</h2>
                  <p className="mt-2 font-display text-3xl font-semibold tabular-nums">
                    {formatCurrency(entry.price, currency)}
                    <span className="ml-1 text-base font-normal text-muted">{perPeriod(entry.every)}</span>
                  </p>
                  {entry.description ? <p className="mt-2 text-sm text-muted">{entry.description}</p> : null}
                  <ul className="mt-4 flex list-none flex-col gap-2 p-0 text-sm">
                    {[perkLabel(entry), coversLabel(entry, activities), commitmentLabel(entry), ...(entry.allowPause ? ['Pause when you are away'] : []), ...(entry.joinFee > 0 ? [`${formatCurrency(entry.joinFee, currency)} to join`] : [])].map((line) => (
                      <li key={line} className="flex gap-2">
                        <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                        {line}
                      </li>
                    ))}
                  </ul>
                  <Button className="mt-5 w-full" variant={selected ? 'primary' : 'secondary'} onClick={() => choose(entry.id)} aria-pressed={selected}>
                    {selected ? 'Chosen' : `Join ${entry.name}`}
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {plan ? (
        <form
          ref={formRef}
          className="mt-12 grid scroll-mt-28 gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]"
          onSubmit={(event) => {
            event.preventDefault()
            join()
          }}
        >
          <div className="flex flex-col gap-6">
            <h2 className="font-display text-2xl font-semibold tracking-tight">Join {plan.name}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Your name" required error={errors.name}>{(control) => <Input {...control} autoComplete="name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />}</Field>
              <Field label="Email" required error={errors.email}>{(control) => <Input {...control} type="email" autoComplete="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />}</Field>
              <Field label="Mobile" optional>{(control) => <Input {...control} type="tel" autoComplete="tel" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />}</Field>
            </div>
            <fieldset className="flex flex-col gap-4">
              <legend className="mb-3 flex items-center gap-2 text-sm font-semibold"><CreditCard className="size-4" aria-hidden="true" />Card</legend>
              <Field label="Card number" required error={errors.card}>
                {(control) => <Input {...control} inputMode="numeric" autoComplete="cc-number" placeholder="4242 4242 4242 4242" value={form.card} onChange={(e) => setForm((f) => ({ ...f, card: e.target.value.replace(/[^\d ]/g, '').slice(0, 23) }))} />}
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Expiry" required error={errors.expiry}>{(control) => <Input {...control} autoComplete="cc-exp" placeholder="MM / YY" value={form.expiry} onChange={(e) => setForm((f) => ({ ...f, expiry: e.target.value.slice(0, 7) }))} />}</Field>
                <Field label="CVC" required error={errors.cvc}>{(control) => <Input {...control} inputMode="numeric" autoComplete="cc-csc" placeholder="123" value={form.cvc} onChange={(e) => setForm((f) => ({ ...f, cvc: e.target.value.replace(/\D/g, '').slice(0, 4) }))} />}</Field>
              </div>
            </fieldset>
            <div>
              <label className="flex items-start gap-3 text-sm">
                <Checkbox checked={agreed} onCheckedChange={(next) => setAgreed(next === true)} aria-invalid={errors.agreed ? true : undefined} className="mt-0.5" />
                <span>
                  I agree to be charged {priceLabel(plan.price, plan.every, currency)} on {renewsOnLabel(todayKey, plan.every)}, automatically, until I cancel. {commitmentLabel(plan)}.
                </span>
              </label>
              {errors.agreed ? <p className="mt-1.5 text-xs font-medium text-danger">{errors.agreed}</p> : null}
            </div>
            <Button type="submit" size="lg" loading={paying} leftIcon={<Lock aria-hidden="true" />} className="sm:w-fit">
              Join and pay {formatCurrency(plan.price + plan.joinFee, currency)}
            </Button>
          </div>
          <aside className="h-fit rounded-2xl border border-line bg-surface p-5 text-sm">
            <p className="flex items-center gap-2 font-semibold"><Repeat className="size-4 text-primary" aria-hidden="true" />{plan.name}</p>
            <dl className="mt-4 flex flex-col gap-2">
              <div className="flex justify-between gap-3"><dt className="text-muted">First {plan.every === 'quarter' ? '3 months' : plan.every}</dt><dd className="tabular-nums">{formatCurrency(plan.price, currency)}</dd></div>
              {plan.joinFee > 0 ? <div className="flex justify-between gap-3"><dt className="text-muted">Joining fee</dt><dd className="tabular-nums">{formatCurrency(plan.joinFee, currency)}</dd></div> : null}
              <div className="flex justify-between gap-3 border-t border-line-subtle pt-2 font-semibold"><dt>Today</dt><dd className="tabular-nums">{formatCurrency(plan.price + plan.joinFee, currency)}</dd></div>
            </dl>
            <p className="mt-4 text-muted">
              Then {priceLabel(plan.price, plan.every, currency)}, next on {dateWords(periodStart(todayKey, plan.every, 1))}. We email you a few days before each charge.
            </p>
          </aside>
        </form>
      ) : null}
    </div>
  )
}
