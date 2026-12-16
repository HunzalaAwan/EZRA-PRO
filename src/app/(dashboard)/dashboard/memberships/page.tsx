import type { Metadata } from 'next'
import { requireWorkspaceRoute } from '@/lib/workspace'

import { TODAY_KEY } from '@/lib/demo'
import { guestById } from '@/lib/actions/guests'
import { PageHeader } from '@/components/dashboard/page-header'
import { MembershipsClient } from '@/components/dashboard/memberships/memberships-client'

export const metadata: Metadata = {
  title: 'Memberships',
  description: 'Plans people pay for automatically: gym and club memberships, lessons, unlimited classes and academy terms.',
}

/** `?add=<guest id>` opens Add a member for that guest; `?member=<id>` opens that member. Both come from a guest's profile. */
export default async function MembershipsPage({ searchParams }: { searchParams: Promise<{ add?: string; member?: string; tab?: string }> }) {
  const { tenant } = await requireWorkspaceRoute('/dashboard/memberships')
  const { add, member, tab } = await searchParams
  const addFor = add ? await guestById(add) : null
  return (
    <div className="flex flex-col gap-5 pb-16">
      <PageHeader
        className="mb-0"
        title="Memberships"
        description="Sell memberships on their own: gym or club access, lessons and classes, or a course with set dates. Each plan has its own prices, timetable, requirements and policies. Cards are charged automatically and members check in at the desk."
      />
      <MembershipsClient tenantSlug={tenant.slug} currency={tenant.currency} todayKey={TODAY_KEY} addFor={addFor} openMemberId={member ?? null} initialTab={tab === 'plans' || tab === 'members' ? tab : undefined} />
    </div>
  )
}
