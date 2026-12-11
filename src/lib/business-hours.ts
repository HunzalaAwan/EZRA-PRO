import type { WeekdayKey } from '@/types'

/* ==========================================================================
   Opening hours — when the business is open, set on Availability:

     regular     a week of hours (a weekday can be closed)
     seasons     a date range that comes back every year ("Summer",
                 1 Jun – 31 Aug; it can run over New Year) with its own week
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
  /** "MM-DD", every year. */
  from: string
  to: string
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
    seasons: Array.isArray(raw.seasons)
      ? raw.seasons.flatMap((season) =>
          season && typeof season.id === 'string' && MMDD.test(season.from) && MMDD.test(season.to)
            ? [{ id: season.id, name: typeof season.name === 'string' ? season.name : '', from: season.from, to: season.to, week: cleanWeek(season.week, base.week) }]
            : [],
        )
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

/** The season covers this "MM-DD": inside from–to, which can run over New Year. */
export function seasonCovers(season: Pick<HoursSeason, 'from' | 'to'>, monthDay: string): boolean {
  return season.from <= season.to ? monthDay >= season.from && monthDay <= season.to : monthDay >= season.from || monthDay <= season.to
}

export interface HoursOnDay {
  /** null: closed. */
  hours: OpenClose | null
  source: 'day' | 'season' | 'regular'
  /** The season's name or the day's note. */
  name?: string
}

/** The business's hours on a date. Undefined when opening hours are off. */
export function hoursOn(hours: OperatingHours | null | undefined, dateKey: string): HoursOnDay | undefined {
  if (!hours?.enabled) return undefined
  const day = hours.days.find((entry) => entry.date === dateKey)
  if (day) return { hours: day.hours, source: 'day', ...(day.note?.trim() ? { name: day.note.trim() } : {}) }
  const weekday = String(new Date(`${dateKey}T12:00:00`).getDay()) as WeekdayKey
  const monthDay = dateKey.slice(5, 10)
  for (let index = hours.seasons.length - 1; index >= 0; index--) {
    const season = hours.seasons[index]
    if (seasonCovers(season, monthDay)) return { hours: season.week[weekday], source: 'season', ...(season.name.trim() ? { name: season.name.trim() } : {}) }
  }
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

/** "1 Jun – 31 Aug". */
export function seasonRange(season: Pick<HoursSeason, 'from' | 'to'>): string {
  const word = (mmdd: string) => `${Number(mmdd.slice(3, 5))} ${MONTHS[Number(mmdd.slice(0, 2)) - 1].slice(0, 3)}`
  return `${word(season.from)} – ${word(season.to)}`
}
