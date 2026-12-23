'use client'

import * as React from 'react'
import {
  Bell,
  BellRing,
  CalendarClock,
  Mail,
  MessageSquareText,
  Moon,
  Play,
  Send,
  Smartphone,
  Zap,
  type LucideIcon,
} from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/components/ui/toaster'
import { useNotificationPrefs } from '@/hooks/use-notification-prefs'
import {
  BELL_SOUNDS,
  NOTIFY_CHANNELS,
  NOTIFY_EVENTS,
  NOTIFY_GROUPS,
  isAllowed,
  playBellSound,
  presetMatrix,
  presetOf,
  type BellSound,
  type NotificationPrefs,
  type NotifyChannel,
  type NotifyPreset,
} from '@/lib/notification-prefs'
import { cn } from '@/lib/utils'
import type { Tenant } from '@/types'

/* ==========================================================================
   NOTIFICATIONS
   1. A preset (everything, recommended, urgent only) and a test.
   2. The four ways to hear: email, text, push on this device, the bell.
   3. Each event against each way, grouped, with the urgent ones marked.
   4. Quiet hours, and the daily and weekly summaries.
   ========================================================================== */

const CHANNEL: Record<NotifyChannel, { label: string; short: string; icon: LucideIcon; tint: string }> = {
  email: { label: 'Email', short: 'Email', icon: Mail, tint: 'bg-info-soft text-info' },
  sms: { label: 'Text message', short: 'Text', icon: MessageSquareText, tint: 'bg-success-soft text-success' },
  push: { label: 'Push', short: 'Push', icon: Smartphone, tint: 'bg-accent-soft text-accent' },
  bell: { label: 'Bell', short: 'Bell', icon: Bell, tint: 'bg-warning-soft text-warning' },
}

type PushState = 'unsupported' | 'default' | 'granted' | 'denied'

function usePushPermission(): [PushState, () => Promise<PushState>] {
  const [state, setState] = React.useState<PushState>('default')
  React.useEffect(() => {
    setState(typeof window !== 'undefined' && 'Notification' in window ? (Notification.permission as PushState) : 'unsupported')
  }, [])
  const ask = React.useCallback(async () => {
    if (!('Notification' in window)) return 'unsupported' as const
    const next = (await Notification.requestPermission()) as PushState
    setState(next)
    return next
  }, [])
  return [state, ask]
}

