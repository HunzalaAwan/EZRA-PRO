'use client'

import * as React from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Clock, MessageSquare, SearchX } from 'lucide-react'

import type { BookingRow } from '@/lib/demo'
import type { Activity, CurrencyCode } from '@/types'
import { ACTIVITY_COLOR_VAR } from '@/components/charts/chart-container'
import { addDays, cn, formatCurrency, formatNumber, fromDateKey, startOfWeek, toDateKey } from '@/lib/utils'
import { StatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { SearchInput } from '@/components/ui/search-input'
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'

/* ==========================================================================
   THE BOOKINGS MONTH
   One tile a day: how many bookings, how many guests, how full, and the mix
   of activities as a coloured bar. Click a day and every booking on it opens
   in a panel, time slot by time slot. Cancelled bookings are left out.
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
   Time slots and days
   -------------------------------------------------------------------------- */

interface Slot {
  id: string
  activity: Activity
  startsAt: string
  rows: BookingRow[]
  guests: number
  capacity: number
  revenue: number
}

interface Day {
  slots: Slot[]
  bookings: number
  guests: number
  capacity: number
  revenue: number
  /** Guests per activity, largest first, for the colour bar. */
  mix: { activity: Activity; guests: number }[]
}

function buildDays(rows: BookingRow[]): Map<string, Day> {
  const bySlot = new Map<string, Slot>()
  for (const row of rows) {
    if (CANCELLED.has(row.booking.status)) continue
    const id = `${row.departure.id}|${row.departure.startsAt}`
    const slot = bySlot.get(id) ?? { id, activity: row.activity, startsAt: row.departure.startsAt, rows: [], guests: 0, capacity: row.departure.capacity, revenue: 0 }
    slot.rows.push(row)
    slot.guests += row.booking.partySize
    slot.revenue += row.booking.total
    bySlot.set(id, slot)
  }

  const days = new Map<string, Day>()
  for (const slot of bySlot.values()) {
    slot.rows.sort((a, b) => a.customer.lastName.localeCompare(b.customer.lastName))
    const key = slot.startsAt.slice(0, 10)
    const day = days.get(key) ?? { slots: [], bookings: 0, guests: 0, capacity: 0, revenue: 0, mix: [] }
    day.slots.push(slot)
    day.bookings += slot.rows.length
    day.guests += slot.guests
    day.capacity += Math.max(slot.capacity, slot.guests)
    day.revenue += slot.revenue
    days.set(key, day)
  }
  for (const day of days.values()) {
    day.slots.sort((a, b) => (a.startsAt < b.startsAt ? -1 : a.startsAt > b.startsAt ? 1 : a.activity.name.localeCompare(b.activity.name)))
    const mix = new Map<string, { activity: Activity; guests: number }>()
    for (const slot of day.slots) {
      const entry = mix.get(slot.activity.id) ?? { activity: slot.activity, guests: 0 }
      entry.guests += slot.guests
      mix.set(slot.activity.id, entry)
    }
    day.mix = [...mix.values()].sort((a, b) => b.guests - a.guests)
  }
  return days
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
const percentFull = (day: Pick<Day, 'guests' | 'capacity'>) => (day.capacity > 0 ? Math.round((day.guests / day.capacity) * 100) : null)

/** How full reads at a glance: calm, filling up, nearly sold out. */
function fullTone(percent: number | null) {
  if (percent === null) return 'bg-surface-sunken text-subtle'
  if (percent >= 90) return 'bg-danger/12 text-danger'
  if (percent >= 70) return 'bg-warning/14 text-warning'
  return 'bg-success/12 text-success'
}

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
  const keys = React.useMemo(() => {
    const list: string[] = []
    for (let day = range.from; day <= range.to; day = shift(day, 1)) list.push(day)
    return list
  }, [range.from, range.to])

  const days = React.useMemo(
    () => buildDays(rows.filter((row) => row.departure.startsAt.slice(0, 10) >= range.from && row.departure.startsAt.slice(0, 10) <= range.to)),
    [rows, range.from, range.to],
  )

  /* The month in a line, and the activities its colours stand for. */
  const summary = React.useMemo(() => {
    let bookings = 0
    let guests = 0
    let capacity = 0
    const mix = new Map<string, { activity: Activity; guests: number }>()
    for (const [key, day] of days) {
      if (monthOf(key) !== month) continue
      bookings += day.bookings
      guests += day.guests
      capacity += day.capacity
      for (const entry of day.mix) {
        const total = mix.get(entry.activity.id) ?? { activity: entry.activity, guests: 0 }
        total.guests += entry.guests
        mix.set(entry.activity.id, total)
      }
    }
    return { bookings, guests, full: percentFull({ guests, capacity }), legend: [...mix.values()].sort((a, b) => b.guests - a.guests) }
  }, [days, month])

  /* The day being looked at, and whether its bookings are open. */
  const [focused, setFocused] = React.useState(monthOf(todayKey) === month ? todayKey : `${month}-01`)
  const [openDay, setOpenDay] = React.useState<string | null>(null)
  React.useEffect(() => {
    setFocused((current) => (monthOf(current) === month ? current : monthOf(todayKey) === month ? todayKey : `${month}-01`))
  }, [month, todayKey])

  const title = new Intl.DateTimeFormat('en-US', { month: 'long' }).format(fromDateKey(`${month}-01`))
  const year = month.slice(0, 4)
  const step = (by: -1 | 1) => {
    const date = fromDateKey(`${month}-01`)
    onAnchorChange(toDateKey(new Date(date.getFullYear(), date.getMonth() + by, 1)))
  }

  const moveFocus = (event: React.KeyboardEvent<HTMLButtonElement>, key: string) => {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    const by = steps[event.key]
    if (!by) return
    event.preventDefault()
    const next = shift(key, by)
    if (!keys.includes(next)) return
    setFocused(next)
    event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-day="${next}"]`)?.focus()
  }

  return (
    <section aria-label={`Bookings in ${title} ${year}`} className="min-w-0 overflow-hidden rounded-2xl border border-line bg-surface shadow-xs">
      {/* ================= the month, and the way through it ================= */}
      <header className="flex flex-wrap items-end gap-x-6 gap-y-3 border-b border-line-subtle bg-[linear-gradient(180deg,color-mix(in_oklch,var(--primary)_5%,transparent),transparent)] px-4 pt-4 pb-3.5 sm:px-5">
        <div className="min-w-0">
          <h2 className="font-display text-2xl leading-none font-semibold tracking-tight text-foreground" aria-live="polite">
            {title} <span className="font-normal text-subtle">{year}</span>
          </h2>
          <p className="mt-2 text-[0.8125rem] text-subtle tabular-nums">
            {loading ? (
              'Loading the month…'
            ) : (
              <>
                <span className="font-semibold text-foreground">{formatNumber(summary.bookings)}</span> {summary.bookings === 1 ? 'booking' : 'bookings'}
                <span className="mx-1.5 text-faint">·</span>
                <span className="font-semibold text-foreground">{formatNumber(summary.guests)}</span> {summary.guests === 1 ? 'guest' : 'guests'}
                {summary.full !== null ? (
                  <>
                    <span className="mx-1.5 text-faint">·</span>
                    <span className="font-semibold text-foreground">{summary.full}%</span> full
                  </>
                ) : null}
              </>
            )}
          </p>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <Button variant="secondary" size="sm" disabled={month === monthOf(todayKey)} onClick={() => onAnchorChange(todayKey)}>
            Today
          </Button>
          <div className="flex items-center rounded-lg border border-line bg-surface p-0.5">
            <IconButton variant="ghost" size="xs" aria-label="Previous month" onClick={() => step(-1)}>
              <ChevronLeft />
            </IconButton>
            <IconButton variant="ghost" size="xs" aria-label="Next month" onClick={() => step(1)}>
              <ChevronRight />
            </IconButton>
          </div>
        </div>
      </header>

      {/* ================= the days ================= */}
      <div className="p-1.5 content-md:p-3">
        <div className="grid grid-cols-7 gap-1 pb-1.5 content-md:gap-2 content-md:pb-2" aria-hidden="true">
          {WEEKDAYS.map((name, index) => (
            <div key={name} className={cn('text-center text-[0.6875rem] font-semibold tracking-[0.14em] uppercase', index >= 5 ? 'text-primary/80' : 'text-subtle')}>
              <span className="content-md:hidden">{name.slice(0, 1)}</span>
              <span className="hidden content-md:inline">{name}</span>
            </div>
          ))}
        </div>

        <div className={cn('grid grid-cols-7 gap-1 transition-opacity duration-200 content-md:gap-2', loading && 'opacity-60')}>
          {keys.map((key) => {
            const day = days.get(key)
            const inMonth = monthOf(key) === month
            const isToday = key === todayKey
            const isPast = key < todayKey
            const full = day ? percentFull(day) : null
            const date = fromDateKey(key)
            return (
              <button
                key={key}
                type="button"
                data-day={key}
                tabIndex={key === focused ? 0 : -1}
                aria-current={isToday ? 'date' : undefined}
                aria-label={`${longDay(key)}: ${day ? `${day.bookings} ${day.bookings === 1 ? 'booking' : 'bookings'}, ${day.guests} guests` : 'no bookings'}. Open the day's bookings.`}
                onClick={() => {
                  setFocused(key)
                  setOpenDay(key)
                }}
                onKeyDown={(event) => moveFocus(event, key)}
                className={cn(
                  'group relative flex min-h-[4.25rem] min-w-0 flex-col rounded-lg border p-1.5 text-left outline-none content-md:min-h-[8.5rem] content-md:rounded-xl content-md:p-3',
                  'transition-[transform,box-shadow,border-color,background-color] duration-200 ease-out',
                  'focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
                  inMonth
                    ? 'border-line-subtle bg-surface-raised shadow-[0_1px_2px_0_rgb(0_0_0/0.03)] hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[0_10px_24px_-12px_rgb(0_0_0/0.22)]'
                    : 'border-transparent bg-surface-sunken/50 opacity-55 hover:opacity-90',
                  isToday && 'border-primary/50 bg-[linear-gradient(160deg,color-mix(in_oklch,var(--primary)_9%,var(--surface-raised)),var(--surface-raised)_60%)] ring-1 ring-primary/30',
                  openDay === key && 'border-primary ring-2 ring-primary/40',
                )}
              >
                {/* Date, and how full */}
                <span className="flex items-start justify-between gap-1">
                  <span
                    className={cn(
                      'grid size-6 shrink-0 place-items-center rounded-full font-display text-[0.8125rem] font-semibold tabular-nums content-md:size-7 content-md:text-sm',
                      isToday ? 'bg-primary text-on-primary shadow-[0_4px_10px_-3px_color-mix(in_oklch,var(--primary)_70%,transparent)]' : isPast && inMonth ? 'text-subtle' : 'text-foreground',
                    )}
                  >
                    {date.getDate()}
                  </span>
                  {full !== null && inMonth ? (
                    <span className={cn('hidden rounded-full px-1.5 py-0.5 text-[0.625rem] font-semibold tabular-nums content-md:inline-block', fullTone(full))}>{full}%</span>
                  ) : null}
                </span>

                {day ? (
                  <>
                    {/* Narrow: the count alone */}
                    <span className="mt-auto text-center font-display text-sm leading-none font-semibold text-foreground tabular-nums content-md:hidden">{day.bookings}</span>

                    {/* Wide: bookings, guests and the activity mix */}
                    <span className="mt-auto hidden min-w-0 flex-col content-md:flex">
                      <span className="flex items-baseline gap-1.5">
                        <span className="font-display text-[1.625rem] leading-none font-semibold tracking-tight text-foreground tabular-nums">{formatNumber(day.bookings)}</span>
                        <span className="truncate text-xs text-subtle">{day.bookings === 1 ? 'booking' : 'bookings'}</span>
                      </span>
                      <span className="mt-1 truncate text-xs text-subtle tabular-nums">
                        {formatNumber(day.guests)} {day.guests === 1 ? 'guest' : 'guests'} · {day.slots.length} {day.slots.length === 1 ? 'slot' : 'slots'}
                      </span>
                      <span className="mt-2.5 flex h-1.5 w-full gap-px overflow-hidden rounded-full bg-surface-sunken" aria-hidden="true">
                        {day.mix.map((entry) => (
                          <span key={entry.activity.id} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(entry.guests / Math.max(1, day.guests)) * 100}%`, backgroundColor: colorOf(entry.activity) }} />
                        ))}
                      </span>
                    </span>
                  </>
                ) : inMonth ? (
                  <span className="mt-auto hidden text-xs text-faint content-md:block">No bookings</span>
                ) : null}
              </button>
            )
          })}
        </div>

        {/* What the colours stand for */}
        {summary.legend.length > 0 ? (
          <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 text-xs text-subtle" aria-label="Activities">
            {summary.legend.slice(0, 8).map((entry) => (
              <li key={entry.activity.id} className="flex min-w-0 items-center gap-1.5">
                <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: colorOf(entry.activity) }} />
                <span className="max-w-[12rem] truncate">{entry.activity.name}</span>
              </li>
            ))}
            {summary.legend.length > 8 ? <li>+{summary.legend.length - 8} more</li> : null}
          </ul>
        ) : null}
      </div>

      <DaySheet
        dayKey={openDay}
        day={openDay ? days.get(openDay) : undefined}
        todayKey={todayKey}
        currency={currency}
        canStep={(by) => (openDay ? keys.includes(shift(openDay, by)) : false)}
        onStep={(by) => {
          if (!openDay) return
          const next = shift(openDay, by)
          setOpenDay(next)
          setFocused(next)
        }}
        onClose={() => setOpenDay(null)}
        onOpenBooking={(row) => {
          setOpenDay(null)
          onOpenBooking(row)
        }}
        onMessage={(list) => {
          setOpenDay(null)
          onMessage(list)
        }}
      />
    </section>
  )
}

/* ==========================================================================
   A DAY'S BOOKINGS — every time slot, every guest
   ========================================================================== */

function DaySheet({
  dayKey,
  day,
  todayKey,
  currency,
  canStep,
  onStep,
  onClose,
  onOpenBooking,
  onMessage,
}: {
  dayKey: string | null
  day: Day | undefined
  todayKey: string
  currency: CurrencyCode
  canStep: (by: -1 | 1) => boolean
  onStep: (by: -1 | 1) => void
  onClose: () => void
  onOpenBooking: (row: BookingRow) => void
  onMessage: (rows: BookingRow[]) => void
}) {
  const [search, setSearch] = React.useState('')
  React.useEffect(() => setSearch(''), [dayKey])

  const needle = search.trim().toLowerCase()
  const slots = (day?.slots ?? [])
    .map((slot) => ({
      slot,
      rows: needle
        ? slot.rows.filter((row) =>
            `${row.customer.firstName} ${row.customer.lastName} ${row.customer.email} ${row.booking.reference} ${slot.activity.name}`.toLowerCase().includes(needle),
          )
        : slot.rows,
    }))
    .filter((entry) => entry.rows.length > 0)

  const full = day ? percentFull(day) : null

  return (
    <Sheet open={dayKey !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent side="right" size="lg">
        {dayKey ? (
          <>
            <SheetHeader className="gap-3">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">{dayKey === todayKey ? 'Today' : new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(fromDateKey(dayKey))}</p>
                  <SheetTitle className="font-display text-xl">{new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).format(fromDateKey(dayKey))}</SheetTitle>
                </div>
                <div className="flex items-center rounded-lg border border-line bg-surface p-0.5">
                  <IconButton variant="ghost" size="xs" aria-label="The day before" disabled={!canStep(-1)} onClick={() => onStep(-1)}>
                    <ChevronLeft />
                  </IconButton>
                  <IconButton variant="ghost" size="xs" aria-label="The day after" disabled={!canStep(1)} onClick={() => onStep(1)}>
                    <ChevronRight />
                  </IconButton>
                </div>
              </div>
              <SheetDescription className="sr-only">Every booking on {longDay(dayKey)}, by time slot.</SheetDescription>

              {day ? (
                <dl className="grid grid-cols-4 gap-2">
                  <Figure label="Bookings" value={formatNumber(day.bookings)} />
                  <Figure label="Guests" value={formatNumber(day.guests)} />
                  <Figure label="Full" value={full === null ? '—' : `${full}%`} />
                  <Figure label="Booked" value={formatCurrency(day.revenue, currency, { compact: true })} />
                </dl>
              ) : null}
              {day ? <SearchInput value={search} onValueChange={setSearch} debounceMs={0} label="Search this day" placeholder="Guest, email, reference or activity…" shortcut={false} fieldClassName="w-full rounded-lg" /> : null}
            </SheetHeader>

            <SheetBody className="space-y-3 bg-surface-sunken/40">
              {!day ? (
                <EmptyNote icon={CalendarDays} title="No bookings on this day" body="Nothing on this day matches your search and filters." />
              ) : slots.length === 0 ? (
                <EmptyNote icon={SearchX} title="No one by that name" body="Try a surname, an email or a booking reference." />
              ) : (
                slots.map(({ slot, rows }) => {
                  const color = colorOf(slot.activity)
                  const fill = slot.capacity > 0 ? Math.min(1, slot.guests / slot.capacity) : 0
                  return (
                    <article key={slot.id} className="overflow-hidden rounded-xl border border-line bg-surface-raised shadow-[0_1px_2px_0_rgb(0_0_0/0.03)]">
                      <header className="flex items-center gap-3 px-3.5 py-3" style={{ backgroundImage: `linear-gradient(90deg, color-mix(in oklch, ${color} 10%, transparent), transparent 70%)` }}>
                        <span aria-hidden="true" className="h-9 w-1 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate text-sm font-semibold text-foreground">{slot.activity.name}</h3>
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-subtle tabular-nums">
                            <Clock aria-hidden="true" className="size-3" />
                            {clockOf(slot.startsAt)}
                            <span className="text-faint">·</span>
                            {slot.guests}
                            {slot.capacity > 0 ? ` of ${slot.capacity}` : ''} guests
                          </p>
                          {slot.capacity > 0 ? (
                            <span className="mt-1.5 block h-1 w-full max-w-[10rem] overflow-hidden rounded-full bg-surface-sunken" aria-hidden="true">
                              <span className="block h-full rounded-full" style={{ width: `${fill * 100}%`, backgroundColor: fill >= 1 ? 'var(--danger)' : color }} />
                            </span>
                          ) : null}
                        </div>
                        <IconButton variant="ghost" size="sm" aria-label={`Message the guests on ${slot.activity.name} at ${clockOf(slot.startsAt)}`} onClick={() => onMessage(slot.rows)}>
                          <MessageSquare />
                        </IconButton>
                      </header>
                      <ul className="divide-y divide-line-subtle border-t border-line-subtle">
                        {rows.map((row) => {
                          const owing = row.booking.total - row.booking.amountPaid
                          return (
                            <li key={row.booking.id}>
                              <button
                                type="button"
                                onClick={() => onOpenBooking(row)}
                                className="flex w-full min-w-0 items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-surface-sunken/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                              >
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-[0.8125rem] font-medium text-foreground">
                                    {row.customer.firstName} {row.customer.lastName}
                                  </span>
                                  <span className="block truncate text-xs text-subtle">
                                    <span className="font-mono">{row.booking.reference}</span> · {row.booking.partySize} {row.booking.partySize === 1 ? 'guest' : 'guests'}
                                    {owing > 0 ? <span className="font-medium text-warning"> · {formatCurrency(owing, currency)} to pay</span> : null}
                                  </span>
                                </span>
                                <StatusBadge kind="booking" status={row.booking.status} showIcon={false} className="shrink-0" />
                                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-faint" />
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    </article>
                  )
                })
              )}
            </SheetBody>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-line-subtle bg-surface px-2.5 py-2">
      <dt className="truncate text-[0.6875rem] font-medium text-subtle">{label}</dt>
      <dd className="mt-0.5 truncate font-display text-base leading-tight font-semibold text-foreground tabular-nums">{value}</dd>
    </div>
  )
}

function EmptyNote({ icon: Icon, title, body }: { icon: typeof CalendarDays; title: string; body: string }) {
  return (
    <div className="grid place-items-center rounded-xl border border-dashed border-line bg-surface px-6 py-14 text-center">
      <Icon aria-hidden="true" className="mb-2 size-5 text-subtle" />
      <p className="text-sm font-medium text-foreground">{title}</p>
      <p className="mt-1 text-xs text-subtle">{body}</p>
    </div>
  )
}
