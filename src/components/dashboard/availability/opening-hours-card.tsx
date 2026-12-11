'use client'

import * as React from 'react'
import { CalendarDays, Clock, Copy, Plus, RotateCcw, Save, Sun, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { IconButton } from '@/components/ui/icon-button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/components/ui/toaster'
import { useBookingDefaults } from '@/hooks/use-booking-defaults'
import {
  WEEKDAY_NAME,
  WEEK_ORDER,
  dateWords,
  hoursOn,
  seasonRange,
  weekOf,
  weekSummary,
  type HoursSeason,
  type OpenClose,
  type OperatingHours,
  type SpecialHours,
  type WeekHours,
} from '@/lib/business-hours'
import { cn } from '@/lib/utils'
import type { Tenant, WeekdayKey } from '@/types'

/* ==========================================================================
   Opening hours — the business's regular week, seasonal hours that come
   back every year, and days with hours of their own. Saved with the
   booking defaults (`hours`); with "only take bookings within these hours"
   on, every activity's times start inside them (activities that run on
   closed days, and times added for one day, are left alone).
   ========================================================================== */

const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`

function shiftKey(dateKey: string, days: number): string {
  const date = new Date(`${dateKey}T12:00:00`)
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const dayWords = (dateKey: string) => new Date(`${dateKey}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' })

/** Problems that stop a save: a closing time not after the opening time, a season without a name. */
function problemsOf(hours: OperatingHours): string[] {
  const bad = (value: OpenClose | null) => Boolean(value && value.close <= value.open)
  const out: string[] = []
  if (WEEK_ORDER.some((key) => bad(hours.week[key]))) out.push('Regular hours: a day closes before it opens.')
  if (hours.from && hours.to && hours.to < hours.from) out.push('Regular hours: the end date is before the start.')
  hours.seasons.forEach((season) => {
    if (!season.name.trim()) out.push('Every season needs a name.')
    if (season.to < season.from && !season.repeat) out.push(`${season.name.trim() || 'A season'}: it ends before it starts.`)
    if (WEEK_ORDER.some((key) => bad(season.week[key]))) out.push(`${season.name.trim() || 'A season'}: a day closes before it opens.`)
  })
  hours.days.forEach((day) => {
    if (bad(day.hours)) out.push(`${dayWords(day.date)}: it closes before it opens.`)
  })
  const dates = hours.days.map((day) => day.date)
  if (new Set(dates).size !== dates.length) out.push('A date has hours of its own twice.')
  return [...new Set(out)]
}

export function OpeningHoursCard({ tenant, todayKey }: { tenant: Tenant; todayKey: string }) {
  const { defaults, save } = useBookingDefaults(tenant.slug)
  const [draft, setDraft] = React.useState<OperatingHours>(defaults.hours)
  const touched = React.useRef(false)
  React.useEffect(() => {
    if (!touched.current) setDraft(defaults.hours)
  }, [defaults.hours])
  const update = (next: OperatingHours) => {
    touched.current = true
    setDraft(next)
  }
  const dirty = JSON.stringify(draft) !== JSON.stringify(defaults.hours)
  const problems = problemsOf(draft)

  const onSave = () => {
    if (problems.length > 0) {
      toast.error('Check the hours', { description: problems[0] })
      return
    }
    const clean: OperatingHours = {
      ...draft,
      seasons: draft.seasons.map((season) => ({ ...season, name: season.name.trim() })),
      days: [...draft.days].sort((a, b) => a.date.localeCompare(b.date)).map((day) => ({ ...day, ...(day.note?.trim() ? { note: day.note.trim() } : { note: undefined }) })),
    }
    if (save({ ...defaults, hours: clean })) {
      touched.current = false
      setDraft(clean)
      toast.success('Opening hours saved', { description: clean.enabled && clean.limitBookings ? 'Activities now start only within them.' : 'Shown to your team; bookings aren’t limited.' })
    }
  }

  const addSeason = () => {
    // Next summer by default: this year's if it hasn't started yet.
    const year = Number(todayKey.slice(0, 4)) + (todayKey.slice(5) > '06-01' ? 1 : 0)
    update({ ...draft, seasons: [...draft.seasons, { id: newId('season'), name: draft.seasons.length === 0 ? 'Summer' : '', from: `${year}-06-01`, to: `${year}-08-31`, repeat: true, week: { ...draft.week } }] })
  }
  const setSeason = (id: string, patch: Partial<HoursSeason>) => update({ ...draft, seasons: draft.seasons.map((season) => (season.id === id ? { ...season, ...patch } : season)) })
  const addDay = () => {
    // The next date from tomorrow that has no hours of its own yet.
    let date = shiftKey(todayKey, 1)
    while (draft.days.some((day) => day.date === date)) date = shiftKey(date, 1)
    update({ ...draft, days: [...draft.days, { id: newId('day'), date, hours: { open: '09:00', close: '13:00' } }] })
  }
  const setDay = (id: string, patch: Partial<SpecialHours>) => update({ ...draft, days: draft.days.map((day) => (day.id === id ? { ...day, ...patch } : day)) })

  const nextDays = Array.from({ length: 7 }, (_, index) => shiftKey(todayKey, index))

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2">
            <Clock className="size-4 text-primary" aria-hidden="true" />
            Opening hours
          </CardTitle>
          <CardDescription>When the business is open: every week, by season, and on days of their own.</CardDescription>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Switch checked={draft.enabled} onCheckedChange={(enabled) => update({ ...draft, enabled })} aria-label="Opening hours on" />
          {draft.enabled ? 'On' : 'Off'}
        </label>
      </CardHeader>

      <CardContent className="flex flex-col gap-7 pt-0">
        {!draft.enabled ? (
          <p className="rounded-xl bg-surface-sunken/60 px-4 py-3 text-sm text-muted">
            Off. Each activity follows its own schedule. Turn it on to set the hours you open, and keep bookings inside them.
          </p>
        ) : (
          <>
            {/* ---------- the next seven days ---------- */}
            <section aria-labelledby="hours-week">
              <h3 id="hours-week" className="text-sm font-semibold text-foreground">
                The next 7 days
              </h3>
              <ul className="mt-3 grid list-none grid-cols-2 gap-2 p-0 sm:grid-cols-4 lg:grid-cols-7">
                {nextDays.map((dateKey) => {
                  const day = hoursOn(draft, dateKey)
                  return (
                    <li
                      key={dateKey}
                      className={cn(
                        'flex flex-col rounded-xl border px-3 py-2.5',
                        day?.hours ? 'border-line bg-surface' : 'border-line bg-surface-sunken/60',
                        day?.source === 'day' && 'border-primary/40 bg-primary-soft/30',
                      )}
                    >
                      <span className="text-xs font-medium text-subtle">{dateKey === todayKey ? 'Today' : dayWords(dateKey)}</span>
                      <span className={cn('mt-1 text-sm font-semibold tabular', day?.hours ? 'text-foreground' : 'text-muted')}>
                        {day?.hours ? `${day.hours.open}–${day.hours.close}` : 'Closed'}
                      </span>
                      <span className="mt-0.5 truncate text-xs text-subtle">
                        {day?.source === 'regular' ? 'Regular' : day?.source === 'outside' ? 'Outside your dates' : (day?.name ?? (day?.source === 'season' ? 'Season' : 'Own hours'))}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </section>

            {/* ---------- regular week ---------- */}
            <section aria-labelledby="hours-regular" className="flex flex-col gap-3">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h3 id="hours-regular" className="text-sm font-semibold text-foreground">
                    Regular hours
                  </h3>
                  <p className="mt-0.5 text-xs text-subtle">Your usual week between these dates, unless a season or a day says otherwise.</p>
                </div>
                <Button size="sm" variant="ghost" leftIcon={<Copy />} onClick={() => update({ ...draft, week: weekOf(draft.week['1']) })}>
                  Monday’s hours every day
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-surface-sunken/30 px-3.5 py-3">
                <label className="flex items-center gap-2 text-sm text-muted">
                  From
                  <Input type="date" size="sm" aria-label="Regular hours start" value={draft.from ?? ''} onChange={(event) => update({ ...draft, from: event.target.value || null })} className="w-44" />
                </label>
                <label className="flex items-center gap-2 text-sm text-muted">
                  until
                  <Input
                    type="date"
                    size="sm"
                    aria-label="Regular hours end"
                    disabled={draft.to === null}
                    min={draft.from ?? undefined}
                    value={draft.to ?? ''}
                    onChange={(event) => update({ ...draft, to: event.target.value || null })}
                    className="w-44"
                  />
                </label>
                <label className="flex items-center gap-2 text-sm text-muted">
                  <Checkbox checked={draft.to === null} onCheckedChange={(checked) => update({ ...draft, to: checked === true ? null : shiftKey(draft.from ?? todayKey, 364) })} />
                  No end date
                </label>
                <span className="w-full text-xs text-subtle">
                  {draft.from || draft.to
                    ? `Regular hours apply ${draft.from ? `from ${dateWords(draft.from)}` : 'from now'}${draft.to ? ` until ${dateWords(draft.to)}` : ''}. Outside these dates you are closed unless a season covers the day.`
                    : 'Leave the start empty to begin now.'}
                </span>
              </div>
              <WeekEditor week={draft.week} onChange={(week) => update({ ...draft, week })} idPrefix="regular" />
            </section>

            {/* ---------- seasons ---------- */}
            <section aria-labelledby="hours-seasons" className="flex flex-col gap-3">
              <div>
                <h3 id="hours-seasons" className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Sun className="size-4 text-warning" aria-hidden="true" />
                  Seasonal hours
                </h3>
                <p className="mt-0.5 text-xs text-subtle">Hours for part of the year, once or every year. A later season wins where two overlap.</p>
              </div>
              {draft.seasons.map((season) => (
                <SeasonEditor
                  key={season.id}
                  season={season}
                  onChange={(patch) => setSeason(season.id, patch)}
                  onRemove={() => update({ ...draft, seasons: draft.seasons.filter((entry) => entry.id !== season.id) })}
                />
              ))}
              <Button size="sm" variant="secondary" leftIcon={<Plus />} className="self-start" onClick={addSeason}>
                Add seasonal hours
              </Button>
            </section>

            {/* ---------- days of their own ---------- */}
            <section aria-labelledby="hours-days" className="flex flex-col gap-3">
              <div>
                <h3 id="hours-days" className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <CalendarDays className="size-4 text-primary" aria-hidden="true" />
                  Hours for a specific day
                </h3>
                <p className="mt-0.5 text-xs text-subtle">A holiday eve, an event, a late opening. Wins over the season and the regular week.</p>
              </div>
              {draft.days.length > 0 ? (
                <ul className="flex list-none flex-col gap-2 p-0">
                  {draft.days.map((day) => (
                    <li key={day.id} className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 lg:flex-row lg:items-center">
                      <Input type="date" aria-label="Date" min={todayKey} value={day.date} onChange={(event) => event.target.value && setDay(day.id, { date: event.target.value })} className="lg:w-44" />
                      <label className="flex shrink-0 items-center gap-2 text-sm text-muted">
                        <Switch checked={day.hours !== null} onCheckedChange={(on) => setDay(day.id, { hours: on ? { open: '09:00', close: '17:00' } : null })} aria-label={`Open on ${dayWords(day.date)}`} />
                        {day.hours ? 'Open' : 'Closed'}
                      </label>
                      {day.hours ? (
                        <TimePair value={day.hours} onChange={(hours) => setDay(day.id, { hours })} label={dayWords(day.date)} />
                      ) : (
                        <span className="text-sm text-muted lg:w-[15.5rem]">Closed all day</span>
                      )}
                      <Input aria-label="Note" value={day.note ?? ''} placeholder="Christmas Eve" onChange={(event) => setDay(day.id, { note: event.target.value })} className="lg:flex-1" />
                      <IconButton variant="ghost" size="sm" aria-label={`Remove ${dayWords(day.date)}`} className="self-end text-muted hover:text-danger lg:self-center" onClick={() => update({ ...draft, days: draft.days.filter((entry) => entry.id !== day.id) })}>
                        <Trash2 />
                      </IconButton>
                    </li>
                  ))}
                </ul>
              ) : null}
              <Button size="sm" variant="secondary" leftIcon={<Plus />} className="self-start" onClick={addDay}>
                Add a day
              </Button>
            </section>

            {/* ---------- what they do ---------- */}
            <div className="flex items-start justify-between gap-4 rounded-xl border border-line bg-surface p-3.5">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">Only take bookings within these hours</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">
                  Activities can start only while you are open, and days you are closed take no bookings. Activities set to run on closed days, and times you add for one day, still run.
                </p>
              </div>
              <Switch checked={draft.limitBookings} onCheckedChange={(limitBookings) => update({ ...draft, limitBookings })} aria-label="Only take bookings within these hours" className="mt-0.5 shrink-0" />
            </div>
          </>
        )}

        {problems.length > 0 && draft.enabled ? (
          <ul className="list-none rounded-xl border border-danger/40 bg-danger-soft/40 p-3 text-sm text-danger">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line-subtle pt-4">
          <span className="mr-auto text-xs text-subtle">{dirty ? 'Changes not saved yet.' : draft.enabled ? weekSummary(draft.week) : 'Off'}</span>
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<RotateCcw />}
            disabled={!dirty}
            onClick={() => {
              touched.current = false
              setDraft(defaults.hours)
            }}
          >
            Reset
          </Button>
          <Button size="sm" leftIcon={<Save />} disabled={!dirty} onClick={onSave}>
            Save hours
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

/* ---------- a week of hours ---------- */

function WeekEditor({ week, onChange, idPrefix }: { week: WeekHours; onChange: (week: WeekHours) => void; idPrefix: string }) {
  const set = (key: WeekdayKey, value: OpenClose | null) => onChange({ ...week, [key]: value })
  return (
    <ul className="divide-y divide-line-subtle overflow-hidden rounded-xl border border-line">
      {WEEK_ORDER.map((key) => {
        const hours = week[key]
        return (
          <li key={`${idPrefix}-${key}`} className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 bg-surface px-3.5 py-2.5', !hours && 'bg-surface-sunken/40')}>
            <span className={cn('w-24 text-sm font-medium', hours ? 'text-foreground' : 'text-muted')}>{WEEKDAY_NAME[key]}</span>
            <label className="flex w-24 items-center gap-2 text-sm text-muted">
              <Switch checked={Boolean(hours)} onCheckedChange={(on) => set(key, on ? { open: '09:00', close: '17:00' } : null)} aria-label={`Open on ${WEEKDAY_NAME[key]}`} />
              {hours ? 'Open' : 'Closed'}
            </label>
            {hours ? <TimePair value={hours} onChange={(value) => set(key, value)} label={WEEKDAY_NAME[key]} /> : null}
          </li>
        )
      })}
    </ul>
  )
}

function TimePair({ value, onChange, label }: { value: OpenClose; onChange: (value: OpenClose) => void; label: string }) {
  const bad = value.close <= value.open
  return (
    <span className="flex items-center gap-2">
      <Input type="time" step={900} size="sm" aria-label={`${label} opens`} value={value.open} onChange={(event) => event.target.value && onChange({ ...value, open: event.target.value })} className="w-[7.25rem]" />
      <span className="text-sm text-subtle">to</span>
      <Input
        type="time"
        step={900}
        size="sm"
        aria-label={`${label} closes`}
        aria-invalid={bad ? true : undefined}
        value={value.close}
        onChange={(event) => event.target.value && onChange({ ...value, close: event.target.value })}
        className="w-[7.25rem]"
      />
    </span>
  )
}

/* ---------- a season ---------- */

function SeasonEditor({ season, onChange, onRemove }: { season: HoursSeason; onChange: (patch: Partial<HoursSeason>) => void; onRemove: () => void }) {
  const [open, setOpen] = React.useState(true)
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface-sunken/30 p-3.5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <Input aria-label="Season name" value={season.name} placeholder="Summer" onChange={(event) => onChange({ name: event.target.value })} className="lg:w-44" />
        <span className="flex flex-wrap items-center gap-2 text-sm text-muted">
          <Input type="date" size="sm" aria-label={`${season.name || 'Season'} starts`} value={season.from} onChange={(event) => event.target.value && onChange({ from: event.target.value })} className="w-44" />
          to
          <Input
            type="date"
            size="sm"
            aria-label={`${season.name || 'Season'} ends`}
            min={season.repeat ? undefined : season.from}
            value={season.to}
            onChange={(event) => event.target.value && onChange({ to: event.target.value })}
            className="w-44"
          />
          <label className="flex items-center gap-2">
            <Checkbox checked={season.repeat} onCheckedChange={(checked) => onChange({ repeat: checked === true })} />
            Every year
          </label>
        </span>
        <span className="flex items-center gap-1 lg:ml-auto">
          <Button size="sm" variant="ghost" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
            {open ? 'Hide days' : 'Edit days'}
          </Button>
          <IconButton variant="ghost" size="sm" aria-label={`Remove ${season.name || 'season'}`} className="text-muted hover:text-danger" onClick={onRemove}>
            <Trash2 />
          </IconButton>
        </span>
      </div>
      <p className="text-xs text-subtle">
        {seasonRange(season)} · {weekSummary(season.week)}
      </p>
      {open ? <WeekEditor week={season.week} onChange={(week) => onChange({ week })} idPrefix={season.id} /> : null}
    </div>
  )
}

