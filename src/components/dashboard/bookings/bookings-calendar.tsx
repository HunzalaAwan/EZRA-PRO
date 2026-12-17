'use client'

import * as React from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, MessageSquare, Users } from 'lucide-react'

import type { BookingRow } from '@/lib/demo'
import type { Activity, CurrencyCode } from '@/types'
import { ACTIVITY_COLOR_VAR } from '@/components/charts/chart-container'
import { addDays, cn, formatCurrency, formatNumber, fromDateKey, startOfWeek, toDateKey } from '@/lib/utils'
import { StatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'

/* ==========================================================================
   THE BOOKINGS MONTH
   A plain month calendar: each day shows its time slots and how many guests
   are coming. Pick a day and the panel beside it lists every guest, slot by
   slot; pick a guest to open their booking. Cancelled bookings are left out.
   ========================================================================== */

const CANCELLED = new Set(['cancelled', 'refunded', 'no_show'])
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const shift = (dayKey: string, days: number) => toDateKey(addDays(fromDateKey(dayKey), days))
const monthOf = (dayKey: string) => dayKey.slice(0, 7)

/** The whole weeks that hold the month of a day, Monday first. */
export function monthRange(anchor: string): { from: string; to: string } {
  const first = fromDateKey(`${monthOf(anchor)}-01`)
  const from = toDateKey(startOfWeek(first))
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0)
  const to = toDateKey(addDays(startOfWeek(last), 6))
  return { from, to }
}

/* --------------------------------------------------------------------------
   A time slot: the live bookings on one departure.
   -------------------------------------------------------------------------- */

interface Slot {
  id: string
  activity: Activity
  startsAt: string
  rows: BookingRow[]
  guests: number
  capacity: number
}

function slotsByDay(rows: BookingRow[]): Map<string, Slot[]> {
  const bySlot = new Map<string, Slot>()
  for (const row of rows) {
    if (CANCELLED.has(row.booking.status)) continue
    const id = `${row.departure.id}|${row.departure.startsAt}`
    const slot = bySlot.get(id) ?? { id, activity: row.activity, startsAt: row.departure.startsAt, rows: [], guests: 0, capacity: row.departure.capacity }
    slot.rows.push(row)
    slot.guests += row.booking.partySize
    bySlot.set(id, slot)
  }
  const byDay = new Map<string, Slot[]>()
  for (const slot of bySlot.values()) {
    slot.rows.sort((a, b) => a.customer.lastName.localeCompare(b.customer.lastName))
    const day = slot.startsAt.slice(0, 10)
    byDay.set(day, [...(byDay.get(day) ?? []), slot])
  }
  for (const list of byDay.values()) list.sort((a, b) => (a.startsAt < b.startsAt ? -1 : a.startsAt > b.startsAt ? 1 : a.activity.name.localeCompare(b.activity.name)))
  return byDay
}

/** "9am", "2:30pm", read straight from the slot's local time. */
function clockOf(iso: string) {
  const h = Number(iso.slice(11, 13))
  const m = iso.slice(14, 16)
  const hour = h % 12 === 0 ? 12 : h % 12
  return `${hour}${m === '00' ? '' : `:${m}`}${h < 12 ? 'am' : 'pm'}`
}

const colorOf = (activity: Activity) => ACTIVITY_COLOR_VAR[activity.colorKey] ?? 'var(--primary)'
const longDay = (dayKey: string) => new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(fromDateKey(dayKey))

/* ==========================================================================
   THE CALENDAR
   ========================================================================== */

export interface BookingsCalendarProps {
  /** A day in the month shown. */
  anchor: string
  onAnchorChange: (dayKey: string) => void
  /** The bookings after search and filters. */
  rows: BookingRow[]
  todayKey: string
  currency: CurrencyCode
  loading?: boolean
  onOpenBooking: (row: BookingRow) => void
  onMessage: (rows: BookingRow[]) => void
}

