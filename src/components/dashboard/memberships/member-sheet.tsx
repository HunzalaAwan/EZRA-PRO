'use client'

import * as React from 'react'
import Link from 'next/link'
import { Ban, CalendarClock, CheckCircle2, CreditCard, FileSignature, LogIn, Pause, Play, Plus, RotateCcw, Undo2, UserPlus, UserRound } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/ui/toaster'
import { PLAN_ACCENT } from '@/components/storefront/membership-plan-card'
import { guestsByEmail } from '@/lib/actions/guests'
import {
  DAY_SHORT,
  KIND_META,
  STATUS_LABEL,
  addDaysKey,
  ageOn,
  cancelQuote,
  chargesOf,
  checkInProblem,
  clock,
  dateWords,
  endOf,
  nextChargeOf,
  onTrial,
  priceLabel,
  priceOf,
  renewsOnLabel,
  statusOn,
  timetable,
  usageOf,
  type Member,
  type MembershipPlan,
} from '@/lib/memberships'
import { formatAnswer } from '@/lib/guest-requirements'
import { cn, formatCurrency, initials } from '@/lib/utils'
import type { CurrencyCode } from '@/types'

import { STATUS_VARIANT, int, plural, toMajor, toMinor } from './shared'

/* ==========================================================================
   <MemberSheet> — one member: check them in (or a guest they bring), what
   they've used this period, their payments and card, their details and
   visits, and the plan's own rules for pausing and cancelling, worked out
   for today. The team can always step outside the rules, and it says so.
   ========================================================================== */

export function MemberSheet({
  member,
  plan,
  currency,
  todayKey,
  onClose,
  onUpdate,
  onCheckIn,
  onUndoVisit,
}: {
  member: Member | null
  plan: MembershipPlan | undefined
  currency: CurrencyCode
  todayKey: string
  onClose: () => void
  onUpdate: (patch: Partial<Member>) => void
  onCheckIn: (what: string, guest?: string) => void
  onUndoVisit: (visitId: string) => void
}) {
  const [dialog, setDialog] = React.useState<'pause' | 'cancel' | 'sessions' | 'card' | null>(null)
  return (
    <Sheet open={member !== null} onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="right" size="lg">
        {member ? (
          <Body key={member.id} member={member} plan={plan} currency={currency} todayKey={todayKey} onUpdate={onUpdate} onCheckIn={onCheckIn} onUndoVisit={onUndoVisit} onDialog={setDialog} />
        ) : null}
      </SheetContent>
      {member && plan && dialog === 'pause' ? <PauseDialog member={member} plan={plan} currency={currency} todayKey={todayKey} onClose={() => setDialog(null)} onUpdate={onUpdate} /> : null}
      {member && plan && dialog === 'cancel' ? <CancelDialog member={member} plan={plan} currency={currency} todayKey={todayKey} onClose={() => setDialog(null)} onUpdate={onUpdate} /> : null}
      {member && plan && dialog === 'sessions' ? <SessionsDialog member={member} plan={plan} todayKey={todayKey} onClose={() => setDialog(null)} onUpdate={onUpdate} /> : null}
      {member && dialog === 'card' ? <CardDialog member={member} onClose={() => setDialog(null)} onUpdate={onUpdate} /> : null}
    </Sheet>
  )
}

