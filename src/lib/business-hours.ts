import type { WeekdayKey } from '@/types'

/* ==========================================================================
   Opening hours — when the business is open, set on Availability:

     regular     a week of hours (a weekday can be closed), from a date
                 and until a date or for good; outside them, closed
     seasons     a date range with its own week ("Summer 2027",
                 1 Jun – 31 Aug 2027), once or every year from then on;
                 a yearly one can run over New Year
     days        one date with its own hours ("Christmas Eve", 9:00–13:00)

   For a date, a day of its own wins, then the season covering it (a later
   season over an earlier one), then the regular week. With "only take
   bookings within these hours" on, activities start only inside them.
   Pure and browser- and server-safe. Times are "HH:MM", 24-hour.
   ========================================================================== */

export interface OpenClose {
  open: string
  close: string
}

/** A weekday's hours; null: closed that weekday. */
export type WeekHours = Record<WeekdayKey, OpenClose | null>

export interface HoursSeason {
  id: string
  name: string
  /** "YYYY-MM-DD", inclusive. */
  from: string
  to: string
  /** Comes back every year from the year it starts, on the same days. */
  repeat: boolean
  week: WeekHours
}

export interface SpecialHours {
  id: string
  /** "YYYY-MM-DD". */
  date: string
  /** null: closed all day. */
  hours: OpenClose | null
  /** "Christmas Eve", "Staff party". */
  note?: string
}

export interface OperatingHours {
  enabled: boolean
  /** Activities start only within the hours. */
  limitBookings: boolean
  week: WeekHours
  /** The regular week runs from this date ("YYYY-MM-DD"); null: from now. */
  from: string | null
  /** ...until this date; null: no end. */
  to: string | null
  seasons: HoursSeason[]
  days: SpecialHours[]
}

export const WEEK_ORDER: WeekdayKey[] = ['1', '2', '3', '4', '5', '6', '0']
export const WEEKDAY_NAME: Record<WeekdayKey, string> = { '0': 'Sunday', '1': 'Monday', '2': 'Tuesday', '3': 'Wednesday', '4': 'Thursday', '5': 'Friday', '6': 'Saturday' }
export const WEEKDAY_SHORT: Record<WeekdayKey, string> = { '0': 'Sun', '1': 'Mon', '2': 'Tue', '3': 'Wed', '4': 'Thu', '5': 'Fri', '6': 'Sat' }
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export const weekOf = (hours: OpenClose | null): WeekHours => ({ '0': hours, '1': hours, '2': hours, '3': hours, '4': hours, '5': hours, '6': hours })

export const DEFAULT_OPERATING_HOURS: OperatingHours = {
  enabled: false,
  limitBookings: true,
  week: weekOf({ open: '08:00', close: '18:00' }),
  from: null,
  to: null,
  seasons: [],
  days: [],
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const MMDD = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const DAY = /^\d{4}-\d{2}-\d{2}$/

function cleanOpenClose(value: unknown): OpenClose | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Partial<OpenClose>
  if (typeof raw.open !== 'string' || typeof raw.close !== 'string' || !TIME.test(raw.open) || !TIME.test(raw.close)) return null
  return { open: raw.open, close: raw.close }
}

function cleanWeek(value: unknown, fallback: WeekHours): WeekHours {
  if (!value || typeof value !== 'object') return fallback
  const raw = value as Record<string, unknown>
  return Object.fromEntries(WEEK_ORDER.map((key) => [key, key in raw ? cleanOpenClose(raw[key]) : fallback[key]])) as WeekHours
}

/** Stored hours over the defaults: anything broken is dropped. */
export function cleanOperatingHours(value: unknown): OperatingHours {
  const base = DEFAULT_OPERATING_HOURS
  if (!value || typeof value !== 'object') return base
  const raw = value as Partial<OperatingHours>
  return {
    enabled: Boolean(raw.enabled),
    limitBookings: raw.limitBookings !== false,
    week: cleanWeek(raw.week, base.week),
    from: typeof raw.from === 'string' && DAY.test(raw.from) ? raw.from : null,
    to: typeof raw.to === 'string' && DAY.test(raw.to) ? raw.to : null,
    seasons: Array.isArray(raw.seasons)
      ? raw.seasons.flatMap((season) => {
          if (!season || typeof season.id !== 'string') return []
          // Saved before seasons had a year ("06-01"): this year's dates, every year.
          const year = new Date().getFullYear()
          const dated = (value: unknown) => (typeof value === 'string' ? (DAY.test(value) ? value : MMDD.test(value) ? `${year}-${value}` : null) : null)
          const from = dated(season.from)
          const to = dated(season.to)
          if (!from || !to) return []
          const repeat = typeof season.repeat === 'boolean' ? season.repeat : MMDD.test(String(season.from))
          return [{ id: season.id, name: typeof season.name === 'string' ? season.name : '', from, to, repeat, week: cleanWeek(season.week, base.week) }]
        })
      : [],
    days: Array.isArray(raw.days)
      ? raw.days.flatMap((day) =>
          day && typeof day.id === 'string' && typeof day.date === 'string' && DAY.test(day.date)
            ? [{ id: day.id, date: day.date, hours: cleanOpenClose(day.hours), ...(typeof day.note === 'string' && day.note.trim() ? { note: day.note } : {}) }]
            : [],
        )
      : [],
  }
}

