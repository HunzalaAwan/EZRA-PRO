import type { Metadata } from 'next'
import Link from 'next/link'
import { requireWorkspaceRoute } from '@/lib/workspace'

import { TODAY_KEY } from '@/lib/demo'
import { PageHeader } from '@/components/dashboard/page-header'
import { PlanWizardPage } from '@/components/dashboard/memberships/plan-wizard'
import { Button } from '@/components/ui/button'

export const metadata: Metadata = {
  title: 'New membership plan',
  description: 'Set up a membership plan step by step: what it is, prices, schedule, who can join, questions, policies and notes.',
}

/** `?start=<template id>` starts from a template; `?start=access|classes|course` from a blank plan of that kind. */
export default async function NewPlanPage({ searchParams }: { searchParams: Promise<{ start?: string }> }) {
  const { tenant } = await requireWorkspaceRoute('/dashboard/memberships')
  const { start } = await searchParams
  return (
    <div className="flex flex-col pb-16">
      <PageHeader
        breadcrumb={[
          { label: 'Memberships', href: '/dashboard/memberships?tab=plans' },
          { label: 'New plan' },
        ]}
        title="New membership plan"
        description="A few short steps to a plan people can join from your storefront. Your progress is kept if you step away."
        actions={
          <Button variant="ghost" asChild>
            <Link href="/dashboard/memberships?tab=plans">Back to plans</Link>
          </Button>
        }
      />
      <PlanWizardPage tenantSlug={tenant.slug} currency={tenant.currency} todayKey={TODAY_KEY} start={start} />
    </div>
  )
}
