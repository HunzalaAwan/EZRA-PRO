'use client'

import * as React from 'react'
import Link from 'next/link'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useFlows } from '@/hooks/use-flows'
import { ABANDONED_CHECKOUT_FLOW_ID } from '@/lib/flows/defaults'
import { CHECKOUT_STAGE_PHRASE, joinWords } from '@/lib/flows/describe'
import type { Duration, Flow, FlowStep } from '@/lib/flows/types'

/* ==========================================================================
   <RecoveryAutomationCard> — what the "Abandoned checkout" automation does,
   read from the automation itself, so editing it there changes this card.
   ========================================================================== */

const MINUTES: Record<Duration['unit'], number> = { minutes: 1, hours: 60, days: 1440 }

function minutesOf(d: Duration | undefined): number {
  return d && Number.isFinite(d.amount) ? d.amount * (MINUTES[d.unit] ?? 1440) : 0
}

function spanText(minutes: number): string {
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`
  if (minutes < 1440) {
    const hours = Math.round(minutes / 60)
    return `${hours} ${hours === 1 ? 'hour' : 'hours'}`
  }
  const days = Math.round(minutes / 1440)
  return `${days} ${days === 1 ? 'day' : 'days'}`
}

interface Planned {
  id: string
  when: string
  subject: string
  channel: 'email' | 'sms'
  onlyIfNotBooked: boolean
  code: number | null
}

/** Every message in order, with the time since the one before and whether it waits on "still not booked". */
function plan(flow: Flow): Planned[] {
  const out: Planned[] = []
  let since = minutesOf(flow.trigger.offset)
  let code: number | null = null
  const walk = (steps: FlowStep[], guarded: boolean) => {
    for (const step of steps) {
      if (step.type === 'wait' && step.mode === 'for') since += minutesOf(step.duration)
      else if (step.type === 'action' && step.action === 'give_code' && step.code) code = step.code.percent
      else if (step.type === 'branch') {
        const asksBooked = step.when.conditions.some((condition) => condition.field === 'flow.booked' && condition.op === 'no')
        walk(step.yes, guarded || asksBooked)
      } else if (step.type === 'email' || step.type === 'sms') {
        const first = out.length === 0
        out.push({
          id: step.id,
          when: first ? `${spanText(since)} after they leave` : since > 0 ? `${spanText(since)} later` : 'Straight after',
          subject: step.type === 'email' ? step.subject : step.body,
          channel: step.type,
          onlyIfNotBooked: guarded,
          code,
        })
        since = 0
        code = null
      }
    }
  }
  walk(flow.steps, false)
  return out
}

export function RecoveryAutomationCard({ tenant, nowIso, activities }: { tenant: { id: string; slug: string }; nowIso: string; activities: { slug: string; name: string }[] }) {
  const { flows } = useFlows(tenant, nowIso, activities)
  const recovery = React.useMemo(() => {
    const all = flows.filter((flow) => flow.trigger.type === 'checkout_abandoned')
    return all.find((flow) => flow.status === 'live') ?? all.find((flow) => flow.id === ABANDONED_CHECKOUT_FLOW_ID) ?? all[0] ?? null
  }, [flows])
  const others = flows.filter((flow) => flow.trigger.type === 'checkout_abandoned' && flow.status === 'live' && flow.id !== recovery?.id).length
  const steps = React.useMemo(() => (recovery ? plan(recovery) : []), [recovery])

  if (!recovery) {
    return (
      <Card className="h-fit">
        <CardHeader>
          <CardTitle className="text-sm">Automatic recovery</CardTitle>
          <CardDescription>No automation follows up on unfinished bookings yet.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard/marketing/automations">Set one up</Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  const live = recovery.status === 'live'
  const stages = recovery.trigger.stages ?? []
  const where = stages.length > 0 ? `People who left ${joinWords(stages.map((stage) => CHECKOUT_STAGE_PHRASE[stage]))}` : 'Everyone who typed an email at checkout and left'

  return (
    <Card className="h-fit">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm">Automatic recovery</CardTitle>
          <Badge variant={live ? 'success' : 'neutral'} dot>
            {live ? 'On' : 'Off'}
          </Badge>
        </div>
        <CardDescription>
          {recovery.name}: {where.charAt(0).toLowerCase() + where.slice(1)}.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-[0.8125rem] text-muted">
        {steps.length > 0 ? (
          <ol className="flex flex-col gap-3">
            {steps.map((step, index) => (
              <li key={step.id} className="flex gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-sunken text-xs text-foreground tabular-nums">{index + 1}</span>
                <span className="min-w-0">
                  <span className="text-foreground">{step.when}</span>
                  {step.onlyIfNotBooked ? ', if they still haven’t booked' : ''}: {step.channel === 'email' ? 'an email' : 'a text'}
                  {step.code ? <> with <span className="text-foreground">{step.code}% off</span></> : null}.
                  <span className="mt-0.5 block truncate text-xs text-subtle">{step.subject}</span>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p>It has no messages yet.</p>
        )}
        <p className="text-xs text-subtle">
          {recovery.exit.onBooked ? 'Booking stops it straight away, so nobody who has paid gets the next one. ' : 'It keeps going after they book: turn on “Stop when they book” in its settings. '}
          It also stops when the time they picked starts.
          {others > 0 ? ` ${others} more ${others === 1 ? 'automation also follows' : 'automations also follow'} up on left checkouts.` : ''}
        </p>
        <Button asChild variant="outline" size="sm" className="self-start">
          <Link href={`/dashboard/marketing/automations?flow=${encodeURIComponent(recovery.id)}`}>{live ? 'Edit the emails and timing' : 'Turn it on'}</Link>
        </Button>
      </CardContent>
    </Card>
  )
}
