'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, CalendarDays, Check, ChevronLeft, ChevronRight, Clock, Minus, Plus, ShieldCheck, Undo2, Users } from 'lucide-react'

import { sendToGuests } from '@/components/dashboard/bookings/message-composer'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/components/ui/toaster'
import { useBookingLedger } from '@/hooks/use-booking-ledger'
import { useMessageTemplates } from '@/hooks/use-message-templates'
import { useActivityOverrides } from '@/hooks/use-pricing-override'
import { usePricing } from '@/hooks/use-pricing'
import { applyPricingOverride } from '@/lib/activity-overrides'
import { changeBooking, type RepricedTickets } from '@/lib/booking-ledger'
import { changesOf } from '@/lib/booking-policy'
import { priceBooking, unitPrice, type PriceContext } from '@/lib/price-engine'
import { cn, currencySymbol, formatCurrency, formatDateLong, formatTime } from '@/lib/utils'
import type { Activity, Booking } from '@/types'

/* ==========================================================================
   RESCHEDULE
   Left: the business's activities, the booked one marked. Right: the same
   steps a guest sees (day, time, who is coming), then the price for this
   booking on that day, which the team can keep, match to what the guest
   paid, or set by hand. What the guest already paid counts toward the new
   total: a cheaper move is refunded, a dearer one leaves a balance to pay.
   ========================================================================== */

export interface RescheduleSlot {
  departureId: string
  startsAt: string
  seatsLeft: number
  capacity: number
  booked: number
  priceMultiplier?: number
}

type PriceMode = RepricedTickets['mode']
const STRIP = 5
const MONTH = new Intl.DateTimeFormat('en-US', { month: 'short' })
const WEEKDAY = new Intl.DateTimeFormat('en-US', { weekday: 'short' })

const keyOf = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const dateOf = (key: string) => new Date(`${key}T12:00:00`)
function addDays(key: string, days: number): string {
  const date = dateOf(key)
  date.setDate(date.getDate() + days)
  return keyOf(date)
}

/** A money box typed in whole units and cents, kept as minor units. Holds its own text while typing. */
function MoneyInput({ value, onValueChange, symbol, label }: { value: number; onValueChange: (minor: number) => void; symbol: string; label: string }) {
  const [text, setText] = React.useState(() => String(value / 100))
  React.useEffect(() => {
    setText((current) => (Math.round((Number(current) || 0) * 100) === value ? current : String(value / 100)))
  }, [value])
  return (
    <Input
      aria-label={label}
      size="sm"
      type="text"
      inputMode="decimal"
      className="w-28"
      leftIcon={<span className="text-xs text-subtle">{symbol}</span>}
      value={text}
      onChange={(event) => {
        const next = event.target.value.replace(/[^\d.]/g, '')
        setText(next)
        onValueChange(Math.max(0, Math.round((Number(next) || 0) * 100)))
      }}
    />
  )
}