export function NotificationsSettingsClient({ tenant }: { tenant: Tenant }) {
  const { prefs, save } = useNotificationPrefs(tenant)
  const [push, askPush] = usePushPermission()
  const preset = presetOf(prefs.matrix)

  const set = (patch: (current: NotificationPrefs) => NotificationPrefs) => save(patch)
  const setChannel = <C extends NotifyChannel>(channel: C, patch: Partial<NotificationPrefs['channels'][C]>) =>
    set((current) => ({ ...current, channels: { ...current.channels, [channel]: { ...current.channels[channel], ...patch } } as NotificationPrefs['channels'] }))
  const toggle = (eventId: string, channel: NotifyChannel) =>
    set((current) => ({ ...current, matrix: { ...current.matrix, [eventId]: { ...current.matrix[eventId], [channel]: !current.matrix[eventId]?.[channel] } } }))
  const setGroup = (group: string, channel: NotifyChannel, on: boolean) =>
    set((current) => {
      const matrix = { ...current.matrix }
      for (const event of NOTIFY_EVENTS) if (event.group === group && isAllowed(event.id, channel)) matrix[event.id] = { ...matrix[event.id], [channel]: on }
      return { ...current, matrix }
    })
  const applyPreset = (next: NotifyPreset) => {
    if (next === 'custom') return
    set((current) => ({ ...current, matrix: presetMatrix(next) }))
    toast.success(next === 'everything' ? 'Everything switched on' : next === 'urgent' ? 'Only urgent notifications' : 'Recommended settings applied')
  }

  const turnOnPush = async (on: boolean) => {
    if (!on) return setChannel('push', { on: false })
    const state = push === 'granted' ? 'granted' : await askPush()
    if (state === 'granted') {
      setChannel('push', { on: true })
      toast.success('Push notifications on for this device')
    } else if (state === 'denied') {
      toast.error('Notifications are blocked in this browser', { description: 'Allow them in the site settings next to the address bar, then try again.' })
    } else if (state === 'unsupported') {
      toast.error('This browser does not support push notifications')
    }
  }

  const sendTest = () => {
    const sent: string[] = []
    if (prefs.channels.email.on && prefs.channels.email.address) sent.push(`email to ${prefs.channels.email.address}`)
    if (prefs.channels.sms.on && prefs.channels.sms.number) sent.push(`text to ${prefs.channels.sms.number}`)
    if (prefs.channels.push.on && push === 'granted') {
      new Notification(`${tenant.name}: test notification`, { body: 'New booking · Sunset Sail · 4 guests · 5:30pm' })
      sent.push('push')
    }
    if (prefs.channels.bell.on) {
      playBellSound(prefs.channels.bell.sound, prefs.channels.bell.volume)
      sent.push('the bell')
    }
    if (sent.length === 0) return toast.error('Every way is switched off', { description: 'Turn on at least one below to send a test.' })
    toast.success('Test sent', { description: `By ${sent.join(', ')}.` })
  }

  const onCount = NOTIFY_EVENTS.reduce((sum, event) => sum + NOTIFY_CHANNELS.filter((channel) => prefs.channels[channel].on && prefs.matrix[event.id]?.[channel]).length, 0)

  return (
    <div className="flex flex-col gap-6">
      {/* ================= 1. overview ================= */}
      <Card>
        <CardHeader className="flex flex-col gap-4 content-lg:flex-row content-lg:items-start content-lg:justify-between">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2">
              <BellRing className="size-4 text-primary" aria-hidden="true" />
              Notifications
            </CardTitle>
            <CardDescription>
              Choose what you hear about and how. {onCount} {onCount === 1 ? 'notification is' : 'notifications are'} on across {NOTIFY_CHANNELS.filter((channel) => prefs.channels[channel].on).length} ways. Changes save as you make them.
            </CardDescription>
          </div>
          <Button variant="secondary" leftIcon={<Send />} onClick={sendTest} className="shrink-0">
            Send a test
          </Button>
        </CardHeader>
        <CardContent>
          <div role="radiogroup" aria-label="Start from" className="grid gap-2 sm:grid-cols-3">
            {([
              ['recommended', 'Recommended', 'The bell for everything, email for most, and a ping for what needs you now.', Zap],
              ['everything', 'Everything', 'Every event, every way you have switched on.', BellRing],
              ['urgent', 'Urgent only', 'Failed payments, disputes, low ratings, approvals, staffing and weather.', Moon],
            ] as const).map(([value, label, hint, Icon]) => {
              const on = preset === value
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => applyPreset(value)}
                  className={cn('flex items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors', on ? 'border-primary bg-primary-soft/30' : 'border-line hover:border-line-strong')}
                >
                  <Icon className={cn('mt-0.5 size-4 shrink-0', on ? 'text-primary' : 'text-faint')} aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-medium text-foreground">{label}</span>
                    <span className="block text-xs text-subtle">{hint}</span>
                  </span>
                </button>
              )
            })}
          </div>
          {preset === 'custom' ? <p className="mt-3 text-xs text-subtle">Your own mix. Pick one above to start again from it.</p> : null}
        </CardContent>
      </Card>

      {/* ================= 2. the four ways ================= */}
      <div className="grid gap-4 content-lg:grid-cols-2">
        <ChannelCard channel="email" on={prefs.channels.email.on} onToggle={(on) => setChannel('email', { on })} status={prefs.channels.email.on ? 'On' : 'Off'}>
          <Field label="Send to">
            {(control) => <Input {...control} type="email" value={prefs.channels.email.address} disabled={!prefs.channels.email.on} onChange={(e) => setChannel('email', { address: e.target.value })} />}
          </Field>
          <Field label="Also send to" optional description="Others on the team, separated by commas.">
            {(control) => <Input {...control} value={prefs.channels.email.also} placeholder="manager@yourcompany.com" disabled={!prefs.channels.email.on} onChange={(e) => setChannel('email', { also: e.target.value })} />}
          </Field>
          <Segmented
            label="How emails arrive"
            value={prefs.emailPace}
            onValueChange={(emailPace) => set((current) => ({ ...current, emailPace }))}
            options={[
              { value: 'instant', label: 'One by one' },
              { value: 'hourly', label: 'Hourly round-up' },
            ]}
            size="sm"
          />
        </ChannelCard>

        <ChannelCard channel="sms" on={prefs.channels.sms.on} onToggle={(on) => setChannel('sms', { on })} status={prefs.channels.sms.on ? 'On' : 'Off'}>
          <Field label="Text this number" description="Texts come from EZRA Pro. Best kept for what needs you straight away.">
            {(control) => <Input {...control} type="tel" value={prefs.channels.sms.number} disabled={!prefs.channels.sms.on} onChange={(e) => setChannel('sms', { number: e.target.value })} />}
          </Field>
        </ChannelCard>

        <ChannelCard
          channel="push"
          on={prefs.channels.push.on && push === 'granted'}
          onToggle={turnOnPush}
          status={push === 'unsupported' ? 'Not supported' : push === 'denied' ? 'Blocked' : prefs.channels.push.on && push === 'granted' ? 'On for this device' : 'Off'}
          tone={push === 'denied' ? 'danger' : undefined}
        >
          <p className="text-sm text-muted">
            {push === 'denied'
              ? 'This browser is blocking notifications from EZRA Pro. Allow them in the site settings next to the address bar.'
              : push === 'unsupported'
                ? 'This browser cannot show notifications. Try Chrome, Edge, Firefox or Safari.'
                : 'Pop-up alerts on this computer or phone, even when EZRA Pro is in another tab. Turn it on for each device you use.'}
          </p>
        </ChannelCard>

        <ChannelCard channel="bell" on={prefs.channels.bell.on} onToggle={(on) => setChannel('bell', { on })} status={prefs.channels.bell.on ? 'On' : 'Off'}>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Ring" className="w-40">
              {(control) => (
                <Select value={prefs.channels.bell.sound} onValueChange={(sound) => setChannel('bell', { sound: sound as BellSound })} disabled={!prefs.channels.bell.on}>
                  <SelectTrigger {...control}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BELL_SOUNDS.map((entry) => (
                      <SelectItem key={entry.value} value={entry.value}>
                        {entry.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
            <Button
              variant="secondary"
              leftIcon={<Play />}
              disabled={!prefs.channels.bell.on || prefs.channels.bell.sound === 'none'}
              onClick={() => playBellSound(prefs.channels.bell.sound, prefs.channels.bell.volume)}
            >
              Play
            </Button>
          </div>
          <div className="flex items-center gap-3">
            <span className="w-14 shrink-0 text-xs font-medium text-muted">Volume</span>
            <Slider
              value={[Math.round(prefs.channels.bell.volume * 100)]}
              onValueChange={([value]) => setChannel('bell', { volume: (value ?? 60) / 100 })}
              onValueCommit={([value]) => playBellSound(prefs.channels.bell.sound, (value ?? 60) / 100)}
              min={0}
              max={100}
              step={5}
              disabled={!prefs.channels.bell.on || prefs.channels.bell.sound === 'none'}
              thumbLabels={['Bell volume']}
              className="flex-1"
            />
            <span className="w-9 text-right text-xs text-subtle tabular-nums">{Math.round(prefs.channels.bell.volume * 100)}%</span>
          </div>
          <label className="flex items-center justify-between gap-3">
            <span className="text-sm text-foreground">Show the unread count on the bell</span>
            <Switch size="sm" checked={prefs.channels.bell.badge} disabled={!prefs.channels.bell.on} onCheckedChange={(badge) => setChannel('bell', { badge })} />
          </label>
        </ChannelCard>
      </div>

      {/* ================= 3. what you hear about ================= */}
      <Card>
        <CardHeader>
          <CardTitle>What you hear about</CardTitle>
          <CardDescription>Tick the ways you want to hear about each event. A way that is switched off above stays quiet.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {NOTIFY_GROUPS.map((group) => {
            const events = NOTIFY_EVENTS.filter((event) => event.group === group.id)
            return (
              <section key={group.id} aria-labelledby={`notify-${group.id}`} className="min-w-0">
                {/* the group, with a switch for each way across all its events */}
                <div className="grid items-end gap-2 border-b border-line pb-2 content-md:grid-cols-[minmax(0,1fr)_repeat(4,4.75rem)]">
                  <h3 id={`notify-${group.id}`} className="text-xs font-semibold tracking-wider text-subtle uppercase">
                    {group.label}
                  </h3>
                  {NOTIFY_CHANNELS.map((channel) => {
                    const allowedEvents = events.filter((event) => isAllowed(event.id, channel))
                    const allOn = allowedEvents.length > 0 && allowedEvents.every((event) => prefs.matrix[event.id]?.[channel])
                    const Icon = CHANNEL[channel].icon
                    return (
                      <button
                        key={channel}
                        type="button"
                        onClick={() => setGroup(group.id, channel, !allOn)}
                        disabled={!prefs.channels[channel].on}
                        aria-label={`${allOn ? 'Turn off' : 'Turn on'} ${CHANNEL[channel].label.toLowerCase()} for all ${group.label.toLowerCase()}`}
                        className="hidden flex-col items-center gap-0.5 rounded-md py-1 text-[0.6875rem] font-medium text-subtle transition-colors hover:text-foreground disabled:opacity-40 content-md:flex"
                      >
                        <Icon className="size-3.5" aria-hidden="true" />
                        {CHANNEL[channel].short}
                      </button>
                    )
                  })}
                </div>
                <ul className="divide-y divide-line-subtle">
                  {events.map((event) => (
                    <li key={event.id} className="grid items-center gap-x-2 gap-y-2.5 py-3 content-md:grid-cols-[minmax(0,1fr)_repeat(4,4.75rem)]">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                          {event.label}
                          {event.urgent ? (
                            <Badge variant="danger" size="sm">
                              Urgent
                            </Badge>
                          ) : null}
                        </p>
                        <p className="text-xs text-subtle">{event.description}</p>
                      </div>
                      <div className="flex flex-wrap gap-1.5 content-md:contents">
                        {NOTIFY_CHANNELS.map((channel) => (
                          <ChannelToggle
                            key={channel}
                            channel={channel}
                            pressed={Boolean(prefs.matrix[event.id]?.[channel])}
                            available={isAllowed(event.id, channel)}
                            channelOn={prefs.channels[channel].on}
                            eventLabel={event.label}
                            onToggle={() => toggle(event.id, channel)}
                          />
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </CardContent>
      </Card>

      {/* ================= 4. quiet hours and summaries ================= */}
      <div className="grid gap-4 content-lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Moon className="size-4 text-primary" aria-hidden="true" />
                Quiet hours
              </CardTitle>
              <CardDescription>No texts, push alerts or bell sounds overnight. Emails wait in your inbox as usual.</CardDescription>
            </div>
            <Switch checked={prefs.quiet.on} onCheckedChange={(on) => set((current) => ({ ...current, quiet: { ...current.quiet, on } }))} aria-label="Quiet hours" />
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="From">
                {(control) => <Input {...control} type="time" value={prefs.quiet.from} disabled={!prefs.quiet.on} onChange={(e) => set((current) => ({ ...current, quiet: { ...current.quiet, from: e.target.value } }))} />}
              </Field>
              <Field label="Until">
                {(control) => <Input {...control} type="time" value={prefs.quiet.to} disabled={!prefs.quiet.on} onChange={(e) => set((current) => ({ ...current, quiet: { ...current.quiet, to: e.target.value } }))} />}
              </Field>
            </div>
            <label className="flex items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-3">
              <span>
                <span className="block text-sm font-medium">Let urgent ones through</span>
                <span className="block text-xs text-subtle">Failed payments, disputes, staffing gaps and weather still reach you.</span>
              </span>
              <Switch
                checked={prefs.quiet.urgentThrough}
                disabled={!prefs.quiet.on}
                onCheckedChange={(urgentThrough) => set((current) => ({ ...current, quiet: { ...current.quiet, urgentThrough } }))}
                aria-label="Let urgent notifications through"
              />
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarClock className="size-4 text-primary" aria-hidden="true" />
              Summaries by email
            </CardTitle>
            <CardDescription>The day and the week in one email, so nothing slips past.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-3">
              <span className="min-w-0">
                <span className="block text-sm font-medium">Daily rundown</span>
                <span className="block text-xs text-subtle">Today&rsquo;s time slots, guests, payments due and anything unsigned.</span>
              </span>
              <span className="flex items-center gap-2">
                <Input
                  type="time"
                  aria-label="Daily rundown time"
                  value={prefs.digest.dailyAt}
                  disabled={!prefs.digest.daily}
                  onChange={(e) => set((current) => ({ ...current, digest: { ...current.digest, dailyAt: e.target.value } }))}
                  className="w-32"
                />
                <Switch checked={prefs.digest.daily} onCheckedChange={(daily) => set((current) => ({ ...current, digest: { ...current.digest, daily } }))} aria-label="Daily rundown" />
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-3">
              <span className="min-w-0">
                <span className="block text-sm font-medium">Weekly report</span>
                <span className="block text-xs text-subtle">Bookings, revenue, reviews and how full you were, against the week before.</span>
              </span>
              <span className="flex items-center gap-2">
                <Select
                  value={prefs.digest.weeklyOn}
                  disabled={!prefs.digest.weekly}
                  onValueChange={(weeklyOn) => set((current) => ({ ...current, digest: { ...current.digest, weeklyOn: weeklyOn as NotificationPrefs['digest']['weeklyOn'] } }))}
                >
                  <SelectTrigger className="w-32" aria-label="Weekly report day">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mon">Mondays</SelectItem>
                    <SelectItem value="fri">Fridays</SelectItem>
                    <SelectItem value="sun">Sundays</SelectItem>
                  </SelectContent>
                </Select>
                <Switch checked={prefs.digest.weekly} onCheckedChange={(weekly) => set((current) => ({ ...current, digest: { ...current.digest, weekly } }))} aria-label="Weekly report" />
              </span>
            </div>
            <p className="text-xs text-subtle">Sent to {prefs.channels.email.address || 'your email'}{prefs.channels.email.also.trim() ? ` and ${prefs.channels.email.also.trim()}` : ''}.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

/* ==========================================================================
   PIECES
   ========================================================================== */

function ChannelCard({
  channel,
  on,
  onToggle,
  status,
  tone,
  children,
}: {
  channel: NotifyChannel
  on: boolean
  onToggle: (on: boolean) => void
  status: string
  tone?: 'danger'
  children: React.ReactNode
}) {
  const meta = CHANNEL[channel]
  const Icon = meta.icon
  return (
    <Card className={cn('transition-opacity', !on && 'bg-surface-sunken/30')}>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', meta.tint)}>
            <Icon className="size-[1.125rem]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2">{meta.label}</CardTitle>
            <Badge variant={tone === 'danger' ? 'danger' : on ? 'success' : 'neutral'} size="sm" dot className="mt-1">
              {status}
            </Badge>
          </div>
        </div>
        <Switch checked={on} onCheckedChange={onToggle} aria-label={`${meta.label} notifications`} />
      </CardHeader>
      <CardContent className={cn('flex flex-col gap-4', !on && 'opacity-60')}>{children}</CardContent>
    </Card>
  )
}

function ChannelToggle({
  channel,
  pressed,
  available,
  channelOn,
  eventLabel,
  onToggle,
}: {
  channel: NotifyChannel
  pressed: boolean
  available: boolean
  channelOn: boolean
  eventLabel: string
  onToggle: () => void
}) {
  const meta = CHANNEL[channel]
  const Icon = meta.icon
  if (!available) {
    return (
      <span className="flex items-center justify-center text-xs text-faint content-md:h-9" aria-label={`${meta.label} not available for ${eventLabel}`}>
        <span className="content-md:hidden">{meta.short}: </span>—
      </span>
    )
  }
  const live = pressed && channelOn
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={`${meta.label} for ${eventLabel}`}
      disabled={!channelOn}
      onClick={onToggle}
      className={cn(
        'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors content-md:mx-auto content-md:size-9 content-md:px-0',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed',
        live ? 'border-primary bg-primary text-on-primary hover:bg-primary-hover' : pressed ? 'border-line bg-surface-sunken text-subtle' : 'border-line bg-surface text-faint hover:border-line-strong hover:text-muted',
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      <span className="content-md:hidden">{meta.short}</span>
    </button>
  )
}
