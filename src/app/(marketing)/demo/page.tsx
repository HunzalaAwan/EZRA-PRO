import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRightLeft, Banknote, Layers, Percent, WifiOff } from 'lucide-react'

import { Reveal } from '@/components/motion/reveal'
import { StaggerGroup, StaggerItem } from '@/components/motion/stagger'
import { cn } from '@/lib/utils'
import { DemoForm } from './demo-form'

export const metadata: Metadata = {
  title: 'Get a demo',
  description:
    'See EZRA Pro set up for a business like yours in a 20-minute demo: availability, checkout, rosters and next-day payouts, with free migration from your current booking system.',
  alternates: { canonical: '/demo' },
  openGraph: {
    url: '/demo',
    title: 'Get a demo of EZRA Pro',
    description: 'Twenty minutes, set up for a business like yours.',
  },
}

/* ==========================================================================
   /demo — the site's one ask.
   The form on one side, the reasons to choose EZRA Pro on the other. On a
   phone the form comes straight after the headline, the reasons after it.
   ========================================================================== */

const REASONS = [
  {
    icon: Percent,
    title: 'One price: 4% of each booking',
    body: '$0 a month, no setup fee and no contract. Every feature is included, and a quiet month costs nothing.',
  },
  {
    icon: ArrowRightLeft,
    title: 'Free migration, live in a weekend',
    body: 'We rebuild your activities, pricing, guest records and future bookings for you, then you switch over without pausing sales.',
  },
  {
    icon: Layers,
    title: 'One inventory everywhere you sell',
    body: 'Your website, the marketplaces and the phone all book from the same availability, so nothing is double-booked.',
  },
  {
    icon: Banknote,
    title: 'Paid the next business day',
    body: 'Take deposits at booking and the balance on the day. Your money lands the next business day, not weekly.',
  },
  {
    icon: WifiOff,
    title: 'A host app that works without signal',
    body: 'Check guests in on the dock, the trailhead or the boat, and it syncs when you are back in range.',
  },
]

export default function DemoPage() {
  return (
    <section aria-labelledby="demo-title" className="bg-cal-rain pt-8 pb-16 sm:pt-10 sm:pb-24">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-2 text-[0.9375rem] text-muted sm:text-base">
            <li>
              <Link href="/" className="rounded transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                Home
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="font-semibold text-foreground">
              Get a demo
            </li>
          </ol>
        </nav>

        <div className="mt-10 grid items-start gap-10 sm:mt-12 lg:grid-cols-12 lg:gap-14">
          {/* ---------- the pitch ---------- */}
          <div className="min-w-0 lg:col-span-5 lg:pt-4">
            <Reveal as="p" distance={10} className="text-[0.8125rem] font-semibold tracking-[0.14em] text-primary uppercase">
              20-minute demo
            </Reveal>
            <Reveal as="h1" id="demo-title" blur distance={16} className="mt-4 font-display text-[2.5rem] leading-[1.05] font-medium tracking-[-0.035em] text-balance text-foreground sm:text-[3.25rem]">
              See EZRA Pro running a business like yours.
            </Reveal>
            <Reveal as="p" delay={0.08} distance={12} className="mt-5 max-w-xl text-[1.0625rem] leading-[1.5] text-pretty text-muted sm:text-[1.125rem]">
              Tell us what you run and we will show you availability, checkout, rosters and payouts set up the way your
              business works, and what moving over from your current system would involve.
            </Reveal>

            {/* On large screens the reasons sit here; on smaller ones they follow the form. */}
            <Reasons className="mt-10 hidden lg:flex" />
          </div>

          {/* ---------- the form ---------- */}
          <Reveal delay={0.12} distance={24} blur={false} className="min-w-0 lg:col-span-7">
            <DemoForm />
            <p className="mt-4 text-center text-sm text-muted">
              Just have a question?{' '}
              <Link href="/contact" className="font-medium text-foreground underline-offset-4 hover:underline">
                Contact us
              </Link>
            </p>
          </Reveal>

          <Reasons className="lg:hidden" />
        </div>
      </div>
    </section>
  )
}

function Reasons({ className }: { className?: string }) {
  return (
    <div className={cn('flex flex-col', className)}>
      <h2 className="font-display text-[1.25rem] font-medium tracking-[-0.02em] text-foreground">Why operators choose EZRA Pro</h2>
      <StaggerGroup as="ul" stagger={0.07} startDelay={0.16} className="mt-5 flex flex-col gap-3">
        {REASONS.map((reason) => {
          const Icon = reason.icon
          return (
            <StaggerItem as="li" key={reason.title} distance={12} className="flex items-start gap-4 rounded-2xl bg-surface/80 p-4 ring-1 ring-black/[0.04]">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
                <Icon className="size-[1.125rem]" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-[1rem] font-medium text-foreground">{reason.title}</span>
                <span className="mt-1 block text-[0.9375rem] leading-[1.5] text-muted">{reason.body}</span>
              </span>
            </StaggerItem>
          )
        })}
      </StaggerGroup>
    </div>
  )
}
