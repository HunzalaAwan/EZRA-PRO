import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, ArrowRightLeft, Banknote, Check, ClipboardList, Layers, MailCheck, MonitorPlay, Percent, WifiOff } from 'lucide-react'

import { LogoCloud } from '@/components/marketing/logo-cloud'
import { Reveal } from '@/components/motion/reveal'
import { StaggerGroup, StaggerItem } from '@/components/motion/stagger'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { STATS } from '@/content/marketing'
import { cn } from '@/lib/utils'
import { DemoForm } from './demo-form'

export const metadata: Metadata = {
  title: 'Get a demo',
  description:
    'See EZRA Pro set up for a business like yours in a free 20-minute demo: availability, checkout, rosters and next-day payouts, with free migration from your current booking system.',
  alternates: { canonical: '/demo' },
  openGraph: {
    url: '/demo',
    title: 'Get a demo of EZRA Pro',
    description: 'A free 20-minute demo, set up for a business like yours.',
  },
}

/* ==========================================================================
   /demo — the site's one ask.

   1. The pitch and the form, side by side (the form follows the pitch on a phone).
   2. Who already runs on EZRA Pro.
   3. Why operators choose it.
   4. How the demo works, in three steps.
   5. The questions people ask before booking one.
   ========================================================================== */

const AGENDA = [
  'Your activities, prices and time slots, set up the way you sell them',
  'The checkout your guests see, on a phone',
  'Rosters, guest lists and check-in on the day',
  'Payouts, and what moving from your current system involves',
]

const PROOF_LABELS = ['Experiences live', 'Average lift in direct bookings', 'Checkout uptime']

const REASONS = [
  {
    icon: Percent,
    tint: 'bg-cal-sky',
    title: 'One price: 4% of each booking',
    body: '$0 a month, no setup fee and no contract. Every feature is included, and a quiet month costs nothing.',
    wide: true,
  },
  {
    icon: ArrowRightLeft,
    tint: 'bg-cal-honeydew',
    title: 'Free migration, live in a weekend',
    body: 'We rebuild your activities, pricing, guest records and future bookings, then you switch over without pausing sales.',
    wide: true,
  },
  {
    icon: Layers,
    tint: 'bg-cal-lavender',
    title: 'One inventory everywhere you sell',
    body: 'Your website, the marketplaces and the phone all book from the same availability.',
  },
  {
    icon: Banknote,
    tint: 'bg-cal-peach',
    title: 'Paid the next business day',
    body: 'Deposits at booking, the balance on the day, and the money in your account the next business day.',
  },
  {
    icon: WifiOff,
    tint: 'bg-cal-sunbeam',
    title: 'Works without signal',
    body: 'Check guests in on the dock, the trailhead or the boat. It syncs when you are back in range.',
  },
]

const STEPS = [
  { icon: ClipboardList, title: 'Tell us about your business', body: 'The form takes about a minute.' },
  { icon: MailCheck, title: 'Pick a time', body: 'We email you times within one business day.' },
  { icon: MonitorPlay, title: 'See it set up for you', body: 'Twenty minutes on a screen share, with your questions answered.' },
]

const QUESTIONS = [
  {
    id: 'free',
    question: 'Is the demo free?',
    answer: 'Yes. There is nothing to pay and nothing to sign. If EZRA Pro is not the right fit, we will tell you.',
  },
  {
    id: 'prepare',
    question: 'Do I need to prepare anything?',
    answer: 'No. If you are on another booking system, it helps to know roughly how many activities and bookings you have, but we can work that out together.',
  },
  {
    id: 'team',
    question: 'Can my team join?',
    answer: 'Of course. Forward the invite to anyone who should be there: a manager, whoever runs the front desk, or whoever looks after the money.',
  },
  {
    id: 'try',
    question: 'Can I just try it myself?',
    answer: 'Yes. You can start free with no card, and book a demo later if you want a hand setting up.',
  },
]

