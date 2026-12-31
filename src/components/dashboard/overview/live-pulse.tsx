'use client'

import * as React from 'react'
import Link from 'next/link'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpRight, CalendarCheck2, Gauge, TrendingDown, TrendingUp, Users, Wallet, type LucideIcon } from 'lucide-react'

import { CountUp } from '@/components/motion/count-up'
import { useReducedMotionSafe } from '@/hooks/use-reduced-motion-safe'
import { cn, formatCurrency, formatDelta, sparklinePath } from '@/lib/utils'
import type { CurrencyCode, KpiMetric } from '@/types'

/* ==========================================================================
   LivePulse — the business today, alive.

   A dark band across the top of the overview. Behind it, an ocean of light
   points rolls in perspective; each time the latest-bookings ticker moves on,
   a ripple runs out across the water from where the booking lands. Over it:
   today's booked value, guests against spaces, the next time slot, and a
   day-long track with every time slot as a glowing node and a "now" marker
   that creeps along with the clock.

   The canvas pauses when the band is off screen or the tab is hidden, and
   under reduced motion it draws one still frame and the ticker holds.
   ========================================================================== */

/** One calm tone for everything that glows on the band. */
const TONE = '#7dd3fc'
const TONE_RGB: [number, number, number] = [125, 211, 252]

export interface PulseSlot {
  id: string
  name: string
  colorKey: string
  startsAt: string
  booked: number
  capacity: number
  revenue: number
}

export interface PulseBooking {
  id: string
  guest: string
  activity: string
  colorKey: string
  partySize: number
  total: number
  createdAt: string
}

export interface LivePulseProps {
  /** The headline figures for the last 30 days, shown as glass tiles across the band. */
  kpis?: KpiMetric[]
  slots: PulseSlot[]
  bookings: PulseBooking[]
  nowIso: string
  currency: CurrencyCode
  className?: string
}

const TICK_MS = 4200

/* --------------------------------------------------------------------------
   The ocean
   -------------------------------------------------------------------------- */

interface Ripple {
  x: number
  z: number
  born: number
  color: [number, number, number]
}


/** Where the pointer is over the water, in the ocean's own terms (u across, z near/far), when it is there. */
interface Pointer {
  x: number
  y: number
  active: boolean
  strength: number
}

