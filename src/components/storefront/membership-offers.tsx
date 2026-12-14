'use client'

import * as React from 'react'
import Link from 'next/link'
import { Repeat, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

import { useMemberships } from '@/hooks/use-memberships'
import { covers, isListed, perkLabel, priceLabel } from '@/lib/memberships'
import { formatCurrency } from '@/lib/utils'
import type { CurrencyCode } from '@/types'

/* ==========================================================================
   Where the storefront mentions memberships: a footer link while any plan
   is listed, and on a service's page the listed plans that include it.
   ========================================================================== */

export function MembershipsFooterLink({ tenantSlug }: { tenantSlug: string }) {
  const { plans } = useMemberships(tenantSlug, '')
  if (!plans.some(isListed)) return null
  return (
    <li>
      <Link href={`/book/${tenantSlug}/memberships`} className="text-sm text-muted transition-colors hover:text-primary">
        Memberships
      </Link>
    </li>
  )
}

export function MemberOffer({ tenantSlug, activitySlug, currency, className }: { tenantSlug: string; activitySlug: string; currency: CurrencyCode; className?: string }) {
  const { plans } = useMemberships(tenantSlug, '')
  // Plans made for this activity first; an every-activity discount only when nothing more specific.
  const mine = plans.filter((plan) => isListed(plan) && covers(plan, activitySlug))
  const specific = mine.filter((plan) => plan.activitySlugs.length > 0)
  const shown = (specific.length > 0 ? specific : mine).slice(0, 2)
  if (shown.length === 0) return null
  return (
    <div className={className}>
      <div className="rounded-2xl border border-line bg-surface p-4 text-sm">
        <p className="flex items-center gap-2 font-semibold">
          <Repeat className="size-4 text-primary" aria-hidden="true" />
          Come often? Become a member
        </p>
        <ul className="mt-2 flex list-none flex-col gap-1.5 p-0">
          {shown.map((plan) => (
            <li key={plan.id} className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 text-muted">
                <span className="font-medium text-foreground">{plan.name}</span> · {perkLabel(plan)}
              </span>
              <Link href={`/book/${tenantSlug}/memberships?plan=${plan.id}`} className="shrink-0 font-medium text-primary underline-offset-4 hover:underline">
                {priceLabel(plan.price, plan.every, currency)}
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-subtle">Members book this with their membership at checkout.</p>
      </div>
    </div>
  )
}

/* --------------------------------------------------------------------------
   Checkout: book with a membership, found by the email the member joined with.
   -------------------------------------------------------------------------- */

export function CheckoutMembership({
  tenantSlug,
  currency,
  defaultEmail,
  applied,
  problem,
  onApply,
  onRemove,
}: {
  tenantSlug: string
  currency: CurrencyCode
  defaultEmail: string
  applied: { label: string; note: string; amount: number } | null
  problem: string | null
  onApply: (email: string) => void
  onRemove: () => void
}) {
  const [open, setOpen] = React.useState(false)
  const [email, setEmail] = React.useState('')
  return (
    <section aria-labelledby="step-membership" className="space-y-3">
      <h2 id="step-membership" className="font-display text-lg font-semibold tracking-tight">
        Book with my membership
      </h2>
      {applied ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[color-mix(in_oklab,var(--success)_30%,transparent)] bg-success-soft px-4 py-3 text-sm">
          <Repeat className="size-4 shrink-0 text-success" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="font-semibold text-success">{applied.label}</span>
            <span className="block text-muted">{applied.note}</span>
          </span>
          <span className="font-semibold tabular-nums text-success">−{formatCurrency(applied.amount, currency, { decimals: true })}</span>
          <button type="button" aria-label="Don't use my membership" onClick={onRemove} className="rounded-full p-1 text-muted hover:bg-success/15">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : open ? (
        <>
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              if (email.trim()) onApply(email.trim())
            }}
          >
            <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="The email you joined with" aria-label="Membership email" aria-invalid={problem ? true : undefined} autoComplete="email" />
            <Button type="submit" variant="secondary" disabled={!email.trim()}>Use it</Button>
          </form>
          {problem ? <p className="text-xs font-medium text-danger">{problem}</p> : null}
        </>
      ) : (
        <p className="text-sm text-muted">
          Members: your plan covers this or takes money off.{' '}
          <button type="button" className="font-medium text-primary underline-offset-4 hover:underline" onClick={() => { setOpen(true); setEmail((current) => current || defaultEmail) }}>
            Use my membership
          </button>
          {' · '}
          <Link href={`/book/${tenantSlug}/memberships`} className="font-medium text-primary underline-offset-4 hover:underline">See memberships</Link>
        </p>
      )}
    </section>
  )
}
