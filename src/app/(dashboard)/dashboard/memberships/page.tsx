import type { Metadata } from 'next'
import { requireWorkspaceRoute } from '@/lib/workspace'

import { TODAY_KEY, getActivitiesByTenant } from '@/lib/demo'
import { guestById } from '@/lib/actions/guests'
import { PageHeader } from '@/components/dashboard/page-header'
import { MembershipsClient } from '@/components/dashboard/memberships/memberships-client'

export const metadata: Metadata = {
  title: 'Memberships',
  description: 'Recurring plans your customers pay for automatically: bundles, unlimited passes, members’ clubs.',
}

/** `?add=<guest id>` opens Add a member for that guest; `?member=<id>` opens that member. Both come from a guest's profile. */
export default async function MembershipsPage({ searchParams }: { searchParams: Promise<{ add?: string; member?: string }> }) {
  const { tenant } = await requireWorkspaceRoute('/dashboard/memberships')
  const { add, member } = await searchParams
  const activities = getActivitiesByTenant(tenant.id)
    .filter((activity) => activity.status !== 'archived')
    .map((activity) => ({ slug: activity.slug, name: activity.name, kind: activity.kind ?? 'trip' }))
  const addFor = add ? await guestById(add) : null
  return (
    <div className="flex flex-col gap-5 pb-16">
      <PageHeader
        className="mb-0"
        title="Memberships"
        description="Sell plans your customers pay for every week, month or year: a bundle of bookings, unlimited bookings or a members’ price. Cards are charged automatically, and members book with their plan at checkout."
      />
      <MembershipsClient tenantSlug={tenant.slug} currency={tenant.currency} activities={activities} todayKey={TODAY_KEY} addFor={addFor} openMemberId={member ?? null} />
    </div>
  )
}
