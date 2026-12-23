/* ==========================================================================
   NOTIFICATION PREFERENCES
   What the team hears about, and how: email, text, push on this device, and
   the bell in the dashboard (with its sound). Kept per business in the
   browser for the demo, read and written through useNotificationPrefs.
   ========================================================================== */

export type NotifyChannel = 'email' | 'sms' | 'push' | 'bell'

export const NOTIFY_CHANNELS: NotifyChannel[] = ['email', 'sms', 'push', 'bell']

export type NotifyGroup = 'bookings' | 'payments' | 'guests' | 'operations'

export interface NotifyEvent {
  id: string
  group: NotifyGroup
  label: string
  description: string
  /** Lets quiet hours through when that is switched on. */
  urgent?: boolean
  /** Channels that make no sense for it, e.g. a text for every review. */
  never?: NotifyChannel[]
}

export const NOTIFY_GROUPS: { id: NotifyGroup; label: string }[] = [
  { id: 'bookings', label: 'Bookings' },
  { id: 'payments', label: 'Payments' },
  { id: 'guests', label: 'Guests and messages' },
  { id: 'operations', label: 'On the day' },
]

export const NOTIFY_EVENTS: NotifyEvent[] = [
  { id: 'booking_new', group: 'bookings', label: 'New booking', description: 'Someone books online, by phone or at the desk.' },
  { id: 'booking_request', group: 'bookings', label: 'Booking waiting for approval', description: 'A request you need to accept or decline.', urgent: true },
  { id: 'booking_changed', group: 'bookings', label: 'Booking changed', description: 'A guest moves the date or time, or changes the group size.' },
  { id: 'booking_cancelled', group: 'bookings', label: 'Booking cancelled', description: 'A guest or your team cancels.' },
  { id: 'cart_recovered', group: 'bookings', label: 'Abandoned cart recovered', description: 'A guest who left checkout comes back and books.' },

  { id: 'payment_received', group: 'payments', label: 'Payment received', description: 'A deposit or balance is paid.', never: ['sms'] },
  { id: 'payment_failed', group: 'payments', label: 'Payment failed', description: 'A card is declined or a balance cannot be collected.', urgent: true },
  { id: 'refund_issued', group: 'payments', label: 'Refund issued', description: 'Money goes back to a guest.' },
  { id: 'dispute_opened', group: 'payments', label: 'Chargeback or dispute', description: 'A guest disputes a payment with their bank.', urgent: true },
  { id: 'payout_sent', group: 'payments', label: 'Payout sent', description: 'Money is on its way to your bank.', never: ['sms'] },

  { id: 'message_new', group: 'guests', label: 'New message from a guest', description: 'A reply by email or text lands in your Inbox.' },
  { id: 'review_new', group: 'guests', label: 'New review', description: 'A guest leaves a review.', never: ['sms'] },
  { id: 'review_low', group: 'guests', label: 'Low rating', description: 'A review of 1 or 2 stars, so you can reply quickly.', urgent: true },
  { id: 'waiver_missing', group: 'guests', label: 'Waiver not signed', description: 'A guest is due tomorrow and has not signed.' },

  { id: 'slot_full', group: 'operations', label: 'Time slot sold out', description: 'A time slot reaches its capacity.' },
  { id: 'staff_missing', group: 'operations', label: 'No staff assigned', description: 'A time slot with guests has nobody on it within 24 hours.', urgent: true },
  { id: 'guest_late', group: 'operations', label: 'Guests not checked in', description: 'Fifteen minutes before the start, someone has not arrived.' },
  { id: 'weather_alert', group: 'operations', label: 'Weather warning', description: 'A forecast that could affect a time slot today or tomorrow.', urgent: true },
]

export type BellSound = 'chime' | 'bell' | 'pop' | 'none'

export const BELL_SOUNDS: { value: BellSound; label: string }[] = [
  { value: 'chime', label: 'Chime' },
  { value: 'bell', label: 'Bell' },
  { value: 'pop', label: 'Pop' },
  { value: 'none', label: 'Silent' },
]

export type NotifyPreset = 'everything' | 'recommended' | 'urgent' | 'custom'

export interface NotificationPrefs {
  /** event id → channel → on. */
  matrix: Record<string, Record<NotifyChannel, boolean>>
  channels: {
    email: { on: boolean; address: string; also: string }
    sms: { on: boolean; number: string }
    push: { on: boolean }
    bell: { on: boolean; sound: BellSound; volume: number; badge: boolean }
  }
  quiet: { on: boolean; from: string; to: string; urgentThrough: boolean }
  /** Emails one by one, or gathered into an hourly round-up. */
  emailPace: 'instant' | 'hourly'
  digest: { daily: boolean; dailyAt: string; weekly: boolean; weeklyOn: 'mon' | 'fri' | 'sun' }
}

