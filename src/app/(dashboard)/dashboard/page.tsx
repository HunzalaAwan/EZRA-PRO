import type { Metadata } from 'next'

import { ChannelDonutChart } from '@/components/charts/channel-donut-chart'
import { PageHeader } from '@/components/dashboard/page-header'
import { InsightsPanel } from '@/components/dashboard/overview/insights-panel'
import { LivePulse } from '@/components/dashboard/overview/live-pulse'
import { CapacityRings } from '@/components/dashboard/overview/capacity-rings'
import { OverviewHeaderActions } from '@/components/dashboard/overview/quick-actions'
import { RecentBookings } from '@/components/dashboard/overview/recent-bookings'
import { RevenueBars } from '@/components/dashboard/overview/revenue-bars'
import { Reveal } from '@/components/motion/reveal'
import { HospitalityOverview } from '@/components/dashboard/hospitality/overview'
import {
  CHANNEL_LABELS,
  CURRENT_USER,
  NOW,
  TODAY_KEY,
  getDashboardOverview,
  getUsersByTenant,
} from '@/lib/demo'
import { getWorkspace } from '@/lib/workspace'
import { formatCurrency, formatDateLong, formatNumber, pluralize } from '@/lib/utils'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Overview',
  description: 'Revenue, today’s time slots and what needs your attention, at a glance.',
}

/**
 * "Now" as a LOCAL ISO string, matching every datetime in the seam. Built from
 * the frozen clock rather than `toISOString()`, which would shift into UTC and
 * disagree with `toDateKey()` on the client.
 */
const NOW_ISO = `${TODAY_KEY}T${String(NOW.getHours()).padStart(2, '0')}:${String(
  NOW.getMinutes(),
).padStart(2, '0')}:00`

