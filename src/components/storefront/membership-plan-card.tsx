import * as React from 'react'
import { CalendarDays, Check, Dumbbell, GraduationCap, Users, type LucideIcon } from 'lucide-react'

import { KIND_META, ageLabel, allowanceLabel, fromPrice, perPeriod, scheduleSummary, type MembershipPlan, type PlanColor, type PlanKind } from '@/lib/memberships'
import { cn, formatCurrency } from '@/lib/utils'
import type { CurrencyCode } from '@/types'

/* ==========================================================================
   One plan as customers see it in a list: photo, kind, name, the price to
   start from, what's included and when it runs. The join page lists these,
   and the plan editor shows one as its live preview.
   ========================================================================== */

/** The accent for each plan colour, from the design tokens. */
export const PLAN_ACCENT: Record<PlanColor, string> = {
  lagoon: 'var(--color-lagoon-600)',
  coral: 'var(--color-coral-600)',
  sunset: 'var(--color-sunset-600)',
  reef: 'var(--color-reef-600)',
  ink: 'var(--color-ink-800)',
}

export const KIND_ICON: Record<PlanKind, LucideIcon> = { access: Dumbbell, classes: Users, course: GraduationCap }

export function MembershipPlanCard({
  plan,
  currency,
  note,
  action,
  className,
}: {
  plan: MembershipPlan
  currency: CurrencyCode
  /** A line under the price, e.g. "3 places left". */
  note?: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  const accent = PLAN_ACCENT[plan.color]
  const Icon = KIND_ICON[plan.kind]
  const start = fromPrice(plan)
  const age = ageLabel(plan.requirements)
  const highlights = plan.highlights.map((line) => line.trim()).filter(Boolean)
  const lines = highlights.length > 0 ? highlights.slice(0, 4) : [allowanceLabel(plan, start.every)]
  return (
    <div className={cn('group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-[box-shadow,border-color] duration-200 hover:border-line-strong hover:shadow-md', className)}>
      <div className="relative aspect-[16/9] w-full overflow-hidden" style={{ background: `color-mix(in oklab, ${accent} 16%, transparent)` }}>
        {plan.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- links and uploaded photos of any size
          <img src={plan.image} alt="" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
        ) : (
          <span className="grid size-full place-items-center" style={{ color: accent }}>
            <Icon className="size-10" aria-hidden="true" />
          </span>
        )}
        <span className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
            <Icon className="size-3.5" aria-hidden="true" />
            {KIND_META[plan.kind].short}
          </span>
          {plan.badge.trim() ? (
            <span className="rounded-full px-2.5 py-1 text-xs font-semibold text-white shadow-sm" style={{ background: accent }}>
              {plan.badge.trim()}
            </span>
          ) : null}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="font-display text-xl font-semibold [overflow-wrap:anywhere]">{plan.name.trim() || 'Your plan'}</h3>
        {plan.tagline.trim() ? <p className="mt-1 text-sm text-muted">{plan.tagline}</p> : null}
        <p className="mt-3 font-display text-3xl font-semibold tabular-nums">
          {plan.prices.length > 1 ? <span className="mr-1 text-sm font-normal text-subtle">From</span> : null}
          {formatCurrency(start.amount, currency)}
          <span className="ml-1 text-base font-normal text-muted">{perPeriod(start.every)}</span>
        </p>
        {note ? <p className="mt-1 text-xs font-medium text-subtle">{note}</p> : null}
        <ul className="mt-4 flex list-none flex-col gap-2 p-0 text-sm">
          {lines.map((line, index) => (
            <li key={`${index}-${line}`} className="flex gap-2">
              <Check className="mt-0.5 size-4 shrink-0" style={{ color: accent }} aria-hidden="true" />
              <span className="min-w-0 [overflow-wrap:anywhere]">{line}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 flex items-start gap-2 border-t border-line-subtle pt-3 text-xs text-muted">
          <CalendarDays className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0">
            {scheduleSummary(plan)}
            {age ? ` · ${age}` : ''}
          </span>
        </p>
        {action ? <div className="mt-auto pt-4">{action}</div> : null}
      </div>
    </div>
  )
}