const allowed = (event: NotifyEvent, channel: NotifyChannel) => !event.never?.includes(channel)

/** The matrix for a preset. */
export function presetMatrix(preset: Exclude<NotifyPreset, 'custom'>): NotificationPrefs['matrix'] {
  return Object.fromEntries(
    NOTIFY_EVENTS.map((event) => {
      const on = (channel: NotifyChannel) => {
        if (!allowed(event, channel)) return false
        if (preset === 'everything') return true
        if (preset === 'urgent') return Boolean(event.urgent)
        // Recommended: the bell for everything, email for most, push and text for what needs you now.
        if (channel === 'bell') return true
        if (channel === 'email') return event.id !== 'slot_full' && event.id !== 'guest_late'
        if (channel === 'push') return Boolean(event.urgent) || event.id === 'booking_new' || event.id === 'message_new'
        return Boolean(event.urgent)
      }
      return [event.id, { email: on('email'), sms: on('sms'), push: on('push'), bell: on('bell') }]
    }),
  )
}

/** Which preset the matrix matches, if any. */
export function presetOf(matrix: NotificationPrefs['matrix']): NotifyPreset {
  for (const preset of ['recommended', 'everything', 'urgent'] as const) {
    const target = presetMatrix(preset)
    if (NOTIFY_EVENTS.every((event) => NOTIFY_CHANNELS.every((channel) => Boolean(matrix[event.id]?.[channel]) === target[event.id][channel]))) return preset
  }
  return 'custom'
}

export function isAllowed(eventId: string, channel: NotifyChannel) {
  const event = NOTIFY_EVENTS.find((entry) => entry.id === eventId)
  return event ? allowed(event, channel) : false
}

export function defaultNotificationPrefs(contact: { email: string; phone: string }): NotificationPrefs {
  return {
    matrix: presetMatrix('recommended'),
    channels: {
      email: { on: true, address: contact.email, also: '' },
      sms: { on: false, number: contact.phone },
      push: { on: false },
      bell: { on: true, sound: 'chime', volume: 0.6, badge: true },
    },
    quiet: { on: true, from: '21:00', to: '07:00', urgentThrough: true },
    emailPace: 'instant',
    digest: { daily: true, dailyAt: '07:00', weekly: true, weeklyOn: 'mon' },
  }
}

/** Saved prefs over the defaults, so events added later still get a setting. */
export function mergeNotificationPrefs(base: NotificationPrefs, saved: Partial<NotificationPrefs> | null): NotificationPrefs {
  if (!saved) return base
  const matrix = { ...base.matrix }
  for (const event of NOTIFY_EVENTS) {
    const row = saved.matrix?.[event.id]
    if (row) matrix[event.id] = { email: Boolean(row.email), sms: Boolean(row.sms), push: Boolean(row.push), bell: Boolean(row.bell) }
  }
  return {
    matrix,
    channels: {
      email: { ...base.channels.email, ...saved.channels?.email },
      sms: { ...base.channels.sms, ...saved.channels?.sms },
      push: { ...base.channels.push, ...saved.channels?.push },
      bell: { ...base.channels.bell, ...saved.channels?.bell },
    },
    quiet: { ...base.quiet, ...saved.quiet },
    emailPace: saved.emailPace === 'hourly' ? 'hourly' : 'instant',
    digest: { ...base.digest, ...saved.digest },
  }
}

/* --------------------------------------------------------------------------
   The bell's sound, made in the browser so there is no file to load.
   -------------------------------------------------------------------------- */

export function playBellSound(sound: BellSound, volume: number) {
  if (sound === 'none' || typeof window === 'undefined') return
  const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Context) return
  const audio = new Context()
  const level = Math.max(0, Math.min(1, volume)) * 0.35
  const tone = (frequency: number, start: number, length: number, type: OscillatorType) => {
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.type = type
    osc.frequency.value = frequency
    const at = audio.currentTime + start
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(level, at + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    osc.connect(gain).connect(audio.destination)
    osc.start(at)
    osc.stop(at + length + 0.05)
  }
  if (sound === 'chime') {
    tone(880, 0, 0.5, 'sine')
    tone(1318.5, 0.14, 0.7, 'sine')
  } else if (sound === 'bell') {
    tone(1046.5, 0, 1.2, 'triangle')
    tone(2093, 0, 0.6, 'sine')
  } else {
    tone(660, 0, 0.12, 'sine')
  }
  window.setTimeout(() => void audio.close(), 1600)
}