function greeting(hour: number): string {
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

/* ==========================================================================
   LAYOUT

   Row 1 — four instruments: the figure and its mini chart in a well.
   Row 2 — the revenue comparison, wide, beside how full the business is.
   Row 3 — the bookings that just came in, full width, filterable by status.
   Row 4 — what to do next beside where the bookings come from.
   ========================================================================== */

export default async function DashboardOverviewPage() {
  const { tenant, profile } = await getWorkspace()
  if (profile.family === 'hospitality') return <HospitalityOverview tenant={tenant} profile={profile} />

  const overview = getDashboardOverview(tenant.id)
  const owner = getUsersByTenant(tenant.id).find((u) => u.role === 'owner') ?? CURRENT_USER
  const firstName = owner.name.split(' ')[0]
  const todayGuests = overview.todayDepartures.reduce((acc, e) => acc + e.departure.booked, 0)

  const headline =
    overview.todayDepartures.length === 0
      ? `${formatDateLong(NOW)} · nothing scheduled today`
      : `${formatDateLong(NOW)} · ${formatNumber(overview.todayDepartures.length)} ${pluralize(
          overview.todayDepartures.length,
          'time slot',
        )} and ${formatNumber(todayGuests)} ${pluralize(todayGuests, 'guest')} on the books`

  const series = overview.timeseries

  // The headline figures ride in the live band.
  const kpiByKey = new Map(overview.kpis.map((k) => [k.key, k]))
  const leadKpis = ['net_revenue', 'bookings', 'guests', 'occupancy'].flatMap((key) => {
    const metric = kpiByKey.get(key)
    return metric ? [metric] : []
  })

  // Booking quality, last 30 days: how much comes in direct, how many come back, how they rate it.
  const ownChannels = overview.channels.filter((c) => c.channel === 'direct' || c.channel === 'website_widget')
  const directShare = ownChannels.reduce((acc, c) => acc + c.share, 0)
  const directRevenue = ownChannels.reduce((acc, c) => acc + c.revenue, 0)
  const directDelta = directRevenue > 0 ? ownChannels.reduce((acc, c) => acc + c.deltaPercent * c.revenue, 0) / directRevenue : 0
  const repeat = kpiByKey.get('repeat_rate')
  const rating = kpiByKey.get('avg_rating')
  // The value the 30 days before, worked back from the change.
  const before = (value: number, delta: number | undefined) => (delta === undefined || delta <= -100 ? value : value / (1 + delta / 100))
  const goodOf = (delta: number | undefined, higherIsBetter = true) => (delta === undefined || Math.abs(delta) < 0.05 ? null : (delta > 0) === higherIsBetter)
  const pct = (value: number) => `${Math.round(value)}%`
  const rings = [
    {
      key: 'direct',
      label: 'Booked direct',
      value: directShare,
      display: pct(directShare),
      hint: `Was ${pct(before(directShare, directDelta))} · no commission`,
      delta: directDelta,
      good: goodOf(directDelta),
    },
    {
      key: 'repeat',
      label: 'Repeat guests',
      value: repeat?.value ?? 0,
      display: pct(repeat?.value ?? 0),
      hint: `Was ${pct(before(repeat?.value ?? 0, repeat?.deltaPercent))} · came back to book again`,
      delta: repeat?.deltaPercent,
      good: goodOf(repeat?.deltaPercent),
    },
    {
      key: 'rating',
      label: 'Guest rating',
      value: ((rating?.value ?? 0) / 5) * 100,
      display: `${(rating?.value ?? 0).toFixed(1)}★`,
      hint: `Was ${before(rating?.value ?? 0, rating?.deltaPercent).toFixed(1)}★ · out of 5`,
      delta: rating?.deltaPercent,
      good: goodOf(rating?.deltaPercent),
    },
  ]

  // More to compare, this 30 days against the 30 before.
  const aov = kpiByKey.get('aov')
  const cancels = kpiByKey.get('cancellation_rate')
  const lead = kpiByKey.get('lead_time')
  const days = (value: number) => `${value.toFixed(1)} ${Math.round(value * 10) === 10 ? 'day' : 'days'}`
  const comparisons = [
    aov && {
      key: 'aov',
      label: 'Average booking',
      now: aov.value,
      then: before(aov.value, aov.deltaPercent),
      nowLabel: formatCurrency(aov.value, tenant.currency),
      thenLabel: formatCurrency(Math.round(before(aov.value, aov.deltaPercent)), tenant.currency),
      delta: aov.deltaPercent,
      good: goodOf(aov.deltaPercent),
    },
    cancels && {
      key: 'cancels',
      label: 'Cancellations',
      now: cancels.value,
      then: before(cancels.value, cancels.deltaPercent),
      nowLabel: `${cancels.value.toFixed(1)}%`,
      thenLabel: `${before(cancels.value, cancels.deltaPercent).toFixed(1)}%`,
      delta: cancels.deltaPercent,
      good: goodOf(cancels.deltaPercent, false),
    },
    lead && {
      key: 'lead',
      label: 'Booked ahead',
      now: lead.value,
      then: before(lead.value, lead.deltaPercent),
      nowLabel: days(lead.value),
      thenLabel: days(before(lead.value, lead.deltaPercent)),
      delta: lead.deltaPercent,
      good: goodOf(lead.deltaPercent),
    },
  ].filter((item): item is NonNullable<typeof item> => Boolean(item))

  // Only what the live band draws crosses to the browser.
  const pulseSlots = overview.todayDepartures.map((event) => ({
    id: event.departure.id,
    name: event.activity.name,
    colorKey: event.activity.colorKey,
    startsAt: event.departure.startsAt,
    booked: event.departure.booked,
    capacity: event.departure.capacity,
    revenue: event.revenue,
  }))
  const pulseBookings = overview.recentBookings
    .filter((row) => row.booking.status !== 'cancelled')
    .map((row) => ({
      id: row.booking.id,
      guest: `${row.customer.firstName} ${row.customer.lastName.charAt(0)}.`,
      activity: row.activity.name,
      colorKey: row.activity.colorKey,
      partySize: row.booking.partySize,
      total: row.booking.total,
      createdAt: row.booking.createdAt,
    }))

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={`${greeting(NOW.getHours())}, ${firstName}`}
        description={headline}
        actions={<OverviewHeaderActions nowIso={NOW_ISO} />}
        className="mb-0"
      />

      {/* ---- the day, live ----------------------------------------------- */}
      <Reveal distance={12}>
        <LivePulse kpis={leadKpis} slots={pulseSlots} bookings={pulseBookings} nowIso={NOW_ISO} currency={tenant.currency} />
      </Reveal>

      {/* ---- row 2: the comparison, and the money on its way -------------- */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Reveal className="min-w-0 xl:col-span-8" delay={0.1} distance={16}>
          <RevenueBars points={series} currency={tenant.currency} className="h-full" />
        </Reveal>
        <Reveal className="min-w-0 xl:col-span-4" delay={0.16} distance={16}>
          <CapacityRings rings={rings} comparisons={comparisons} className="h-full" />
        </Reveal>
      </div>

      {/* ---- row 3: what just came in ------------------------------------- */}
      <Reveal distance={16}>
        <RecentBookings rows={overview.recentBookings} nowIso={NOW_ISO} channelLabels={CHANNEL_LABELS} />
      </Reveal>

      {/* ---- row 4: what to do, and where it comes from --------------------- */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Reveal className="min-w-0 xl:col-span-5" distance={16}>
          <InsightsPanel insights={overview.insights} limit={3} className="h-full" />
        </Reveal>
        <Reveal className="min-w-0 xl:col-span-7" delay={0.06} distance={16}>
          <ChannelDonutChart
            channels={overview.channels}
            currency={tenant.currency}
            height={220}
            title="Where bookings come from"
            description="Net revenue by channel, last 30 days"
            className="h-full"
          />
        </Reveal>
      </div>
    </div>
  )
}
