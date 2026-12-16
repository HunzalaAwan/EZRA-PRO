'use client'

import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'

import { CountUp } from '@/components/motion/count-up'
import { CardAurora } from '@/components/dashboard/overview/card-aurora'
import type { PayoutBalance } from '@/components/dashboard/payments/payout-summary'
import { cn, formatCurrency } from '@/lib/utils'
import type { CurrencyCode } from '@/types'

/* ==========================================================================
   PayoutCard — the money on its way to the bank.

   The one dark surface on the overview: deep navy into indigo, violet at
   the far corner, rich gold light from the top right, white ink and slow
   weather behind the numbers. It reads from the same settlement seam as
   the Payments page, so the figure here is the figure there: what lands
   next, what is in transit, what has already landed this month, and what
   the processor took. The palette is fixed rather than themed, so the card
   looks the same in dark mode.
   ========================================================================== */

/**
 * Deep navy into indigo, violet at the far corner, and rich gold light from
 * the top right. Every layer interpolates in OKLab along eased stops so the
 * tones melt into one another instead of meeting at an edge.
 */
/* Pinned tones so the card reads the same in both themes: light-mode gold, indigo, #601CEF and the deep navy ground. */
const GOLD = 'oklch(0.720 0.165 82)'
const INDIGO = 'oklch(0.520 0.160 275)'
const VIOLET = 'var(--color-reef-700)'
const NAVY = 'oklch(0.205 0.075 286)'
const wash = (color: string, alpha: number) => `color-mix(in oklab, ${color} ${Math.round(alpha * 100)}%, transparent)`
const GROUND = [
  `radial-gradient(in oklab 80% 70% at 92% 12%, ${wash(GOLD, 0.5)} 0%, ${wash(GOLD, 0.34)} 18%, ${wash(GOLD, 0.18)} 38%, ${wash(GOLD, 0.07)} 58%, ${wash(GOLD, 0.02)} 74%, transparent 88%)`,
  `radial-gradient(in oklab 70% 60% at 90% 95%, ${wash(VIOLET, 0.55)} 0%, ${wash(VIOLET, 0.3)} 30%, ${wash(VIOLET, 0.1)} 60%, transparent 85%)`,
  `linear-gradient(in oklab 140deg, ${NAVY} 0%, color-mix(in oklab, ${NAVY} 80%, ${INDIGO}) 30%, color-mix(in oklab, ${NAVY} 64%, ${INDIGO}) 55%, color-mix(in oklab, ${NAVY} 58%, ${VIOLET}) 80%, color-mix(in oklab, ${NAVY} 46%, ${VIOLET}) 100%)`,
].join(', ')
/** Field order follows CardAurora's dark layout: top-right glow, bottom-left, bottom-right. */
const FIELDS = [GOLD, INDIGO, VIOLET]
const RING: [string, string] = [INDIGO, GOLD]

export interface PayoutCardProps {
  balance: PayoutBalance
  currency: CurrencyCode
  className?: string
}

function arrives(iso: string) {
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(iso))
}

export function PayoutCard({ balance, currency, className }: PayoutCardProps) {
  const figures: { label: string; value: string }[] = [
    {
      label: 'In transit',
      value: formatCurrency(balance.inTransit, currency, { compact: true }),
    },
    {
      label: 'Paid this month',
      value: formatCurrency(balance.paidOutThisMonth, currency, { compact: true }),
    },
    {
      label: 'Fees, 30 days',
      value: formatCurrency(balance.processingFees, currency, { compact: true }),
    },
  ]

  return (
    // A bank card: 85.6 × 54 mm, so 1.586 : 1 at any width. Type, spacing and
    // the chip scale with the card (cqw), so it looks the same small or large.
    <section
      aria-label="Payouts"
      className={cn(
        '@container relative isolate mx-auto flex aspect-[1.586/1] w-full max-w-[30rem] flex-col overflow-hidden rounded-2xl bg-[oklch(0.205_0.075_286)] text-white shadow-md',
        className,
      )}
    >
      <CardAurora tone="dark" fields={3} colors={FIELDS} ground={GROUND} ringColors={RING} intensity={0.85} />

      <div className="flex h-full flex-col justify-between p-[6cqw]">
        {/* ---------- top: what it is, and the way to the payouts ---------- */}
        <div className="flex items-start justify-between gap-[3cqw]">
          <div className="min-w-0">
            <p className="truncate text-[clamp(0.625rem,3cqw,0.75rem)] font-semibold tracking-[0.12em] text-white/70 uppercase">Next payout</p>
            <p className="mt-[1cqw] truncate text-[clamp(0.6875rem,3.4cqw,0.8125rem)] text-white/85">Arrives {arrives(balance.nextPayoutAt)}</p>
          </div>
          <Link
            href="/dashboard/payments"
            className={cn(
              'inline-flex shrink-0 items-center gap-1 rounded-full bg-white/16 px-[3cqw] py-[1.4cqw] text-[clamp(0.6875rem,3.2cqw,0.8125rem)] font-semibold text-white ring-1 ring-white/20 ring-inset backdrop-blur-sm',
              'transition-colors duration-200 hover:bg-white/26',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
            )}
          >
            Payouts
            <ArrowUpRight aria-hidden="true" className="size-[clamp(0.75rem,3.2cqw,0.875rem)]" />
          </Link>
        </div>

        {/* ---------- middle: the chip, the amount and the account ---------- */}
        <div className="min-w-0">
          <div className="flex items-center gap-[3cqw]">
            <span
              aria-hidden="true"
              className="relative h-[8cqw] w-[11cqw] shrink-0 overflow-hidden rounded-[1.6cqw] bg-[linear-gradient(135deg,oklch(0.86_0.11_88),oklch(0.70_0.13_78)_55%,oklch(0.80_0.12_86))] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.35)]"
            >
              <span className="absolute inset-x-0 top-1/3 h-px bg-black/20" />
              <span className="absolute inset-x-0 top-2/3 h-px bg-black/20" />
              <span className="absolute inset-y-0 left-1/2 w-px bg-black/20" />
            </span>
            <CountUp
              value={balance.nextPayoutAmount}
              format="currency"
              currency={currency}
              duration={1.3}
              className="block min-w-0 truncate font-display text-[clamp(1.375rem,10.5cqw,2.5rem)] leading-none font-semibold tracking-[-0.035em] text-white tabular-nums"
            />
          </div>
          <p className="mt-[2.5cqw] truncate font-mono text-[clamp(0.6875rem,3.6cqw,0.875rem)] tracking-[0.12em] text-white/75">{balance.destination}</p>
        </div>

        {/* ---------- bottom: the money around it ---------- */}
        <dl className="grid grid-cols-3 gap-[3cqw] border-t border-white/18 pt-[3cqw]">
          {figures.map((figure) => (
            <div key={figure.label} className="min-w-0">
              <dt className="truncate text-[clamp(0.625rem,2.9cqw,0.75rem)] font-medium text-white/65">{figure.label}</dt>
              <dd className="mt-[1cqw] truncate font-display text-[clamp(0.8125rem,4.6cqw,1.125rem)] leading-none font-semibold text-white tabular-nums">{figure.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
