'use client'

import * as React from 'react'
import Link from 'next/link'
import { ArrowRight, CalendarClock, FileText, Lightbulb, Mail, Megaphone, MessageSquare, MousePointerClick, Pause, PenLine, Send, Users, Zap } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/components/ui/toaster'
import { useFlows } from '@/hooks/use-flows'
import { useMarketing, useMarketingTenant } from '@/hooks/use-marketing'
import { usePricing } from '@/hooks/use-pricing'
import { runFlows } from '@/lib/actions/flows'
import type { MarketingData } from '@/lib/data/guest-marketing'
import type { FlowExtras } from '@/lib/flows/engine'
import { syncFlowPromos } from '@/lib/flows/promos'
import { forSimulation, messageSteps, simulationKey } from '@/lib/flows/tree'
import type { Flow, FlowRun } from '@/lib/flows/types'
import { audienceSize, campaignStatsFor, percent } from '@/lib/marketing'
import { cn, formatDateTime } from '@/lib/utils'
import type { Tenant } from '@/types'

/* ==========================================================================
   MARKETING OVERVIEW — a calm home for marketing, about people and
   messages, not money:

     your list          who you can reach, and how people join (with switches)
     start something    the four things people come here to do
     running on its own the automations, what each does, sent and opened
     coming up          scheduled campaigns and drafts to finish
     try next           what to switch on, worked out from the list
     recently sent      each campaign: reached, opened, clicked

   Every number is worked out from the list, the flows' replay and the
   campaigns' stats. Nothing here is about revenue.
   ========================================================================== */

type RunMap = Record<string, Omit<FlowRun, 'journeys'>>

const CARD = 'rounded-2xl border border-line bg-surface'

