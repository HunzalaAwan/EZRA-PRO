'use client'

import * as React from 'react'
import {
  AlertCircle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  GanttChart,
  Hourglass,
  MessageSquare,
  Users,
} from 'lucide-react'

import type { BookingRow } from '@/lib/demo'
import type { Activity, CurrencyCode } from '@/types'
import { ACTIVITY_COLOR_VAR } from '@/components/charts/chart-container'
import { addDays, cn, formatCurrency, formatNumber, fromDateKey, startOfWeek, toDateKey } from '@/lib/utils'
import { Avatar } from '@/components/ui/avatar'
import { StatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Switch } from '@/components/ui/switch'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

/* ==========================================================================
   THE BOOKINGS CALENDAR
   Three ways to see the same bookings beside the list:
   - Month: how full each day is, the time slots on it, and the chosen day's agenda.
   - Week: a time grid, one column a day, each time slot a block.
   - Day: a timeline, one row per activity, so clashes and gaps show at a glance.
   Every block is a time slot (a departure); opening one lists its bookings.
   ========================================================================== */

export type BookingsLayout = 'list' | 'month' | 'week' | 'day'
export type CalendarLayout = Exclude<BookingsLayout, 'list'>

const CANCELLED = new Set(['cancelled', 'refunded', 'no_show'])
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const keyOf = (date: Date) => toDateKey(date)
const shift = (dayKey: string, days: number) => keyOf(addDays(fromDateKey(dayKey), days))

/** The days a layout shows around a day: the whole weeks of its month, its week, or the day. */
export function calendarRange(layout: CalendarLayout, anchor: string): { from: string; to: string } {
  if (layout === 'day') return { from: anchor, to: anchor }
  if (layout === 'week') {
    const from = keyOf(startOfWeek(fromDateKey(anchor)))
    return { from, to: shift(from, 6) }
  }
  const first = fromDateKey(anchor)
  first.setDate(1)
  const from = keyOf(startOfWeek(first))
  return { from, to: shift(from, 41) }
}

/** Moves a layout one step: a month, a week or a day. */
export function stepAnchor(layout: CalendarLayout, anchor: string, by: -1 | 1): string {
  if (layout === 'day') return shift(anchor, by)
  if (layout === 'week') return shift(anchor, 7 * by)
  const date = fromDateKey(anchor)
  return keyOf(new Date(date.getFullYear(), date.getMonth() + by, 1))
}

/* --------------------------------------------------------------------------
   Time slots: the bookings on one departure, with what the desk cares about.
   -------------------------------------------------------------------------- */

export interface CalendarSlot {
  id: string
  activity: Activity
  dayKey: string
  startsAt: string
  /** Minutes after midnight. */
  start: number
  /** Minutes after midnight, at most the end of the day. */
  end: number
  /** Every booking on it, live ones first. */
  rows: BookingRow[]
  bookings: number
  guests: number
  capacity: number
  revenue: number
  pending: number
  owing: number
  cancelled: number
}

const minutesOf = (iso: string) => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16))

function buildSlots(rows: BookingRow[], showCancelled: boolean): Map<string, CalendarSlot[]> {
  const bySlot = new Map<string, CalendarSlot>()
  for (const row of rows) {
    const { departure, activity, booking } = row
    const id = `${departure.id}|${departure.startsAt}`
    let slot = bySlot.get(id)
    if (!slot) {
      const start = minutesOf(departure.startsAt)
      const fromTimes = minutesOf(departure.endsAt) - minutesOf(departure.startsAt)
      const length = activity.durationMinutes > 0 ? activity.durationMinutes : fromTimes > 0 ? fromTimes : 60
      slot = {
        id,
        activity,
        dayKey: departure.startsAt.slice(0, 10),
        startsAt: departure.startsAt,
        start,
        end: Math.min(24 * 60, start + Math.max(length, 30)),
        rows: [],
        bookings: 0,
        guests: 0,
        capacity: departure.capacity,
        revenue: 0,
        pending: 0,
        owing: 0,
        cancelled: 0,
      }
      bySlot.set(id, slot)
    }
    slot.rows.push(row)
    if (CANCELLED.has(booking.status)) {
      slot.cancelled += 1
      continue
    }
    slot.bookings += 1
    slot.guests += booking.partySize
    slot.revenue += booking.total
    if (booking.status === 'pending') slot.pending += 1
    if (booking.total - booking.amountPaid > 0) slot.owing += 1
  }

  const byDay = new Map<string, CalendarSlot[]>()
  for (const slot of bySlot.values()) {
    if (slot.bookings === 0 && !showCancelled) continue
    slot.rows.sort((a, b) => Number(CANCELLED.has(a.booking.status)) - Number(CANCELLED.has(b.booking.status)) || a.customer.lastName.localeCompare(b.customer.lastName))
    const list = byDay.get(slot.dayKey) ?? []
    list.push(slot)
    byDay.set(slot.dayKey, list)
  }
  for (const list of byDay.values()) list.sort((a, b) => a.start - b.start || a.activity.name.localeCompare(b.activity.name))
  return byDay
}