function Body({
  member,
  plan,
  currency,
  todayKey,
  onUpdate,
  onCheckIn,
  onUndoVisit,
  onDialog,
}: {
  member: Member
  plan: MembershipPlan | undefined
  currency: CurrencyCode
  todayKey: string
  onUpdate: (patch: Partial<Member>) => void
  onCheckIn: (what: string, guest?: string) => void
  onUndoVisit: (visitId: string) => void
  onDialog: (dialog: 'pause' | 'cancel' | 'sessions' | 'card') => void
}) {
  const status = plan ? statusOn(member, plan, todayKey) : member.status
  const trialing = status === 'active' && onTrial(member, todayKey)
  const usage = plan ? usageOf(member, plan, todayKey) : null
  const next = plan ? nextChargeOf(member, plan, todayKey) : null
  const end = plan ? endOf(member, plan) : null
  const charges = plan ? chargesOf(member, plan, todayKey) : []
  const price = plan ? priceOf(plan, member.priceId) : null
  const unit = plan ? KIND_META[plan.kind].unit : (['visit', 'visits'] as [string, string])
  const problem = checkInProblem(member, plan, todayKey)
  const guestProblem = checkInProblem(member, plan, todayKey, true)
  const sessions = plan && plan.schedule.mode === 'timetable' ? timetable(plan.schedule.slots) : []
  const todays = sessions.filter((slot) => slot.day === new Date(`${todayKey}T00:00:00Z`).getUTCDay())
  const [what, setWhat] = React.useState(todays[0] ? `${todays[0].label || 'Session'} · ${clock(todays[0].from)}` : plan?.kind === 'access' ? 'Visit' : 'Session')
  const [guestName, setGuestName] = React.useState('')
  const [notes, setNotes] = React.useState(member.notes ?? '')
  const [profileId, setProfileId] = React.useState<string | null>(member.customerId ?? null)
  const visits = [...member.visits].sort((a, b) => `${b.on}${b.at ?? ''}`.localeCompare(`${a.on}${a.at ?? ''}`))

  // Find their guest profile by email when the member wasn't added from it.
  React.useEffect(() => {
    if (member.customerId) return
    let live = true
    guestsByEmail([member.email]).then(
      (found) => live && setProfileId(found[member.email.toLowerCase()]?.id ?? null),
      () => undefined,
    )
    return () => {
      live = false
    }
  }, [member.customerId, member.email])

  const live = status !== 'cancelled'
  const options = [...new Set([...todays.map((slot) => `${slot.label || 'Session'} · ${clock(slot.from)}`), ...sessions.map((slot) => `${slot.label || 'Session'} · ${DAY_SHORT[slot.day]} ${clock(slot.from)}`), plan?.kind === 'access' ? 'Visit' : 'Session'])]

  return (
    <>
      <SheetHeader>
        <SheetTitle className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full text-sm font-semibold text-white" style={{ background: PLAN_ACCENT[plan?.color ?? 'lagoon'] }}>
            {initials(member.name)}
          </span>
          <span className="min-w-0">
            <span className="block truncate">{member.name}</span>
            <span className="block truncate text-sm font-normal text-muted">
              {plan?.name ?? 'Removed plan'}
              {price ? ` · ${price.label}, ${priceLabel(member.price, member.every, currency)}` : ''}
            </span>
          </span>
        </SheetTitle>
        <SheetDescription className="flex flex-wrap items-center gap-2">
          <Badge variant={trialing ? 'info' : STATUS_VARIANT[status]} size="sm" dot>
            {trialing ? 'Free trial' : STATUS_LABEL[status]}
          </Badge>
          <span>Joined {dateWords(member.joinedOn)}</span>
          {end && status !== 'cancelled' ? <span>· ends {dateWords(end)}</span> : null}
        </SheetDescription>
      </SheetHeader>
      <SheetBody className="flex flex-col gap-5">
        {/* ---------- check in ---------- */}
        {plan && live ? (
          <div className="rounded-2xl border border-line p-4">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <LogIn className="size-4 text-primary" aria-hidden="true" />
              Check in today
            </p>
            {problem ? (
              <p className="mt-2 rounded-xl bg-warning-soft px-3 py-2 text-sm text-warning">{problem}</p>
            ) : (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <Select value={what} onValueChange={setWhat}>
                  <SelectTrigger aria-label="What for" className="sm:flex-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {options.map((option) => (
                      <SelectItem key={option} value={option}>
                        {option}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button leftIcon={<CheckCircle2 />} onClick={() => onCheckIn(what)}>
                  Check in
                </Button>
              </div>
            )}
            {plan.guestPasses > 0 ? (
              <div className="mt-3 flex flex-col gap-2 border-t border-line-subtle pt-3 sm:flex-row">
                <Input aria-label="Guest’s name" placeholder={guestProblem ? guestProblem : `Guest’s name · ${plural(usage?.guestsLeft ?? 0, 'pass', 'passes')} left`} value={guestName} disabled={Boolean(guestProblem)} onChange={(event) => setGuestName(event.target.value)} className="sm:flex-1" />
                <Button
                  variant="secondary"
                  leftIcon={<UserPlus />}
                  disabled={Boolean(guestProblem) || guestName.trim().length < 2}
                  onClick={() => {
                    onCheckIn(what, guestName.trim())
                    setGuestName('')
                  }}
                >
                  Check in a guest
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* ---------- usage ---------- */}
        {plan && usage ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-line p-4">
              <p className="text-xs text-muted">{plan.kind === 'course' ? 'This course' : `This period · ${dateWords(usage.from, false)} – ${dateWords(usage.to, false)}`}</p>
              {usage.allowed === null ? (
                <p className="mt-1 font-display text-2xl font-semibold tabular-nums">
                  {usage.used} <span className="text-sm font-normal text-muted">{usage.used === 1 ? unit[0] : unit[1]}, unlimited</span>
                </p>
              ) : (
                <>
                  <p className="mt-1 font-display text-2xl font-semibold tabular-nums">
                    {usage.left} <span className="text-sm font-normal text-muted">of {usage.allowed} {unit[1]} left</span>
                  </p>
                  <Progress className="mt-2" size="sm" value={usage.used} max={Math.max(1, usage.allowed)} tone={usage.left === 0 ? 'warning' : 'primary'} aria-label={`${unit[1]} used`} />
                </>
              )}
              {plan.perDay > 0 ? <p className="mt-2 text-xs text-subtle">{usage.today} of {plan.perDay} today</p> : null}
            </div>
            <div className="rounded-2xl border border-line p-4">
              <p className="text-xs text-muted">{next ? (next.retry ? 'Card tried again' : trialing ? 'First charge' : 'Next charge') : 'Payments'}</p>
              <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{next ? formatCurrency(next.amount, currency) : '—'}</p>
              <p className="mt-0.5 text-xs text-subtle">
                {next ? `${dateWords(next.on)}${member.every !== 'once' && !next.retry ? ` · renews ${renewsOnLabel(member.startedOn, member.every)}` : ''}` : member.every === 'once' ? 'Paid in full' : end ? `Ends ${dateWords(end)}` : 'Nothing more to charge'}
              </p>
              {plan.guestPasses > 0 ? <p className="mt-2 text-xs text-subtle">{plural(usage.guestsLeft, 'guest pass', 'guest passes')} left</p> : null}
            </div>
          </div>
        ) : null}

        {/* ---------- actions ---------- */}
        {plan ? (
          <div className="flex flex-wrap gap-2">
            {status === 'past_due' ? (
              <Button
                size="sm"
                leftIcon={<RotateCcw />}
                onClick={() => {
                  onUpdate({ status: 'active', failedOn: undefined })
                  toast.success(`${formatCurrency(member.price, currency)} charged`, { description: `${member.card.brand} •${member.card.last4} went through.` })
                }}
              >
                Charge again
              </Button>
            ) : null}
            {status === 'paused' ? (
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Play />}
                onClick={() => {
                  onUpdate({ status: 'active', pausedUntil: todayKey })
                  toast.success('Resumed', { description: 'Charges start again on their usual day.' })
                }}
              >
                Resume now
              </Button>
            ) : null}
            {status === 'active' && !trialing && member.every !== 'once' && plan.kind !== 'course' ? (
              <Button size="sm" variant="secondary" leftIcon={<Pause />} onClick={() => onDialog('pause')}>
                Pause
              </Button>
            ) : null}
            {status === 'cancelling' ? (
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Undo2 />}
                onClick={() => {
                  onUpdate({ status: 'active', endsOn: undefined, cancelledOn: undefined })
                  toast.success('Cancellation withdrawn', { description: 'They carry on as before.' })
                }}
              >
                Keep them on
              </Button>
            ) : null}
            {live ? (
              <>
                {plan.sessions > 0 ? (
                  <Button size="sm" variant="secondary" leftIcon={<Plus />} onClick={() => onDialog('sessions')}>
                    Add {unit[1]}
                  </Button>
                ) : null}
                <Button size="sm" variant="secondary" leftIcon={<CreditCard />} onClick={() => onDialog('card')}>
                  Update card
                </Button>
                {status !== 'cancelling' ? (
                  <Button size="sm" variant="ghost" className="text-danger" leftIcon={<Ban />} onClick={() => onDialog('cancel')}>
                    Cancel
                  </Button>
                ) : null}
              </>
            ) : null}
          </div>
        ) : null}

        {/* ---------- details ---------- */}
        <dl className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-4 gap-y-2.5 rounded-2xl bg-surface-sunken p-4 text-sm">
          {member.guardian ? (
            <>
              <dt className="text-muted">Parent or guardian</dt>
              <dd>{member.guardian}</dd>
            </>
          ) : null}
          <dt className="text-muted">Email</dt>
          <dd className="truncate">{member.email}</dd>
          {member.phone ? (
            <>
              <dt className="text-muted">Mobile</dt>
              <dd>{member.phone}</dd>
            </>
          ) : null}
          {member.birthDate ? (
            <>
              <dt className="text-muted">Age</dt>
              <dd>
                {ageOn(member.birthDate, todayKey)} · born {dateWords(member.birthDate)}
              </dd>
            </>
          ) : null}
          <dt className="text-muted">Card</dt>
          <dd>
            {member.card.brand} •{member.card.last4}
          </dd>
          {plan?.requirements.waiver ? (
            <>
              <dt className="text-muted">Waiver</dt>
              <dd className="flex items-center gap-1.5">
                <FileSignature className="size-3.5 text-muted" aria-hidden="true" />
                {member.waiverSignedOn ? `Signed ${dateWords(member.waiverSignedOn)}` : <span className="text-warning">Not signed yet</span>}
                {!member.waiverSignedOn ? (
                  <Button size="xs" variant="ghost" onClick={() => onUpdate({ waiverSignedOn: todayKey })}>
                    Mark signed
                  </Button>
                ) : null}
              </dd>
            </>
          ) : null}
          <dt className="text-muted">Joined</dt>
          <dd>
            {dateWords(member.joinedOn)} · {member.source === 'desk' ? 'at the desk' : 'online'}
          </dd>
          {member.cancelledOn ? (
            <>
              <dt className="text-muted">Asked to cancel</dt>
              <dd>{dateWords(member.cancelledOn)}</dd>
            </>
          ) : null}
        </dl>
        {plan && plan.questions.length > 0 ? (
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Their answers</h3>
            <dl className="flex flex-col gap-2.5 rounded-2xl border border-line p-4 text-sm">
              {plan.questions.map((question) => {
                const answer = formatAnswer(question, member.answers?.[question.id])
                return (
                  <div key={question.id}>
                    <dt className="text-muted">{question.label}</dt>
                    <dd className={cn('whitespace-pre-line', !answer && 'text-subtle')}>{answer || 'Not answered'}</dd>
                  </div>
                )
              })}
            </dl>
          </div>
        ) : null}
        {profileId ? (
          <Button size="sm" variant="ghost" leftIcon={<UserRound />} className="-mt-2 w-fit" asChild>
            <Link href={`/dashboard/customers/${profileId}`}>Open guest profile</Link>
          </Button>
        ) : null}

        {/* ---------- visits ---------- */}
        <div>
          <h3 className="text-sm font-semibold">Visits</h3>
          {visits.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No visits yet.</p>
          ) : (
            <ul className="mt-2 flex list-none flex-col divide-y divide-line-subtle rounded-2xl border border-line p-0">
              {visits.slice(0, 12).map((visit) => (
                <li key={visit.id} className="flex items-center gap-3 px-3.5 py-2.5 text-sm">
                  <CalendarClock className="size-4 shrink-0 text-subtle" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{visit.guest ? `${visit.guest} (guest)` : visit.what}</span>
                    <span className="block text-xs text-subtle">
                      {dateWords(visit.on)}
                      {visit.at ? ` · ${clock(visit.at)}` : ''}
                    </span>
                  </span>
                  {visit.on === todayKey ? (
                    <Button size="xs" variant="ghost" onClick={() => onUndoVisit(visit.id)}>
                      Undo
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* ---------- payments ---------- */}
        <div>
          <h3 className="text-sm font-semibold">Payments</h3>
          {charges.length === 0 ? (
            <p className="mt-2 text-sm text-muted">{trialing ? `Nothing yet: the first charge is on ${dateWords(member.startedOn)}.` : 'No payments yet.'}</p>
          ) : (
            <ul className="mt-2 flex list-none flex-col divide-y divide-line-subtle rounded-2xl border border-line p-0">
              {charges.slice(0, 12).map((charge, index) => (
                <li key={`${charge.on}-${index}`} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate">{charge.label}</span>
                    <span className="block text-xs text-subtle">{dateWords(charge.on)}</span>
                  </span>
                  <span className={charge.status === 'failed' ? 'text-danger tabular-nums' : charge.status === 'refund' ? 'text-success tabular-nums' : 'tabular-nums'}>
                    {charge.status === 'failed' ? 'Declined · ' : ''}
                    {formatCurrency(charge.amount, currency)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* ---------- notes ---------- */}
        <Field label="Notes for the team" optional description="Never shown to the member.">
          {(control) => <Textarea {...control} rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} onBlur={() => notes !== (member.notes ?? '') && onUpdate({ notes: notes.trim() || undefined })} />}
        </Field>
      </SheetBody>
    </>
  )
}

/* ---------- pause ---------- */

function PauseDialog({ member, plan, todayKey, onClose, onUpdate }: { member: Member; plan: MembershipPlan; currency: CurrencyCode; todayKey: string; onClose: () => void; onUpdate: (patch: Partial<Member>) => void }) {
  const max = plan.policy.pauseMaxWeeks
  const [weeks, setWeeks] = React.useState(String(Math.min(2, max)))
  const [override, setOverride] = React.useState(!plan.policy.pause)
  const count = int(weeks, 1, max)
  const until = addDaysKey(todayKey, count * 7)
  const allowed = plan.policy.pause || override
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent size="sm">
        <DialogHeader divider>
          <DialogTitle>Pause {member.name.split(' ')[0]}’s plan</DialogTitle>
          <DialogDescription>{plan.policy.pause ? `No charges and no visits while paused.` : `${plan.name} doesn’t allow pausing.`}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4 py-4">
          {!plan.policy.pause ? (
            <label className="flex items-center justify-between gap-3 text-sm">
              Pause anyway, outside the policy
              <Switch checked={override} onCheckedChange={setOverride} aria-label="Pause anyway" />
            </label>
          ) : null}
          {allowed ? (
            <>
              <Field label="How long" description="Up to a year.">
                {(control) => <Input {...control} inputMode="numeric" suffix="weeks" value={weeks} onChange={(event) => setWeeks(event.target.value)} />}
              </Field>
              <p className="rounded-xl bg-surface-sunken px-3.5 py-2.5 text-sm text-muted">
                Paused from today until {dateWords(until)}. No charges and no visits in between; renewals carry on after.
              </p>
            </>
          ) : null}
        </DialogBody>
        <DialogFooter divider>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Back
          </Button>
          <Button
            size="sm"
            disabled={!allowed}
            onClick={() => {
              onUpdate({ status: 'paused', pausedFrom: todayKey, pausedUntil: until })
              toast.success(`Paused until ${dateWords(until)}`)
              onClose()
            }}
          >
            Pause {plural(count, 'week')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- cancel ---------- */

function CancelDialog({ member, plan, currency, todayKey, onClose, onUpdate }: { member: Member; plan: MembershipPlan; currency: CurrencyCode; todayKey: string; onClose: () => void; onUpdate: (patch: Partial<Member>) => void }) {
  const quote = cancelQuote(member, plan, todayKey)
  const [now, setNow] = React.useState(false)
  const [refund, setRefund] = React.useState(toMajor(quote.refund))
  const endsOn = now ? todayKey : quote.endsOn
  const amount = toMinor(refund)
  const confirm = () => {
    const refunds = amount > 0 ? [...(member.refunds ?? []), { on: todayKey, amount, reason: now && quote.endsOn !== todayKey ? 'Ended early by the team' : 'Cancelled' }] : member.refunds
    if (endsOn <= todayKey) onUpdate({ status: 'cancelled', endsOn: todayKey, cancelledOn: todayKey, refunds })
    else onUpdate({ status: 'cancelling', endsOn, cancelledOn: todayKey, refunds })
    toast.success(endsOn <= todayKey ? 'Membership ended' : `Ends on ${dateWords(endsOn)}`, { description: amount > 0 ? `${formatCurrency(amount, currency)} refunded to ${member.card.brand} •${member.card.last4}.` : undefined })
    onClose()
  }
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent size="md">
        <DialogHeader divider>
          <DialogTitle>Cancel {member.name.split(' ')[0]}’s membership</DialogTitle>
          <DialogDescription>Worked out from {plan.name}’s policies for today.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4 py-4">
          <ul className="flex list-none flex-col gap-1.5 rounded-xl bg-surface-sunken p-3.5 text-sm">
            {quote.reasons.map((reason) => (
              <li key={reason} className="flex gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
                {reason}
              </li>
            ))}
          </ul>
          {quote.endsOn > todayKey ? (
            <label className="flex items-start justify-between gap-3 text-sm">
              <span>
                <span className="block font-medium">End it today instead</span>
                <span className="block text-xs text-muted">Outside the policy: no more charges or visits from today.</span>
              </span>
              <Switch checked={now} onCheckedChange={setNow} aria-label="End it today" />
            </label>
          ) : null}
          <Field label="Refund" optional description={quote.refund > 0 ? `The policy gives ${formatCurrency(quote.refund, currency)}.` : 'The policy gives nothing back. Enter an amount to refund anyway.'}>
            {(control) => <Input {...control} inputMode="decimal" suffix={currency} value={refund} onChange={(event) => setRefund(event.target.value)} placeholder="0" />}
          </Field>
          <p className="text-sm text-muted">
            {endsOn <= todayKey ? 'Their membership ends today.' : `They stay a member until ${dateWords(endsOn)}${quote.chargesLeft > 0 && !now ? `, with ${plural(quote.chargesLeft, 'more charge')}` : ''}.`}
          </p>
        </DialogBody>
        <DialogFooter divider>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Keep it
          </Button>
          <Button size="sm" variant="danger" onClick={confirm}>
            {endsOn <= todayKey ? 'End membership' : `Cancel from ${dateWords(endsOn, false)}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- extra sessions ---------- */

function SessionsDialog({ member, plan, todayKey, onClose, onUpdate }: { member: Member; plan: MembershipPlan; todayKey: string; onClose: () => void; onUpdate: (patch: Partial<Member>) => void }) {
  const [count, setCount] = React.useState('1')
  const [one, many] = KIND_META[plan.kind].unit
  const n = int(count, 1, 50)
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent size="sm">
        <DialogHeader divider>
          <DialogTitle>Add {many}</DialogTitle>
          <DialogDescription>On top of the plan, for this period only. For a make-up session or a goodwill gesture.</DialogDescription>
        </DialogHeader>
        <DialogBody className="py-4">
          <Field label="How many">
            {(control) => <Input {...control} inputMode="numeric" value={count} onChange={(event) => setCount(event.target.value)} />}
          </Field>
        </DialogBody>
        <DialogFooter divider>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Back
          </Button>
          <Button
            size="sm"
            onClick={() => {
              onUpdate({ extra: [...(member.extra ?? []), { on: todayKey, sessions: n }] })
              toast.success(`${plural(n, one, many)} added`)
              onClose()
            }}
          >
            Add {plural(n, one, many)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- card ---------- */

function CardDialog({ member, onClose, onUpdate }: { member: Member; onClose: () => void; onUpdate: (patch: Partial<Member>) => void }) {
  const [brand, setBrand] = React.useState(member.card.brand)
  const [last4, setLast4] = React.useState('')
  const valid = /^\d{4}$/.test(last4)
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent size="sm">
        <DialogHeader divider>
          <DialogTitle>Update the card</DialogTitle>
          <DialogDescription>Taken on the card reader. Future charges go to the new card.</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid grid-cols-2 gap-4 py-4">
          <Field label="Card">
            <Select value={brand} onValueChange={setBrand}>
              <SelectTrigger aria-label="Card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {['Visa', 'Mastercard', 'Amex', 'Discover', 'Card'].map((entry) => (
                  <SelectItem key={entry} value={entry}>
                    {entry}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Last 4 digits">
            {(control) => <Input {...control} inputMode="numeric" maxLength={4} value={last4} onChange={(event) => setLast4(event.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="4242" />}
          </Field>
        </DialogBody>
        <DialogFooter divider>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Back
          </Button>
          <Button
            size="sm"
            disabled={!valid}
            onClick={() => {
              onUpdate({ card: { brand, last4 }, ...(member.status === 'past_due' ? { status: 'active' as const, failedOn: undefined } : {}) })
              toast.success('Card updated', { description: member.status === 'past_due' ? 'The missed payment went through on the new card.' : undefined })
              onClose()
            }}
          >
            Save card
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
