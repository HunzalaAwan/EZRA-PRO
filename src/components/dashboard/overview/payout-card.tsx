'use client'

import * as React from 'react'
import Link from 'next/link'
import { motion, useMotionTemplate, useMotionValue, useSpring, useTransform } from 'motion/react'
import { ArrowUpRight, Repeat2, Wifi } from 'lucide-react'

import { CountUp } from '@/components/motion/count-up'
import type { PayoutBalance } from '@/components/dashboard/payments/payout-summary'
import { useReducedMotionSafe } from '@/hooks/use-reduced-motion-safe'
import { cn, formatCurrency } from '@/lib/utils'
import type { CurrencyCode } from '@/types'

/* ==========================================================================
   PayoutCard — the money on its way to the bank, as a holographic card.

   A real card in the hand: it leans toward the pointer in 3D, a rainbow foil
   and a glare slide across it with the light, it floats while idle, and the
   flip button turns it over to the back, where the full figures sit under a
   magnetic stripe. Under reduced motion it holds still and flips without the
   turn. The palette is fixed rather than themed, so it looks the same in
   dark mode.
   ========================================================================== */

const GOLD = 'oklch(0.720 0.165 82)'
const INDIGO = 'oklch(0.520 0.160 275)'
const VIOLET = 'var(--color-reef-700)'
const NAVY = 'oklch(0.205 0.075 286)'
const wash = (color: string, alpha: number) => `color-mix(in oklab, ${color} ${Math.round(alpha * 100)}%, transparent)`
const GROUND = [
  `radial-gradient(in oklab 80% 70% at 92% 12%, ${wash(GOLD, 0.5)} 0%, ${wash(GOLD, 0.3)} 20%, ${wash(GOLD, 0.1)} 45%, transparent 80%)`,
  `radial-gradient(in oklab 70% 60% at 6% 100%, ${wash(VIOLET, 0.6)} 0%, ${wash(VIOLET, 0.25)} 40%, transparent 80%)`,
  `linear-gradient(in oklab 140deg, ${NAVY} 0%, color-mix(in oklab, ${NAVY} 72%, ${INDIGO}) 50%, color-mix(in oklab, ${NAVY} 55%, ${VIOLET}) 100%)`,
].join(', ')

/** The holographic foil: a rainbow band that slides with the light. */
const FOIL =
  'repeating-linear-gradient(115deg, #ff4f81 0%, #ffd166 7%, #39f3bb 14%, #4cc9f0 21%, #a78bfa 28%, #ff4f81 35%)'

/** Fine guilloché lines, like the security print on a real card. */
const GUILLOCHE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240' viewBox='0 0 240 240'%3E%3Cg fill='none' stroke='white' stroke-width='0.6'%3E%3Ccircle cx='120' cy='120' r='30'/%3E%3Ccircle cx='120' cy='120' r='50'/%3E%3Ccircle cx='120' cy='120' r='70'/%3E%3Ccircle cx='120' cy='120' r='90'/%3E%3Ccircle cx='120' cy='120' r='110'/%3E%3Ccircle cx='0' cy='0' r='60'/%3E%3Ccircle cx='240' cy='240' r='60'/%3E%3Ccircle cx='240' cy='0' r='60'/%3E%3Ccircle cx='0' cy='240' r='60'/%3E%3C/g%3E%3C/svg%3E\")"

const SPRING = { stiffness: 160, damping: 18, mass: 0.6 }

export interface PayoutCardProps {
  balance: PayoutBalance
  currency: CurrencyCode
  className?: string
}

function arrives(iso: string) {
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(iso))
}

