import type { Metadata } from 'next'
import { requireWorkspaceRoute } from '@/lib/workspace'

import { TODAY_KEY, getActivitiesByTenant } from '@/lib/demo'
import { PageHeader } from '@/components/dashboard/page-header'
import { MembershipsClient } from '@/components/dashboard/memberships/memberships-client'

export const metadata: Metadata = {
  title: 'Memberships',
  description: 'Plans guests pay for every month, charged automatically.',
}

export default async function MembershipsPage() {
  const { tenant } = await requireWorkspaceRoute('/dashboard/memberships')
  const activities = getActivitiesByTenant(tenant.id)
    .filter((activity) => activity.status !== 'archived')
    .map((activity) => ({ slug: activity.slug, name: activity.name, kind: activity.kind ?? 'trip' }))
  return (
    <div className="flex flex-col gap-5 pb-16">
      <PageHeader
        className="mb-0"
        title="Memberships"
        description="Plans guests pay for every week, month or year. Their card is charged automatically on the same day each time, and they book with what the plan includes."
      />
      <MembershipsClient tenantSlug={tenant.slug} currency={tenant.currency} activities={activities} todayKey={TODAY_KEY} />
    </div>
  )
}
