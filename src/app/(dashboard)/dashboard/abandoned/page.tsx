import type { Metadata } from 'next'
import { requireWorkspaceRoute } from '@/lib/workspace'

import { PageHeader } from '@/components/dashboard/page-header'
import { AbandonedClient } from '@/components/dashboard/recovery/abandoned-client'
import { NOW_ISO } from '@/components/dashboard/activities/activity-data'

import { getAbandonedCheckouts } from '@/lib/data/abandoned'
import { getActivitiesByTenant } from '@/lib/demo-core'
import { formatCurrency } from '@/lib/utils'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Unfinished bookings',
  description: 'Guests who picked a date and spots but did not pay, and the reminders that bring them back.',
}

/* ==========================================================================
   /dashboard/abandoned — every checkout that stopped before payment, with
   what it was worth, where it stopped, and one click to follow up.
   ========================================================================== */

export default async function AbandonedPage() {
  const { tenant } = await requireWorkspaceRoute('/dashboard/abandoned')
  const rows = getAbandonedCheckouts(tenant)
  const activities = getActivitiesByTenant(tenant.id).filter((entry) => entry.status !== 'archived').map((entry) => ({ slug: entry.slug, name: entry.name }))
  const open = rows.filter((row) => row.status === 'open' || row.status === 'reminded')
  const openValue = open.reduce((sum, row) => sum + row.total, 0)

  return (
    <>
      <PageHeader
        title="Unfinished bookings"
        description={`${open.length} ${open.length === 1 ? 'guest' : 'guests'} picked a date and spots but did not pay, worth ${formatCurrency(openValue, tenant.currency, { compact: true })}. Most come back after one reminder.`}
      />
      <AbandonedClient rows={rows} currency={tenant.currency} nowIso={NOW_ISO} tenant={{ id: tenant.id, slug: tenant.slug }} activities={activities} recoveryDiscountPercent={10} />
    </>
  )
}