export function PayoutCard({ balance, currency, className }: PayoutCardProps) {
  const reduce = useReducedMotionSafe()
  const [flipped, setFlipped] = React.useState(false)
  const [hover, setHover] = React.useState(false)

  // Where the light is, 0…1 across the card.
  const px = useMotionValue(0.5)
  const py = useMotionValue(0.35)
  const tiltX = useSpring(useTransform(py, [0, 1], [11, -11]), SPRING)
  const tiltY = useSpring(useTransform(px, [0, 1], [-15, 15]), SPRING)
  const turn = useSpring(0, { stiffness: 90, damping: 16 })
  const rotateY = useTransform<number, number>([tiltY, turn], ([tilt, flip]) => (tilt ?? 0) + (flip ?? 0))
  const lightX = useSpring(useTransform(px, [0, 1], [0, 100]), SPRING)
  const lightY = useSpring(useTransform(py, [0, 1], [0, 100]), SPRING)
  const glare = useMotionTemplate`radial-gradient(circle at ${lightX}% ${lightY}%, rgb(255 255 255 / 0.32) 0%, rgb(255 255 255 / 0.08) 28%, transparent 55%)`
  const foilAt = useMotionTemplate`${lightX}% ${lightY}%`

  React.useEffect(() => {
    if (reduce) turn.jump(flipped ? 180 : 0)
    else turn.set(flipped ? 180 : 0)
  }, [flipped, reduce, turn])

  const onMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (reduce) return
    const box = event.currentTarget.getBoundingClientRect()
    px.set((event.clientX - box.left) / box.width)
    py.set((event.clientY - box.top) / box.height)
  }
  const onLeave = () => {
    setHover(false)
    px.set(0.5)
    py.set(0.35)
  }

  const figures: { label: string; value: string }[] = [
    { label: 'In transit', value: formatCurrency(balance.inTransit, currency, { compact: true }) },
    { label: 'Paid this month', value: formatCurrency(balance.paidOutThisMonth, currency, { compact: true }) },
    { label: 'Fees, 30 days', value: formatCurrency(balance.processingFees, currency, { compact: true }) },
  ]

  const face = 'absolute inset-0 overflow-hidden rounded-2xl text-white [backface-visibility:hidden] [-webkit-backface-visibility:hidden]'
  const flipButton = (label: string) => (
    <button
      type="button"
      onClick={() => setFlipped((value) => !value)}
      aria-label={label}
      title={label}
      className="grid size-[clamp(1.75rem,8cqw,2.25rem)] shrink-0 place-items-center rounded-full bg-white/14 text-white ring-1 ring-white/20 ring-inset backdrop-blur-sm transition-colors hover:bg-white/26 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
    >
      <Repeat2 aria-hidden="true" className="size-[clamp(0.8rem,3.6cqw,1rem)]" />
    </button>
  )

  return (
    // A bank card: 85.6 × 54 mm, so 1.586 : 1 at any width. Type and spacing
    // scale with the card (cqw), so it looks the same small or large.
    <section aria-label="Payouts" className={cn('@container mx-auto w-full max-w-[30rem] [perspective:1100px]', className)}>
      <motion.div
        onPointerMove={onMove}
        onPointerEnter={() => setHover(true)}
        onPointerLeave={onLeave}
        animate={reduce || hover ? { y: 0 } : { y: [0, -7, 0] }}
        transition={reduce || hover ? { duration: 0.3 } : { duration: 6, repeat: Infinity, ease: 'easeInOut' }}
        className="relative"
      >
        <motion.div
          style={{ rotateX: reduce ? 0 : tiltX, rotateY: reduce ? (flipped ? 180 : 0) : rotateY, transformStyle: 'preserve-3d' }}
          className="relative aspect-[1.586/1] w-full rounded-2xl shadow-[0_30px_60px_-20px_rgb(30_20_80/0.55),0_12px_24px_-12px_rgb(0_0_0/0.35)] will-change-transform"
        >
          {/* ================= front ================= */}
          <div className={face} style={{ background: GROUND }} inert={flipped}>
            <span aria-hidden="true" className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: GUILLOCHE, backgroundSize: '60% auto', backgroundPosition: 'right -20% center', backgroundRepeat: 'no-repeat' }} />
            {/* The foil and the glare follow the light. */}
            <motion.span
              aria-hidden="true"
              className="absolute inset-0 mix-blend-color-dodge transition-opacity duration-500"
              style={{ backgroundImage: FOIL, backgroundSize: '320% 320%', backgroundPosition: foilAt, opacity: hover ? 0.32 : 0.14 }}
            />
            <motion.span aria-hidden="true" className="absolute inset-0" style={{ backgroundImage: glare }} />

            <div className="relative flex h-full flex-col justify-between p-[6cqw]">
              <div className="flex items-start justify-between gap-[3cqw]">
                <div className="min-w-0">
                  <p className="truncate text-[clamp(0.625rem,3cqw,0.75rem)] font-semibold tracking-[0.12em] text-white/70 uppercase">Next payout</p>
                  <p className="mt-[1cqw] truncate text-[clamp(0.6875rem,3.4cqw,0.8125rem)] text-white/85">Arrives {arrives(balance.nextPayoutAt)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-[1.6cqw]">
                  <Link
                    href="/dashboard/payments"
                    className="inline-flex items-center gap-1 rounded-full bg-white/14 px-[3cqw] py-[1.4cqw] text-[clamp(0.6875rem,3.2cqw,0.8125rem)] font-semibold text-white ring-1 ring-white/20 ring-inset backdrop-blur-sm transition-colors hover:bg-white/26 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    Payouts
                    <ArrowUpRight aria-hidden="true" className="size-[clamp(0.75rem,3.2cqw,0.875rem)]" />
                  </Link>
                  {flipButton('Turn the card over')}
                </div>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-[3cqw]">
                  <Chip />
                  <Wifi aria-hidden="true" className="size-[5cqw] shrink-0 rotate-90 text-white/60" />
                  <CountUp
                    value={balance.nextPayoutAmount}
                    format="currency"
                    currency={currency}
                    duration={1.3}
                    className="block min-w-0 truncate font-display text-[clamp(1.375rem,10.5cqw,2.5rem)] leading-none font-semibold tracking-[-0.035em] text-white tabular-nums [text-shadow:0_1px_0_rgb(255_255_255/0.25),0_-1px_0_rgb(0_0_0/0.35)]"
                  />
                </div>
                <p className="mt-[2.5cqw] truncate font-mono text-[clamp(0.6875rem,3.6cqw,0.875rem)] tracking-[0.12em] text-white/75 [text-shadow:0_1px_0_rgb(0_0_0/0.35)]">{balance.destination}</p>
              </div>

              <dl className="grid grid-cols-3 gap-[3cqw] border-t border-white/18 pt-[3cqw]">
                {figures.map((figure) => (
                  <div key={figure.label} className="min-w-0">
                    <dt className="truncate text-[clamp(0.625rem,2.9cqw,0.75rem)] font-medium text-white/65">{figure.label}</dt>
                    <dd className="mt-[1cqw] truncate font-display text-[clamp(0.8125rem,4.6cqw,1.125rem)] leading-none font-semibold text-white tabular-nums">{figure.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          {/* ================= back ================= */}
          <div className={cn(face, '[transform:rotateY(180deg)]')} style={{ background: GROUND }} inert={!flipped}>
            <motion.span aria-hidden="true" className="absolute inset-0" style={{ backgroundImage: glare }} />
            <span aria-hidden="true" className="absolute inset-x-0 top-[9%] h-[17%] bg-[linear-gradient(180deg,#0b0b12,#1c1a2e_60%,#0b0b12)]" />
            <div className="relative flex h-full flex-col justify-between p-[6cqw] pt-[31%]">
              <dl className="grid grid-cols-2 gap-x-[4cqw] gap-y-[2.2cqw]">
                {[
                  { label: 'Next payout', value: `${formatCurrency(balance.nextPayoutAmount, currency)} · ${arrives(balance.nextPayoutAt)}`, wide: true },
                  { label: 'In transit', value: formatCurrency(balance.inTransit, currency) },
                  { label: 'Paid this month', value: formatCurrency(balance.paidOutThisMonth, currency) },
                  { label: 'Processing fees, 30 days', value: formatCurrency(balance.processingFees, currency), wide: true },
                ].map((row) => (
                  <div key={row.label} className={cn('min-w-0', row.wide && 'col-span-2')}>
                    <dt className="truncate text-[clamp(0.5625rem,2.7cqw,0.6875rem)] font-medium tracking-wide text-white/60 uppercase">{row.label}</dt>
                    <dd className="truncate font-display text-[clamp(0.8125rem,4.2cqw,1.0625rem)] font-semibold text-white tabular-nums">{row.value}</dd>
                  </div>
                ))}
              </dl>
              <div className="flex items-end justify-between gap-[3cqw]">
                <p className="min-w-0 truncate font-mono text-[clamp(0.625rem,3.1cqw,0.8125rem)] tracking-[0.1em] text-white/70">Paid to {balance.destination}</p>
                <div className="flex shrink-0 items-center gap-[1.6cqw]">
                  {/* The hologram sticker. */}
                  <motion.span
                    aria-hidden="true"
                    className="block h-[8cqw] w-[12cqw] rounded-[1.4cqw] ring-1 ring-white/30"
                    style={{ backgroundImage: FOIL, backgroundSize: '400% 400%', backgroundPosition: foilAt }}
                  />
                  {flipButton('Turn the card back')}
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </section>
  )
}

function Chip() {
  return (
    <span
      aria-hidden="true"
      className="relative h-[8cqw] w-[11cqw] shrink-0 overflow-hidden rounded-[1.6cqw] bg-[linear-gradient(135deg,oklch(0.88_0.11_88),oklch(0.70_0.13_78)_55%,oklch(0.82_0.12_86))] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.4),0_1px_2px_rgb(0_0_0/0.4)]"
    >
      <span className="absolute inset-x-0 top-1/3 h-px bg-black/25" />
      <span className="absolute inset-x-0 top-2/3 h-px bg-black/25" />
      <span className="absolute inset-y-[22%] left-1/2 w-px bg-black/25" />
      <span className="absolute inset-y-[30%] left-[30%] w-[40%] rounded-[0.8cqw] border border-black/20" />
    </span>
  )
}
