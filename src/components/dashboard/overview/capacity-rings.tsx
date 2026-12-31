'use client'

import * as React from 'react'
import { AnimatePresence, motion } from 'motion/react'

import { TrendingDown, TrendingUp } from 'lucide-react'

import { Card } from '@/components/ui/card'
import { useReducedMotionSafe } from '@/hooks/use-reduced-motion-safe'
import { cn, formatDelta } from '@/lib/utils'

/* ==========================================================================
   CapacityRings — three figures as rings, compared at a glance.

   Each ring draws itself in on a spring with a glowing gradient and a bright
   cap at its end. Hovering a row in the key lifts its ring, dims the others
   and puts its figure in the centre; each row carries its change against the
   period before.
   ========================================================================== */

export interface CapacityRing {
  key: string
  label: string
  /** 0…100. */
  value: number
  /** How the figure reads: "62%", "4.8★". */
  display: string
  hint: string
  /** Percent change against the period before. */
  delta?: number
  /** Whether that change is good news; null when it is flat. */
  good?: boolean | null
}

/** A figure set against the period before, as two bars. */
export interface Comparison {
  key: string
  label: string
  now: number
  then: number
  nowLabel: string
  thenLabel: string
  delta: number
  good: boolean | null
}

const LOOK = [
  { from: '#22d3ee', to: '#3b82f6', glow: 'rgb(56 189 248 / 0.55)' },
  { from: '#c084fc', to: '#ec4899', glow: 'rgb(217 70 239 / 0.5)' },
  { from: '#fbbf24', to: '#f97316', glow: 'rgb(251 146 60 / 0.5)' },
]

const SIZE = 220
const STROKE = 15
const GAP = 7