/** Side-by-side lanes for slots that overlap, so none hides another. */
function laneOut(slots: CalendarSlot[]): { slot: CalendarSlot; lane: number; lanes: number }[] {
  const placed: { slot: CalendarSlot; lane: number; lanes: number }[] = []
  let cluster: { slot: CalendarSlot; lane: number; lanes: number }[] = []
  let clusterEnd = -1
  const laneEnds: number[] = []
  const close = () => {
    const lanes = Math.max(1, ...cluster.map((entry) => entry.lane + 1))
    for (const entry of cluster) entry.lanes = lanes
    placed.push(...cluster)
    cluster = []
    laneEnds.length = 0
  }
  for (const slot of [...slots].sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (cluster.length > 0 && slot.start >= clusterEnd) close()
    let lane = laneEnds.findIndex((end) => end <= slot.start)
    if (lane < 0) lane = laneEnds.length
    laneEnds[lane] = slot.end
    cluster.push({ slot, lane, lanes: 1 })
    clusterEnd = Math.max(clusterEnd, slot.end)
  }
  if (cluster.length > 0) close()
  return placed
}

const clockOf = (minutes: number) => {
  const h = Math.floor(minutes / 60) % 24
  const m = minutes % 60
  const suffix = h < 12 ? 'am' : 'pm'
  const hour = h % 12 === 0 ? 12 : h % 12
  return m === 0 ? `${hour}${suffix}` : `${hour}:${String(m).padStart(2, '0')}${suffix}`
}

const fullness = (slot: CalendarSlot) => (slot.capacity > 0 ? Math.min(1, slot.guests / slot.capacity) : 0)

const colorOf = (activity: Activity) => ACTIVITY_COLOR_VAR[activity.colorKey] ?? 'var(--primary)'

/* ==========================================================================
   THE CALENDAR
   ========================================================================== */

export interface BookingsCalendarProps {
  layout: CalendarLayout
  /** A day in the period shown. */
  anchor: string
  onAnchorChange: (dayKey: string) => void
  /** Jump to another layout on a day, e.g. a month's day to its timeline. */
  onLayoutChange: (layout: CalendarLayout, dayKey: string) => void
  /** The bookings after search and filters; the calendar keeps those in its period. */
  rows: BookingRow[]
  todayKey: string
  /** "HH:MM" now, for the line across today. */
  nowMinutes: number
  currency: CurrencyCode
  loading?: boolean
  onOpenBooking: (row: BookingRow) => void
  onMessage: (rows: BookingRow[]) => void
}

export function BookingsCalendar({
  layout,
  anchor,
  onAnchorChange,
  onLayoutChange,
  rows,
  todayKey,
  nowMinutes,
  currency,
  loading,
  onOpenBooking,
  onMessage,
}: BookingsCalendarProps) {
  const [showCancelled, setShowCancelled] = React.useState(false)
  const [openSlot, setOpenSlot] = React.useState<CalendarSlot | null>(null)
  const range = calendarRange(layout, anchor)

  const inRange = React.useMemo(
    () =>
      rows.filter((row) => {
        const day = row.departure.startsAt.slice(0, 10)
        return day >= range.from && day <= range.to
      }),
    [rows, range.from, range.to],
  )
  const slotsByDay = React.useMemo(() => buildSlots(inRange, showCancelled), [inRange, showCancelled])

  /* What the period adds up to, in the period's own words. */
  const totals = React.useMemo(() => {
    let bookings = 0
    let guests = 0
    let revenue = 0
    let slots = 0
    const periodFrom = layout === 'month' ? anchor.slice(0, 7) : null
    for (const [day, list] of slotsByDay) {
      if (periodFrom && day.slice(0, 7) !== periodFrom) continue
      for (const slot of list) {
        slots += 1
        bookings += slot.bookings
        guests += slot.guests
        revenue += slot.revenue
      }
    }
    return { bookings, guests, revenue, slots }
  }, [slotsByDay, layout, anchor])

  const title = (() => {
    const date = fromDateKey(anchor)
    if (layout === 'month') return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(date)
    if (layout === 'day') return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(date)
    const from = fromDateKey(range.from)
    const to = fromDateKey(range.to)
    const sameMonth = from.getMonth() === to.getMonth()
    const start = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(from)
    const end = new Intl.DateTimeFormat('en-US', sameMonth ? { day: 'numeric' } : { month: 'short', day: 'numeric' }).format(to)
    return `${start} – ${end}, ${to.getFullYear()}`
  })()

  const periodWord = layout === 'month' ? 'month' : layout === 'week' ? 'week' : 'day'
  const showsToday = todayKey >= range.from && todayKey <= range.to && (layout !== 'month' || todayKey.slice(0, 7) === anchor.slice(0, 7))

  return (
    <section aria-label={`Bookings calendar, ${title}`} className="flex min-w-0 flex-col gap-4">
      {/* ---------- the period, and the way through it ---------- */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex items-center gap-1.5">
          <Button variant="secondary" size="sm" onClick={() => onAnchorChange(todayKey)} disabled={showsToday && (layout !== 'day' || anchor === todayKey)}>
            Today
          </Button>
          <IconButton variant="ghost" size="sm" aria-label={`Previous ${periodWord}`} onClick={() => onAnchorChange(stepAnchor(layout, anchor, -1))}>
            <ChevronLeft />
          </IconButton>
          <IconButton variant="ghost" size="sm" aria-label={`Next ${periodWord}`} onClick={() => onAnchorChange(stepAnchor(layout, anchor, 1))}>
            <ChevronRight />
          </IconButton>
        </div>
        <h2 className="min-w-0 font-display text-lg font-semibold tracking-tight text-foreground" aria-live="polite">
          {title}
        </h2>
        {loading ? <span className="text-xs text-subtle">Loading bookings…</span> : null}

        <dl className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8125rem] text-subtle sm:ml-auto">
          <div className="flex items-baseline gap-1">
            <dt className="sr-only">Bookings this {periodWord}</dt>
            <dd className="font-semibold text-foreground tabular-nums">{formatNumber(totals.bookings)}</dd>
            <span>{totals.bookings === 1 ? 'booking' : 'bookings'}</span>
          </div>
          <div className="flex items-baseline gap-1">
            <dt className="sr-only">Guests this {periodWord}</dt>
            <dd className="font-semibold text-foreground tabular-nums">{formatNumber(totals.guests)}</dd>
            <span>{totals.guests === 1 ? 'guest' : 'guests'}</span>
          </div>
          <div className="flex items-baseline gap-1">
            <dt className="sr-only">Booked value this {periodWord}</dt>
            <dd className="font-semibold text-foreground tabular-nums">{formatCurrency(totals.revenue, currency)}</dd>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-[0.8125rem] text-subtle">
            <Switch size="sm" checked={showCancelled} onCheckedChange={setShowCancelled} />
            Show cancelled
          </label>
        </dl>
      </div>

      <div className={cn('min-w-0 transition-opacity duration-200', loading && 'opacity-60')}>
        {layout === 'month' ? (
          <MonthView
            anchor={anchor}
            range={range}
            slotsByDay={slotsByDay}
            todayKey={todayKey}
            currency={currency}
            onOpenSlot={setOpenSlot}
            onOpenDay={(day) => onLayoutChange('day', day)}
          />
        ) : layout === 'week' ? (
          <WeekView range={range} slotsByDay={slotsByDay} todayKey={todayKey} nowMinutes={nowMinutes} onOpenSlot={setOpenSlot} onOpenDay={(day) => onLayoutChange('day', day)} />
        ) : (
          <DayView dayKey={anchor} slots={slotsByDay.get(anchor) ?? []} todayKey={todayKey} nowMinutes={nowMinutes} currency={currency} onOpenSlot={setOpenSlot} />
        )}
      </div>

      <SlotDialog
        slot={openSlot}
        currency={currency}
        onOpenChange={(open) => {
          if (!open) setOpenSlot(null)
        }}
        onOpenBooking={(row) => {
          setOpenSlot(null)
          onOpenBooking(row)
        }}
        onMessage={(list) => {
          setOpenSlot(null)
          onMessage(list)
        }}
      />
    </section>
  )
}