/**
 * The season covers this date. Once: from–to. Every year: the same days in
 * each year from its first, running over New Year when it ends before it starts
 * in the calendar (1 Nov – 31 Mar).
 */
export function seasonCovers(season: Pick<HoursSeason, 'from' | 'to' | 'repeat'>, dateKey: string): boolean {
  if (!season.repeat) return dateKey >= season.from && dateKey <= season.to
  if (dateKey < season.from) return false
  const md = dateKey.slice(5, 10)
  const start = season.from.slice(5, 10)
  const end = season.to.slice(5, 10)
  return start <= end ? md >= start && md <= end : md >= start || md <= end
}

/** The regular week covers this date: inside its from and to. */
export const regularCovers = (hours: Pick<OperatingHours, 'from' | 'to'>, dateKey: string) => (!hours.from || dateKey >= hours.from) && (!hours.to || dateKey <= hours.to)

export interface HoursOnDay {
  /** null: closed. */
  hours: OpenClose | null
  /** outside: no season covers it and the regular week has not started or has ended. */
  source: 'day' | 'season' | 'regular' | 'outside'
  /** The season's name or the day's note. */
  name?: string
}

/** The business's hours on a date. Undefined when opening hours are off. */
export function hoursOn(hours: OperatingHours | null | undefined, dateKey: string): HoursOnDay | undefined {
  if (!hours?.enabled) return undefined
  const day = hours.days.find((entry) => entry.date === dateKey)
  if (day) return { hours: day.hours, source: 'day', ...(day.note?.trim() ? { name: day.note.trim() } : {}) }
  const weekday = String(new Date(`${dateKey}T12:00:00`).getDay()) as WeekdayKey
  for (let index = hours.seasons.length - 1; index >= 0; index--) {
    const season = hours.seasons[index]
    if (seasonCovers(season, dateKey)) return { hours: season.week[weekday], source: 'season', ...(season.name.trim() ? { name: season.name.trim() } : {}) }
  }
  if (!regularCovers(hours, dateKey)) return { hours: null, source: 'outside' }
  return { hours: hours.week[weekday], source: 'regular' }
}

/** A start time falls within the hours: from opening up to (not at) closing. */
export const startsWithin = (time: string, hours: OpenClose) => time >= hours.open && time < hours.close

/* ---------- words ---------- */

/** "9:00 AM", "5:30 PM". */
export function clock12(time: string): string {
  const [h, m] = time.split(':').map(Number)
  const suffix = h >= 12 ? 'PM' : 'AM'
  const hour = h % 12 === 0 ? 12 : h % 12
  return `${hour}:${String(m).padStart(2, '0')} ${suffix}`
}

export const openCloseLabel = (hours: OpenClose | null) => (hours ? `${clock12(hours.open)}–${clock12(hours.close)}` : 'Closed')

/** "Mon–Fri 8:00 AM–6:00 PM · Sat, Sun 9:00 AM–5:00 PM": weekdays in a row with the same hours, grouped. */
export function weekSummary(week: WeekHours): string {
  const groups: { days: WeekdayKey[]; label: string }[] = []
  for (const key of WEEK_ORDER) {
    const label = openCloseLabel(week[key])
    const last = groups[groups.length - 1]
    if (last && last.label === label) last.days.push(key)
    else groups.push({ days: [key], label })
  }
  return groups
    .map((group) => {
      const days = group.days.length >= 3 ? `${WEEKDAY_SHORT[group.days[0]]}–${WEEKDAY_SHORT[group.days[group.days.length - 1]]}` : group.days.map((key) => WEEKDAY_SHORT[key]).join(', ')
      return `${days} ${group.label}`
    })
    .join(' · ')
}

/** "1 Jun 2027". */
export const dateWords = (dateKey: string) => `${Number(dateKey.slice(8, 10))} ${MONTHS[Number(dateKey.slice(5, 7)) - 1].slice(0, 3)} ${dateKey.slice(0, 4)}`

/** "Every year from 2027, 1 Jun – 31 Aug" or "1 Jun 2027 – 31 Aug 2027". */
export function seasonRange(season: Pick<HoursSeason, 'from' | 'to' | 'repeat'>): string {
  if (!season.repeat) return `${dateWords(season.from)} – ${dateWords(season.to)}`
  const short = (dateKey: string) => `${Number(dateKey.slice(8, 10))} ${MONTHS[Number(dateKey.slice(5, 7)) - 1].slice(0, 3)}`
  return `Every year from ${season.from.slice(0, 4)}, ${short(season.from)} – ${short(season.to)}`
}