export function CapacityRings({
  rings,
  comparisons = [],
  title = 'Booking quality',
  description = 'Last 30 days, against the 30 before',
  className,
}: {
  rings: CapacityRing[]
  comparisons?: Comparison[]
  title?: string
  description?: string
  className?: string
}) {
  const reduce = useReducedMotionSafe()
  const [focus, setFocus] = React.useState<string | null>(null)
  const id = React.useId().replace(/:/g, '')
  const lead = rings.find((ring) => ring.key === focus) ?? rings[0]

  return (
    <Card className={cn('relative isolate flex flex-col overflow-hidden p-5', className)}>
      {/* A slow turning sheen behind the rings. */}
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -z-10 size-[26rem] -translate-x-1/2 -translate-y-[58%] rounded-full opacity-50 blur-3xl"
        style={{ background: 'conic-gradient(from 0deg, rgb(34 211 238 / 0.22), rgb(192 132 252 / 0.22), rgb(251 191 36 / 0.18), rgb(34 211 238 / 0.22))' }}
        animate={reduce ? undefined : { rotate: 360 }}
        transition={{ duration: 40, repeat: Infinity, ease: 'linear' }}
      />

      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold tracking-tight text-foreground">{title}</h2>
          <p className="mt-0.5 text-xs text-subtle">{description}</p>
        </div>
      </div>

      <div className="relative mx-auto my-4 grid w-full max-w-[15rem] place-items-center">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="w-full -rotate-90 overflow-visible" role="img" aria-label={rings.map((ring) => `${ring.label} ${ring.display}`).join(', ')}>
          <defs>
            {LOOK.map((look, i) => (
              <linearGradient key={i} id={`${id}-g${i}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor={look.from} />
                <stop offset="1" stopColor={look.to} />
              </linearGradient>
            ))}
          </defs>
          {rings.slice(0, 3).map((ring, i) => {
            const radius = SIZE / 2 - STROKE / 2 - i * (STROKE + GAP)
            const circumference = 2 * Math.PI * radius
            const share = Math.max(0, Math.min(100, ring.value)) / 100
            const look = LOOK[i]!
            const dim = focus !== null && focus !== ring.key
            const angle = share * Math.PI * 2
            const capX = SIZE / 2 + Math.cos(angle) * radius
            const capY = SIZE / 2 + Math.sin(angle) * radius
            return (
              <g key={ring.key} style={{ opacity: dim ? 0.25 : 1, transition: 'opacity 300ms' }}>
                <circle cx={SIZE / 2} cy={SIZE / 2} r={radius} fill="none" stroke="currentColor" strokeWidth={STROKE} className="text-foreground/[0.06]" />
                <motion.circle
                  cx={SIZE / 2}
                  cy={SIZE / 2}
                  r={radius}
                  fill="none"
                  stroke={`url(#${id}-g${i})`}
                  strokeWidth={STROKE}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  initial={{ strokeDashoffset: reduce ? circumference * (1 - share) : circumference }}
                  animate={{ strokeDashoffset: circumference * (1 - share) }}
                  transition={{ type: 'spring', stiffness: 40, damping: 14, delay: 0.25 + i * 0.18 }}
                  style={{ filter: `drop-shadow(0 0 ${focus === ring.key ? 10 : 6}px ${look.glow})` }}
                />
                {share > 0.02 ? (
                  <motion.circle
                    cx={capX}
                    cy={capY}
                    r={STROKE / 2 - 3}
                    fill="#fff"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 0.9 }}
                    transition={{ delay: reduce ? 0 : 1.2 + i * 0.18, duration: 0.4 }}
                  />
                ) : null}
              </g>
            )
          })}
        </svg>
        {lead ? (
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={lead.key}
                initial={{ opacity: 0, scale: 0.9, filter: 'blur(4px)' }}
                animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                exit={{ opacity: 0, scale: 1.05, filter: 'blur(4px)' }}
                transition={{ duration: 0.22 }}
              >
                <span className="block font-display text-4xl leading-none font-semibold tracking-[-0.04em] text-foreground tabular-nums">{lead.display}</span>
                <span className="mt-1 block text-[0.6875rem] font-medium tracking-wide text-subtle uppercase">{lead.label}</span>
              </motion.div>
            </AnimatePresence>
          </div>
        ) : null}
      </div>

      <ul className="mt-auto flex list-none flex-col gap-1 p-0">
        {rings.slice(0, 3).map((ring, i) => {
          const look = LOOK[i]!
          return (
            <li key={ring.key}>
              <button
                type="button"
                onPointerEnter={() => setFocus(ring.key)}
                onPointerLeave={() => setFocus(null)}
                onFocus={() => setFocus(ring.key)}
                onBlur={() => setFocus(null)}
                className={cn('flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors', focus === ring.key ? 'bg-surface-sunken' : 'hover:bg-surface-sunken/60')}
              >
                <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: `linear-gradient(135deg, ${look.from}, ${look.to})`, boxShadow: `0 0 8px ${look.glow}` }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{ring.label}</span>
                  <span className="block truncate text-xs text-subtle">{ring.hint}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end">
                  <span className="font-display text-sm font-semibold text-foreground tabular-nums">{ring.display}</span>
                  {ring.delta !== undefined ? (
                    <span className={cn('inline-flex items-center gap-0.5 text-[0.6875rem] font-semibold tabular-nums', toneOf(ring.good !== undefined ? ring.good : ring.delta >= 0))}>
                      {ring.delta >= 0 ? <TrendingUp aria-hidden="true" className="size-3" /> : <TrendingDown aria-hidden="true" className="size-3" />}
                      {formatDelta(ring.delta)}
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {comparisons.length > 0 ? (
        <section aria-label="More to compare" className="mt-4 border-t border-line-subtle pt-4">
          <div className="mb-3 flex items-center justify-between text-[0.6875rem] font-semibold tracking-wide text-subtle uppercase">
            <span>More to compare</span>
            <span className="flex items-center gap-2.5 font-normal normal-case tracking-normal">
              <span className="inline-flex items-center gap-1">
                <span aria-hidden="true" className="h-1.5 w-3 rounded-full bg-primary" />
                Now
              </span>
              <span className="inline-flex items-center gap-1">
                <span aria-hidden="true" className="h-1.5 w-3 rounded-full bg-foreground/15" />
                Before
              </span>
            </span>
          </div>
          <ul className="flex list-none flex-col gap-3 p-0">
            {comparisons.map((item, i) => {
              const top = Math.max(item.now, item.then) || 1
              return (
                <li key={item.key}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-medium text-foreground">{item.label}</span>
                    <span className="flex shrink-0 items-baseline gap-1.5">
                      <span className="font-display text-sm font-semibold text-foreground tabular-nums">{item.nowLabel}</span>
                      <span className={cn('text-[0.6875rem] font-semibold tabular-nums', toneOf(item.good))}>{formatDelta(item.delta)}</span>
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-col gap-1" aria-hidden="true">
                    <span className="block h-1.5 overflow-hidden rounded-full bg-foreground/[0.05]">
                      <motion.span
                        className="block h-full rounded-full bg-[linear-gradient(90deg,var(--primary),color-mix(in_oklab,var(--primary)_60%,#22d3ee))]"
                        initial={{ width: reduce ? `${(item.now / top) * 100}%` : 0 }}
                        animate={{ width: `${(item.now / top) * 100}%` }}
                        transition={{ duration: 0.9, delay: 0.5 + i * 0.1, ease: [0.16, 1, 0.3, 1] }}
                      />
                    </span>
                    <span className="block h-1.5 overflow-hidden rounded-full bg-foreground/[0.05]">
                      <motion.span
                        className="block h-full rounded-full bg-foreground/15"
                        initial={{ width: reduce ? `${(item.then / top) * 100}%` : 0 }}
                        animate={{ width: `${(item.then / top) * 100}%` }}
                        transition={{ duration: 0.9, delay: 0.6 + i * 0.1, ease: [0.16, 1, 0.3, 1] }}
                      />
                    </span>
                  </div>
                  <p className="mt-1 text-[0.6875rem] text-subtle tabular-nums">Was {item.thenLabel}</p>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}
    </Card>
  )
}

/** Good news green, bad news red, flat grey. */
function toneOf(good: boolean | null | undefined): string {
  return good === null || good === undefined ? 'text-subtle' : good ? 'text-success' : 'text-danger'
}