export function BookingsCalendar({ anchor, onAnchorChange, rows, todayKey, currency, loading, onOpenBooking, onMessage }: BookingsCalendarProps) {
  const month = monthOf(anchor)
  const range = monthRange(anchor)
  const days = React.useMemo(() => {
    const list: string[] = []
    for (let day = range.from; day <= range.to; day = shift(day, 1)) list.push(day)
    return list
  }, [range.from, range.to])

  const byDay = React.useMemo(
    () => slotsByDay(rows.filter((row) => row.departure.startsAt.slice(0, 10) >= range.from && row.departure.startsAt.slice(0, 10) <= range.to)),
    [rows, range.from, range.to],
  )

  /* The chosen day: today in this month, otherwise its first day. */
  const [picked, setPicked] = React.useState(anchor)
  React.useEffect(() => {
    setPicked((current) => (monthOf(current) === month ? current : monthOf(todayKey) === month ? todayKey : `${month}-01`))
  }, [month, todayKey])

  const monthTotals = React.useMemo(() => {
    let bookings = 0
    let guests = 0
    for (const [day, list] of byDay) {
      if (monthOf(day) !== month) continue
      for (const slot of list) {
        bookings += slot.rows.length
        guests += slot.guests
      }
    }
    return { bookings, guests }
  }, [byDay, month])

  const title = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(fromDateKey(`${month}-01`))
  const step = (by: -1 | 1) => {
    const date = fromDateKey(`${month}-01`)
    onAnchorChange(toDateKey(new Date(date.getFullYear(), date.getMonth() + by, 1)))
  }

  const moveFocus = (event: React.KeyboardEvent<HTMLButtonElement>, day: string) => {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    const by = steps[event.key]
    if (!by) return
    event.preventDefault()
    const next = shift(day, by)
    if (!days.includes(next)) return
    setPicked(next)
    event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-day="${next}"]`)?.focus()
  }

  const pickedSlots = byDay.get(picked) ?? []
  const pickedGuests = pickedSlots.reduce((sum, slot) => sum + slot.guests, 0)

  return (
    <section aria-label={`Bookings in ${title}`} className="grid min-w-0 gap-4 content-xl:grid-cols-[minmax(0,1fr)_22rem]">
      {/* ================= the month ================= */}
      <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-surface">
        <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-3 py-2.5 sm:px-4">
          <h2 className="font-display text-lg font-semibold tracking-tight text-foreground" aria-live="polite">
            {title}
          </h2>
          <p className="text-[0.8125rem] text-subtle tabular-nums">
            {loading ? 'Loading…' : `${formatNumber(monthTotals.bookings)} ${monthTotals.bookings === 1 ? 'booking' : 'bookings'} · ${formatNumber(monthTotals.guests)} ${monthTotals.guests === 1 ? 'guest' : 'guests'}`}
          </p>
          <div className="ml-auto flex items-center gap-1">
            <Button variant="secondary" size="sm" disabled={month === monthOf(todayKey)} onClick={() => onAnchorChange(todayKey)}>
              Today
            </Button>
            <IconButton variant="ghost" size="sm" aria-label="Previous month" onClick={() => step(-1)}>
              <ChevronLeft />
            </IconButton>
            <IconButton variant="ghost" size="sm" aria-label="Next month" onClick={() => step(1)}>
              <ChevronRight />
            </IconButton>
          </div>
        </header>

        <div className="grid grid-cols-7 border-b border-line" aria-hidden="true">
          {WEEKDAYS.map((name) => (
            <div key={name} className="py-2 text-center text-[0.6875rem] font-semibold tracking-wider text-subtle uppercase">
              <span className="content-md:hidden">{name.slice(0, 1)}</span>
              <span className="hidden content-md:inline">{name}</span>
            </div>
          ))}
        </div>

        <div className={cn('grid grid-cols-7 transition-opacity duration-200', loading && 'opacity-60')}>
          {days.map((day, index) => {
            const slots = byDay.get(day) ?? []
            const guests = slots.reduce((sum, slot) => sum + slot.guests, 0)
            const bookings = slots.reduce((sum, slot) => sum + slot.rows.length, 0)
            const inMonth = monthOf(day) === month
            const isToday = day === todayKey
            const isPicked = day === picked
            const isPast = day < todayKey
            return (
              <button
                key={day}
                type="button"
                data-day={day}
                aria-pressed={isPicked}
                aria-label={`${longDay(day)}: ${bookings} ${bookings === 1 ? 'booking' : 'bookings'}, ${guests} ${guests === 1 ? 'guest' : 'guests'}`}
                tabIndex={isPicked ? 0 : -1}
                onClick={() => setPicked(day)}
                onKeyDown={(event) => moveFocus(event, day)}
                className={cn(
                  'relative flex min-h-16 min-w-0 flex-col gap-1 border-line p-1.5 text-left outline-none content-md:min-h-28 content-md:p-2',
                  index % 7 !== 6 && 'border-r',
                  index < days.length - 7 && 'border-b',
                  'transition-colors duration-150 hover:bg-surface-sunken/60',
                  'focus-visible:shadow-[inset_0_0_0_2px_var(--primary)]',
                  isPicked && 'bg-primary/[0.06] shadow-[inset_0_0_0_2px_var(--primary)] hover:bg-primary/[0.08]',
                  !inMonth && 'bg-surface-sunken/40',
                )}
              >
                <span className="flex items-center justify-between gap-1">
                  <span
                    className={cn(
                      'grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums',
                      isToday ? 'bg-primary text-on-primary' : !inMonth ? 'text-faint' : isPast ? 'text-subtle' : 'text-foreground',
                    )}
                  >
                    {fromDateKey(day).getDate()}
                  </span>
                  {guests > 0 ? (
                    <span className={cn('hidden items-center gap-0.5 text-[0.6875rem] font-medium tabular-nums content-md:inline-flex', inMonth ? 'text-muted' : 'text-faint')}>
                      <Users aria-hidden="true" className="size-3" />
                      {formatNumber(guests)}
                    </span>
                  ) : null}
                </span>

                {/* Narrow screens: how many bookings, nothing more. */}
                {bookings > 0 ? (
                  <span className={cn('mx-auto rounded-full bg-primary/12 px-1.5 text-[0.6875rem] font-semibold text-primary tabular-nums content-md:hidden', !inMonth && 'opacity-50')}>
                    {bookings}
                  </span>
                ) : null}

                {/* Wider screens: the day's first time slots. */}
                <span className={cn('hidden min-w-0 flex-col gap-0.5 content-md:flex', !inMonth && 'opacity-50')}>
                  {slots.slice(0, 3).map((slot) => (
                    <span key={slot.id} className="flex min-w-0 items-center gap-1.5 text-[0.6875rem] leading-snug">
                      <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: colorOf(slot.activity) }} />
                      <span className="shrink-0 font-medium text-foreground tabular-nums">{clockOf(slot.startsAt)}</span>
                      <span className="min-w-0 truncate text-muted">{slot.activity.name}</span>
                    </span>
                  ))}
                  {slots.length > 3 ? <span className="pl-3 text-[0.6875rem] font-medium text-subtle">+{slots.length - 3} more</span> : null}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* ================= the chosen day ================= */}
      <aside
        aria-label={`Bookings on ${longDay(picked)}`}
        className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface content-xl:sticky content-xl:top-20 content-xl:max-h-[calc(100dvh-6rem)] content-xl:self-start"
      >
        <div className="border-b border-line px-4 py-3">
          <p className="text-xs font-semibold tracking-wider text-subtle uppercase">{picked === todayKey ? 'Today' : 'Day'}</p>
          <h3 className="font-display text-base font-semibold text-foreground">{longDay(picked)}</h3>
          {pickedSlots.length > 0 ? (
            <p className="mt-0.5 text-xs text-subtle tabular-nums">
              {pickedSlots.length} {pickedSlots.length === 1 ? 'time slot' : 'time slots'} · {pickedGuests} {pickedGuests === 1 ? 'guest' : 'guests'}
            </p>
          ) : null}
        </div>

        {pickedSlots.length === 0 ? (
          <div className="grid place-items-center px-6 py-12 text-center">
            <CalendarDays aria-hidden="true" className="mb-2 size-5 text-subtle" />
            <p className="text-sm font-medium text-foreground">No bookings</p>
            <p className="mt-1 text-xs text-subtle">Nothing on this day matches your search and filters.</p>
          </div>
        ) : (
          <ol className="min-h-0 divide-y divide-line overflow-y-auto">
            {pickedSlots.map((slot) => (
              <li key={slot.id} className="px-4 py-3">
                <div className="flex items-center gap-2">
                  <span aria-hidden="true" className="h-8 w-1 shrink-0 rounded-full" style={{ backgroundColor: colorOf(slot.activity) }} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">{slot.activity.name}</p>
                    <p className="text-xs text-subtle tabular-nums">
                      {clockOf(slot.startsAt)} · {slot.guests}
                      {slot.capacity > 0 ? ` of ${slot.capacity}` : ''} {slot.guests === 1 && slot.capacity <= 0 ? 'guest' : 'guests'}
                    </p>
                  </div>
                  <IconButton variant="ghost" size="sm" aria-label={`Message the guests on ${slot.activity.name} at ${clockOf(slot.startsAt)}`} onClick={() => onMessage(slot.rows)}>
                    <MessageSquare />
                  </IconButton>
                </div>

                <ul className="mt-2 flex flex-col">
                  {slot.rows.map((row) => {
                    const owing = row.booking.total - row.booking.amountPaid
                    return (
                      <li key={row.booking.id}>
                        <button
                          type="button"
                          onClick={() => onOpenBooking(row)}
                          className="-mx-2 flex w-[calc(100%+1rem)] min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface-sunken/70 focus-visible:outline-2 focus-visible:outline-primary"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[0.8125rem] font-medium text-foreground">
                              {row.customer.firstName} {row.customer.lastName}
                            </span>
                            <span className="block truncate text-xs text-subtle">
                              {row.booking.partySize} {row.booking.partySize === 1 ? 'guest' : 'guests'}
                              {owing > 0 ? <span className="text-warning"> · {formatCurrency(owing, currency)} to pay</span> : null}
                            </span>
                          </span>
                          <StatusBadge kind="booking" status={row.booking.status} showIcon={false} className="shrink-0" />
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </li>
            ))}
          </ol>
        )}
      </aside>
    </section>
  )
}
