'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CircleAlert,
  ClipboardList,
  Compass,
  FileText,
  ImagePlus,
  Images,
  Pencil,
  Plus,
  Rocket,
  RotateCcw,
  Save,
  ScrollText,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react'

import { StepProgress, type WizardStep } from '@/components/dashboard/wizard-steps'
import { KIND_ICON, MembershipPlanCard, PLAN_ACCENT } from '@/components/storefront/membership-plan-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/ui/toaster'
import { readMembershipsRaw, useMemberships } from '@/hooks/use-memberships'
import { useReducedMotionSafe } from '@/hooks/use-reduced-motion-safe'
import { isDataImage, shrinkImage } from '@/lib/image-file'
import {
  BLANK_PLAN,
  DAY_LONG,
  EVERY_LABEL,
  KIND_META,
  PLAN_TEMPLATES,
  WEEK_ORDER,
  ageLabel,
  fromPrice,
  hoursLines,
  membersOn,
  newId,
  newPlanId,
  normalizePlan,
  policyLines,
  savingOf,
  scheduleSummary,
  timetable,
  type BillingEvery,
  type MembershipPlan,
  type PlanColor,
  type PlanKind,
  type ScheduleMode,
  type ScheduleSlot,
} from '@/lib/memberships'
import { cn, formatCurrency } from '@/lib/utils'
import type { CurrencyCode } from '@/types'

import { PlanQuestionsEditor, questionProblem } from './plan-questions-editor'
import { LinesEditor, SwitchRow, int, plural, toMajor, toMinor } from './shared'

/* ==========================================================================
   <PlanWizard> — a membership plan set up step by step, the same way as an
   activity: basics, details, photo, pricing, schedule, members (who can
   join and the questions the join form asks), policies and notes, then a
   review to publish. A live card shows what customers see, and the draft
   is kept in this tab if you step away.
   ========================================================================== */

const STEPS: readonly WizardStep[] = [
  { id: 'basics', label: 'Basics', hint: 'What you sell', icon: Compass },
  { id: 'details', label: 'Details', hint: 'What members read', icon: FileText },
  { id: 'photo', label: 'Photo', hint: 'What members see', icon: Images },
  { id: 'pricing', label: 'Pricing', hint: 'Prices and trial', icon: Tag },
  { id: 'schedule', label: 'Schedule', hint: 'When it runs', icon: CalendarClock },
  { id: 'members', label: 'Members', hint: 'Who joins, what you ask', icon: ClipboardList },
  { id: 'policies', label: 'Policies', hint: 'Cancelling and notes', icon: ScrollText },
  { id: 'review', label: 'Review', hint: 'Publish', icon: Rocket },
]

type StepId = 'basics' | 'details' | 'photo' | 'pricing' | 'schedule' | 'members' | 'policies' | 'review'
const STEP_INDEX = Object.fromEntries(STEPS.map((step, index) => [step.id, index])) as Record<StepId, number>

const STEP_COPY: Record<StepId, string> = {
  basics: 'The kind of plan, its name and how its card looks.',
  details: 'What members read before they join: what it is and what they get.',
  photo: 'The photo on the plan’s card and its page.',
  pricing: 'What it costs, how often it’s charged, and a free trial.',
  schedule: 'When members can come: any time, your opening hours, or a weekly timetable.',
  members: 'Who can join, what they need, the waiver, and the questions the join form asks.',
  policies: 'Cancelling, pausing and transfers, and notes for anything else members should know.',
  review: 'One last read-through, then publish.',
}

const COLORS: { value: PlanColor; label: string }[] = [
  { value: 'lagoon', label: 'Teal' },
  { value: 'reef', label: 'Violet' },
  { value: 'coral', label: 'Coral' },
  { value: 'sunset', label: 'Gold' },
  { value: 'ink', label: 'Charcoal' },
]

const EVERY_OPTIONS: BillingEvery[] = ['week', 'month', 'quarter', 'half', 'year', 'once']

/** Where a new plan starts: one of the templates, or a blank plan of a kind. */
export function startingPlan(start: string | undefined, todayKey: string): MembershipPlan {
  const template = PLAN_TEMPLATES.find((entry) => entry.id === start)
  if (template) return normalizePlan({ ...BLANK_PLAN, ...template.make(todayKey), id: '' })
  const kind: PlanKind = start === 'classes' || start === 'course' ? start : 'access'
  return normalizePlan({
    ...BLANK_PLAN,
    kind,
    prices: [{ id: newId('price'), label: kind === 'course' ? 'Pay for the course' : 'Monthly', amount: 0, every: kind === 'course' ? 'once' : 'month' }],
    schedule: { mode: kind === 'access' ? 'anytime' : 'timetable', slots: [], startsOn: '', endsOn: '', note: '' },
  })
}

/* --------------------------------------------------------------------------
   The page: waits for the saved plans, then opens the wizard
   -------------------------------------------------------------------------- */

export function PlanWizardPage({ tenantSlug, currency, todayKey, planId, start }: { tenantSlug: string; currency: CurrencyCode; todayKey: string; planId?: string; start?: string }) {
  const store = useMemberships(tenantSlug, todayKey)
  const [ready, setReady] = React.useState(false)
  React.useEffect(() => setReady(true), [])
  if (!ready) return <div className="h-96 animate-pulse rounded-2xl bg-surface-sunken" aria-hidden="true" />
  const existing = planId ? store.plans.find((plan) => plan.id === planId) : undefined
  if (planId && !existing) {
    return (
      <EmptyState
        title="That plan isn’t here"
        description="It may have been deleted, or it was made in another browser."
        action={
          <Button asChild>
            <Link href="/dashboard/memberships?tab=plans">Back to plans</Link>
          </Button>
        }
      />
    )
  }
  return (
    <PlanWizard
      key={planId ?? `new-${start ?? ''}`}
      tenantSlug={tenantSlug}
      currency={currency}
      todayKey={todayKey}
      initial={existing ?? startingPlan(start, todayKey)}
      memberCount={existing ? membersOn(existing, store.members, todayKey).length : 0}
      onSave={store.savePlan}
      onDelete={store.deletePlan}
    />
  )
}

