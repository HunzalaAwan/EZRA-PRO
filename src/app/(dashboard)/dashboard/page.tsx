import type { Metadata } from 'next'

import { ChannelDonutChart } from '@/components/charts/channel-donut-chart'
import { PageHeader } from '@/components/dashboard/page-header'
import { InsightsPanel } from '@/components/dashboard/overview/insights-panel'
import { KpiRow } from '@/components/dashboard/overview/kpi-row'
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
import { formatDateLong, formatNumber, pluralize } from '@/lib/utils'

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

  // How full: today's spaces, the next time slots, and the last 30 days.
  const todaySpaces = overview.todayDepartures.reduce((acc, e) => acc + e.departure.capacity, 0)
  const nextBooked = overview.upcomingDepartures.reduce((acc, e) => acc + e.departure.booked, 0)
  const nextSpaces = overview.upcomingDepartures.reduce((acc, e) => acc + e.departure.capacity, 0)
  const occupancy = overview.kpis.find((k) => k.key === 'occupancy')
  const rings = [
    {
      key: 'today',
      label: 'Today',
      value: todaySpaces > 0 ? (todayGuests / todaySpaces) * 100 : 0,
      hint: todaySpaces > 0 ? `${formatNumber(todayGuests)} of ${formatNumber(todaySpaces)} spaces` : 'Nothing scheduled',
    },
    {
      key: 'next',
      label: 'Coming up',
      value: nextSpaces > 0 ? (nextBooked / nextSpaces) * 100 : 0,
      hint: `Next ${overview.upcomingDepartures.length} ${pluralize(overview.upcomingDepartures.length, 'time slot')}`,
    },
    {
      key: '30d',
      label: '30 days',
      value: occupancy?.value ?? 0,
      hint: 'Capacity used, last 30 days',
    },
  ]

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
        <LivePulse slots={pulseSlots} bookings={pulseBookings} nowIso={NOW_ISO} currency={tenant.currency} />
      </Reveal>

      {/* ---- row 1: four instruments ------------------------------------- */}
      <KpiRow kpis={overview.kpis} currency={tenant.currency} />

      {/* ---- row 2: the comparison, and the money on its way -------------- */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Reveal className="min-w-0 xl:col-span-8" delay={0.1} distance={16}>
          <RevenueBars points={series} currency={tenant.currency} className="h-full" />
        </Reveal>
        <Reveal className="min-w-0 xl:col-span-4" delay={0.16} distance={16}>
          <CapacityRings rings={rings} className="h-full" />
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
