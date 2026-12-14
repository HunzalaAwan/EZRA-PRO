import * as React from 'react'
import { Check, Repeat } from 'lucide-react'

import { benefitsOf, coversLabel, perPeriod, perkLabel, ruleLines, type MembershipPlan, type PlanColor } from '@/lib/memberships'
import { cn, formatCurrency } from '@/lib/utils'
import type { CurrencyCode } from '@/types'

/* ==========================================================================
   One plan as customers see it: photo, name, price, what's included and
   the rules. The join page lists these, and the plan editor shows one as
   its live preview, so what the business designs is what people get.
   ========================================================================== */

/** The accent for each plan colour, from the design tokens. */
export const PLAN_ACCENT: Record<PlanColor, string> = {
  lagoon: 'var(--color-lagoon-600)',
  coral: 'var(--color-coral-600)',
  sunset: 'var(--color-sunset-600)',
  reef: 'var(--color-reef-600)',
  ink: 'var(--color-ink-800)',
}

export function MembershipPlanCard({
  plan,
  currency,
  activities,
  selected = false,
  note,
  action,
  className,
}: {
  plan: MembershipPlan
  currency: CurrencyCode
  activities: { slug: string; name: string }[]
  selected?: boolean
  /** A line under the price, e.g. "3 places left". */
  note?: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  const accent = PLAN_ACCENT[plan.color ?? 'lagoon']
  const benefits = benefitsOf(plan)
  const lines = [perkLabel(plan), `For ${coversLabel(plan, activities).replace(/^Everything/, 'everything')}`, ...benefits, ...ruleLines(plan, currency)]
  return (
    <div
      className={cn('flex h-full flex-col overflow-hidden rounded-2xl border bg-surface transition-colors', selected ? 'ring-2' : 'border-line', className)}
      style={selected ? ({ borderColor: accent, '--tw-ring-color': accent } as React.CSSProperties) : undefined}
    >
      <div className="relative aspect-[16/7] w-full overflow-hidden" style={{ background: `color-mix(in oklab, ${accent} 16%, transparent)` }}>
        {plan.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- links and uploaded photos of any size
          <img src={plan.image} alt="" className="size-full object-cover" />
        ) : (
          <span className="grid size-full place-items-center" style={{ color: accent }}>
            <Repeat className="size-8" aria-hidden="true" />
          </span>
        )}
        {plan.badge?.trim() ? (
          <span className="absolute top-3 left-3 rounded-full px-2.5 py-1 text-xs font-semibold text-white shadow-sm" style={{ background: accent }}>
            {plan.badge.trim()}
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h2 className="font-display text-xl font-semibold [overflow-wrap:anywhere]">{plan.name.trim() || 'Your plan'}</h2>
        <p className="mt-1.5 font-display text-3xl font-semibold tabular-nums">
          {formatCurrency(plan.price, currency)}
          <span className="ml-1 text-base font-normal text-muted">{perPeriod(plan.every)}</span>
        </p>
        {note ? <p className="mt-1 text-xs font-medium text-subtle">{note}</p> : null}
        {plan.description.trim() ? <p className="mt-2 text-sm text-muted">{plan.description}</p> : null}
        <ul className="mt-4 flex list-none flex-col gap-2 p-0 text-sm">
          {lines.map((line, index) => (
            <li key={`${index}-${line}`} className="flex gap-2">
              <Check className="mt-0.5 size-4 shrink-0" style={{ color: accent }} aria-hidden="true" />
              <span className="min-w-0 [overflow-wrap:anywhere]">{line}</span>
            </li>
          ))}
        </ul>
        {action ? <div className="mt-auto pt-5">{action}</div> : null}
      </div>
    </div>
  )
}