/* ==========================================================================
   MONTH — how full each day is, its time slots, and the chosen day's agenda
   ========================================================================== */

function MonthView({
  anchor,
  range,
  slotsByDay,
  todayKey,
  currency,
  onOpenSlot,
  onOpenDay,
}: {
  anchor: string
  range: { from: string; to: string }
  slotsByDay: Map<string, CalendarSlot[]>
  todayKey: string
  currency: CurrencyCode
  onOpenSlot: (slot: CalendarSlot) => void
  onOpenDay: (dayKey: string) => void
}) {
  const month = anchor.slice(0, 7)
  const days = Array.from({ length: 42 }, (_, i) => shift(range.from, i))
  // A sixth row that is all next month is left off.
  const shown = days.slice(35).every((day) => day.slice(0, 7) !== month) ? days.slice(0, 35) : days
  const [picked, setPicked] = React.useState<string>(todayKey.slice(0, 7) === month ? todayKey : `${month}-01`)
  React.useEffect(() => {
    setPicked((current) => (current.slice(0, 7) === month ? current : todayKey.slice(0, 7) === month ? todayKey : `${month}-01`))
  }, [month, todayKey])

  const guestsOn = (day: string) => (slotsByDay.get(day) ?? []).reduce((sum, slot) => sum + slot.guests, 0)
  const busiest = Math.max(1, ...shown.map(guestsOn))
  const pickedSlots = slotsByDay.get(picked) ?? []

  const moveFocus = (event: React.KeyboardEvent<HTMLButtonElement>, day: string) => {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    const step = steps[event.key]
    if (!step) return
    event.preventDefault()
    const next = shift(day, step)
    if (!shown.includes(next)) return
    setPicked(next)
    const target = event.currentTarget.closest('[role="grid"]')?.querySelector<HTMLButtonElement>(`[data-day="${next}"]`)
    target?.focus()
  }

  return (
    <div className="grid min-w-0 gap-4 content-xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="grid grid-cols-7 border-b border-line bg-surface-sunken/60" aria-hidden="true">
          {WEEKDAYS.map((name) => (
            <div key={name} className="px-2 py-2 text-center text-[0.6875rem] font-semibold tracking-wider text-subtle uppercase content-md:text-left">
              <span className="content-md:hidden">{name.slice(0, 1)}</span>
              <span className="hidden content-md:inline">{name}</span>
            </div>
          ))}
        </div>
        <div role="grid" aria-label="Days of the month" className="grid grid-cols-7">
          {shown.map((day, index) => {
            const slots = slotsByDay.get(day) ?? []
            const guests = slots.reduce((sum, slot) => sum + slot.guests, 0)
            const bookings = slots.reduce((sum, slot) => sum + slot.bookings, 0)
            const attention = slots.reduce((sum, slot) => sum + slot.pending, 0)
            const inMonth = day.slice(0, 7) === month
            const isToday = day === todayKey
            const isPicked = day === picked
            const heat = guests > 0 ? 0.04 + 0.16 * (guests / busiest) : 0
            const date = fromDateKey(day)
            const label = `${new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(date)}: ${bookings} ${bookings === 1 ? 'booking' : 'bookings'}, ${guests} ${guests === 1 ? 'guest' : 'guests'}`
            return (
              <button
                key={day}
                type="button"
                role="gridcell"
                data-day={day}
                aria-label={label}
                aria-selected={isPicked}
                tabIndex={isPicked ? 0 : -1}
                onClick={() => setPicked(day)}
                onDoubleClick={() => onOpenDay(day)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && isPicked) {
                    event.preventDefault()
                    onOpenDay(day)
                    return
                  }
                  moveFocus(event, day)
                }}
                style={{ backgroundColor: heat > 0 ? `color-mix(in oklch, var(--primary) ${Math.round(heat * 100)}%, transparent)` : undefined }}
                className={cn(
                  'group relative flex min-h-16 min-w-0 flex-col items-stretch gap-1 border-line p-1.5 text-left outline-none content-md:min-h-[7.25rem] content-md:p-2',
                  index % 7 !== 6 && 'border-r',
                  index < shown.length - 7 && 'border-b',
                  'transition-[box-shadow] duration-150 hover:shadow-[inset_0_0_0_1px_var(--border-strong)]',
                  'focus-visible:shadow-[inset_0_0_0_2px_var(--primary)]',
                  isPicked && 'shadow-[inset_0_0_0_2px_var(--primary)] hover:shadow-[inset_0_0_0_2px_var(--primary)]',
                  !inMonth && 'bg-surface-sunken/40 text-subtle',
                )}
              >
                <span className="flex items-center justify-between gap-1">
                  <span
                    className={cn(
                      'grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums',
                      isToday ? 'bg-primary text-on-primary' : inMonth ? 'text-foreground' : 'text-subtle',
                    )}
                  >
                    {date.getDate()}
                  </span>
                  {guests > 0 ? (
                    <span className="hidden items-center gap-0.5 text-[0.6875rem] font-medium text-subtle tabular-nums content-md:inline-flex">
                      <Users aria-hidden="true" className="size-3" />
                      {formatNumber(guests)}
                    </span>
                  ) : null}
                </span>

                {/* Narrow: a count and the activity colours. */}
                {slots.length > 0 ? (
                  <span className="flex flex-col items-center gap-1 content-md:hidden">
                    <span className="text-[0.6875rem] font-semibold text-foreground tabular-nums">{bookings}</span>
                    <span className="flex gap-0.5" aria-hidden="true">
                      {[...new Map(slots.map((slot) => [slot.activity.id, slot.activity])).values()].slice(0, 4).map((activity) => (
                        <span key={activity.id} className="size-1.5 rounded-full" style={{ backgroundColor: colorOf(activity) }} />
                      ))}
                    </span>
                  </span>
                ) : null}

                {/* Wide: the time slots themselves. */}
                <span className="hidden min-w-0 flex-col gap-0.5 content-md:flex">
                  {slots.slice(0, 3).map((slot) => (
                    <span
                      key={slot.id}
                      className="flex min-w-0 items-center gap-1.5 rounded-md bg-surface/85 px-1.5 py-0.5 text-[0.6875rem] leading-tight ring-1 ring-line/70"
                      style={{ boxShadow: `inset 2px 0 0 ${colorOf(slot.activity)}` }}
                    >
                      <span className="shrink-0 font-semibold text-foreground tabular-nums">{clockOf(slot.start)}</span>
                      <span className={cn('min-w-0 flex-1 truncate', slot.bookings === 0 ? 'text-subtle line-through' : 'text-muted')}>{slot.activity.name}</span>
                    </span>
                  ))}
                  {slots.length > 3 ? <span className="px-1.5 text-[0.6875rem] font-medium text-primary">+{slots.length - 3} more</span> : null}
                </span>

                {attention > 0 ? (
                  <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-warning content-md:hidden" aria-hidden="true" />
                ) : null}
              </button>
            )
          })}
        </div>
        <p className="border-t border-line px-3 py-2 text-xs text-subtle">
          Shading shows how many guests are booked. Pick a day to see its time slots; double-click it for the day&rsquo;s timeline.
        </p>
      </div>

      {/* ---------- the chosen day ---------- */}
      <aside aria-label="The chosen day" className="flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-surface p-4 content-xl:sticky content-xl:top-20 content-xl:max-h-[calc(100dvh-6rem)] content-xl:self-start">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wider text-subtle uppercase">{picked === todayKey ? 'Today' : 'Agenda'}</p>
            <h3 className="font-display text-base font-semibold text-foreground">
              {new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(fromDateKey(picked))}
            </h3>
          </div>
          <Button variant="secondary" size="xs" leftIcon={<GanttChart />} onClick={() => onOpenDay(picked)}>
            Timeline
          </Button>
        </div>
        {pickedSlots.length === 0 ? (
          <div className="grid place-items-center rounded-xl border border-dashed border-line px-4 py-8 text-center">
            <CalendarDays aria-hidden="true" className="mb-2 size-5 text-subtle" />
            <p className="text-sm font-medium text-foreground">No bookings on this day</p>
            <p className="mt-1 text-xs text-subtle">Nothing matches your search and filters here.</p>
          </div>
        ) : (
          <ul className="-mx-1 flex min-h-0 flex-col gap-2 overflow-y-auto px-1">
            {pickedSlots.map((slot) => (
              <li key={slot.id}>
                <SlotCard slot={slot} currency={currency} onOpen={() => onOpenSlot(slot)} />
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  )
}

function SlotCard({ slot, currency, onOpen }: { slot: CalendarSlot; currency: CurrencyCode; onOpen: () => void }) {
  const full = fullness(slot)
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full min-w-0 flex-col gap-2 rounded-xl border border-line bg-surface-raised p-3 text-left transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      style={{ boxShadow: `inset 3px 0 0 ${colorOf(slot.activity)}` }}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-foreground">{slot.activity.name}</span>
          <span className="mt-0.5 flex items-center gap-1 text-xs text-subtle tabular-nums">
            <Clock aria-hidden="true" className="size-3" />
            {clockOf(slot.start)} – {clockOf(slot.end)}
          </span>
        </span>
        <span className="shrink-0 text-right text-xs text-subtle tabular-nums">
          <span className="block text-sm font-semibold text-foreground">
            {slot.guests}
            {slot.capacity > 0 ? <span className="font-normal text-subtle">/{slot.capacity}</span> : null}
          </span>
          guests
        </span>
      </span>
      {slot.capacity > 0 ? <Meter value={full} color={colorOf(slot.activity)} /> : null}
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-subtle">
        <span className="tabular-nums">
          {slot.bookings} {slot.bookings === 1 ? 'booking' : 'bookings'} · {formatCurrency(slot.revenue, currency)}
        </span>
        {slot.pending > 0 ? (
          <span className="inline-flex items-center gap-1 font-medium text-warning">
            <Hourglass aria-hidden="true" className="size-3" />
            {slot.pending} to confirm
          </span>
        ) : null}
        {slot.owing > 0 ? (
          <span className="inline-flex items-center gap-1 font-medium text-warning">
            <AlertCircle aria-hidden="true" className="size-3" />
            {slot.owing} owing
          </span>
        ) : null}
        {slot.cancelled > 0 ? <span>{slot.cancelled} cancelled</span> : null}
      </span>
    </button>
  )
}

function Meter({ value, color, className }: { value: number; color: string; className?: string }) {
  return (
    <span className={cn('block h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken', className)} aria-hidden="true">
      <span className="block h-full rounded-full" style={{ width: `${Math.round(value * 100)}%`, backgroundColor: value >= 1 ? 'var(--danger)' : color }} />
    </span>
  )
}

/* ==========================================================================
   Hours shown in the week and the day: the bookings' own, at least 8 of them.
   ========================================================================== */

function hourWindow(slots: CalendarSlot[], nowMinutes: number | null): { first: number; last: number } {
  if (slots.length === 0) return { first: 8, last: 18 }
  let first = Math.min(...slots.map((slot) => Math.floor(slot.start / 60)))
  let last = Math.max(...slots.map((slot) => Math.ceil(slot.end / 60)))
  if (nowMinutes !== null) {
    first = Math.min(first, Math.floor(nowMinutes / 60))
    last = Math.max(last, Math.ceil(nowMinutes / 60))
  }
  first = Math.max(0, first - 1)
  last = Math.min(24, last + 1)
  while (last - first < 8) {
    if (last < 24) last += 1
    if (last - first < 8 && first > 0) first -= 1
  }
  return { first, last }
}

/* ==========================================================================
   WEEK — a time grid
   ========================================================================== */

const HOUR_PX = 56

function WeekView({
  range,
  slotsByDay,
  todayKey,
  nowMinutes,
  onOpenSlot,
  onOpenDay,
}: {
  range: { from: string; to: string }
  slotsByDay: Map<string, CalendarSlot[]>
  todayKey: string
  nowMinutes: number
  onOpenSlot: (slot: CalendarSlot) => void
  onOpenDay: (dayKey: string) => void
}) {
  const days = Array.from({ length: 7 }, (_, i) => shift(range.from, i))
  const all = days.flatMap((day) => slotsByDay.get(day) ?? [])
  const hasToday = days.includes(todayKey)
  const { first, last } = hourWindow(all, hasToday ? nowMinutes : null)
  const hours = Array.from({ length: last - first }, (_, i) => first + i)
  const height = hours.length * HOUR_PX
  const top = (minutes: number) => ((minutes - first * 60) / 60) * HOUR_PX

  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="max-h-[min(46rem,calc(100dvh-14rem))] overflow-auto overscroll-contain">
        <div className="grid min-w-[46rem] grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]">
          {/* Day headings */}
          <div className="sticky top-0 z-20 border-b border-line bg-surface" />
          {days.map((day) => {
            const date = fromDateKey(day)
            const slots = slotsByDay.get(day) ?? []
            const guests = slots.reduce((sum, slot) => sum + slot.guests, 0)
            const isToday = day === todayKey
            return (
              <button
                key={day}
                type="button"
                onClick={() => onOpenDay(day)}
                aria-label={`Open the timeline for ${new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(date)}`}
                className="sticky top-0 z-20 flex flex-col items-start gap-0.5 border-b border-l border-line bg-surface px-2 py-2 text-left transition-colors hover:bg-surface-sunken/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
              >
                <span className="flex items-baseline gap-1.5">
                  <span className={cn('text-[0.6875rem] font-semibold tracking-wider uppercase', isToday ? 'text-primary' : 'text-subtle')}>
                    {new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(date)}
                  </span>
                  <span className={cn('grid size-6 place-items-center rounded-full text-sm font-semibold tabular-nums', isToday ? 'bg-primary text-on-primary' : 'text-foreground')}>
                    {date.getDate()}
                  </span>
                </span>
                <span className="text-[0.6875rem] text-subtle tabular-nums">
                  {guests > 0 ? `${formatNumber(guests)} ${guests === 1 ? 'guest' : 'guests'}` : 'No bookings'}
                </span>
              </button>
            )
          })}

          {/* Hour labels */}
          <div className="relative" style={{ height }}>
            {hours.map((hour) => (
              <span key={hour} className="absolute right-2 -translate-y-1/2 text-[0.6875rem] text-subtle tabular-nums" style={{ top: top(hour * 60) }}>
                {hour === first ? '' : clockOf(hour * 60)}
              </span>
            ))}
          </div>

          {/* Day columns */}
          {days.map((day) => {
            const placed = laneOut(slotsByDay.get(day) ?? [])
            const isToday = day === todayKey
            return (
              <div key={day} className={cn('relative border-l border-line', isToday && 'bg-primary/[0.03]')} style={{ height }}>
                {hours.map((hour) => (
                  <span key={hour} aria-hidden="true" className="absolute inset-x-0 border-t border-line/60" style={{ top: top(hour * 60) }} />
                ))}
                {placed.map(({ slot, lane, lanes }) => {
                  const blockTop = top(slot.start)
                  const blockHeight = Math.max(top(slot.end) - blockTop, 24)
                  const compact = blockHeight < 44
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => onOpenSlot(slot)}
                      aria-label={`${slot.activity.name}, ${clockOf(slot.start)} to ${clockOf(slot.end)}, ${slot.guests} of ${slot.capacity} guests, ${slot.bookings} bookings`}
                      className={cn(
                        'absolute z-10 flex min-w-0 flex-col overflow-hidden rounded-md px-1.5 py-1 text-left text-[0.6875rem] leading-tight',
                        'ring-1 ring-surface transition-[filter,transform] duration-150 hover:z-20 hover:brightness-[0.97] focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary',
                        slot.bookings === 0 && 'opacity-60',
                      )}
                      style={{
                        top: blockTop + 1,
                        height: blockHeight - 2,
                        left: `calc(${(lane / lanes) * 100}% + 2px)`,
                        width: `calc(${100 / lanes}% - 4px)`,
                        backgroundColor: `color-mix(in oklch, ${colorOf(slot.activity)} 16%, var(--surface))`,
                        boxShadow: `inset 3px 0 0 ${colorOf(slot.activity)}`,
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-1">
                        <span className="shrink-0 font-semibold text-foreground tabular-nums">{clockOf(slot.start)}</span>
                        {compact ? <span className="min-w-0 truncate text-muted">{slot.activity.name}</span> : null}
                        {slot.pending > 0 ? <Hourglass aria-hidden="true" className="ml-auto size-3 shrink-0 text-warning" /> : null}
                      </span>
                      {!compact ? (
                        <>
                          <span className="mt-0.5 line-clamp-2 font-medium text-foreground">{slot.activity.name}</span>
                          <span className="mt-auto flex items-center gap-1 text-muted tabular-nums">
                            <Users aria-hidden="true" className="size-3 shrink-0" />
                            {slot.guests}
                            {slot.capacity > 0 ? `/${slot.capacity}` : ''}
                          </span>
                        </>
                      ) : null}
                    </button>
                  )
                })}
                {isToday && nowMinutes >= first * 60 && nowMinutes <= last * 60 ? <NowLine top={top(nowMinutes)} /> : null}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function NowLine({ top, left = 0 }: { top?: number; left?: number }) {
  if (top !== undefined)
    return (
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 z-30 h-0 border-t-2 border-danger" style={{ top }}>
        <span className="absolute -top-[5px] -left-1 size-2 rounded-full bg-danger" />
      </span>
    )
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 z-30 w-0 border-l-2 border-danger" style={{ left }}>
      <span className="absolute -top-1 -left-[5px] size-2 rounded-full bg-danger" />
    </span>
  )
}

/* ==========================================================================
   DAY — a timeline, one row per activity
   ========================================================================== */

const HOUR_W = 88
const LANE_H = 52

function DayView({
  dayKey,
  slots,
  todayKey,
  nowMinutes,
  currency,
  onOpenSlot,
}: {
  dayKey: string
  slots: CalendarSlot[]
  todayKey: string
  nowMinutes: number
  currency: CurrencyCode
  onOpenSlot: (slot: CalendarSlot) => void
}) {
  const isToday = dayKey === todayKey
  const { first, last } = hourWindow(slots, isToday ? nowMinutes : null)
  const hours = Array.from({ length: last - first }, (_, i) => first + i)
  const width = hours.length * HOUR_W
  const left = (minutes: number) => ((minutes - first * 60) / 60) * HOUR_W

  const lines = React.useMemo(() => {
    const byActivity = new Map<string, { activity: Activity; slots: CalendarSlot[] }>()
    for (const slot of slots) {
      const entry = byActivity.get(slot.activity.id) ?? { activity: slot.activity, slots: [] }
      entry.slots.push(slot)
      byActivity.set(slot.activity.id, entry)
    }
    return [...byActivity.values()]
      .map((entry) => {
        const placed = laneOut(entry.slots)
        return {
          ...entry,
          placed,
          lanes: Math.max(1, ...placed.map((p) => p.lanes)),
          guests: entry.slots.reduce((sum, slot) => sum + slot.guests, 0),
          capacity: entry.slots.reduce((sum, slot) => sum + slot.capacity, 0),
        }
      })
      .sort((a, b) => a.slots[0].start - b.slots[0].start || a.activity.name.localeCompare(b.activity.name))
  }, [slots])

  const totals = slots.reduce(
    (sum, slot) => ({ guests: sum.guests + slot.guests, capacity: sum.capacity + slot.capacity, revenue: sum.revenue + slot.revenue, pending: sum.pending + slot.pending, owing: sum.owing + slot.owing }),
    { guests: 0, capacity: 0, revenue: 0, pending: 0, owing: 0 },
  )
  const nextUp = isToday ? slots.find((slot) => slot.start >= nowMinutes && slot.bookings > 0) : undefined

  if (slots.length === 0) {
    return (
      <div className="grid place-items-center rounded-2xl border border-dashed border-line bg-surface px-6 py-16 text-center">
        <GanttChart aria-hidden="true" className="mb-3 size-6 text-subtle" />
        <p className="text-sm font-semibold text-foreground">No bookings on this day</p>
        <p className="mt-1 max-w-sm text-sm text-subtle">Nothing matches your search and filters. Step to another day, or clear the filters.</p>
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* ---------- the day in four numbers ---------- */}
      <dl className="grid grid-cols-2 gap-3 content-md:grid-cols-4">
        <DayFigure label="Time slots" value={formatNumber(slots.length)} hint={`${lines.length} ${lines.length === 1 ? 'activity' : 'activities'}`} />
        <DayFigure
          label="Guests"
          value={`${formatNumber(totals.guests)}${totals.capacity > 0 ? ` / ${formatNumber(totals.capacity)}` : ''}`}
          hint={totals.capacity > 0 ? `${Math.round((totals.guests / totals.capacity) * 100)}% of the spaces` : undefined}
        />
        <DayFigure label="Booked value" value={formatCurrency(totals.revenue, currency)} />
        <DayFigure
          label={nextUp ? 'Next up' : 'Needs attention'}
          value={nextUp ? clockOf(nextUp.start) : `${totals.pending + totals.owing}`}
          hint={nextUp ? nextUp.activity.name : `${totals.pending} to confirm, ${totals.owing} owing`}
        />
      </dl>

      <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="overflow-x-auto overscroll-x-contain">
          <div className="grid" style={{ gridTemplateColumns: `minmax(10rem,13rem) ${width}px` }}>
            {/* Header: the hours */}
            <div className="sticky left-0 z-20 border-b border-line bg-surface px-3 py-2 text-[0.6875rem] font-semibold tracking-wider text-subtle uppercase">Activity</div>
            <div className="relative h-9 border-b border-line">
              {hours.map((hour) => (
                <span key={hour} className="absolute top-1/2 -translate-y-1/2 pl-1.5 text-[0.6875rem] text-subtle tabular-nums" style={{ left: left(hour * 60) }}>
                  {clockOf(hour * 60)}
                </span>
              ))}
            </div>

            {/* One row per activity */}
            {lines.map((line, index) => {
              const rowHeight = line.lanes * LANE_H + 12
              const color = colorOf(line.activity)
              const isLast = index === lines.length - 1
              return (
                <React.Fragment key={line.activity.id}>
                  <div className={cn('sticky left-0 z-20 flex min-w-0 items-center gap-2.5 bg-surface px-3', !isLast && 'border-b border-line')} style={{ height: rowHeight }}>
                    <span aria-hidden="true" className="h-8 w-1 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground">{line.activity.name}</span>
                      <span className="block text-xs text-subtle tabular-nums">
                        {line.slots.length} {line.slots.length === 1 ? 'slot' : 'slots'} · {line.guests}
                        {line.capacity > 0 ? `/${line.capacity}` : ''} guests
                      </span>
                    </span>
                  </div>
                  <div className={cn('relative', !isLast && 'border-b border-line')} style={{ height: rowHeight }}>
                    {hours.map((hour) => (
                      <span key={hour} aria-hidden="true" className="absolute inset-y-0 border-l border-line/60" style={{ left: left(hour * 60) }} />
                    ))}
                    {line.placed.map(({ slot, lane }) => {
                      const full = fullness(slot)
                      const barLeft = left(slot.start)
                      const barWidth = Math.max(left(slot.end) - barLeft, 44)
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => onOpenSlot(slot)}
                          aria-label={`${slot.activity.name}, ${clockOf(slot.start)} to ${clockOf(slot.end)}, ${slot.guests} of ${slot.capacity} guests, ${slot.bookings} bookings`}
                          className={cn(
                            'absolute z-10 flex min-w-0 flex-col justify-center overflow-hidden rounded-lg px-2 text-left text-xs leading-tight',
                            'ring-1 ring-surface transition-[filter] duration-150 hover:z-20 hover:brightness-[0.97] focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary',
                            slot.bookings === 0 && 'opacity-60',
                          )}
                          style={{
                            top: 6 + lane * LANE_H,
                            height: LANE_H - 6,
                            left: barLeft + 1,
                            width: barWidth - 2,
                            backgroundColor: `color-mix(in oklch, ${color} 14%, var(--surface))`,
                            boxShadow: `inset 3px 0 0 ${color}`,
                          }}
                        >
                          {/* How full it is, as a wash under the words. */}
                          <span aria-hidden="true" className="absolute inset-y-0 left-0" style={{ width: `${Math.round(full * 100)}%`, backgroundColor: `color-mix(in oklch, ${color} 16%, transparent)` }} />
                          <span className="relative flex min-w-0 items-center gap-1.5">
                            <span className="shrink-0 font-semibold text-foreground tabular-nums">{clockOf(slot.start)}</span>
                            {slot.pending > 0 ? <Hourglass aria-hidden="true" className="size-3 shrink-0 text-warning" /> : null}
                            {slot.owing > 0 ? <AlertCircle aria-hidden="true" className="size-3 shrink-0 text-warning" /> : null}
                          </span>
                          <span className="relative mt-0.5 flex min-w-0 items-center gap-1 text-muted tabular-nums">
                            <Users aria-hidden="true" className="size-3 shrink-0" />
                            <span className="truncate">
                              {slot.guests}
                              {slot.capacity > 0 ? `/${slot.capacity}` : ''} · {slot.bookings} {slot.bookings === 1 ? 'booking' : 'bookings'}
                            </span>
                          </span>
                        </button>
                      )
                    })}
                    {isToday && nowMinutes >= first * 60 && nowMinutes <= last * 60 ? <NowLine left={left(nowMinutes)} /> : null}
                  </div>
                </React.Fragment>
              )
            })}
          </div>
        </div>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-3 py-2 text-xs text-subtle">
          <span>The shading in each block shows how full it is.</span>
          <span className="inline-flex items-center gap-1">
            <Hourglass aria-hidden="true" className="size-3 text-warning" /> to confirm
          </span>
          <span className="inline-flex items-center gap-1">
            <AlertCircle aria-hidden="true" className="size-3 text-warning" /> money owing
          </span>
        </p>
      </div>
    </div>
  )
}

function DayFigure({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-line bg-surface px-3.5 py-3">
      <dt className="text-xs font-medium text-subtle">{label}</dt>
      <dd className="mt-1 truncate font-display text-lg leading-tight font-semibold text-foreground tabular-nums">{value}</dd>
      {hint ? <dd className="mt-0.5 truncate text-xs text-subtle">{hint}</dd> : null}
    </div>
  )
}

/* ==========================================================================
   A TIME SLOT'S BOOKINGS
   ========================================================================== */

function SlotDialog({
  slot,
  currency,
  onOpenChange,
  onOpenBooking,
  onMessage,
}: {
  slot: CalendarSlot | null
  currency: CurrencyCode
  onOpenChange: (open: boolean) => void
  onOpenBooking: (row: BookingRow) => void
  onMessage: (rows: BookingRow[]) => void
}) {
  const live = slot ? slot.rows.filter((row) => !CANCELLED.has(row.booking.status)) : []
  return (
    <Dialog open={slot !== null} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        {slot ? (
          <>
            <DialogHeader>
              <DialogTitle>{slot.activity.name}</DialogTitle>
              <DialogDescription>
                {new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(fromDateKey(slot.dayKey))}, {clockOf(slot.start)} – {clockOf(slot.end)}
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="space-y-4">
              <div className="grid grid-cols-3 gap-2">
                <SlotFigure label="Guests" value={`${slot.guests}${slot.capacity > 0 ? ` / ${slot.capacity}` : ''}`} />
                <SlotFigure label="Bookings" value={formatNumber(slot.bookings)} />
                <SlotFigure label="Booked value" value={formatCurrency(slot.revenue, currency)} />
              </div>
              {slot.capacity > 0 ? (
                <div>
                  <Meter value={fullness(slot)} color={colorOf(slot.activity)} className="h-2" />
                  <p className="mt-1.5 text-xs text-subtle">
                    {slot.guests >= slot.capacity ? 'Full' : `${slot.capacity - slot.guests} ${slot.capacity - slot.guests === 1 ? 'space' : 'spaces'} left`}
                  </p>
                </div>
              ) : null}

              <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                {slot.rows.map((row) => {
                  const owing = row.booking.total - row.booking.amountPaid
                  const cancelled = CANCELLED.has(row.booking.status)
                  return (
                    <li key={row.booking.id}>
                      <button
                        type="button"
                        onClick={() => onOpenBooking(row)}
                        className={cn(
                          'flex w-full min-w-0 items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-surface-sunken/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary',
                          cancelled && 'opacity-60',
                        )}
                      >
                        <Avatar name={`${row.customer.firstName} ${row.customer.lastName}`} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-foreground">
                            {row.customer.firstName} {row.customer.lastName}
                          </span>
                          <span className="block truncate text-xs text-subtle">
                            <span className="font-mono">{row.booking.reference}</span> · {row.booking.partySize} {row.booking.partySize === 1 ? 'guest' : 'guests'}
                            {owing > 0 && !cancelled ? <span className="font-medium text-warning"> · {formatCurrency(owing, currency)} to pay</span> : null}
                          </span>
                        </span>
                        <StatusBadge kind="booking" status={row.booking.status} showIcon={false} className="shrink-0" />
                      </button>
                    </li>
                  )
                })}
              </ul>
            </DialogBody>
            <DialogFooter>
              <Button variant="secondary" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              <Button leftIcon={<MessageSquare />} disabled={live.length === 0} onClick={() => onMessage(live)}>
                Message {live.length === 1 ? 'the guest' : `all ${live.length}`}
              </Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function SlotFigure({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-surface-sunken/70 px-3 py-2">
      <p className="text-xs text-subtle">{label}</p>
      <p className="truncate font-display text-base font-semibold text-foreground tabular-nums">{value}</p>
    </div>
  )
}
