'use client'

import * as React from 'react'
import Link from 'next/link'
import { Plus, Repeat } from 'lucide-react'

import { Badge, type BadgeVariant } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { PLAN_ACCENT } from '@/components/storefront/membership-plan-card'
import { useMemberships } from '@/hooks/use-memberships'
import { STATUS_LABEL, dateWords, membershipsOf, nextChargeOf, onTrial, priceLabel, priceOf, statusOn, usageOf, type MemberStatus } from '@/lib/memberships'
import { formatCurrency } from '@/lib/utils'
import type { CurrencyCode } from '@/types'

/* ==========================================================================
   A guest's memberships, on their profile: each plan they're on, what's
   left this period and the next charge, linked to the member on the
   Memberships page. A guest with none can be added to a plan from here.
   ========================================================================== */

const STATUS_VARIANT: Record<MemberStatus, BadgeVariant> = {
  active: 'success',
  past_due: 'danger',
  paused: 'warning',
  cancelling: 'neutral',
  cancelled: 'outline',
}

export function CustomerMemberships({
  tenantSlug,
  todayKey,
  currency,
  customer,
}: {
  tenantSlug: string
  todayKey: string
  currency: CurrencyCode
  customer: { id: string; email: string; firstName: string }
}) {
  const { plans, members } = useMemberships(tenantSlug, todayKey)
  const mine = membershipsOf(members, customer).sort((a, b) => Number(a.status === 'cancelled') - Number(b.status === 'cancelled'))
  // Nothing to say for a business that sells no plans.
  if (plans.length === 0 && mine.length === 0) return null
  const addHref = `/dashboard/memberships?add=${encodeURIComponent(customer.id)}`

  return (
    <Card>
      <CardHeader>
        <div className="flex min-w-0 items-center gap-2">
          <Repeat className="size-4 text-subtle" aria-hidden="true" />
          <CardTitle>Membership</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {mine.length === 0 ? (
          <>
            <p className="text-sm text-muted">{customer.firstName} isn’t a member. Members pay automatically and check in at the desk.</p>
            <Button size="sm" variant="secondary" leftIcon={<Plus />} className="w-fit" asChild>
              <Link href={addHref}>Add to a plan</Link>
            </Button>
          </>
        ) : (
          <ul className="flex list-none flex-col gap-2.5 p-0">
            {mine.map((member) => {
              const plan = plans.find((entry) => entry.id === member.planId)
              const next = plan ? nextChargeOf(member, plan, todayKey) : null
              const status = plan ? statusOn(member, plan, todayKey) : member.status
              const usage = plan && status !== 'cancelled' ? usageOf(member, plan, todayKey) : null
              const trialing = status === 'active' && onTrial(member, todayKey)
              return (
                <li key={member.id}>
                  <Link
                    href={`/dashboard/memberships?member=${encodeURIComponent(member.id)}`}
                    className="block rounded-xl border border-line px-3.5 py-3 transition-colors hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
                        <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: PLAN_ACCENT[plan?.color ?? 'lagoon'] }} />
                        <span className="truncate">{plan?.name ?? 'Removed plan'}</span>
                      </span>
                      <Badge variant={trialing ? 'info' : STATUS_VARIANT[status]} size="sm">
                        {trialing ? 'Free trial' : STATUS_LABEL[status]}
                      </Badge>
                    </span>
                    {plan ? (
                      <span className="mt-0.5 block text-xs text-subtle">
                        {priceOf(plan, member.priceId).label} · {priceLabel(member.price, member.every, currency)}
                        {member.guardian ? ` · for ${member.name}` : ''}
                      </span>
                    ) : null}
                    {usage ? (
                      <span className="mt-2 block">
                        <span className="text-xs text-muted tabular-nums">
                          {usage.allowed === null ? `${usage.used} ${usage.used === 1 ? 'visit' : 'visits'} this period` : `${usage.left} of ${usage.allowed} left this period`}
                        </span>
                        {usage.allowed !== null ? <Progress className="mt-1" size="sm" value={usage.used} max={Math.max(1, usage.allowed)} tone={usage.left === 0 ? 'warning' : 'primary'} aria-label="Used this period" /> : null}
                      </span>
                    ) : null}
                    <span className="mt-2 block text-xs text-muted">
                      {next
                        ? `${next.retry ? 'Card retried' : trialing ? 'First charge' : 'Next charge'} ${dateWords(next.on)} · ${formatCurrency(next.amount, currency)}`
                        : member.endsOn
                          ? `${status === 'cancelled' ? 'Ended' : 'Ends'} ${dateWords(member.endsOn)}`
                          : member.every === 'once'
                            ? 'Paid in full'
                            : ''}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
        {mine.length > 0 && mine.every((member) => member.status === 'cancelled') ? (
          <Button size="sm" variant="ghost" leftIcon={<Plus />} className="w-fit" asChild>
            <Link href={addHref}>Add to a plan again</Link>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  )
}
