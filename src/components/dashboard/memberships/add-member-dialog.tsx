'use client'

import * as React from 'react'
import { Search, UserPlus, UserRound } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { AnswerField } from '@/components/storefront/checkout-guest-details'
import { findGuests, type GuestPick } from '@/lib/actions/guests'
import {
  addDaysKey,
  ageLabel,
  ageProblem,
  commitmentLabel,
  dateWords,
  firstChargeDay,
  joinProblem,
  needsBirthDate,
  newMemberId,
  priceLabel,
  priceOf,
  renewsOnLabel,
  type Member,
  type MembershipPlan,
} from '@/lib/memberships'
import { formatCurrency } from '@/lib/utils'
import type { CurrencyCode } from '@/types'

import { SwitchRow, plural } from './shared'

/* ==========================================================================
   <AddMemberDialog> — sign someone up at the desk: a plan and a way to pay,
   someone from the guest list or someone new (with a parent or guardian
   for a young member), their date of birth when the plan has an age rule,
   the card on the reader, and the waiver signed on paper.
   ========================================================================== */

export function AddMemberDialog({
  plans,
  members,
  currency,
  todayKey,
  initialGuest,
  onClose,
  onAdd,
}: {
  plans: MembershipPlan[]
  members: Member[]
  currency: CurrencyCode
  todayKey: string
  initialGuest: GuestPick | null
  onClose: () => void
  onAdd: (member: Member) => void
}) {
  const available = plans.filter((plan) => !joinProblem({ ...plan, active: true }, members, todayKey))
  const [planId, setPlanId] = React.useState((available.find((plan) => plan.active) ?? available[0])?.id ?? '')
  const plan = plans.find((entry) => entry.id === planId)
  const [priceId, setPriceId] = React.useState(plan?.prices[0].id ?? '')
  const price = plan ? priceOf(plan, priceId) : null
  const [form, setForm] = React.useState({ name: initialGuest?.name ?? '', guardian: '', email: initialGuest?.email ?? '', phone: initialGuest?.phone ?? '', birthDate: '', last4: '' })
  const [guest, setGuest] = React.useState<GuestPick | null>(initialGuest)
  const [search, setSearch] = React.useState('')
  const [results, setResults] = React.useState<GuestPick[]>([])
  const [searching, setSearching] = React.useState(false)
  const [useTrial, setUseTrial] = React.useState(true)
  const [waiver, setWaiver] = React.useState(false)
  const [tried, setTried] = React.useState(false)
  const [answers, setAnswers] = React.useState<Record<string, string>>({})
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }))
  const young = Boolean(plan && plan.requirements.maxAge > 0 && plan.requirements.maxAge < 18)
  const trial = Boolean(plan && price && plan.trialDays > 0 && price.every !== 'once' && useTrial)

  // Guests as you type, from the server.
  React.useEffect(() => {
    const q = search.trim()
    if (q.length < 2) {
      setResults([])
      return
    }
    let live = true
    setSearching(true)
    const timer = window.setTimeout(() => {
      findGuests(q).then(
        (found) => {
          if (!live) return
          setResults(found)
          setSearching(false)
        },
        () => live && setSearching(false),
      )
    }, 220)
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [search])

  const pick = (found: GuestPick) => {
    setGuest(found)
    set(young ? { guardian: found.name, email: found.email, phone: found.phone } : { name: found.name, email: found.email, phone: found.phone })
    setSearch('')
    setResults([])
  }

  const already = plan ? members.some((member) => member.planId === plan.id && member.email.toLowerCase() === form.email.trim().toLowerCase() && member.name.toLowerCase() === form.name.trim().toLowerCase() && member.status !== 'cancelled') : false
  const problems = {
    name: form.name.trim().length < 2 ? 'Their name' : null,
    guardian: young && form.guardian.trim().length < 2 ? 'Parent or guardian' : null,
    email: !/^\S+@\S+\.\S+$/.test(form.email) ? 'For receipts and reminders' : already ? `Already on ${plan?.name}` : null,
    birthDate: plan ? ageProblem(plan, form.birthDate, todayKey) : null,
    last4: !/^\d{4}$/.test(form.last4) ? 'The last 4 digits' : null,
    waiver: plan?.requirements.waiver && !waiver ? 'The waiver needs signing first' : null,
  }

  const add = () => {
    setTried(true)
    if (!plan || !price || Object.values(problems).some(Boolean)) return
    const email = form.email.trim()
    onAdd({
      id: newMemberId(),
      planId: plan.id,
      priceId: price.id,
      name: form.name.trim(),
      guardian: young ? form.guardian.trim() : undefined,
      email,
      phone: form.phone.trim() || undefined,
      customerId: guest && guest.email.toLowerCase() === email.toLowerCase() && !young ? guest.id : undefined,
      birthDate: form.birthDate || undefined,
      joinedOn: todayKey,
      startedOn: firstChargeDay(plan, todayKey, trial),
      trialFrom: trial ? todayKey : undefined,
      price: price.amount,
      every: price.every,
      card: { brand: 'Card', last4: form.last4 },
      status: 'active',
      visits: [],
      answers: Object.fromEntries(plan.questions.map((question) => [question.id, (answers[question.id] ?? '').trim()]).filter(([, value]) => value)),
      waiverSignedOn: plan.requirements.waiver ? todayKey : undefined,
      source: 'desk',
    })
  }

  const first = plan ? firstChargeDay(plan, todayKey, trial) : todayKey

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent size="lg">
        <DialogHeader divider>
          <DialogTitle>Add a member</DialogTitle>
          <DialogDescription>Pick someone from your guest list or add someone new. Their card is charged automatically from now on.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4 py-4">
          {available.length === 0 ? (
            <p className="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning">Every plan is full or has finished. Raise a plan’s member limit, or make a new one.</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Plan">
                <Select
                  value={planId}
                  onValueChange={(id) => {
                    setPlanId(id)
                    setPriceId(plans.find((entry) => entry.id === id)?.prices[0].id ?? '')
                  }}
                >
                  <SelectTrigger aria-label="Plan">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {available.map((entry) => (
                      <SelectItem key={entry.id} value={entry.id}>
                        {entry.name}
                        {entry.active ? '' : ' (not on sale)'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              {plan ? (
                <Field label="How they pay">
                  <Select value={price?.id ?? ''} onValueChange={setPriceId}>
                    <SelectTrigger aria-label="How they pay">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {plan.prices.map((entry) => (
                        <SelectItem key={entry.id} value={entry.id}>
                          {entry.label} · {priceLabel(entry.amount, entry.every, currency)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              ) : null}
            </div>
          )}

          {guest ? (
            <div className="flex items-center gap-3 rounded-xl border border-line px-3.5 py-2.5 text-sm">
              <UserRound className="size-4 shrink-0 text-subtle" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">
                <span className="font-medium">{guest.name}</span>
                <span className="text-muted"> · from your guest list, {plural(guest.totalBookings, 'booking')}</span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setGuest(null)
                  set({ name: '', guardian: '', email: '', phone: '' })
                }}
              >
                Change
              </Button>
            </div>
          ) : (
            <div>
              <Field label={young ? 'Find the parent or guardian' : 'Find a guest'} optional description="Or fill in the details below for someone new.">
                {(control) => <Input {...control} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, email or phone" leftIcon={<Search />} autoComplete="off" />}
              </Field>
              {search.trim().length >= 2 ? (
                <ul className="mt-1.5 flex max-h-56 list-none flex-col overflow-y-auto rounded-xl border border-line bg-surface-raised p-1 shadow-sm">
                  {searching && results.length === 0 ? <li className="px-3 py-2 text-sm text-subtle">Searching…</li> : null}
                  {!searching && results.length === 0 ? <li className="px-3 py-2 text-sm text-subtle">No guest matches. Fill in the details below.</li> : null}
                  {results.map((found) => (
                    <li key={found.id}>
                      <button type="button" onClick={() => pick(found)} className="flex w-full flex-col rounded-lg px-3 py-2 text-left hover:bg-surface-sunken">
                        <span className="text-sm font-medium">{found.name}</span>
                        <span className="text-xs text-subtle">
                          {found.email} · {plural(found.totalBookings, 'booking')}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={young ? 'Member’s name' : 'Name'} required error={tried ? (problems.name ?? undefined) : undefined}>
              {(control) => <Input {...control} value={form.name} onChange={(e) => set({ name: e.target.value })} />}
            </Field>
            {plan && needsBirthDate(plan) ? (
              <Field label="Date of birth" required description={ageLabel(plan.requirements) ?? undefined} error={tried ? (problems.birthDate ?? undefined) : undefined}>
                {(control) => <Input {...control} type="date" max={todayKey} value={form.birthDate} onChange={(e) => set({ birthDate: e.target.value })} />}
              </Field>
            ) : null}
            {young ? (
              <Field label="Parent or guardian" required error={tried ? (problems.guardian ?? undefined) : undefined}>
                {(control) => <Input {...control} value={form.guardian} onChange={(e) => set({ guardian: e.target.value })} />}
              </Field>
            ) : null}
            <Field label="Email" required error={tried || already ? (problems.email ?? undefined) : undefined}>
              {(control) => <Input {...control} type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} />}
            </Field>
            <Field label="Mobile" optional>
              {(control) => <Input {...control} type="tel" value={form.phone} onChange={(e) => set({ phone: e.target.value })} />}
            </Field>
            <Field label="Card, last 4 digits" required description="Taken on the card reader." error={tried ? (problems.last4 ?? undefined) : undefined}>
              {(control) => <Input {...control} inputMode="numeric" maxLength={4} value={form.last4} onChange={(e) => set({ last4: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder="4242" />}
            </Field>
          </div>

          {plan && plan.questions.length > 0 ? (
            <fieldset className="grid gap-4 rounded-xl border border-line p-4 sm:grid-cols-2">
              <legend className="px-1 text-sm font-semibold">Their answers to the join form</legend>
              {plan.questions.map((question) => (
                <AnswerField key={question.id} question={{ ...question, required: false }} value={answers[question.id] ?? ''} onChange={(value) => setAnswers((current) => ({ ...current, [question.id]: value }))} />
              ))}
            </fieldset>
          ) : null}

          {plan && price && plan.trialDays > 0 && price.every !== 'once' ? <SwitchRow checked={useTrial} onChange={setUseTrial} label={`Start with the ${plan.trialDays}-day free trial`} description="They can come in straight away and pay when the trial ends." /> : null}
          {plan?.requirements.waiver ? (
            <div>
              <SwitchRow checked={waiver} onChange={setWaiver} label="The waiver is signed" description={plan.requirements.waiverText || 'On paper or on the desk tablet.'} />
              {tried && problems.waiver ? <p className="mt-1.5 text-xs font-medium text-danger">{problems.waiver}</p> : null}
            </div>
          ) : null}

          {plan && price ? (
            <p className="rounded-xl bg-surface-sunken px-4 py-3 text-sm text-muted">
              {trial ? (
                <>
                  <span className="font-semibold text-foreground">Free today</span>, then {formatCurrency(price.amount + plan.joinFee, currency)} on {dateWords(first)} and {priceLabel(price.amount, price.every, currency)} after that.
                </>
              ) : (
                <>
                  <span className="font-semibold text-foreground">{formatCurrency(price.amount + plan.joinFee, currency)} today</span>
                  {plan.joinFee > 0 ? ` (with the ${formatCurrency(plan.joinFee, currency)} joining fee)` : ''}
                  {price.every === 'once' ? ', for the whole course.' : `, then ${priceLabel(price.amount, price.every, currency)} on ${renewsOnLabel(first, price.every)}.`}
                </>
              )}{' '}
              {commitmentLabel(plan, price.every)}.{trial ? ` Free until ${dateWords(addDaysKey(first, -1))}.` : ''}
            </p>
          ) : null}
        </DialogBody>
        <DialogFooter divider>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" leftIcon={<UserPlus />} disabled={!plan} onClick={add}>
            {trial ? 'Add and start the trial' : 'Add and charge'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