export function RescheduleClient({
  tenant,
  booking,
  bookedActivity,
  bookedDeparture,
  customer,
  activities,
  slots,
  nowIso,
}: {
  tenant: { id: string; slug: string; name: string }
  booking: Booking
  bookedActivity: Activity
  bookedDeparture: { id: string; startsAt: string; endsAt: string }
  customer: { firstName: string; lastName: string; email: string; phone: string }
  activities: Activity[]
  slots: Record<string, RescheduleSlot[]>
  nowIso: string
}) {
  const router = useRouter()
  const ledger = useBookingLedger(tenant.slug)
  const pricing = usePricing(tenant.slug)
  const overrides = useActivityOverrides()
  const { templates } = useMessageTemplates(tenant.id)
  const currency = booking.currency

  // Where the booking is now: an earlier move counts.
  const change = ledger.changes[booking.reference]
  const current = {
    activityId: change?.activityId ?? bookedActivity.id,
    departureId: change?.movedTo?.departureId ?? bookedDeparture.id,
    startsAt: change?.movedTo?.startsAt ?? bookedDeparture.startsAt,
    party: change?.party ?? booking.partySize,
  }
  const currentActivity = activities.find((entry) => entry.id === current.activityId) ?? bookedActivity

  // What the guest's tickets came to, and the rest of the booking (add-ons, fees, taxes, discounts) that stays as booked.
  const bookedTickets = booking.lineItems.filter((item) => item.kind === 'ticket')
  const paidTicketsTotal = change?.repriced?.tickets ?? bookedTickets.reduce((sum, item) => sum + item.total, 0)
  const currentTotal = change?.repriced?.total ?? booking.total
  const otherCharges = currentTotal - paidTicketsTotal
  const paid = booking.amountPaid - (change?.repriced?.refunded ?? 0)
  /** What the guest paid for one ticket of a tier, by its id or its name. */
  const paidPer = (tierId: string, label: string): number | undefined => {
    const lines = change?.repriced?.lines ?? bookedTickets.map((item) => ({ tierId: item.tierId ?? '', label: item.label, quantity: item.quantity, unitPrice: item.unitPrice }))
    return (lines.find((line) => line.tierId === tierId) ?? lines.find((line) => line.label === label))?.unitPrice
  }

  const [activityId, setActivityId] = React.useState(current.activityId)
  const [dayKey, setDayKey] = React.useState(current.startsAt.slice(0, 10))
  const [stripStart, setStripStart] = React.useState(() => {
    const today = nowIso.slice(0, 10)
    const day = current.startsAt.slice(0, 10)
    return day < today ? today : day
  })
  const [picked, setPicked] = React.useState<string | null>(current.departureId)
  const [qty, setQty] = React.useState<Record<string, number>>({})
  const [mode, setMode] = React.useState<PriceMode>('day')
  const [custom, setCustom] = React.useState<Record<string, number>>({})
  const [chargeFee, setChargeFee] = React.useState(false)
  const [notify, setNotify] = React.useState(true)
  const [saving, setSaving] = React.useState(false)
  const dateInput = React.useRef<HTMLInputElement>(null)

  const source = activities.find((entry) => entry.id === activityId) ?? currentActivity
  const activity = React.useMemo(() => applyPricingOverride(source, overrides[source.id]), [source, overrides])
  const ownActivity = activity.id === current.activityId
  const tiers = activity.priceTiers
  const today = nowIso.slice(0, 10)

  // A new activity starts from the booking's own tickets where it can, otherwise the whole party on its first ticket.
  React.useEffect(() => {
    const next: Record<string, number> = {}
    if (activity.id === current.activityId) {
      const lines = change?.repriced?.lines ?? bookedTickets.map((item) => ({ tierId: item.tierId ?? '', label: item.label, quantity: item.quantity }))
      for (const tier of activity.priceTiers) {
        const line = lines.find((entry) => entry.tierId === tier.id) ?? lines.find((entry) => entry.label === tier.label)
        if (line) next[tier.id] = line.quantity
      }
    }
    if (Object.values(next).every((count) => !count) && activity.priceTiers[0]) {
      const first = activity.priceTiers[0]
      next[first.id] = activity.kind === 'charter' ? 1 : Math.min(first.maxQuantity || current.party, current.party)
    }
    setQty(next)
    setCustom({})
    setMode('day')
    if (activity.id !== current.activityId) setPicked(null)
    else setPicked(current.departureId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activity.id])

  const party = tiers.reduce((sum, tier) => sum + (qty[tier.id] ?? 0) * (tier.countsTowardCapacity === false ? 0 : (tier.seats ?? 1)), 0)
  const headcount = tiers.reduce((sum, tier) => sum + (qty[tier.id] ?? 0), 0)
  const rows = slots[activity.id] ?? []
  /** Seats a time has for this booking: what's left after other changes, plus this booking's own where it sits now. */
  const room = (row: RescheduleSlot) => Math.max(0, row.seatsLeft - (ledger.delta[row.departureId] ?? 0)) + (row.departureId === current.departureId ? current.party : 0)
  const ctxFor = (row: RescheduleSlot): PriceContext => ({
    startsAt: row.startsAt,
    nowIso,
    capacity: row.capacity,
    booked: row.booked,
    priceMultiplier: row.priceMultiplier,
    businessRules: pricing.rules,
    guests: Math.max(1, headcount),
  })
  const lead = tiers.find((tier) => tier.price > 0) ?? tiers[0]
  const rowsByDay = React.useMemo(() => {
    const map = new Map<string, RescheduleSlot[]>()
    for (const row of rows) {
      if (row.startsAt <= nowIso) continue
      const key = row.startsAt.slice(0, 10)
      const list = map.get(key)
      if (list) list.push(row)
      else map.set(key, [row])
    }
    return map
  }, [rows, nowIso])
  const fromPrice = (key: string): number | null => {
    const list = rowsByDay.get(key)
    if (!list || !lead) return null
    return Math.min(...list.map((row) => unitPrice(activity, lead.id, ctxFor(row))))
  }

  const times = rowsByDay.get(dayKey) ?? []
  const choice = rows.find((row) => row.departureId === picked)
  const fits = choice ? room(choice) >= party : false

  // The day's price for each ticket at the chosen time.
  const dayPer = (tierId: string): number => (choice ? unitPrice(activity, tierId, ctxFor(choice)) : (tiers.find((tier) => tier.id === tierId)?.price ?? 0))
  const lines = tiers.filter((tier) => (qty[tier.id] ?? 0) > 0)
  const dayTickets = choice
    ? priceBooking({ ...ctxFor(choice), activity, lines: lines.map((tier) => ({ tierId: tier.id, qty: qty[tier.id] ?? 0 })), party: activity.kind === 'charter' ? current.party : undefined }).subtotalTickets
    : lines.reduce((sum, tier) => sum + tier.price * (qty[tier.id] ?? 0), 0)
  const perTicket = (tierId: string, label: string): number =>
    mode === 'custom' ? (custom[tierId] ?? dayPer(tierId)) : mode === 'kept' ? (paidPer(tierId, label) ?? dayPer(tierId)) : dayPer(tierId)
  const tickets = mode === 'day' ? dayTickets : lines.reduce((sum, tier) => sum + perTicket(tier.id, tier.label) * (qty[tier.id] ?? 0), 0)

  const moved = picked !== current.departureId
  // The activity's move fee, with the defaults filled in as everywhere else.
  const moveFee = changesOf(activity).rescheduleFee
  const fee = moved && chargeFee ? moveFee : 0
  const newTotal = Math.max(0, otherCharges + tickets + fee)
  const difference = newTotal - paid
  const bookedHeadcount = (change?.repriced?.lines.map((line) => line.quantity) ?? bookedTickets.map((item) => item.quantity)).reduce((sum, count) => sum + count, 0)
  const changedTickets = lines.some((tier) => (qty[tier.id] ?? 0) !== (paidQty(tier.id, tier.label) ?? 0)) || headcount !== bookedHeadcount
  const changed = moved || changedTickets || activity.id !== current.activityId || newTotal !== currentTotal
  const money = (minor: number) => formatCurrency(minor, currency, { decimals: minor % 100 !== 0 })
  const symbol = currencySymbol(currency)
  const freeHours = activity.cancellationPolicy?.freeCancellationHours ?? 0

  function paidQty(tierId: string, label: string): number | undefined {
    if (!ownActivity) return undefined
    const source = change?.repriced?.lines ?? bookedTickets.map((item) => ({ tierId: item.tierId ?? '', label: item.label, quantity: item.quantity }))
    return (source.find((line) => line.tierId === tierId) ?? source.find((line) => line.label === label))?.quantity
  }

  const pickDay = (key: string) => {
    setDayKey(key)
    const list = rowsByDay.get(key) ?? []
    // Keep the same start time when the new day has it; otherwise the first time with room.
    const sameTime = list.find((row) => row.startsAt.slice(11, 16) === (choice?.startsAt ?? current.startsAt).slice(11, 16) && room(row) >= party)
    setPicked((sameTime ?? list.find((row) => room(row) >= party) ?? null)?.departureId ?? null)
  }

  const save = () => {
    if (!choice || !fits || !changed || headcount === 0) return
    setSaving(true)
    const repriced: RepricedTickets = {
      mode,
      lines: lines.map((tier) => ({ tierId: tier.id, label: tier.label, quantity: qty[tier.id] ?? 0, unitPrice: perTicket(tier.id, tier.label) })),
      tickets,
      total: newTotal,
      refunded: (change?.repriced?.refunded ?? 0) + Math.max(0, -difference),
    }
    const what = [
      activity.id !== current.activityId ? `Moved to ${activity.name}` : null,
      moved ? `${formatDateLong(new Date(choice.startsAt))} at ${formatTime(choice.startsAt)}` : null,
      party !== current.party ? `${party} guests (was ${current.party})` : null,
      newTotal !== currentTotal ? `total ${money(newTotal)} (was ${money(currentTotal)})` : null,
      difference < 0 ? `${money(-difference)} refunded` : difference > 0 ? `${money(difference)} to pay` : null,
    ].filter(Boolean).join(' · ')
    changeBooking(
      tenant.slug,
      booking.reference,
      { fromDepartureId: bookedDeparture.id, fromStartsAt: bookedDeparture.startsAt, fromParty: booking.partySize },
      {
        ...(moved || activity.id !== current.activityId ? { movedTo: { departureId: choice.departureId, startsAt: choice.startsAt }, moves: (change?.moves ?? 0) + 1 } : {}),
        party,
        activityId: activity.id === bookedActivity.id ? undefined : activity.id,
        repriced,
        ...(fee > 0 ? { fee: (change?.fee ?? 0) + fee } : {}),
      },
      { by: 'staff', what },
    )
    const template = templates.find((entry) => entry.key === 'rescheduled')
    if (notify && template) {
      sendToGuests(
        [{ reference: booking.reference, bookingId: booking.id, firstName: customer.firstName, lastName: customer.lastName, email: customer.email, phone: customer.phone, activityName: activity.name, startsAt: choice.startsAt, meetingPoint: activity.meetingPoint, party }],
        { tenantSlug: tenant.slug, business: tenant.name, subject: template.subject, body: template.body },
      )
    }
    toast.success(`${booking.reference} rescheduled`, { description: `${what}${notify ? '. The guest has been told.' : '.'}` })
    router.push(`/dashboard/bookings/${booking.id}`)
  }

  const stripDays = Array.from({ length: STRIP }, (_, index) => addDays(stripStart, index))

  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-3xl text-sm text-muted">
        Pick the new activity, time and tickets, and the price for this booking that day. What the guest already paid counts toward it: a cheaper move is refunded to their card, a dearer one leaves a balance for them to pay.
      </p>

      <div className="grid items-start gap-6 content-lg:grid-cols-[minmax(0,1fr)_26rem] content-xl:grid-cols-[minmax(0,1fr)_28rem]">
        {/* ---------------- left: now, and the activities ---------------- */}
        <div className="flex min-w-0 flex-col gap-5">
          <section aria-label="Booked now" className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-xs font-semibold tracking-wide text-subtle uppercase">Booked now</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <p className="truncate text-sm font-semibold text-foreground">{currentActivity.name}</p>
                <p className="text-sm text-muted">{formatDateLong(new Date(current.startsAt))} · {formatTime(current.startsAt)}</p>
              </div>
              <div>
                <p className="text-xs text-subtle">Guests</p>
                <p className="text-sm font-medium text-foreground tabular-nums">{current.party}</p>
              </div>
              <div>
                <p className="text-xs text-subtle">Total · paid</p>
                <p className="text-sm font-medium text-foreground tabular-nums">{money(currentTotal)} · <span className="text-success">{money(paid)}</span></p>
              </div>
            </div>
          </section>

          <section>
            <h2 className="font-display text-base font-semibold text-foreground">Choose an activity</h2>
            <ul className="mt-3 flex list-none flex-col gap-2 p-0">
              {activities.map((entry) => {
                const on = entry.id === activity.id
                return (
                  <li key={entry.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => setActivityId(entry.id)}
                      className={cn(
                        'flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-sm transition-all',
                        on ? 'border-primary bg-primary-soft/40 shadow-sm ring-1 ring-primary/20' : 'border-line bg-surface hover:border-line-strong hover:shadow-sm',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <span aria-hidden="true" className={cn('grid size-5 shrink-0 place-items-center rounded-full border', on ? 'border-primary bg-primary text-on-primary' : 'border-line-strong')}>
                          {on ? <Check className="size-3" /> : null}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-foreground">{entry.name}</span>
                          <span className="block truncate text-xs text-subtle">
                            From {money(Math.min(...entry.priceTiers.filter((tier) => tier.price > 0).map((tier) => tier.price), entry.priceTiers[0]?.price ?? 0))}
                            {(slots[entry.id] ?? []).length > 0 ? ` · ${(slots[entry.id] ?? []).length} times in the next 90 days` : ' · no times coming up'}
                          </span>
                        </span>
                      </span>
                      {entry.id === current.activityId ? <span className="shrink-0 text-xs text-muted">Current activity</span> : null}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        </div>

        {/* ---------------- right: the booking card ---------------- */}
        <section aria-label="New time and price" className="overflow-hidden rounded-3xl border border-line bg-surface shadow-lg shadow-black/[0.04] content-lg:sticky content-lg:top-20">
          <header className="flex items-end justify-between gap-3 border-b border-line-subtle bg-gradient-to-br from-primary-soft/50 via-surface to-surface px-6 py-5">
            <div>
              <p className="text-[0.6875rem] font-semibold tracking-[0.14em] text-subtle uppercase">From</p>
              <p className="mt-1 flex items-baseline gap-1.5">
                <span className="font-display text-3xl font-semibold tracking-tight text-foreground tabular-nums">{money(fromPrice(dayKey) ?? lead?.price ?? 0)}</span>
                <span className="text-sm text-muted">{activity.kind === 'charter' ? 'per group' : 'per person'}</span>
              </p>
            </div>
            {freeHours > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1.5 text-xs font-semibold text-success">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                Free cancellation
              </span>
            ) : null}
          </header>

          <div className="flex flex-col gap-6 px-6 py-5">
            {/* 1. date */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">1 · Choose a date</h3>
                <div className="flex items-center gap-0.5">
                  <IconButton size="sm" variant="ghost" aria-label="Earlier days" disabled={stripStart <= today} onClick={() => setStripStart(addDays(stripStart, -STRIP) < today ? today : addDays(stripStart, -STRIP))}>
                    <ChevronLeft />
                  </IconButton>
                  <IconButton size="sm" variant="ghost" aria-label="Later days" onClick={() => setStripStart(addDays(stripStart, STRIP))}>
                    <ChevronRight />
                  </IconButton>
                  <span className="relative">
                    <IconButton size="sm" variant="ghost" aria-label="Pick a date" onClick={() => dateInput.current?.showPicker?.()}>
                      <CalendarDays />
                    </IconButton>
                    <input
                      ref={dateInput}
                      type="date"
                      tabIndex={-1}
                      aria-hidden="true"
                      min={today}
                      value={dayKey}
                      onChange={(event) => {
                        if (!event.target.value) return
                        setStripStart(event.target.value)
                        pickDay(event.target.value)
                      }}
                      className="pointer-events-none absolute inset-0 opacity-0"
                    />
                  </span>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-5 gap-2">
                {stripDays.map((key) => {
                  const price = fromPrice(key)
                  const open = (rowsByDay.get(key) ?? []).some((row) => room(row) >= party)
                  const on = key === dayKey
                  const date = dateOf(key)
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={on}
                      disabled={price === null}
                      onClick={() => pickDay(key)}
                      className={cn(
                        'flex flex-col items-center rounded-2xl border px-1 py-2.5 transition-all',
                        on ? 'border-primary bg-primary text-on-primary shadow-md shadow-primary/25' : price === null ? 'cursor-not-allowed border-line-subtle text-faint' : 'border-line hover:-translate-y-0.5 hover:border-line-strong hover:shadow-sm',
                      )}
                    >
                      <span className={cn('text-[0.6875rem] font-semibold tracking-wide uppercase', on ? 'text-on-primary/80' : 'text-subtle')}>{WEEKDAY.format(date)}</span>
                      <span className="font-display text-xl leading-tight font-semibold tabular-nums">{date.getDate()}</span>
                      <span className={cn('text-[0.6875rem]', on ? 'text-on-primary/80' : 'text-subtle')}>{MONTH.format(date)}</span>
                      <span className={cn('mt-1.5 rounded-lg px-1.5 py-0.5 text-[0.6875rem] font-semibold tabular-nums', on ? 'bg-white/20' : price === null ? '' : open ? 'bg-surface-sunken text-foreground' : 'bg-surface-sunken text-faint line-through')}>
                        {price === null ? '—' : money(price)}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 2. time */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">2 · Choose a time</h3>
                <span className="text-xs text-subtle">{times.length} {times.length === 1 ? 'departure' : 'departures'}</span>
              </div>
              {times.length === 0 ? (
                <p className="mt-3 rounded-xl bg-surface-sunken px-3 py-2.5 text-sm text-muted">{activity.name} isn&rsquo;t running on {formatDateLong(dateOf(dayKey))}. Pick another day.</p>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {times.map((row) => {
                    const left = room(row)
                    const ok = left >= party
                    const on = row.departureId === picked
                    const isCurrent = row.departureId === current.departureId
                    return (
                      <button
                        key={row.departureId}
                        type="button"
                        aria-pressed={on}
                        disabled={!ok}
                        onClick={() => setPicked(row.departureId)}
                        className={cn(
                          'rounded-2xl border px-3.5 py-2.5 text-left transition-all',
                          on ? 'border-primary bg-primary text-on-primary shadow-md shadow-primary/25' : ok ? 'border-line hover:border-line-strong hover:shadow-sm' : 'cursor-not-allowed border-line-subtle text-faint',
                        )}
                      >
                        <span className="flex items-center gap-1.5 text-base font-semibold tabular-nums">
                          <Clock className={cn('size-4', on ? 'text-on-primary/80' : 'text-faint')} aria-hidden="true" />
                          {formatTime(row.startsAt)}
                        </span>
                        <span className={cn('mt-0.5 block text-xs font-medium', on ? 'text-on-primary/80' : !ok ? 'text-faint' : left <= 4 ? 'text-warning' : 'text-subtle')}>
                          {isCurrent ? 'Booked now · ' : ''}
                          {ok ? `${left} ${left === 1 ? 'seat' : 'seats'}` : 'No room'}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* 3. who */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">3 · Who is coming</h3>
                {choice ? (
                  <span className={cn('text-xs font-medium', fits ? (room(choice) - party <= 4 ? 'text-warning' : 'text-subtle') : 'text-danger')}>
                    {fits ? `${room(choice) - party} seats left after this` : `Only ${room(choice)} seats at this time`}
                  </span>
                ) : null}
              </div>
              <div className="mt-3 divide-y divide-line-subtle rounded-2xl border border-line">
                {tiers.map((tier) => {
                  const count = qty[tier.id] ?? 0
                  return (
                    <div key={tier.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-foreground">{tier.label}</span>
                        <span className="block text-xs text-subtle tabular-nums">{money(perTicket(tier.id, tier.label))}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <IconButton type="button" size="sm" variant="outline" aria-label={`Fewer ${tier.label}`} disabled={count <= 0} onClick={() => setQty({ ...qty, [tier.id]: count - 1 })}>
                          <Minus />
                        </IconButton>
                        <span className="w-6 text-center text-sm font-semibold tabular-nums">{count}</span>
                        <IconButton type="button" size="sm" variant="outline" aria-label={`More ${tier.label}`} disabled={tier.maxQuantity > 0 && count >= tier.maxQuantity} onClick={() => setQty({ ...qty, [tier.id]: count + 1 })}>
                          <Plus />
                        </IconButton>
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* 4. price */}
            <div>
              <h3 className="text-sm font-semibold text-foreground">4 · Price for this booking</h3>
              <p className="mt-0.5 text-xs text-subtle">Only this booking changes. The activity&rsquo;s prices for everyone else stay as they are.</p>
              <Segmented<PriceMode>
                className="mt-3 w-full"
                label="Price for this booking"
                size="sm"
                value={mode}
                onValueChange={(next) => {
                  if (next === 'custom' && Object.keys(custom).length === 0) {
                    setCustom(Object.fromEntries(tiers.map((tier) => [tier.id, perTicket(tier.id, tier.label)])))
                  }
                  setMode(next)
                }}
                options={[
                  { value: 'day', label: 'This day’s price' },
                  ...(ownActivity ? [{ value: 'kept' as const, label: 'What they paid' }] : []),
                  { value: 'custom', label: 'Set a price' },
                ]}
              />
              {mode === 'custom' ? (
                <div className="mt-3 flex flex-col gap-2 rounded-2xl border border-primary/30 bg-primary-soft/20 p-3">
                  {(lines.length > 0 ? lines : tiers).map((tier) => (
                    <div key={tier.id} className="flex items-center justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-foreground">{tier.label}</span>
                        <span className="block text-xs text-subtle">
                          Day&rsquo;s price {money(dayPer(tier.id))}
                          {ownActivity && paidPer(tier.id, tier.label) !== undefined ? ` · paid ${money(paidPer(tier.id, tier.label)!)}` : ''}
                        </span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <MoneyInput label={`${tier.label} price per ticket`} symbol={symbol} value={custom[tier.id] ?? dayPer(tier.id)} onValueChange={(minor) => setCustom({ ...custom, [tier.id]: minor })} />
                        <span className="text-xs text-subtle">each</span>
                      </span>
                    </div>
                  ))}
                  <button type="button" onClick={() => setCustom(Object.fromEntries(tiers.map((tier) => [tier.id, dayPer(tier.id)])))} className="inline-flex items-center gap-1 self-start text-xs font-medium text-primary hover:underline">
                    <Undo2 className="size-3" aria-hidden="true" />
                    Back to the day&rsquo;s price
                  </button>
                </div>
              ) : mode === 'kept' ? (
                <p className="mt-2 text-xs text-subtle">The guest keeps the price per ticket they booked at, whatever this day costs.</p>
              ) : null}
            </div>

            {/* summary */}
            <div className="rounded-2xl bg-surface-sunken p-4">
              <div className="flex flex-col gap-2 text-sm">
                {lines.map((tier) => (
                  <div key={tier.id} className="flex justify-between gap-3">
                    <span className="text-muted">
                      {tier.label} <span className="text-subtle">{qty[tier.id]} × {money(perTicket(tier.id, tier.label))}</span>
                    </span>
                    <span className="text-foreground tabular-nums">{money(mode === 'day' && lines.length === 1 ? dayTickets : perTicket(tier.id, tier.label) * (qty[tier.id] ?? 0))}</span>
                  </div>
                ))}
                {mode === 'day' && lines.length > 1 && dayTickets !== lines.reduce((sum, tier) => sum + dayPer(tier.id) * (qty[tier.id] ?? 0), 0) ? (
                  <div className="flex justify-between gap-3 text-muted">
                    <span>Group and day adjustments</span>
                    <span className="tabular-nums">{money(dayTickets - lines.reduce((sum, tier) => sum + dayPer(tier.id) * (qty[tier.id] ?? 0), 0))}</span>
                  </div>
                ) : null}
                {otherCharges !== 0 ? (
                  <div className="flex justify-between gap-3 text-muted">
                    <span>Add-ons, fees and taxes as booked</span>
                    <span className="tabular-nums">{otherCharges < 0 ? `−${money(-otherCharges)}` : money(otherCharges)}</span>
                  </div>
                ) : null}
                {fee > 0 ? (
                  <div className="flex justify-between gap-3 text-muted">
                    <span>Move fee</span>
                    <span className="tabular-nums">{money(fee)}</span>
                  </div>
                ) : null}
              </div>
              <div className="my-3 h-px bg-line-subtle" />
              <div className="flex items-end justify-between gap-3">
                <span>
                  <span className="block text-[0.6875rem] font-semibold tracking-[0.14em] text-subtle uppercase">New total</span>
                  <span className="block text-xs text-subtle">{headcount} {headcount === 1 ? 'ticket' : 'tickets'} · was {money(currentTotal)}</span>
                </span>
                <span className="font-display text-2xl font-semibold tracking-tight text-foreground tabular-nums">{formatCurrency(newTotal, currency, { decimals: true })}</span>
              </div>
              <div className="mt-3 flex flex-col gap-1.5 border-t border-line-subtle pt-3 text-sm">
                <div className="flex justify-between gap-3 text-muted">
                  <span>Already paid</span>
                  <span className="text-success tabular-nums">−{money(paid)}</span>
                </div>
                <div className={cn('flex items-center justify-between gap-3 rounded-xl px-3 py-2 font-semibold', difference < 0 ? 'bg-success-soft text-success' : difference > 0 ? 'bg-warning-soft text-warning' : 'bg-surface text-muted')}>
                  <span>{difference < 0 ? 'Refund to their card' : difference > 0 ? 'Guest pays the difference' : 'Nothing to pay or refund'}</span>
                  <span className="tabular-nums">{difference === 0 ? money(0) : money(Math.abs(difference))}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {moved && moveFee > 0 ? (
                <label className="flex items-start justify-between gap-3 rounded-xl border border-line px-3.5 py-2.5">
                  <span>
                    <span className="block text-sm font-medium">Charge the move fee</span>
                    <span className="block text-xs text-subtle">{money(moveFee)}, as the activity&rsquo;s rules say. Leave off when the move is your call.</span>
                  </span>
                  <Switch checked={chargeFee} onCheckedChange={setChargeFee} aria-label="Charge the move fee" />
                </label>
              ) : null}
              <label className="flex items-start justify-between gap-3 rounded-xl border border-line px-3.5 py-2.5">
                <span>
                  <span className="block text-sm font-medium">Tell the guest</span>
                  <span className="block text-xs text-subtle">Sends &ldquo;Booking moved&rdquo; with the new time{difference > 0 ? ' and a link to pay the difference' : ''}.</span>
                </span>
                <Switch checked={notify} onCheckedChange={setNotify} aria-label="Tell the guest" />
              </label>
            </div>

            <Button size="lg" className="h-12 w-full rounded-2xl text-base" rightIcon={<ArrowRight />} disabled={!choice || !fits || !changed || headcount === 0 || saving} onClick={save}>
              {!choice ? 'Pick a time' : !fits ? 'Not enough seats' : !changed ? 'Nothing changed yet' : difference < 0 ? `Reschedule and refund ${money(-difference)}` : difference > 0 ? `Reschedule · ${money(difference)} to pay` : 'Reschedule booking'}
            </Button>
            <p className="-mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-subtle">
              <Users className="size-3.5" aria-hidden="true" />
              {party} {party === 1 ? 'seat' : 'seats'} move{party === 1 ? 's' : ''} to the new time; the old ones go back on sale.
            </p>
            {freeHours > 0 ? (
              <Badge variant="neutral" size="sm" className="self-center">Free cancellation up to {freeHours}h before</Badge>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  )
}