function useOcean(canvasRef: React.RefObject<HTMLCanvasElement | null>, ripplesRef: React.RefObject<Ripple[]>, pointerRef: React.RefObject<Pointer>, still: boolean) {
  React.useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return

    const COLS = 70
    const ROWS = 26
    let width = 0
    let height = 0
    let frame = 0
    let visible = true
    let running = true
    const start = performance.now()

    const resize = () => {
      const box = canvas.getBoundingClientRect()
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      width = box.width
      height = box.height
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
    }

    const draw = (now: number) => {
      const t = (now - start) / 1000
      context.clearRect(0, 0, width, height)
      const horizon = height * 0.18
      const ripples = ripplesRef.current ?? []
      // The pointer's swell eases in and out rather than snapping.
      const pointer = pointerRef.current
      if (pointer) pointer.strength += ((pointer.active ? 1 : 0) - pointer.strength) * 0.08

      for (let row = 0; row < ROWS; row++) {
        const z = row / (ROWS - 1) // 0 far … 1 near
        const depth = 0.25 + z * 0.75
        const y0 = horizon + Math.pow(z, 1.6) * (height - horizon) * 1.05
        for (let col = 0; col < COLS; col++) {
          const u = col / (COLS - 1) - 0.5 // −0.5 … 0.5
          let lift = Math.sin(u * 9 + t * 0.9 + z * 4) * 0.55 + Math.cos(u * 5 - t * 0.6 + z * 7) * 0.45
          let glow = 0
          let tint: [number, number, number] | null = null
          for (const ripple of ripples) {
            const age = (now - ripple.born) / 1000
            if (age > 3.2) continue
            const distance = Math.hypot((u - ripple.x) * 2.2, z - ripple.z)
            const front = age * 0.55
            const band = Math.exp(-Math.pow((distance - front) * 9, 2))
            const fade = 1 - age / 3.2
            lift += band * 2.4 * fade
            if (band * fade > glow) {
              glow = band * fade
              tint = ripple.color
            }
          }
          const x = width / 2 + u * width * (0.6 + z * 1.1)
          // Points near the pointer rise toward it and light up.
          if (pointer && pointer.strength > 0.01) {
            const near = Math.exp(-(Math.pow(x - pointer.x, 2) + Math.pow((y0 - pointer.y) * 1.6, 2)) / 5200) * pointer.strength
            lift += near * 2.6
            if (near > glow) {
              glow = near * 0.9
              tint = [224, 242, 254]
            }
          }
          const y = y0 - lift * (6 + z * 16)
          const size = (0.5 + z * 1.7) * (1 + glow * 1.4)
          const alpha = Math.min(1, (0.1 + z * 0.55) * (0.7 + lift * 0.18) + glow * 0.6)
          if (tint && glow > 0.05) {
            context.fillStyle = `rgba(${tint[0]},${tint[1]},${tint[2]},${alpha})`
          } else {
            // Cyan near, violet far.
            const r = Math.round(120 - z * 60)
            const g = Math.round(130 + z * 80)
            const b = 255
            context.fillStyle = `rgba(${r},${g},${b},${alpha * depth})`
          }
          context.beginPath()
          context.arc(x, y, size, 0, Math.PI * 2)
          context.fill()
        }
      }
    }

    const loop = (now: number) => {
      if (!running) return
      if (visible && document.visibilityState === 'visible') draw(now)
      frame = requestAnimationFrame(loop)
    }

    resize()
    const observer = new ResizeObserver(() => {
      resize()
      if (still) draw(start + 2000)
    })
    observer.observe(canvas)
    const seen = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting)
    })
    seen.observe(canvas)

    if (still) draw(start + 2000)
    else frame = requestAnimationFrame(loop)

    return () => {
      running = false
      cancelAnimationFrame(frame)
      observer.disconnect()
      seen.disconnect()
    }
  }, [canvasRef, ripplesRef, pointerRef, still])
}

/* --------------------------------------------------------------------------
   Helpers
   -------------------------------------------------------------------------- */