export default function DemoPage() {
  const proof = PROOF_LABELS.map((label) => STATS.find((stat) => stat.label === label)).filter((stat): stat is (typeof STATS)[number] => Boolean(stat))

  return (
    <>
      {/* ================= the pitch and the form ================= */}
      <section aria-labelledby="demo-title" className="relative isolate overflow-hidden bg-cal-rain pt-8 pb-16 sm:pt-10 sm:pb-24">
        {/* soft colour behind the page */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute -top-40 -left-32 size-[36rem] rounded-full bg-cal-sky opacity-70 blur-3xl" />
          <div className="absolute top-1/3 -right-40 size-[32rem] rounded-full bg-cal-lavender opacity-60 blur-3xl" />
          <div className="absolute -bottom-48 left-1/3 size-[28rem] rounded-full bg-cal-honeydew opacity-60 blur-3xl" />
        </div>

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

          <div className="mt-10 grid items-start gap-10 sm:mt-12 lg:grid-cols-12 lg:gap-12 xl:gap-16">
            {/* ---------- the pitch ---------- */}
            <div className="min-w-0 lg:col-span-5 lg:pt-6">
              <Reveal distance={10}>
                <span className="inline-flex items-center gap-2 rounded-full bg-surface/80 px-3 py-1.5 text-[0.8125rem] font-semibold text-foreground shadow-[var(--shadow-sm)] ring-1 ring-black/[0.05] backdrop-blur">
                  <span className="relative flex size-2">
                    <span aria-hidden="true" className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60 motion-reduce:animate-none" />
                    <span className="relative inline-flex size-2 rounded-full bg-success" />
                  </span>
                  Free 20-minute demo
                </span>
              </Reveal>
              <Reveal as="h1" id="demo-title" blur distance={16} className="mt-6 font-display text-[2.625rem] leading-[1.04] font-medium tracking-[-0.035em] text-balance text-foreground sm:text-[3.5rem]">
                See EZRA Pro running <span className="text-primary">a business like yours.</span>
              </Reveal>
              <Reveal as="p" delay={0.08} distance={12} className="mt-6 max-w-xl text-[1.0625rem] leading-[1.55] text-pretty text-muted sm:text-[1.1875rem]">
                Tell us what you run. We will set EZRA Pro up the way your business works and walk you through it, live.
              </Reveal>

              <Reveal delay={0.14} distance={12}>
                <div className="mt-9">
                  <h2 className="text-[0.8125rem] font-semibold tracking-[0.14em] text-subtle uppercase">In 20 minutes you will see</h2>
                  <ul className="mt-4 flex flex-col gap-3">
                    {AGENDA.map((line) => (
                      <li key={line} className="flex items-start gap-3 text-[1rem] leading-snug text-foreground">
                        <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-primary text-on-primary">
                          <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                        </span>
                        {line}
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>

              {proof.length > 0 ? (
                <Reveal delay={0.2} distance={12}>
                  <dl className="mt-10 grid grid-cols-3 divide-x divide-black/[0.06] rounded-2xl bg-surface/75 py-4 shadow-[var(--shadow-sm)] ring-1 ring-black/[0.04] backdrop-blur">
                    {proof.map((stat) => (
                      <div key={stat.label} className="min-w-0 px-3 text-center sm:px-4">
                        <dt className="sr-only">{stat.label}</dt>
                        <dd className="font-display text-[1.375rem] leading-none font-medium tracking-[-0.02em] text-foreground tabular-nums sm:text-[1.625rem]">{stat.value}</dd>
                        <dd className="mt-1.5 text-[0.75rem] leading-snug text-muted">{stat.label}</dd>
                      </div>
                    ))}
                  </dl>
                </Reveal>
              ) : null}
            </div>

            {/* ---------- the form ---------- */}
            <Reveal delay={0.12} distance={24} blur={false} className="min-w-0 scroll-mt-24 lg:sticky lg:top-24 lg:col-span-7" id="request">
              <DemoForm />
              <p className="mt-4 text-center text-sm text-muted">
                Just have a question?{' '}
                <Link href="/contact" className="font-medium text-foreground underline decoration-line-strong underline-offset-4 hover:decoration-current">
                  Contact us
                </Link>
              </p>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ================= who runs on it ================= */}
      <LogoCloud className="border-y border-line bg-background" />

      {/* ================= why ================= */}
      <section aria-labelledby="why-title" className="bg-background py-20 sm:py-24">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <Reveal as="h2" id="why-title" distance={14} className="font-display text-[2.25rem] leading-[1.08] font-medium tracking-[-0.03em] text-balance text-foreground sm:text-[2.75rem]">
              Why operators choose EZRA Pro
            </Reveal>
            <Reveal as="p" delay={0.06} distance={10} className="mt-4 text-[1.0625rem] leading-[1.5] text-muted">
              Everything you need to sell, run and get paid for your experiences, at one simple price.
            </Reveal>
          </div>

          <StaggerGroup as="ul" stagger={0.07} className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            {REASONS.map((reason) => {
              const Icon = reason.icon
              return (
                <StaggerItem
                  as="li"
                  key={reason.title}
                  distance={16}
                  className={cn(
                    'group flex flex-col rounded-[1.5rem] bg-surface p-6 shadow-[var(--shadow-sm)] ring-1 ring-black/[0.05] sm:p-7',
                    'transition-[transform,box-shadow] duration-300 ease-[var(--ease-out-expo)] hover:-translate-y-1 hover:shadow-[var(--shadow-md)] motion-reduce:transition-none motion-reduce:hover:translate-y-0',
                    reason.wide ? 'lg:col-span-3' : 'lg:col-span-2',
                  )}
                >
                  <span className={cn('grid size-12 place-items-center rounded-2xl text-foreground', reason.tint)}>
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-6 font-display text-[1.25rem] leading-tight font-medium tracking-[-0.015em] text-foreground">{reason.title}</h3>
                  <p className="mt-2 text-[0.9375rem] leading-[1.55] text-muted">{reason.body}</p>
                </StaggerItem>
              )
            })}
          </StaggerGroup>
        </div>
      </section>

      {/* ================= how it works ================= */}
      <section aria-labelledby="steps-title" className="bg-background-subtle py-20 sm:py-24">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal as="h2" id="steps-title" distance={14} className="text-center font-display text-[2.25rem] leading-[1.08] font-medium tracking-[-0.03em] text-foreground sm:text-[2.75rem]">
            How the demo works
          </Reveal>
          <StaggerGroup as="ol" stagger={0.08} className="relative mx-auto mt-14 grid max-w-5xl gap-10 md:grid-cols-3 md:gap-8">
            {/* the line that joins the steps */}
            <span aria-hidden="true" className="absolute top-7 right-[16.66%] left-[16.66%] hidden h-px bg-[linear-gradient(90deg,transparent,var(--border-strong)_15%,var(--border-strong)_85%,transparent)] md:block" />
            {STEPS.map((step, index) => {
              const Icon = step.icon
              return (
                <StaggerItem as="li" key={step.title} distance={14} className="relative flex flex-col items-center text-center">
                  <span className="relative grid size-14 place-items-center rounded-2xl bg-surface text-primary shadow-[var(--shadow-md)] ring-1 ring-black/[0.05]">
                    <Icon className="size-6" aria-hidden="true" />
                    <span className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full bg-primary text-[0.75rem] font-semibold text-on-primary tabular-nums">{index + 1}</span>
                  </span>
                  <h3 className="mt-5 font-display text-[1.1875rem] font-medium text-foreground">{step.title}</h3>
                  <p className="mt-1.5 max-w-[16rem] text-[0.9375rem] leading-[1.5] text-muted">{step.body}</p>
                </StaggerItem>
              )
            })}
          </StaggerGroup>
        </div>
      </section>

      {/* ================= questions, and the ask again ================= */}
      <section aria-labelledby="questions-title" className="bg-background py-20 sm:py-24">
        <div className="mx-auto grid w-full max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-4">
            <Reveal as="h2" id="questions-title" distance={14} className="font-display text-[2.25rem] leading-[1.08] font-medium tracking-[-0.03em] text-foreground">
              Before you book
            </Reveal>
            <Reveal as="p" delay={0.06} distance={10} className="mt-4 text-[1.0625rem] leading-[1.5] text-muted">
              Anything else on your mind? Put it in the form and we will cover it on the call.
            </Reveal>
          </div>
          <Reveal delay={0.08} distance={14} className="lg:col-span-8">
            <Accordion type="single" collapsible variant="card" className="space-y-3">
              {QUESTIONS.map((item) => (
                <AccordionItem key={item.id} value={item.id} className="rounded-2xl border border-line/80 bg-surface px-5 shadow-xs transition-colors hover:border-line-strong">
                  <AccordionTrigger className="py-4 text-left hover:no-underline">
                    <span className="pr-4 text-[1rem] font-semibold text-foreground">{item.question}</span>
                  </AccordionTrigger>
                  <AccordionContent className="pt-1 pr-6 pb-4 text-[0.9375rem] leading-relaxed text-muted">{item.answer}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </Reveal>
        </div>

        <div className="mx-auto mt-20 w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal distance={16}>
            <div className="relative isolate overflow-hidden rounded-[2rem] bg-foreground px-6 py-12 text-center sm:px-12 sm:py-16">
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
                <div className="absolute -top-24 left-1/4 size-80 rounded-full bg-primary opacity-40 blur-3xl" />
                <div className="absolute -right-16 -bottom-24 size-72 rounded-full bg-cal-lavender opacity-25 blur-3xl" />
              </div>
              <h2 className="mx-auto max-w-2xl font-display text-[2rem] leading-[1.1] font-medium tracking-[-0.03em] text-balance text-background sm:text-[2.5rem]">
                Twenty minutes could change how your season runs.
              </h2>
              <div className="mt-8 flex flex-col items-center gap-3">
                <Button asChild size="xl" variant="primary" className="rounded-[10px] px-8" rightIcon={<ArrowRight aria-hidden="true" />}>
                  <a href="#request">Get a demo</a>
                </Button>
                <Link href="/signup" className="rounded text-[0.9375rem] text-background/75 underline decoration-background/30 underline-offset-4 transition-colors hover:text-background hover:decoration-current">
                  or start free, no card needed
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  )
}
