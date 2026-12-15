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
  title: 'Abandoned carts',
  description: 'People who left checkout without paying, the follow-up emails they got, and who came back.',
}

/* ==========================================================================
   /dashboard/abandoned — abandoned carts: every checkout that stopped before
   payment, the follow-up emails each one got, and who came back.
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
        title="Abandoned carts"
        description={`${open.length} ${open.length === 1 ? 'cart' : 'carts'} worth ${formatCurrency(openValue, tenant.currency, { compact: true })} ${open.length === 1 ? 'is' : 'are'} still in the follow-up. See which emails bring people back, and step in yourself when it matters.`}
      />
      <AbandonedClient rows={rows} currency={tenant.currency} nowIso={NOW_ISO} tenant={{ id: tenant.id, slug: tenant.slug }} activities={activities} recoveryDiscountPercent={10} />
    </>
  )
}