const minutesOf = (iso: string) => {
  const date = new Date(iso)
  return date.getHours() * 60 + date.getMinutes()
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

function agoFrom(iso: string, nowMs: number): string {
  const minutes = Math.max(0, Math.round((nowMs - new Date(iso).getTime()) / 60_000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} hr ago`
  const days = Math.round(hours / 24)
  return days === 1 ? 'yesterday' : `${days} days ago`
}

function inFrom(minutes: number): string {
  if (minutes < 1) return 'now'
  if (minutes < 60) return `in ${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? `in ${hours} hr` : `in ${hours} hr ${rest} min`
}

/* --------------------------------------------------------------------------
   The band
   -------------------------------------------------------------------------- */

export function LivePulse({ kpis = [], slots, bookings, nowIso, currency, className }: LivePulseProps) {
  const reduce = useReducedMotionSafe()
  const canvasRef = React.useRef<HTMLCanvasElement>(null)
  const ripplesRef = React.useRef<Ripple[]>([])
  const pointerRef = React.useRef<Pointer>({ x: 0, y: 0, active: false, strength: 0 })
  useOcean(canvasRef, ripplesRef, pointerRef, reduce)

  const onPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    pointerRef.current.x = event.clientX - box.left
    pointerRef.current.y = event.clientY - box.top
    pointerRef.current.active = true
  }
  const onPointerLeave = () => {
    pointerRef.current.active = false
  }
  // A click on the water sends a ripple out from that spot.
  const onPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    if (reduce || (event.target as HTMLElement).closest('a, button')) return
    const box = event.currentTarget.getBoundingClientRect()
    const horizon = box.height * 0.18
    const z = Math.min(1, Math.max(0, Math.pow(Math.max(0, event.clientY - box.top - horizon) / ((box.height - horizon) * 1.05), 1 / 1.6)))
    const u = (event.clientX - box.left - box.width / 2) / (box.width * (0.6 + z * 1.1))
    ripplesRef.current = [...ripplesRef.current.filter((ripple) => performance.now() - ripple.born < 3200), { x: u, z, born: performance.now(), color: TONE_RGB }]
  }

  // The demo's clock is frozen at "now"; the marker creeps on from there in real time.
  const [elapsed, setElapsed] = React.useState(0)
  React.useEffect(() => {
    const started = Date.now()
    const timer = setInterval(() => setElapsed(Date.now() - started), 30_000)
    return () => clearInterval(timer)
  }, [])
  const nowMs = new Date(nowIso).getTime() + elapsed
  const nowMinutes = minutesOf(nowIso) + Math.floor(elapsed / 60_000)

  // The latest bookings, newest first, one at a time.
  const [index, setIndex] = React.useState(0)
  React.useEffect(() => {
    if (reduce || bookings.length < 2) return
    const timer = setInterval(() => setIndex((value) => (value + 1) % bookings.length), TICK_MS)
    return () => clearInterval(timer)
  }, [reduce, bookings.length])
  const current = bookings[index]

  // Each booking that comes up sends a ripple across the water, from a spot of its own.
  React.useEffect(() => {
    if (reduce || !current) return
    let seed = 0
    for (let i = 0; i < current.id.length; i++) seed = (seed * 31 + current.id.charCodeAt(i)) % 997
    ripplesRef.current = [
      ...ripplesRef.current.filter((ripple) => performance.now() - ripple.born < 3200),
      { x: ((seed % 100) / 100 - 0.5) * 0.7, z: 0.45 + ((seed % 37) / 37) * 0.4, born: performance.now(), color: TONE_RGB },
    ]
  }, [current, reduce])

  const sorted = React.useMemo(() => [...slots].sort((a, b) => a.startsAt.localeCompare(b.startsAt)), [slots])
  const booked = sorted.reduce((sum, slot) => sum + slot.revenue, 0)
  const guests = sorted.reduce((sum, slot) => sum + slot.booked, 0)
  const spaces = sorted.reduce((sum, slot) => sum + slot.capacity, 0)
  const fill = spaces > 0 ? Math.round((guests / spaces) * 100) : 0
  const next = sorted.find((slot) => minutesOf(slot.startsAt) >= nowMinutes)

  // The track runs from the first slot to the last, at least 6am to 9pm.
  const first = Math.min(6 * 60, ...sorted.map((slot) => minutesOf(slot.startsAt)))
  const last = Math.max(21 * 60, ...sorted.map((slot) => minutesOf(slot.startsAt) + 30))
  const at = (minutes: number) => `${Math.min(100, Math.max(0, ((minutes - first) / (last - first)) * 100))}%`
  const hours = React.useMemo(() => {
    const out: number[] = []
    for (let h = Math.ceil(first / 60); h * 60 <= last; h += 3) out.push(h)
    return out
  }, [first, last])
  const [hovered, setHovered] = React.useState<string | null>(null)

  return (
    <section
      aria-label="Today, live"
      onPointerMove={reduce ? undefined : onPointerMove}
      onPointerLeave={onPointerLeave}
      onPointerDown={onPointerDown}
      className={cn(
        'relative isolate overflow-hidden rounded-2xl text-white shadow-[0_24px_48px_-24px_rgb(20_14_60/0.6)]',
        'bg-[radial-gradient(120%_90%_at_80%_-10%,oklch(0.42_0.17_285/0.85),transparent_60%),radial-gradient(90%_80%_at_0%_110%,oklch(0.45_0.14_220/0.6),transparent_60%),linear-gradient(160deg,oklch(0.17_0.06_280),oklch(0.13_0.04_265))]',
        className,
      )}
    >
      {/* Two soft glows drift behind the water. */}
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-[12%] -z-10 size-80 rounded-full bg-[radial-gradient(circle,rgb(56_189_248/0.35),transparent_65%)] blur-2xl"
        animate={reduce ? undefined : { x: [0, 60, -20, 0], y: [0, 30, 10, 0], scale: [1, 1.15, 0.95, 1] }}
        transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -bottom-28 -z-10 size-96 rounded-full bg-[radial-gradient(circle,rgb(217_70_239/0.3),transparent_65%)] blur-2xl"
        animate={reduce ? undefined : { x: [0, -50, 20, 0], y: [0, -30, 10, 0], scale: [1, 0.9, 1.1, 1] }}
        transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut', delay: 2 }}
      />
      <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 size-full opacity-90" />
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(180deg,transparent_55%,rgb(8_6_24/0.55))]" />

      <div className="grid gap-6 p-5 sm:p-6 content-lg:grid-cols-[minmax(0,1fr)_20rem] content-lg:gap-8">
        {/* ---------- today in numbers ---------- */}
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-white/70 uppercase">
            <span className="relative flex size-2">
              <span className="absolute inset-0 rounded-full bg-emerald-400 motion-safe:animate-ping" />
              <span className="relative size-2 rounded-full bg-emerald-400" />
            </span>
            Live · today
          </p>
          <p className="mt-3 text-sm text-white/70">Booked for today</p>
          <CountUp
            value={booked}
            format="currency"
            currency={currency}
            duration={1.6}
            className="block bg-[linear-gradient(90deg,#fff,oklch(0.86_0.09_230)_55%,oklch(0.82_0.12_300))] bg-clip-text font-display text-[clamp(2.25rem,6vw,3.5rem)] leading-none font-semibold tracking-[-0.04em] text-transparent tabular-nums"
          />
          <dl className="mt-5 grid max-w-xl grid-cols-3 gap-3">
            <div className="rounded-xl bg-white/[0.07] px-3 py-2.5 ring-1 ring-white/10 backdrop-blur-sm">
              <dt className="text-[0.6875rem] text-white/60">Guests</dt>
              <dd className="mt-0.5 font-display text-lg font-semibold tabular-nums">
                {guests}
                <span className="text-sm font-normal text-white/50"> / {spaces}</span>
              </dd>
            </div>
            <div className="rounded-xl bg-white/[0.07] px-3 py-2.5 ring-1 ring-white/10 backdrop-blur-sm">
              <dt className="text-[0.6875rem] text-white/60">Full</dt>
              <dd className="mt-0.5 font-display text-lg font-semibold tabular-nums">{fill}%</dd>
              <span aria-hidden="true" className="mt-1.5 block h-1 overflow-hidden rounded-full bg-white/10">
                <motion.span
                  className="block h-full rounded-full bg-[linear-gradient(90deg,#38bdf8,#a78bfa)]"
                  initial={{ width: 0 }}
                  animate={{ width: `${fill}%` }}
                  transition={{ duration: reduce ? 0 : 1.4, ease: [0.16, 1, 0.3, 1], delay: 0.3 }}
                />
              </span>
            </div>
            <div className="min-w-0 rounded-xl bg-white/[0.07] px-3 py-2.5 ring-1 ring-white/10 backdrop-blur-sm">
              <dt className="text-[0.6875rem] text-white/60">Next up</dt>
              {next ? (
                <dd className="mt-0.5 min-w-0">
                  <span className="block truncate text-sm font-semibold">{clock(next.startsAt)}</span>
                  <span className="block truncate text-[0.6875rem] text-white/60">{inFrom(minutesOf(next.startsAt) - nowMinutes)}</span>
                </dd>
              ) : (
                <dd className="mt-0.5 text-sm font-semibold text-white/80">{sorted.length === 0 ? 'Nothing today' : 'All done'}</dd>
              )}
            </div>
          </dl>
        </div>

        {/* ---------- the latest booking ---------- */}
        <div className="flex min-w-0 flex-col justify-end">
          <div className="mb-2 flex items-center justify-between text-[0.6875rem] font-semibold tracking-[0.14em] text-white/60 uppercase">
            <span>Latest bookings</span>
            {bookings.length > 1 ? (
              <span className="flex gap-1" aria-hidden="true">
                {bookings.map((booking, i) => (
                  <span key={booking.id} className={cn('h-1 rounded-full transition-all duration-500', i === index ? 'w-4 bg-white' : 'w-1 bg-white/30')} />
                ))}
              </span>
            ) : null}
          </div>
          <div className="relative h-[5.75rem]" aria-live="polite">
            <AnimatePresence mode="popLayout" initial={false}>
              {current ? (
                <motion.div
                  key={current.id}
                  initial={{ opacity: 0, y: 26, scale: 0.96, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -22, scale: 0.97, filter: 'blur(4px)' }}
                  transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute inset-0 flex items-center gap-3 rounded-2xl bg-white/[0.09] px-4 ring-1 ring-white/15 backdrop-blur-md"
                >
                  <span className="relative grid size-11 shrink-0 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15">
                    <Users className="size-5 text-white/90" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{current.guest}</span>
                    <span className="block truncate text-xs text-white/65">
                      {current.partySize} {current.partySize === 1 ? 'guest' : 'guests'} · {current.activity}
                    </span>
                    <span className="block text-[0.6875rem] text-white/45">{agoFrom(current.createdAt, nowMs)}</span>
                  </span>
                  <span className="shrink-0 font-display text-base font-semibold tabular-nums">{formatCurrency(current.total, currency, { compact: current.total >= 1_000_000 })}</span>
                </motion.div>
              ) : (
                <div className="absolute inset-0 grid place-items-center rounded-2xl bg-white/[0.06] text-sm text-white/60 ring-1 ring-white/10">No bookings yet</div>
              )}
            </AnimatePresence>
          </div>
          <Link href="/dashboard/bookings" className="mt-2 inline-flex items-center gap-1 self-end text-xs font-medium text-white/70 hover:text-white">
            All bookings
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* ---------- the last 30 days ---------- */}
      {kpis.length > 0 ? (
        <div className="px-5 pb-2 sm:px-6">
          <ul className="grid list-none grid-cols-2 gap-3 p-0 content-lg:grid-cols-4">
            {kpis.map((metric, i) => (
              <KpiTile key={metric.key} metric={metric} currency={currency} index={i} still={reduce} />
            ))}
          </ul>
        </div>
      ) : null}

      {/* ---------- the day, as a track ---------- */}
      <div className="px-5 pb-5 sm:px-6">
        <div className="relative h-14">
          <span aria-hidden="true" className="absolute inset-x-0 top-6 h-px bg-white/15" />
          <span aria-hidden="true" className="absolute top-6 left-0 h-px bg-[linear-gradient(90deg,transparent,#38bdf8,#a78bfa)]" style={{ width: at(nowMinutes) }} />
          {hours.map((hour) => (
            <span key={hour} aria-hidden="true" className="absolute top-10 -translate-x-1/2 text-[0.625rem] text-white/40 tabular-nums" style={{ left: at(hour * 60) }}>
              {hour === 12 ? '12pm' : hour > 12 ? `${hour - 12}pm` : `${hour}am`}
            </span>
          ))}
          <ol className="list-none p-0" aria-label="Today's time slots">
            {sorted.map((slot) => {
              const past = minutesOf(slot.startsAt) < nowMinutes
              const ratio = slot.capacity > 0 ? slot.booked / slot.capacity : 0
              const size = 8 + Math.round(ratio * 8)
              const open = hovered === slot.id
              const tone = TONE
              return (
                <li key={slot.id} className="absolute top-6 -translate-x-1/2 -translate-y-1/2" style={{ left: at(minutesOf(slot.startsAt)) }}>
                  <button
                    type="button"
                    onPointerEnter={() => setHovered(slot.id)}
                    onPointerLeave={() => setHovered(null)}
                    onFocus={() => setHovered(slot.id)}
                    onBlur={() => setHovered(null)}
                    aria-label={`${clock(slot.startsAt)} ${slot.name}, ${slot.booked} of ${slot.capacity} booked`}
                    className="relative grid place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    style={{ width: size + 8, height: size + 8 }}
                  >
                    {!past && !reduce ? <span className="absolute inset-0 rounded-full opacity-60 motion-safe:animate-ping" style={{ background: tone, animationDuration: '2.4s' }} /> : null}
                    <span className="relative rounded-full ring-2 ring-[oklch(0.15_0.05_270)]" style={{ width: size, height: size, background: past ? `${tone}88` : tone, boxShadow: past ? 'none' : `0 0 14px ${tone}` }} />
                  </button>
                  <AnimatePresence>
                    {open ? (
                      <motion.span
                        initial={{ opacity: 0, y: 6, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.98 }}
                        transition={{ duration: 0.18 }}
                        className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 w-max max-w-[14rem] -translate-x-1/2 rounded-lg bg-[oklch(0.22_0.05_275)] px-2.5 py-1.5 text-left text-xs shadow-lg ring-1 ring-white/15"
                      >
                        <span className="block font-semibold">
                          {clock(slot.startsAt)} · {slot.name}
                        </span>
                        <span className="block text-white/65">
                          {slot.booked} of {slot.capacity} booked · {formatCurrency(slot.revenue, currency)}
                        </span>
                      </motion.span>
                    ) : null}
                  </AnimatePresence>
                </li>
              )
            })}
          </ol>
          {/* Now */}
          <span aria-hidden="true" className="absolute top-1 bottom-4 w-px -translate-x-1/2 bg-white/80" style={{ left: at(nowMinutes) }}>
            <span className="absolute -top-1 left-1/2 -translate-x-1/2 rounded-full bg-white px-1.5 py-px text-[0.5625rem] font-bold tracking-wider text-[oklch(0.2_0.06_280)] uppercase">Now</span>
          </span>
        </div>
      </div>
    </section>
  )
}

