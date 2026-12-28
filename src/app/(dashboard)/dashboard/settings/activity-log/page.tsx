import type { Metadata } from 'next'

import { ActivityLogClient } from '@/components/dashboard/settings/activity-log-client'
import { usersByTenant } from '@/lib/demo-core'
import type { AuditActor } from '@/lib/audit-log'
import { requireWorkspaceRoute } from '@/lib/workspace'

export const metadata: Metadata = {
  title: 'Activity log',
  description: 'Who changed what in the workspace, and when.',
}

export default async function ActivityLogPage({ searchParams }: { searchParams: Promise<{ person?: string }> }) {
  const { tenant } = await requireWorkspaceRoute('/dashboard/settings')
  const { person } = await searchParams
  const team: AuditActor[] = (usersByTenant.get(tenant.id) ?? []).map((user) => ({ id: user.id, name: user.name, title: user.title, role: user.role, avatarUrl: user.avatarUrl }))
  return <ActivityLogClient tenant={tenant} team={team} initialPerson={person} />
}