/* --------------------------------------------------------------------------
   The wizard
   -------------------------------------------------------------------------- */

function PlanWizard({
  tenantSlug,
  currency,
  todayKey,
  initial,
  memberCount,
  onSave,
  onDelete,
}: {
  tenantSlug: string
  currency: CurrencyCode
  todayKey: string
  initial: MembershipPlan
  memberCount: number
  onSave: (plan: MembershipPlan) => void
  onDelete: (id: string) => void
}) {
  const router = useRouter()
  const reduceMotion = useReducedMotionSafe()
  const editing = Boolean(initial.id)
  const storageKey = `ezra:plan-wizard:${tenantSlug}:${initial.id || 'new'}`

  const [draft, setDraft] = React.useState<MembershipPlan>(initial)
  const [step, setStep] = React.useState(0)
  const [furthest, setFurthest] = React.useState(editing ? STEPS.length - 1 : 0)
  const [direction, setDirection] = React.useState(1)
  const [showErrors, setShowErrors] = React.useState(false)
  const [restored, setRestored] = React.useState(false)
  const [saving, setSaving] = React.useState<'live' | 'draft' | null>(null)

  // A draft left in this tab comes back where it was.
  React.useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(storageKey)
      if (!saved) return
      const parsed = JSON.parse(saved) as { draft?: Record<string, unknown>; step?: number; furthest?: number }
      if (!parsed.draft) return
      setDraft(normalizePlan(parsed.draft))
      setStep(Math.min(STEPS.length - 1, Math.max(0, parsed.step ?? 0)))
      setFurthest(Math.min(STEPS.length - 1, Math.max(0, parsed.furthest ?? 0)))
      setRestored(true)
    } catch {
      /* nothing to restore */
    }
  }, [storageKey])

  React.useEffect(() => {
    try {
      window.sessionStorage.setItem(storageKey, JSON.stringify({ draft, step, furthest }))
    } catch {
      /* storage full or blocked */
    }
  }, [storageKey, draft, step, furthest])

  const set = (patch: Partial<MembershipPlan>) => setDraft((current) => ({ ...current, ...patch }))
  const setSchedule = (patch: Partial<MembershipPlan['schedule']>) => setDraft((current) => ({ ...current, schedule: { ...current.schedule, ...patch } }))
  const setRequirements = (patch: Partial<MembershipPlan['requirements']>) => setDraft((current) => ({ ...current, requirements: { ...current.requirements, ...patch } }))
  const setPolicy = (patch: Partial<MembershipPlan['policy']>) => setDraft((current) => ({ ...current, policy: { ...current.policy, ...patch } }))

  const course = draft.kind === 'course'
  const recurring = draft.prices.some((price) => price.every !== 'once')
  const current = STEPS[step]
  const id = current.id as StepId

  /* ---------- checks, step by step ---------- */

  const problemsOf = (stepId: StepId): Record<string, string> => {
    const out: Record<string, string> = {}
    if (stepId === 'basics' && draft.name.trim().length < 2) out.name = 'Give the plan a name'
    if (stepId === 'pricing' && draft.prices.some((price) => price.amount <= 0)) out.prices = 'Every price needs an amount'
    if (stepId === 'schedule') {
      if (course && (!draft.schedule.startsOn || !draft.schedule.endsOn)) out.dates = 'A course needs its start and end dates'
      else if (draft.schedule.startsOn && draft.schedule.endsOn && draft.schedule.endsOn <= draft.schedule.startsOn) out.dates = 'The end comes after the start'
      if (draft.schedule.mode === 'timetable' && draft.schedule.slots.length === 0) out.timetable = 'Add at least one session, or choose another schedule'
    }
    if (stepId === 'members') {
      if (draft.requirements.maxAge > 0 && draft.requirements.minAge > draft.requirements.maxAge) out.ages = 'The youngest age is above the oldest'
      const bad = draft.questions.map(questionProblem).find(Boolean)
      if (bad) out.questions = bad
    }
    return out
  }
  const problems = problemsOf(id)
  const shown = showErrors ? problems : {}

  const goTo = (next: number, dir: number) => {
    setDirection(dir)
    setShowErrors(false)
    setStep(next)
    setFurthest((far) => Math.max(far, next))
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' })
  }

  const advance = () => {
    if (Object.keys(problems).length > 0) {
      setShowErrors(true)
      toast.error(`${current.label} needs attention`, { description: Object.values(problems)[0] })
      return
    }
    goTo(step + 1, 1)
  }

  const back = () => {
    if (step === 0) router.push('/dashboard/memberships?tab=plans')
    else goTo(step - 1, -1)
  }

  const forget = () => {
    try {
      window.sessionStorage.removeItem(storageKey)
    } catch {
      /* already gone */
    }
  }

  const startOver = () => {
    forget()
    setDraft(initial)
    setStep(0)
    setFurthest(editing ? STEPS.length - 1 : 0)
    setRestored(false)
  }

  const submit = (mode: 'live' | 'draft') => {
    for (let index = 0; index < STEPS.length - 1; index++) {
      const found = problemsOf(STEPS[index].id as StepId)
      if (Object.keys(found).length > 0) {
        goTo(index, index < step ? -1 : 1)
        setShowErrors(true)
        toast.error(`Step ${index + 1} needs attention`, { description: Object.values(found)[0] })
        return
      }
    }
    setSaving(mode)
    const plan = normalizePlan({
      ...draft,
      id: draft.id || newPlanId(),
      name: draft.name.trim(),
      tagline: draft.tagline.trim(),
      description: draft.description.trim(),
      badge: draft.badge.trim(),
      notes: draft.notes.trim(),
      highlights: draft.highlights.map((line) => line.trim()).filter(Boolean),
      prices: draft.prices.map((price) => ({ ...price, label: price.label.trim() || EVERY_LABEL[price.every] })),
      requirements: { ...draft.requirements, items: draft.requirements.items.map((line) => line.trim()).filter(Boolean) },
      questions: draft.questions.map((question) => ({ ...question, label: question.label.trim() })),
      // Hours keep one opening per day; a timetable keeps its sessions; any time keeps none.
      schedule: { ...draft.schedule, slots: draft.schedule.mode === 'anytime' ? [] : draft.schedule.slots },
      active: mode === 'live' ? (editing ? draft.active : true) : false,
    })
    onSave(plan)
    forget()
    // An uploaded photo is large; say so if the browser had no room for it.
    if (isDataImage(plan.image) && !readMembershipsRaw(tenantSlug).includes(plan.image!.slice(-64))) {
      toast.error('Saved, but the photo didn’t fit', { description: 'This browser’s storage is full. Try a smaller photo or a photo link.' })
    } else if (mode === 'draft') toast.success(`${plan.name} saved as a draft`, { description: 'It’s off sale until you publish it.' })
    else toast.success(editing ? `${plan.name} saved` : `${plan.name} is live`, { description: editing ? undefined : 'People can join from your storefront now.' })
    router.push('/dashboard/memberships?tab=plans')
  }

  const remove = () => {
    if (!initial.id) return
    onDelete(initial.id)
    forget()
    toast('Plan deleted')
    router.push('/dashboard/memberships?tab=plans')
  }

  const setKind = (kind: PlanKind) => {
    const patch: Partial<MembershipPlan> = { kind }
    if (kind === 'course') {
      patch.trialDays = 0
      if (draft.schedule.mode === 'anytime') patch.schedule = { ...draft.schedule, mode: 'timetable' }
    }
    if (kind !== 'course' && draft.prices.every((price) => price.every === 'once')) patch.prices = draft.prices.map((price) => ({ ...price, every: 'month' as const, label: 'Monthly' }))
    set(patch)
  }

  const slide = {
    enter: (dir: number) => ({ x: dir > 0 ? 36 : -36, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit: (dir: number) => ({ x: dir > 0 ? -36 : 36, opacity: 0 }),
  }
  const isLast = step === STEPS.length - 1

  return (
    <div className="flex flex-col gap-5">
      <StepProgress steps={STEPS} current={step} furthest={furthest} onJump={(index) => goTo(index, index > step ? 1 : -1)} />

      {restored ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-info/30 bg-info-soft/60 px-4 py-2.5">
          <p className="flex items-center gap-2 text-[0.8125rem] text-foreground">
            <RotateCcw className="size-4 shrink-0 text-info" aria-hidden="true" />
            We restored the plan you started earlier in this tab.
          </p>
          <Button type="button" variant="ghost" size="xs" onClick={startOver}>
            Start over
          </Button>
        </div>
      ) : null}

      <div className="grid min-w-0 gap-5 content-xl:grid-cols-[minmax(0,1fr)_21rem]">
        {/* ---------- form column ---------- */}
        <div className="min-w-0">
          <Card className="min-w-0 overflow-hidden">
            <CardHeader>
              <div className="min-w-0">
                <CardTitle className="text-base">
                  {step + 1}. {current.label}
                </CardTitle>
                <CardDescription>{STEP_COPY[id]}</CardDescription>
              </div>
            </CardHeader>

            <CardContent className="@container/form min-w-0">
              <AnimatePresence mode="wait" custom={direction} initial={false}>
                <motion.div
                  key={id}
                  custom={direction}
                  variants={slide}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={reduceMotion ? { duration: 0 } : { duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                  className="flex min-w-0 flex-col gap-5"
                >
                  {/* ---------- basics ---------- */}
                  {id === 'basics' ? (
                    <>
                      <fieldset>
                        <legend className="text-[0.8125rem] font-medium">What kind of plan</legend>
                        <p className="mt-0.5 mb-2.5 text-xs text-muted">It decides how the schedule and the join page read.</p>
                        <div role="radiogroup" aria-label="Kind of plan" className="grid gap-2.5 @xl/form:grid-cols-3">
                          {(Object.keys(KIND_META) as PlanKind[]).map((kind) => {
                            const Icon = KIND_ICON[kind]
                            const on = draft.kind === kind
                            return (
                              <button
                                key={kind}
                                type="button"
                                role="radio"
                                aria-checked={on}
                                onClick={() => setKind(kind)}
                                className={cn('flex flex-col items-start gap-1 rounded-2xl border p-3.5 text-left transition-colors', on ? 'border-primary bg-primary-soft/40 ring-1 ring-primary' : 'border-line hover:border-line-strong')}
                              >
                                <Icon className={cn('size-5', on ? 'text-primary' : 'text-muted')} aria-hidden="true" />
                                <span className="text-sm font-semibold text-foreground">{KIND_META[kind].label}</span>
                                <span className="text-xs text-muted">{KIND_META[kind].suits}</span>
                              </button>
                            )
                          })}
                        </div>
                      </fieldset>
                      <Field label="Name" required error={shown.name}>
                        {(control) => <Input {...control} autoFocus={!editing} value={draft.name} onChange={(event) => set({ name: event.target.value.slice(0, 60) })} placeholder={course ? 'Junior academy' : draft.kind === 'classes' ? 'Unlimited classes' : 'Gym membership'} />}
                      </Field>
                      <Field label="Tagline" optional hint={`${draft.tagline.length}/90`} description="One line under the name, on the card.">
                        {(control) => <Input {...control} value={draft.tagline} onChange={(event) => set({ tagline: event.target.value.slice(0, 90) })} placeholder="One line on what it’s for and who it suits." />}
                      </Field>
                      <div className="grid gap-5 @lg/form:grid-cols-[minmax(0,1fr)_auto]">
                        <Field label="Label on the card" optional description="e.g. Most popular, Best value, New.">
                          {(control) => <Input {...control} value={draft.badge} onChange={(event) => set({ badge: event.target.value.slice(0, 24) })} placeholder="Most popular" />}
                        </Field>
                        <Field label="Colour">
                          <div role="radiogroup" aria-label="Colour" className="flex h-10 items-center gap-2">
                            {COLORS.map((color) => (
                              <button
                                key={color.value}
                                type="button"
                                role="radio"
                                aria-checked={draft.color === color.value}
                                aria-label={color.label}
                                onClick={() => set({ color: color.value })}
                                className={cn('size-7 rounded-full ring-offset-2 ring-offset-surface transition-shadow', draft.color === color.value && 'ring-2 ring-foreground')}
                                style={{ background: PLAN_ACCENT[color.value] }}
                              />
                            ))}
                          </div>
                        </Field>
                      </div>
                    </>
                  ) : null}

                  {/* ---------- details ---------- */}
                  {id === 'details' ? (
                    <>
                      <Field label="Description" optional hint={`${draft.description.length}/800`} description="What a member’s week looks like, who leads it, what makes it worth joining.">
                        {(control) => <Textarea {...control} rows={6} value={draft.description} onChange={(event) => set({ description: event.target.value.slice(0, 800) })} placeholder="Train with our coaches three times a week…" />}
                      </Field>
                      <Field label="Highlights" optional description="Three to five short lines: facilities, coaching, kit, perks.">
                        <LinesEditor label="Highlight" value={draft.highlights} onChange={(highlights) => set({ highlights })} placeholder={course ? 'Progress report at the end of term' : 'Changing rooms and lockers'} max={8} />
                      </Field>
                    </>
                  ) : null}

                  {/* ---------- photo ---------- */}
                  {id === 'photo' ? <PhotoStep image={draft.image} onChange={(image) => set({ image })} /> : null}

                  {/* ---------- pricing ---------- */}
                  {id === 'pricing' ? (
                    <>
                      <ul className="flex list-none flex-col gap-2 p-0">
                        {draft.prices.map((price, index) => {
                          const saving = savingOf(draft, price)
                          return (
                            <li key={price.id} className="grid items-end gap-2 rounded-2xl border border-line p-3 @2xl/form:grid-cols-[minmax(0,1fr)_8rem_10rem_auto]">
                              <Field label="Shown as">
                                {(control) => <Input {...control} value={price.label} onChange={(event) => set({ prices: draft.prices.map((entry) => (entry.id === price.id ? { ...entry, label: event.target.value.slice(0, 40) } : entry)) })} placeholder={EVERY_LABEL[price.every]} />}
                              </Field>
                              <Field label="Price" error={shown.prices && price.amount <= 0 ? 'Required' : undefined}>
                                {(control) => <Input {...control} inputMode="decimal" suffix={currency} value={toMajor(price.amount)} onChange={(event) => set({ prices: draft.prices.map((entry) => (entry.id === price.id ? { ...entry, amount: toMinor(event.target.value) } : entry)) })} placeholder="49" />}
                              </Field>
                              <Field label="Charged">
                                <Select
                                  value={price.every}
                                  onValueChange={(every) => set({ prices: draft.prices.map((entry) => (entry.id === price.id ? { ...entry, every: every as BillingEvery, label: entry.label === EVERY_LABEL[entry.every] ? EVERY_LABEL[every as BillingEvery] : entry.label } : entry)) })}
                                >
                                  <SelectTrigger aria-label="Charged">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {EVERY_OPTIONS.map((every) => (
                                      <SelectItem key={every} value={every}>
                                        {every === 'once' ? (course ? 'Once, for the course' : 'Once, for a year') : EVERY_LABEL[every]}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </Field>
                              <div className="flex h-10 items-center gap-2">
                                {saving ? <Badge variant="success" size="sm">{saving}</Badge> : null}
                                <Button variant="ghost" size="sm" aria-label={`Remove ${price.label}`} disabled={draft.prices.length === 1} onClick={() => set({ prices: draft.prices.filter((entry) => entry.id !== price.id) })}>
                                  <Trash2 className="size-4" />
                                </Button>
                              </div>
                              {index === 0 && draft.prices.length > 1 ? <p className="text-xs text-subtle @2xl/form:col-span-4">Shown first on the join page.</p> : null}
                            </li>
                          )
                        })}
                      </ul>
                      {draft.prices.length < 4 ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          className="w-fit"
                          leftIcon={<Plus />}
                          onClick={() => {
                            const used = new Set(draft.prices.map((price) => price.every))
                            const every = (['year', 'quarter', 'month', 'once', 'half', 'week'] as BillingEvery[]).find((entry) => !used.has(entry)) ?? 'year'
                            set({ prices: [...draft.prices, { id: newId('price'), label: EVERY_LABEL[every], amount: 0, every }] })
                          }}
                        >
                          Add a way to pay
                        </Button>
                      ) : null}
                      <div className="grid gap-5 @lg/form:grid-cols-2">
                        <Field label="Joining fee" optional description="Charged once, with the first payment.">
                          {(control) => <Input {...control} inputMode="decimal" suffix={currency} value={toMajor(draft.joinFee)} onChange={(event) => set({ joinFee: toMinor(event.target.value) })} placeholder="0" />}
                        </Field>
                        {!course ? (
                          <Field label="Free trial" optional description="Days before the first charge. 0 for none.">
                            {(control) => <Input {...control} inputMode="numeric" suffix="days" value={draft.trialDays ? String(draft.trialDays) : ''} onChange={(event) => set({ trialDays: int(event.target.value, 0, 90) })} placeholder="0" />}
                          </Field>
                        ) : null}
                      </div>
                    </>
                  ) : null}

                  {/* ---------- schedule ---------- */}
                  {id === 'schedule' ? (
                    <>
                      <Segmented<ScheduleMode>
                        label="When"
                        value={draft.schedule.mode}
                        onValueChange={(mode) => setSchedule({ mode, slots: mode === 'hours' && draft.schedule.mode !== 'hours' ? WEEK_ORDER.slice(0, 5).map((day) => ({ id: newId('slot'), day, from: '09:00', to: '17:00', label: '' })) : mode === 'timetable' && draft.schedule.mode !== 'timetable' ? [] : draft.schedule.slots })}
                        options={[
                          { value: 'anytime', label: course ? 'Arranged' : 'Any time' },
                          { value: 'hours', label: 'Opening hours' },
                          { value: 'timetable', label: 'Timetable' },
                        ]}
                      />
                      {draft.schedule.mode === 'hours' ? <HoursEditor slots={draft.schedule.slots} onChange={(slots) => setSchedule({ slots })} /> : null}
                      {draft.schedule.mode === 'timetable' ? <TimetableEditor slots={draft.schedule.slots} error={shown.timetable} onChange={(slots) => setSchedule({ slots })} /> : null}
                      <div className="grid gap-5 @lg/form:grid-cols-2">
                        <Field label={course ? 'Course starts' : 'Season starts'} required={course} optional={!course} error={shown.dates}>
                          {(control) => <Input {...control} type="date" value={draft.schedule.startsOn} onChange={(event) => setSchedule({ startsOn: event.target.value })} />}
                        </Field>
                        <Field label={course ? 'Course ends' : 'Season ends'} required={course} optional={!course}>
                          {(control) => <Input {...control} type="date" value={draft.schedule.endsOn} min={draft.schedule.startsOn || undefined} onChange={(event) => setSchedule({ endsOn: event.target.value })} />}
                        </Field>
                      </div>
                      <Field label="Schedule note" optional>
                        {(control) => <Input {...control} value={draft.schedule.note} onChange={(event) => setSchedule({ note: event.target.value.slice(0, 160) })} placeholder="Closed on public holidays." />}
                      </Field>
                    </>
                  ) : null}

                  {/* ---------- members: who can join, and the questions ---------- */}
                  {id === 'members' ? (
                    <>
                      <div className="grid gap-5 @lg/form:grid-cols-2">
                        <Field label="Youngest age" optional error={shown.ages}>
                          {(control) => <Input {...control} inputMode="numeric" suffix="years" value={draft.requirements.minAge ? String(draft.requirements.minAge) : ''} onChange={(event) => setRequirements({ minAge: int(event.target.value, 0, 99) })} placeholder="Any" />}
                        </Field>
                        <Field label="Oldest age" optional description="Under 18: a parent or guardian signs them up.">
                          {(control) => <Input {...control} inputMode="numeric" suffix="years" value={draft.requirements.maxAge ? String(draft.requirements.maxAge) : ''} onChange={(event) => setRequirements({ maxAge: int(event.target.value, 0, 120) })} placeholder="Any" />}
                        </Field>
                      </div>
                      <Field label="Requirements" optional description="Skills, kit, forms or an induction they need first. Each one is confirmed on the join form.">
                        <LinesEditor label="Requirement" value={draft.requirements.items} onChange={(items) => setRequirements({ items })} placeholder="An induction before the first visit" max={8} />
                      </Field>
                      <SwitchRow checked={draft.requirements.waiver} onChange={(waiver) => setRequirements({ waiver })} label="They sign a waiver when they join" description="Shown on the join form; the date it was signed is kept on the member." />
                      {draft.requirements.waiver ? (
                        <Field label="Waiver wording">
                          {(control) => <Textarea {...control} rows={3} value={draft.requirements.waiverText} onChange={(event) => setRequirements({ waiverText: event.target.value.slice(0, 1200) })} placeholder="I take part at my own risk and will follow the safety rules and staff instructions." />}
                        </Field>
                      ) : null}
                      <div className="flex flex-col gap-2 border-t border-line-subtle pt-5">
                        <div>
                          <p className="text-[0.8125rem] font-medium">Questions on the join form</p>
                          <p className="mt-0.5 text-xs text-muted">Asked before they pay. Answers show on the member’s record.</p>
                        </div>
                        <PlanQuestionsEditor questions={draft.questions} onChange={(questions) => set({ questions })} showErrors={showErrors} />
                      </div>
                    </>
                  ) : null}

                  {/* ---------- policies and notes ---------- */}
                  {id === 'policies' ? (
                    <>
                      <div className="rounded-2xl border border-line p-4">
                        <p className="text-sm font-semibold">Cancelling</p>
                        <ul className="mt-1.5 flex flex-col gap-1 text-sm text-muted">
                          <li>Members can cancel any time.</li>
                          {draft.trialDays > 0 && !course ? <li>On the free trial, it ends straight away and anything paid is refunded.</li> : null}
                          <li>{recurring && !course ? 'After that there are no more charges, and it runs to the end of the period they’ve paid for, with no refund for that period.' : 'It runs to the end of what they’ve paid for.'}</li>
                        </ul>
                      </div>
                      {!course && recurring ? <SwitchRow checked={draft.policy.pause} onChange={(pause) => setPolicy({ pause })} label="Members can pause" description="No charges and no visits while paused; the renewal day moves on." /> : null}
                      <SwitchRow checked={draft.policy.transfer} onChange={(transfer) => setPolicy({ transfer })} label="Members can transfer their plan" description="Hand the rest of it to someone else, for example a friend or a sibling." />
                      <Field label="Notes" optional hint={`${draft.notes.length}/2000`} description="Anything else members should know: detailed policies, house rules, what to bring, make-up sessions. Shown on the plan’s page and the join form.">
                        {(control) => <Textarea {...control} rows={7} value={draft.notes} onChange={(event) => set({ notes: event.target.value.slice(0, 2000) })} placeholder={'Missed sessions can be made up the same week.\n\nPlease arrive 10 minutes early and bring a towel and water.'} />}
                      </Field>
                    </>
                  ) : null}

                  {/* ---------- review ---------- */}
                  {id === 'review' ? (
                    <ReviewStep
                      draft={draft}
                      currency={currency}
                      editing={editing}
                      memberCount={memberCount}
                      onJump={(stepId) => goTo(STEP_INDEX[stepId], -1)}
                      set={set}
                      onDelete={remove}
                    />
                  ) : null}
                </motion.div>
              </AnimatePresence>
            </CardContent>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-sunken/50 px-5 py-4 sm:px-6">
              <Button type="button" variant="ghost" leftIcon={<ArrowLeft />} onClick={back}>
                {step === 0 ? 'Cancel' : `Back to ${STEPS[step - 1].label.toLowerCase()}`}
              </Button>
              <div className="flex flex-wrap items-center gap-2">
                {editing ? null : (
                  <Button type="button" variant="secondary" leftIcon={<Save />} loading={saving === 'draft'} disabled={saving !== null} onClick={() => submit('draft')}>
                    Save as draft
                  </Button>
                )}
                {isLast ? (
                  <Button type="button" leftIcon={<Rocket />} loading={saving === 'live'} disabled={saving !== null} onClick={() => submit('live')}>
                    {editing ? 'Save changes' : 'Publish plan'}
                  </Button>
                ) : (
                  <Button type="button" rightIcon={<ArrowRight />} onClick={advance}>
                    Continue
                  </Button>
                )}
              </div>
            </div>
          </Card>
        </div>

        {/* ---------- live preview ---------- */}
        <aside className="hidden min-w-0 content-xl:block">
          <div className="sticky top-6 flex flex-col gap-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold tracking-[0.08em] text-subtle uppercase">
              <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
              Live preview
            </p>
            <MembershipPlanCard plan={draft} currency={currency} />
            <p className="text-xs leading-relaxed text-faint">This is how the plan shows on your join page. It updates as you type.</p>
          </div>
        </aside>
      </div>
    </div>
  )
}

/* --------------------------------------------------------------------------
   Photo
   -------------------------------------------------------------------------- */

function PhotoStep({ image, onChange }: { image?: string; onChange: (image: string | undefined) => void }) {
  const fileRef = React.useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = React.useState(false)
  const [dragging, setDragging] = React.useState(false)

  const upload = async (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error('Pick a photo', { description: 'A JPG, PNG or WebP image.' })
      return
    }
    setUploading(true)
    try {
      onChange(await shrinkImage(file, { max: 1400, quality: 0.78 }))
    } catch {
      toast.error('That photo could not be read', { description: 'Try another one.' })
    } finally {
      setUploading(false)
    }
  }

  return (
    <>
      <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={(event) => upload(event.target.files?.[0])} />
      {image ? (
        <figure className="relative overflow-hidden rounded-2xl border border-line">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt="" className="aspect-[16/9] w-full object-cover" />
          <div className="absolute top-3 right-3 flex gap-2">
            <Button size="sm" variant="secondary" leftIcon={<ImagePlus />} loading={uploading} onClick={() => fileRef.current?.click()}>
              Replace
            </Button>
            <Button size="sm" variant="secondary" aria-label="Remove the photo" onClick={() => onChange(undefined)}>
              <X className="size-4" />
            </Button>
          </div>
        </figure>
      ) : (
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault()
            setDragging(false)
            upload(event.dataTransfer.files?.[0])
          }}
          className={cn(
            'flex aspect-[16/9] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed text-center transition-colors',
            dragging ? 'border-primary bg-primary-soft/30' : 'border-line-strong hover:border-primary/60 hover:bg-surface-sunken/60',
          )}
        >
          <ImagePlus className="size-7 text-muted" aria-hidden="true" />
          <span className="text-sm font-medium">{uploading ? 'Adding the photo…' : 'Drop a photo here, or click to choose one'}</span>
          <span className="text-xs text-subtle">Landscape works best. JPG, PNG or WebP.</span>
        </button>
      )}
      <Field label="Or paste a link to a photo" optional>
        {(control) => <Input {...control} value={image && !image.startsWith('data:') ? image : ''} onChange={(event) => onChange(event.target.value.trim() || undefined)} placeholder="https://…" />}
      </Field>
    </>
  )
}

/* --------------------------------------------------------------------------
   Review: everything in one read, with selling settings and publish
   -------------------------------------------------------------------------- */

function ReviewStep({
  draft,
  currency,
  editing,
  memberCount,
  onJump,
  set,
  onDelete,
}: {
  draft: MembershipPlan
  currency: CurrencyCode
  editing: boolean
  memberCount: number
  onJump: (step: StepId) => void
  set: (patch: Partial<MembershipPlan>) => void
  onDelete: () => void
}) {
  const from = fromPrice(draft)
  const who = [ageLabel(draft.requirements), ...draft.requirements.items].filter((line): line is string => Boolean(line))
  const rows: { step: StepId; title: string; lines: string[]; missing?: string }[] = [
    { step: 'basics', title: 'Basics', lines: [`${draft.name || 'Untitled'} · ${KIND_META[draft.kind].label}`, draft.tagline].filter(Boolean) },
    { step: 'details', title: 'Details', lines: [draft.description ? `${draft.description.slice(0, 120)}${draft.description.length > 120 ? '…' : ''}` : '', draft.highlights.length > 0 ? plural(draft.highlights.length, 'highlight') : ''].filter(Boolean), missing: 'No description or highlights yet' },
    { step: 'photo', title: 'Photo', lines: draft.image ? ['Photo added'] : [], missing: 'No photo: the card uses its colour' },
    {
      step: 'pricing',
      title: 'Pricing',
      lines: [
        draft.prices.map((price) => `${price.label} ${formatCurrency(price.amount, currency)}`).join(' · '),
        draft.joinFee > 0 ? `Joining fee ${formatCurrency(draft.joinFee, currency)}` : '',
        draft.trialDays > 0 ? `${plural(draft.trialDays, 'day')} free` : '',
      ].filter(Boolean),
    },
    { step: 'schedule', title: 'Schedule', lines: [scheduleSummary(draft), ...(draft.schedule.mode === 'hours' ? hoursLines(draft.schedule.slots).slice(0, 2) : [])].filter(Boolean) },
    { step: 'members', title: 'Members', lines: [...who, draft.requirements.waiver ? 'Signs a waiver' : '', draft.questions.length > 0 ? `Asks ${plural(draft.questions.length, 'question')}` : ''].filter(Boolean), missing: 'Anyone can join; no questions' },
    { step: 'policies', title: 'Policies and notes', lines: [...policyLines(draft, currency).flatMap((group) => group.lines).slice(0, 2), draft.notes.trim() ? 'Notes added' : ''].filter(Boolean) },
  ]

  return (
    <>
      {/* The live preview's column only shows on wide screens; here it is for everyone else. */}
      <div className="content-xl:hidden">
        <p className="mb-2 text-xs font-semibold tracking-[0.08em] text-subtle uppercase">Preview</p>
        <div className="max-w-sm">
          <MembershipPlanCard plan={draft} currency={currency} />
        </div>
      </div>
      <ul className="flex list-none flex-col divide-y divide-line-subtle rounded-2xl border border-line p-0">
        {rows.map((row) => (
          <li key={row.step} className="flex items-start gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{row.title}</p>
              {row.lines.length > 0 ? (
                row.lines.map((line) => (
                  <p key={line} className="truncate text-sm text-muted">
                    {line}
                  </p>
                ))
              ) : (
                <p className="flex items-center gap-1.5 text-sm text-subtle">
                  <CircleAlert className="size-3.5" aria-hidden="true" />
                  {row.missing}
                </p>
              )}
            </div>
            <Button variant="ghost" size="xs" leftIcon={<Pencil />} onClick={() => onJump(row.step)}>
              Edit
            </Button>
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-4">
        <div>
          <p className="text-[0.8125rem] font-medium">Selling it</p>
          <p className="mt-0.5 text-xs text-muted">{from ? `From ${formatCurrency(from.amount, currency)}. ` : ''}Where it shows, how many can join and the reminders members get.</p>
        </div>
        {editing ? <SwitchRow checked={draft.active} onChange={(active) => set({ active })} label="On sale" description="Off: no new members; everyone on it carries on." /> : null}
        <Segmented<'public' | 'link'>
          label="Who sees it"
          value={draft.visibility}
          onValueChange={(visibility) => set({ visibility })}
          options={[
            { value: 'public', label: 'Listed on the join page' },
            { value: 'link', label: 'Only with its link' },
          ]}
        />
        <div className="grid gap-5 @lg/form:grid-cols-2">
          <Field label="Member limit" optional description="Most people on it at once. Empty for no limit.">
            {(control) => <Input {...control} inputMode="numeric" value={draft.memberLimit ? String(draft.memberLimit) : ''} onChange={(event) => set({ memberLimit: int(event.target.value, 0, 100000) })} placeholder="No limit" />}
          </Field>
          <Field label="Reminder before each charge" optional>
            {(control) => <Input {...control} inputMode="numeric" suffix="days" value={draft.reminderDays ? String(draft.reminderDays) : ''} onChange={(event) => set({ reminderDays: int(event.target.value, 0, 30) })} placeholder="None" />}
          </Field>
        </div>
      </div>

      {editing ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-danger/30 bg-danger-soft/30 px-4 py-3">
          {memberCount > 0 ? (
            <p className="text-xs text-muted">{plural(memberCount, 'member is', 'members are')} on it, so it can’t be deleted. Take it off sale instead.</p>
          ) : (
            <>
              <p className="text-xs text-muted">Nobody is on this plan, so it can be deleted.</p>
              <Button variant="ghost" size="sm" className="text-danger" leftIcon={<Trash2 />} onClick={onDelete}>
                Delete plan
              </Button>
            </>
          )}
        </div>
      ) : null}
    </>
  )
}

/* --------------------------------------------------------------------------
   Opening hours: one row a day
   -------------------------------------------------------------------------- */

function HoursEditor({ slots, onChange }: { slots: ScheduleSlot[]; onChange: (slots: ScheduleSlot[]) => void }) {
  const setDay = (day: number, patch: Partial<ScheduleSlot> | null) => {
    const has = slots.find((slot) => slot.day === day)
    if (patch === null) onChange(slots.filter((slot) => slot.day !== day))
    else if (has) onChange(slots.map((slot) => (slot.day === day ? { ...slot, ...patch } : slot)))
    else onChange([...slots, { id: newId('slot'), day, from: '09:00', to: '17:00', label: '', ...patch }])
  }
  const first = slots[0]
  return (
    <div className="flex flex-col gap-1.5">
      <ul className="flex list-none flex-col divide-y divide-line-subtle rounded-2xl border border-line p-0">
        {WEEK_ORDER.map((day) => {
          const slot = slots.find((entry) => entry.day === day)
          return (
            <li key={day} className="flex flex-wrap items-center gap-3 px-3.5 py-2.5">
              <Switch checked={Boolean(slot)} onCheckedChange={(open) => setDay(day, open ? {} : null)} aria-label={`Open on ${DAY_LONG[day]}`} />
              <span className="w-24 text-sm font-medium">{DAY_LONG[day]}</span>
              {slot ? (
                <span className="flex items-center gap-2">
                  <Input type="time" aria-label={`${DAY_LONG[day]} opens`} className="w-32" value={slot.from} onChange={(event) => setDay(day, { from: event.target.value })} />
                  <span className="text-subtle">to</span>
                  <Input type="time" aria-label={`${DAY_LONG[day]} closes`} className="w-32" value={slot.to} onChange={(event) => setDay(day, { to: event.target.value })} />
                </span>
              ) : (
                <span className="text-sm text-subtle">Closed</span>
              )}
            </li>
          )
        })}
      </ul>
      {first ? (
        <Button variant="ghost" size="sm" className="w-fit" onClick={() => onChange(slots.map((slot) => ({ ...slot, from: first.from, to: first.to })))}>
          Use {DAY_LONG[first.day]}’s hours on every open day
        </Button>
      ) : null}
    </div>
  )
}

/* --------------------------------------------------------------------------
   Timetable: sessions each week
   -------------------------------------------------------------------------- */

function TimetableEditor({ slots, error, onChange }: { slots: ScheduleSlot[]; error?: string; onChange: (slots: ScheduleSlot[]) => void }) {
  const update = (id: string, patch: Partial<ScheduleSlot>) => onChange(slots.map((slot) => (slot.id === id ? { ...slot, ...patch } : slot)))
  return (
    <div className="flex flex-col gap-2">
      {slots.length > 0 ? (
        <ul className="flex list-none flex-col gap-2 p-0">
          {timetable(slots).map((slot) => (
            <li key={slot.id} className="grid items-center gap-2 rounded-2xl border border-line p-2.5 @2xl/form:grid-cols-[9rem_auto_minmax(0,1fr)_auto]">
              <Select value={String(slot.day)} onValueChange={(day) => update(slot.id, { day: Number(day) })}>
                <SelectTrigger aria-label="Day">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WEEK_ORDER.map((day) => (
                    <SelectItem key={day} value={String(day)}>
                      {DAY_LONG[day]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="flex items-center gap-1.5">
                <Input type="time" aria-label="Starts" className="w-28" value={slot.from} onChange={(event) => update(slot.id, { from: event.target.value })} />
                <span className="text-subtle">–</span>
                <Input type="time" aria-label="Ends" className="w-28" value={slot.to} onChange={(event) => update(slot.id, { to: event.target.value })} />
              </span>
              <Input aria-label="What it is" value={slot.label} placeholder="Beginners, Squad training…" onChange={(event) => update(slot.id, { label: event.target.value.slice(0, 50) })} />
              <Button variant="ghost" size="sm" aria-label="Remove session" onClick={() => onChange(slots.filter((entry) => entry.id !== slot.id))}>
                <Trash2 className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {error ? <p className="text-xs font-medium text-danger">{error}</p> : null}
      <Button
        variant="secondary"
        size="sm"
        className="w-fit"
        leftIcon={<Plus />}
        onClick={() => {
          const sorted = timetable(slots)
          const last = sorted.length > 0 ? sorted[sorted.length - 1] : undefined
          const day = last ? WEEK_ORDER[(WEEK_ORDER.indexOf(last.day) + 1) % 7] : 1
          onChange([...slots, { id: newId('slot'), day, from: last?.from ?? '18:00', to: last?.to ?? '19:00', label: last?.label ?? '' }])
        }}
      >
        Add a session
      </Button>
    </div>
  )
}