/* --------------------------------------------------------------------------
   A headline figure as a glass tile
   -------------------------------------------------------------------------- */

const KPI_ICON: Record<string, LucideIcon> = { net_revenue: Wallet, bookings: CalendarCheck2, guests: Users, occupancy: Gauge }

function KpiTile({ metric, currency, index, still }: { metric: KpiMetric; currency: CurrencyCode; index: number; still: boolean }) {
  const Icon = KPI_ICON[metric.key] ?? Gauge
  const good = metric.direction === 'flat' ? null : (metric.direction === 'up') === metric.higherIsBetter
  const Delta = metric.deltaPercent >= 0 ? TrendingUp : TrendingDown
  const format = metric.format === 'currency' ? 'currency' : metric.format === 'percent' ? 'percent' : 'number'
  const values = metric.sparkline.slice(-14)
  const W = 96
  const H = 30
  const line = sparklinePath(values, W, H, 2)
  const area = line ? `${line} L${W - 2},${H} L2,${H} Z` : ''
  const gradient = `spark-${metric.key}`
  return (
    <motion.li
      initial={still ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay: 0.2 + index * 0.08, ease: [0.16, 1, 0.3, 1] }}
      className="group/tile relative min-w-0 overflow-hidden rounded-2xl bg-white/[0.06] p-3.5 ring-1 ring-white/10 backdrop-blur-md transition-colors duration-300 hover:bg-white/[0.1] hover:ring-white/20"
    >
      <div className="flex items-center gap-2 text-xs text-white/65">
        <Icon aria-hidden="true" className="size-3.5 text-white/70" strokeWidth={2} />
        <span className="truncate">{metric.label}</span>
      </div>
      <div className="mt-2 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <CountUp
            value={metric.value}
            format={format}
            currency={metric.currency ?? currency}
            decimals={metric.format === 'percent' ? 1 : 0}
            duration={1.2}
            className="block truncate font-display text-[1.375rem] leading-none font-semibold tracking-[-0.03em] text-white tabular-nums"
          />
          <span className={cn('mt-1.5 inline-flex items-center gap-0.5 text-[0.6875rem] font-semibold tabular-nums', good === null ? 'text-white/60' : good ? 'text-emerald-300' : 'text-rose-300')}>
            <Delta aria-hidden="true" className="size-3" strokeWidth={2.5} />
            {formatDelta(metric.deltaPercent)}
            <span className="ml-1 font-normal text-white/45">vs prev.</span>
          </span>
        </div>
        {line ? (
          <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true" className="hidden shrink-0 overflow-visible sm:block">
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={TONE} stopOpacity="0.35" />
                <stop offset="1" stopColor={TONE} stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={area} fill={`url(#${gradient})`} />
            <motion.path
              d={line}
              fill="none"
              stroke={TONE}
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={still ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.2, delay: 0.4 + index * 0.08, ease: [0.16, 1, 0.3, 1] }}
              style={{ filter: `drop-shadow(0 0 4px ${TONE})` }}
            />
          </svg>
        ) : null}
      </div>
    </motion.li>
  )
}
