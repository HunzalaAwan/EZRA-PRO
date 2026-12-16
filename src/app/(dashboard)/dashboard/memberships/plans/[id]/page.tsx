import type { Metadata } from 'next'
import Link from 'next/link'
import { requireWorkspaceRoute } from '@/lib/workspace'

import { TODAY_KEY } from '@/lib/demo'
import { PageHeader } from '@/components/dashboard/page-header'
import { PlanWizardPage } from '@/components/dashboard/memberships/plan-wizard'
import { Button } from '@/components/ui/button'

export const metadata: Metadata = {
  title: 'Edit membership plan',
  description: 'Change a membership plan step by step.',
}

export default async function EditPlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { tenant } = await requireWorkspaceRoute('/dashboard/memberships')
  const { id } = await params
  return (
    <div className="flex flex-col pb-16">
      <PageHeader
        breadcrumb={[
          { label: 'Memberships', href: '/dashboard/memberships?tab=plans' },
          { label: 'Edit plan' },
        ]}
        title="Edit membership plan"
        description="Jump to any step, change what you need, then save. Members already on the plan keep the price they joined at."
        actions={
          <Button variant="ghost" asChild>
            <Link href="/dashboard/memberships?tab=plans">Back to plans</Link>
          </Button>
        }
      />
      <PlanWizardPage tenantSlug={tenant.slug} currency={tenant.currency} todayKey={TODAY_KEY} planId={decodeURIComponent(id)} />
    </div>
  )
}