export function MarketingOverviewClient({ tenant: tenantRecord, nowIso, data }: { tenant: Tenant; nowIso: string; data: MarketingData }) {
  const tenant = useMarketingTenant(tenantRecord)
  const marketing = useMarketing(tenant, nowIso)
  const store = useFlows(tenantRecord, nowIso, data.activities)
  const pricing = usePricing(tenantRecord.slug)
  const paused = marketing.settings.paused

  /* ---------- the list ---------- */

  const list = React.useMemo(() => {
    let both = 0
    let emailOnly = 0
    let textOnly = 0
    let none = 0
    for (const contact of data.contacts) {
      if (contact.emailOptIn && contact.smsOptIn) both += 1
      else if (contact.emailOptIn) emailOnly += 1
      else if (contact.smsOptIn) textOnly += 1
      else none += 1
    }
    return { both, emailOnly, textOnly, none, reachable: both + emailOnly + textOnly, total: data.contacts.length }
  }, [data.contacts])
  const fromForms = marketing.signups.length

  /* ---------- automations: the 60-day replay, halved to 30 days ---------- */

  const growth = React.useMemo(() => store.flows.filter((flow) => flow.purpose === 'marketing'), [store.flows])
  const extras = React.useMemo<FlowExtras>(
    () => ({
      signups: marketing.signups.map((signup) => ({ email: signup.email, phone: signup.phone, source: signup.source, at: signup.at })),
      settings: { paused: marketing.settings.paused, quietHours: marketing.settings.quietHours, frequencyCap: marketing.settings.frequencyCap, skipUpcoming: marketing.settings.skipUpcoming },
      audiences: marketing.audiences,
      nowIso,
    }),
    [marketing.signups, marketing.settings, marketing.audiences, nowIso],
  )
  const runKey = React.useMemo(() => JSON.stringify([simulationKey(growth), extras]), [growth, extras])
  const latest = React.useRef({ growth, extras })
  latest.current = { growth, extras }
  const [runs, setRuns] = React.useState<RunMap>({})
  React.useEffect(() => {
    let alive = true
    const timer = window.setTimeout(() => {
      runFlows(tenantRecord.id, latest.current.growth.map(forSimulation), latest.current.extras)
        .then((result) => alive && setRuns(result))
        .catch(() => undefined)
    }, 300)
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [tenantRecord.id, runKey])

  const statsOf = (flow: Flow) => {
    const run = runs[flow.id]
    let sent = 0
    let opened = 0
    for (const step of messageSteps(flow.steps)) {
      if (!run?.perStep[step.id]) continue
      sent += run.perStep[step.id].sent
      if (step.type === 'email') opened += run.perStep[step.id].opened
    }
    return { sent: Math.round(sent / 2), opened: Math.round(opened / 2), ready: Boolean(run) }
  }
  const automations = growth
    .map((flow) => ({ flow, live: flow.status === 'live', stats: statsOf(flow) }))
    .sort((a, b) => Number(b.live) - Number(a.live) || b.stats.sent - a.stats.sent)
  const liveCount = automations.filter((row) => row.live).length

  /** On or off from here, with its codes kept in Promo codes. */
  const setOn = (flow: Flow, value: boolean) => {
    if (!store.setStatus(flow.id, value ? 'live' : 'paused')) return
    const flows = store.flows.map((entry) => (entry.id === flow.id ? { ...entry, status: value ? ('live' as const) : ('paused' as const) } : entry))
    const next = syncFlowPromos(pricing.promos, flows, { reactivate: value })
    if (next !== pricing.promos) pricing.setPromos(next)
  }

  /* ---------- campaigns ---------- */

  const now = new Date(nowIso).getTime()
  const monthAgo = now - 30 * 86_400_000
  const statsFor = (campaign: (typeof marketing.campaigns)[number]) => {
    const audience = marketing.audiences.find((entry) => entry.id === campaign.audienceId) ?? marketing.audiences[0]
    const size = audienceSize(data.contacts, audience.filter, nowIso)
    return campaign.stats ?? campaignStatsFor(campaign.id, campaign.channel === 'sms' ? size.sms : size.email, data.avgOrder, campaign.channel)
  }
  const sent = marketing.campaigns
    .filter((campaign) => campaign.status === 'sent' && campaign.sentAt)
    .sort((a, b) => (b.sentAt ?? '').localeCompare(a.sentAt ?? ''))
    .map((campaign) => ({ campaign, stats: statsFor(campaign) }))
  const sentThisMonth = sent.filter((row) => new Date(row.campaign.sentAt!).getTime() >= monthAgo)
  const upcoming = [
    ...marketing.campaigns.filter((campaign) => campaign.status === 'scheduled' && campaign.sendAt).sort((a, b) => (a.sendAt ?? '').localeCompare(b.sendAt ?? '')),
    ...marketing.campaigns.filter((campaign) => campaign.status === 'draft').sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  ].slice(0, 4)

  /* ---------- the month in messages ---------- */

  const emailsSent = automations.reduce((sum, row) => sum + (row.live ? row.stats.sent : 0), 0) + sentThisMonth.reduce((sum, row) => sum + row.stats.delivered, 0)
  const emailOpened = automations.reduce((sum, row) => sum + (row.live ? row.stats.opened : 0), 0) + sentThisMonth.filter((row) => row.campaign.channel === 'email').reduce((sum, row) => sum + row.stats.opened, 0)
  const emailDelivered = automations.reduce((sum, row) => sum + (row.live ? row.stats.sent : 0), 0) + sentThisMonth.filter((row) => row.campaign.channel === 'email').reduce((sum, row) => sum + row.stats.delivered, 0)

  /* ---------- what to try next ---------- */

  const lapsed = audienceSize(data.contacts, marketing.audiences.find((entry) => entry.id === 'aud_lapsed')!.filter, nowIso).count
  const firstTimers = audienceSize(data.contacts, marketing.audiences.find((entry) => entry.id === 'aud_new')!.filter, nowIso).count
  const on = (id: string) => store.byId(id)?.status === 'live'
  const added = (recipe: string) => store.flows.some((flow) => flow.recipeId === recipe)
  const winBack = store.byId('flow_win_back')
  const nextTrip = store.byId('flow_next_trip')
  const ideas = [
    winBack && !on(winBack.id) && lapsed > 0 ? { text: `${lapsed.toLocaleString('en-US')} guests haven’t been back in four months.`, action: `Turn on “${winBack.name}”`, run: () => setOn(winBack, true) } : null,
    nextTrip && !on(nextTrip.id) && firstTimers > 0 ? { text: `${firstTimers.toLocaleString('en-US')} first-timers could get a next-booking code after their visit.`, action: `Turn on “${nextTrip.name}”`, run: () => setOn(nextTrip, true) } : null,
    !marketing.forms.checkout.enabled && list.none > 0 ? { text: `${list.none.toLocaleString('en-US')} past guests aren’t on your list. Checkout can ask every new guest.`, action: 'Turn on the checkout opt-in', run: () => marketing.setForms({ ...marketing.forms, checkout: { ...marketing.forms.checkout, enabled: true } }) } : null,
    !marketing.forms.popup.enabled ? { text: 'The storefront pop-up is off. It is the quickest way to grow the list.', action: 'Set up the pop-up', href: '/dashboard/marketing/forms' } : null,
    !added('last-minute-seats') ? { text: 'Quiet time slots go unsold. Offer the spare spots to past guests.', action: 'Add “Last-minute spots”', href: '/dashboard/marketing/automations?recipe=last-minute-seats' } : null,
    !added('waiver-reminder') ? { text: 'Unsigned waivers slow down check-in. Chase them before the day.', action: 'Add “Waiver reminder”', href: '/dashboard/marketing/automations?recipe=waiver-reminder' } : null,
    sentThisMonth.length === 0 ? { text: 'No campaign in the last 30 days. A short note keeps you in mind.', action: 'Write a campaign', href: '/dashboard/marketing/campaigns' } : null,
  ].filter(Boolean).slice(0, 3) as { text: string; action: string; run?: () => void; href?: string }[]

  /* ---------- the parts ---------- */

  const segments = [
    { key: 'both', label: 'Email and texts', count: list.both, bar: 'bg-primary', dot: 'bg-primary' },
    { key: 'email', label: 'Email only', count: list.emailOnly, bar: 'bg-primary/55', dot: 'bg-primary/55' },
    { key: 'text', label: 'Texts only', count: list.textOnly, bar: 'bg-info', dot: 'bg-info' },
    { key: 'none', label: 'Not on your list', count: list.none, bar: 'bg-line-strong/60', dot: 'bg-line-strong' },
  ]

  return (
    <div className="flex flex-col gap-6">
      {paused ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/40 bg-warning-soft/40 px-4 py-3">
          <p className="flex items-center gap-2 text-sm text-foreground">
            <Pause className="size-4 text-warning" aria-hidden="true" />
            All marketing is paused. Booking messages still go.
          </p>
          <Button asChild size="sm" variant="secondary">
            <Link href="/dashboard/marketing/settings">Resume</Link>
          </Button>
        </div>
      ) : null}

      {/* ---------- your list + start something ---------- */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <section aria-labelledby="mk-list" className={cn(CARD, 'flex flex-col p-5 sm:p-6')}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="mk-list" className="text-sm font-semibold text-foreground">
                Your list
              </h2>
              <p className="mt-3 flex items-baseline gap-2">
                <span className="font-display text-4xl font-semibold tracking-tight text-foreground tabular">{list.reachable.toLocaleString('en-US')}</span>
                <span className="text-sm text-muted">people you can send to</span>
              </p>
              <p className="mt-1 text-xs text-subtle">
                Out of {list.total.toLocaleString('en-US')} guests{fromForms > 0 ? ` · ${fromForms.toLocaleString('en-US')} more joined from your forms` : ''}
              </p>
            </div>
            <Button asChild variant="ghost" size="sm" rightIcon={<ArrowRight />}>
              <Link href="/dashboard/marketing/audiences">Audiences</Link>
            </Button>
          </div>

          <div className="mt-5 flex h-3 w-full overflow-hidden rounded-full bg-surface-sunken" role="img" aria-label={segments.map((segment) => `${segment.label}: ${segment.count}`).join(', ')}>
            {segments.map((segment) =>
              segment.count > 0 ? <span key={segment.key} className={cn('h-full first:rounded-l-full last:rounded-r-full', segment.bar)} style={{ width: `${(segment.count / Math.max(1, list.total)) * 100}%` }} /> : null,
            )}
          </div>
          <ul className="mt-3 grid list-none grid-cols-2 gap-x-6 gap-y-2 p-0 sm:grid-cols-4">
            {segments.map((segment) => (
              <li key={segment.key} className="flex flex-col">
                <span className="flex items-center gap-1.5 text-xs text-muted">
                  <span aria-hidden="true" className={cn('size-2 rounded-full', segment.dot)} />
                  {segment.label}
                </span>
                <span className="mt-0.5 text-sm font-semibold text-foreground tabular">{segment.count.toLocaleString('en-US')}</span>
              </li>
            ))}
          </ul>

          <div className="mt-6 border-t border-line-subtle pt-4">
            <p className="text-xs font-medium text-subtle">How people join</p>
            <ul className="mt-2 flex list-none flex-col divide-y divide-line-subtle p-0">
              <JoinRow
                icon={MousePointerClick}
                label="Storefront pop-up"
                hint={marketing.forms.popup.offer.enabled ? `Offers ${marketing.forms.popup.offer.percent}% off the first booking` : 'Asks for an email, no offer'}
                href="/dashboard/marketing/forms"
                checked={marketing.forms.popup.enabled}
                onChange={(value) => marketing.setForms({ ...marketing.forms, popup: { ...marketing.forms.popup, enabled: value } })}
              />
              <JoinRow
                icon={Mail}
                label="Checkout opt-in"
                hint={marketing.forms.checkout.sms ? 'A box for email and one for texts' : 'A box for email'}
                href="/dashboard/marketing/forms"
                checked={marketing.forms.checkout.enabled}
                onChange={(value) => marketing.setForms({ ...marketing.forms, checkout: { ...marketing.forms.checkout, enabled: value } })}
              />
            </ul>
          </div>
        </section>

        <section aria-labelledby="mk-start" className={cn(CARD, 'flex flex-col p-5 sm:p-6')}>
          <h2 id="mk-start" className="text-sm font-semibold text-foreground">
            Start something
          </h2>
          <ul className="mt-4 grid flex-1 auto-rows-fr list-none grid-cols-2 gap-3 p-0">
            {[
              { href: '/dashboard/marketing/campaigns', icon: Megaphone, label: 'New campaign', hint: 'An email or text to a list', tone: 'bg-primary-soft text-primary' },
              { href: '/dashboard/marketing/automations', icon: Zap, label: 'New automation', hint: 'Sends on its own', tone: 'bg-warning-soft text-warning' },
              { href: '/dashboard/marketing/forms', icon: MousePointerClick, label: 'Sign-up forms', hint: 'Pop-up and checkout box', tone: 'bg-success-soft text-success' },
              { href: '/dashboard/marketing/templates', icon: FileText, label: 'Email templates', hint: 'Designs to start from', tone: 'bg-info-soft text-info' },
            ].map((tile) => (
              <li key={tile.label}>
                <Link
                  href={tile.href}
                  className="group flex h-full min-h-[7.5rem] flex-col rounded-xl border border-line bg-surface p-4 transition-colors hover:border-line-strong hover:bg-surface-sunken/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <span aria-hidden="true" className={cn('grid size-9 place-items-center rounded-lg', tile.tone)}>
                    <tile.icon className="size-4" />
                  </span>
                  <span className="mt-auto pt-3 text-sm font-semibold text-foreground">{tile.label}</span>
                  <span className="text-xs text-subtle">{tile.hint}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* ---------- the last 30 days, in messages ---------- */}
      <section aria-label="Last 30 days" className={cn(CARD, 'grid grid-cols-2 divide-line-subtle sm:grid-cols-4 sm:divide-x')}>
        {[
          { icon: Send, label: 'Messages sent', value: Math.round(emailsSent).toLocaleString('en-US'), hint: 'Last 30 days' },
          { icon: Mail, label: 'Emails opened', value: emailDelivered > 0 ? percent(emailOpened / emailDelivered) : '—', hint: `${Math.round(emailOpened).toLocaleString('en-US')} opens` },
          { icon: Zap, label: 'Automations on', value: `${liveCount} of ${automations.length}`, hint: paused ? 'All paused right now' : 'Running on their own' },
          { icon: Megaphone, label: 'Campaigns sent', value: String(sentThisMonth.length), hint: upcoming.some((campaign) => campaign.status === 'scheduled') ? `${upcoming.filter((campaign) => campaign.status === 'scheduled').length} scheduled` : 'None scheduled' },
        ].map((stat) => (
          <div key={stat.label} className="flex items-start gap-3 px-5 py-4">
            <span aria-hidden="true" className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-surface-sunken text-subtle">
              <stat.icon className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs text-subtle">{stat.label}</p>
              <p className="font-display text-xl font-semibold text-foreground tabular">{stat.value}</p>
              <p className="text-xs text-subtle">{stat.hint}</p>
            </div>
          </div>
        ))}
      </section>

      {/* ---------- running on its own + coming up / try next ---------- */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <section aria-labelledby="mk-auto" className={CARD}>
          <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 sm:px-6">
            <div>
              <h2 id="mk-auto" className="text-sm font-semibold text-foreground">
                Running on its own
              </h2>
              <p className="mt-0.5 text-xs text-subtle">Automations send when something happens. Messages in the last 30 days.</p>
            </div>
            <Button asChild variant="ghost" size="sm" rightIcon={<ArrowRight />}>
              <Link href="/dashboard/marketing/automations">All automations</Link>
            </Button>
          </div>
          {automations.length === 0 ? (
            <div className="px-5 py-6 sm:px-6">
              <p className="text-sm text-muted">No automations yet.</p>
              <Button asChild size="sm" className="mt-3" leftIcon={<Zap />}>
                <Link href="/dashboard/marketing/automations">Add your first</Link>
              </Button>
            </div>
          ) : (
            <ul className="mt-4 flex list-none flex-col divide-y divide-line-subtle border-t border-line-subtle p-0">
              {automations.map(({ flow, live, stats }) => (
                <li key={flow.id} className="flex items-center gap-4 px-5 py-3.5 sm:px-6">
                  <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', live && !paused ? 'bg-success' : 'bg-line-strong')} />
                  <Link href={`/dashboard/marketing/automations?flow=${flow.id}`} className="min-w-0 flex-1 hover:underline">
                    <span className={cn('block truncate text-sm font-medium', live ? 'text-foreground' : 'text-muted')}>{flow.name}</span>
                    <span className="block truncate text-xs text-subtle">{flow.description}</span>
                  </Link>
                  <span className="hidden w-32 shrink-0 text-right sm:block">
                    {live && !paused ? (
                      stats.ready ? (
                        <>
                          <span className="block text-sm font-medium text-foreground tabular">{stats.sent.toLocaleString('en-US')} sent</span>
                          <span className="block text-xs text-subtle">{stats.sent === 0 ? 'Nothing due yet' : stats.opened > 0 ? `${percent(stats.opened / stats.sent)} opened` : 'Texts'}</span>
                        </>
                      ) : (
                        <span className="block text-xs text-subtle">Counting…</span>
                      )
                    ) : (
                      <span className="block text-xs text-subtle">{paused && live ? 'Paused' : 'Off'}</span>
                    )}
                  </span>
                  <Switch
                    checked={live}
                    onCheckedChange={(value) => {
                      setOn(flow, value)
                      toast(value ? `${flow.name} is on` : `${flow.name} is off`)
                    }}
                    aria-label={`${flow.name} on`}
                  />
                </li>
              ))}
            </ul>
          )}
          <div className="border-t border-line-subtle px-5 py-3 sm:px-6">
            <Link href="/dashboard/marketing/settings" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-foreground">
              <Pause className="size-3.5" aria-hidden="true" />
              {paused ? 'Marketing is paused · resume in Settings' : 'Pause all marketing'}
            </Link>
          </div>
        </section>

        <div className="flex flex-col gap-6">
          <section aria-labelledby="mk-next" className={cn(CARD, 'p-5 sm:p-6')}>
            <div className="flex items-start justify-between gap-3">
              <h2 id="mk-next" className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <CalendarClock className="size-4 text-primary" aria-hidden="true" />
                Coming up
              </h2>
              <Button asChild variant="ghost" size="sm" rightIcon={<ArrowRight />}>
                <Link href="/dashboard/marketing/campaigns">Campaigns</Link>
              </Button>
            </div>
            {upcoming.length === 0 ? (
              <div className="mt-3 rounded-xl border border-dashed border-line-strong px-4 py-5 text-center">
                <p className="text-sm text-muted">Nothing scheduled.</p>
                <Button asChild size="sm" variant="secondary" className="mt-3" leftIcon={<PenLine />}>
                  <Link href="/dashboard/marketing/campaigns">Write a campaign</Link>
                </Button>
              </div>
            ) : (
              <ul className="mt-3 flex list-none flex-col gap-2 p-0">
                {upcoming.map((campaign) => {
                  const when = campaign.status === 'scheduled' && campaign.sendAt ? new Date(campaign.sendAt) : null
                  return (
                    <li key={campaign.id}>
                      <Link
                        href="/dashboard/marketing/campaigns"
                        className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 transition-colors hover:border-line-strong hover:bg-surface-sunken/40"
                      >
                        {when ? (
                          <span className="grid w-11 shrink-0 place-items-center rounded-lg bg-primary-soft py-1 text-primary">
                            <span className="text-xs font-medium uppercase">{when.toLocaleDateString('en-US', { month: 'short' })}</span>
                            <span className="font-display text-base leading-none font-semibold tabular">{when.getDate()}</span>
                          </span>
                        ) : (
                          <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-lg bg-surface-sunken text-subtle">
                            <PenLine className="size-4" />
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-foreground">{campaign.name}</span>
                          <span className="block truncate text-xs text-subtle">
                            {campaign.channel === 'sms' ? 'Text' : 'Email'} · {when ? `Sends ${formatDateTime(campaign.sendAt!)}` : 'Draft, not finished'}
                          </span>
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="mk-try" className={cn(CARD, 'p-5 sm:p-6')}>
            <h2 id="mk-try" className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Lightbulb className="size-4 text-warning" aria-hidden="true" />
              Try next
            </h2>
            {ideas.length === 0 ? (
              <p className="mt-3 text-sm text-muted">Everything worth switching on is on.</p>
            ) : (
              <ul className="mt-3 flex list-none flex-col gap-2 p-0">
                {ideas.map((idea) => (
                  <li key={idea.text} className="rounded-xl bg-surface-sunken/60 px-3.5 py-3">
                    <p className="text-sm text-foreground">{idea.text}</p>
                    {idea.href ? (
                      <Link href={idea.href} className="mt-1.5 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
                        {idea.action}
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        className="mt-1.5 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                        onClick={() => {
                          idea.run?.()
                          toast.success('Switched on')
                        }}
                      >
                        {idea.action}
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* ---------- recently sent ---------- */}
      <section aria-labelledby="mk-sent" className={CARD}>
        <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 sm:px-6">
          <div>
            <h2 id="mk-sent" className="text-sm font-semibold text-foreground">
              Recently sent
            </h2>
            <p className="mt-0.5 text-xs text-subtle">How each campaign landed.</p>
          </div>
          <Button asChild size="sm" leftIcon={<Megaphone />}>
            <Link href="/dashboard/marketing/campaigns">New campaign</Link>
          </Button>
        </div>
        {sent.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted sm:px-6">No campaigns sent yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
              <thead>
                <tr className="border-y border-line-subtle text-xs text-subtle">
                  <th scope="col" className="px-5 py-2.5 font-medium sm:px-6">
                    Campaign
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    Reached
                  </th>
                  <th scope="col" className="w-40 px-3 py-2.5 font-medium">
                    Opened
                  </th>
                  <th scope="col" className="w-40 px-3 py-2.5 pr-5 font-medium sm:pr-6">
                    Clicked
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-subtle">
                {sent.slice(0, 5).map(({ campaign, stats }) => {
                  const delivered = Math.max(1, stats.delivered)
                  return (
                    <tr key={campaign.id}>
                      <td className="px-5 py-3 sm:px-6">
                        <span className="flex items-center gap-2.5">
                          <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-lg bg-surface-sunken text-subtle">
                            {campaign.channel === 'sms' ? <MessageSquare className="size-3.5" /> : <Mail className="size-3.5" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-foreground">{campaign.name}</span>
                            <span className="block text-xs text-subtle">{campaign.sentAt ? formatDateTime(campaign.sentAt) : ''}</span>
                          </span>
                        </span>
                      </td>
                      <td className="px-3 py-3 text-foreground tabular">
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="size-3.5 text-subtle" aria-hidden="true" />
                          {stats.delivered.toLocaleString('en-US')}
                        </span>
                      </td>
                      <td className="px-3 py-3">{campaign.channel === 'sms' ? <span className="text-xs text-subtle">Texts aren’t tracked</span> : <RateBar value={stats.opened / delivered} />}</td>
                      <td className="px-3 py-3 pr-5 sm:pr-6">
                        <RateBar value={stats.clicked / delivered} tone="bg-success" />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function JoinRow({
  icon: Icon,
  label,
  hint,
  href,
  checked,
  onChange,
}: {
  icon: typeof Mail
  label: string
  hint: string
  href: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-sunken text-subtle">
        <Icon className="size-4" />
      </span>
      <Link href={href} className="min-w-0 flex-1 hover:underline">
        <span className="block text-sm font-medium text-foreground">{label}</span>
        <span className="block truncate text-xs text-subtle">{hint}</span>
      </Link>
      <Switch
        checked={checked}
        onCheckedChange={(value) => {
          onChange(value)
          toast(value ? `${label} is on` : `${label} is off`)
        }}
        aria-label={`${label} on`}
      />
    </li>
  )
}

function RateBar({ value, tone = 'bg-primary' }: { value: number; tone?: string }) {
  const share = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0))
  return (
    <span className="flex items-center gap-2">
      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-sunken">
        <span className={cn('block h-full rounded-full', tone)} style={{ width: `${share * 100}%` }} />
      </span>
      <span className="text-sm text-foreground tabular">{percent(share)}</span>
    </span>
  )
}
