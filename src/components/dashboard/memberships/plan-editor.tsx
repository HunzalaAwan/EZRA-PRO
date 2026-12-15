'use client'

import * as React from 'react'
import { ImagePlus, Plus, Trash2, X } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/ui/toaster'
import { KIND_ICON, MembershipPlanCard, PLAN_ACCENT } from '@/components/storefront/membership-plan-card'
import { shrinkImage } from '@/lib/image-file'
import {
  DAY_LONG,
  EVERY_LABEL,
  KIND_META,
  WEEK_ORDER,
  newId,
  newPlanId,
  normalizePlan,
  policyLines,
  savingOf,
  timetable,
  type BillingEvery,
  type MembershipPlan,
  type PlanColor,
  type PlanKind,
  type RefundRule,
  type ScheduleMode,
  type ScheduleSlot,
} from '@/lib/memberships'
import { cn } from '@/lib/utils'
import type { CurrencyCode } from '@/types'

import { LinesEditor, Section, SwitchRow, int, plural, toMajor, toMinor } from './shared'

/* ==========================================================================
   <PlanEditor> — everything about one plan, in the order a customer reads
   it: what kind it is and how it looks, the prices, what's included, when
   it runs, who can join, the policies, and where it's sold. A live card
   preview and the policies in plain words show what customers will see.
   ========================================================================== */

const COLORS: { value: PlanColor; label: string }[] = [
  { value: 'lagoon', label: 'Teal' },
  { value: 'reef', label: 'Violet' },
  { value: 'coral', label: 'Coral' },
  { value: 'sunset', label: 'Gold' },
  { value: 'ink', label: 'Charcoal' },
]

const EVERY_OPTIONS: BillingEvery[] = ['week', 'month', 'quarter', 'half', 'year', 'once']

const REFUNDS: { value: RefundRule; label: string; help: string }[] = [
  { value: 'cooling_off', label: 'Cooling-off period', help: 'A full refund if they cancel within the first days.' },
  { value: 'prorated', label: 'Unused part back', help: 'Leaving early refunds what they haven’t used.' },
  { value: 'none', label: 'No refunds', help: 'Payments are final; the plan runs to the end of what’s paid.' },
]

const SECTIONS = [
  { id: 'pe-basics', label: 'Basics' },
  { id: 'pe-pricing', label: 'Pricing' },
  { id: 'pe-included', label: 'Included' },
  { id: 'pe-schedule', label: 'Schedule' },
  { id: 'pe-who', label: 'Who can join' },
  { id: 'pe-policies', label: 'Policies' },
  { id: 'pe-selling', label: 'Selling' },
]

export function PlanEditor({
  plan,
  currency,
  memberCount,
  onClose,
  onSave,
  onDelete,
}: {
  plan: MembershipPlan
  currency: CurrencyCode
  memberCount: number
  onClose: () => void
  onSave: (plan: MembershipPlan) => void
  onDelete: (id: string) => void
}) {
  const [draft, setDraft] = React.useState<MembershipPlan>(plan)
  const [tried, setTried] = React.useState(false)
  const [uploading, setUploading] = React.useState(false)
  const fileRef = React.useRef<HTMLInputElement>(null)
  const set = (patch: Partial<MembershipPlan>) => setDraft((current) => ({ ...current, ...patch }))
  const setSchedule = (patch: Partial<MembershipPlan['schedule']>) => setDraft((current) => ({ ...current, schedule: { ...current.schedule, ...patch } }))
  const setRequirements = (patch: Partial<MembershipPlan['requirements']>) => setDraft((current) => ({ ...current, requirements: { ...current.requirements, ...patch } }))
  const setPolicy = (patch: Partial<MembershipPlan['policy']>) => setDraft((current) => ({ ...current, policy: { ...current.policy, ...patch } }))
  const course = draft.kind === 'course'
  const recurring = draft.prices.some((price) => price.every !== 'once')
  const [one, many] = KIND_META[draft.kind].unit

  const problems = {
    name: draft.name.trim().length < 2 ? 'Give the plan a name' : null,
    prices: draft.prices.some((price) => price.amount <= 0) ? 'Every price needs an amount' : null,
    dates: course && (!draft.schedule.startsOn || !draft.schedule.endsOn) ? 'A course needs its start and end dates' : draft.schedule.startsOn && draft.schedule.endsOn && draft.schedule.endsOn <= draft.schedule.startsOn ? 'The end comes after the start' : null,
    ages: draft.requirements.maxAge > 0 && draft.requirements.minAge > draft.requirements.maxAge ? 'The youngest age is above the oldest' : null,
    timetable: draft.schedule.mode === 'timetable' && draft.schedule.slots.length === 0 ? 'Add at least one session, or choose another schedule' : null,
  }
  const valid = !Object.values(problems).some(Boolean)

  const save = () => {
    setTried(true)
    if (!valid) {
      toast.error('A few details need a look', { description: Object.values(problems).filter(Boolean)[0] ?? undefined })
      return
    }
    onSave(
      normalizePlan({
        ...draft,
        id: draft.id || newPlanId(),
        name: draft.name.trim(),
        tagline: draft.tagline.trim(),
        description: draft.description.trim(),
        badge: draft.badge.trim(),
        highlights: draft.highlights.map((line) => line.trim()).filter(Boolean),
        prices: draft.prices.map((price) => ({ ...price, label: price.label.trim() || EVERY_LABEL[price.every] })),
        requirements: { ...draft.requirements, items: draft.requirements.items.map((line) => line.trim()).filter(Boolean) },
        // Hours keep one opening per day; a timetable keeps its sessions; any time keeps none.
        schedule: { ...draft.schedule, slots: draft.schedule.mode === 'anytime' ? [] : draft.schedule.slots },
      }),
    )
  }

  const upload = async (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error('Pick a photo', { description: 'A JPG, PNG or WebP image.' })
      return
    }
    setUploading(true)
    try {
      set({ image: await shrinkImage(file, { max: 1400, quality: 0.78 }) })
    } catch {
      toast.error('That photo could not be read', { description: 'Try another one.' })
    } finally {
      setUploading(false)
    }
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

  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <Sheet open onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="right" size="xl" className="sm:max-w-5xl">
        <SheetHeader>
          <SheetTitle>{plan.id ? `Edit ${plan.name}` : draft.name.trim() || 'New plan'}</SheetTitle>
          <SheetDescription>Everything customers read before they join: what’s included, when, who for, the prices and the policies.</SheetDescription>
          <nav aria-label="Plan sections" className="-mx-1 mt-2 flex gap-1 overflow-x-auto pb-1">
            {SECTIONS.map((section) => (
              <button key={section.id} type="button" onClick={() => jump(section.id)} className="shrink-0 rounded-full px-3 py-1 text-xs font-medium text-muted transition-colors hover:bg-surface-sunken hover:text-foreground">
                {section.label}
              </button>
            ))}
          </nav>
        </SheetHeader>
        <SheetBody className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="flex min-w-0 flex-col gap-6">
            {/* ---------- basics ---------- */}
            <Section id="pe-basics" title="What it is" description="The kind of plan decides how visits are counted and what the join page shows.">
              <div role="radiogroup" aria-label="Kind of plan" className="grid gap-2 sm:grid-cols-3">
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
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Name" required error={tried ? (problems.name ?? undefined) : undefined}>
                  {(control) => <Input {...control} value={draft.name} onChange={(event) => set({ name: event.target.value.slice(0, 60) })} placeholder={course ? 'Junior academy' : draft.kind === 'classes' ? 'Unlimited classes' : 'Gym membership'} />}
                </Field>
                <Field label="Label on the card" optional description="e.g. Most popular, Best value, New.">
                  {(control) => <Input {...control} value={draft.badge} onChange={(event) => set({ badge: event.target.value.slice(0, 24) })} placeholder="Most popular" />}
                </Field>
              </div>
              <Field label="Tagline" optional hint={`${draft.tagline.length}/90`}>
                {(control) => <Input {...control} value={draft.tagline} onChange={(event) => set({ tagline: event.target.value.slice(0, 90) })} placeholder="One line on what it’s for and who it suits." />}
              </Field>
              <Field label="Description" optional hint={`${draft.description.length}/800`}>
                {(control) => <Textarea {...control} rows={4} value={draft.description} onChange={(event) => set({ description: event.target.value.slice(0, 800) })} placeholder="What a member’s week looks like, who leads it, what makes it worth joining." />}
              </Field>
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
                <Field label="Photo" optional description="Upload one, or paste a link.">
                  {(control) => (
                    <div className="flex gap-2">
                      <Input {...control} value={draft.image?.startsWith('data:') ? 'Uploaded photo' : (draft.image ?? '')} readOnly={draft.image?.startsWith('data:')} onChange={(event) => set({ image: event.target.value || undefined })} placeholder="https://…" />
                      <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={(event) => upload(event.target.files?.[0])} />
                      <Button variant="secondary" size="md" leftIcon={<ImagePlus />} loading={uploading} onClick={() => fileRef.current?.click()}>
                        Upload
                      </Button>
                      {draft.image ? (
                        <Button variant="ghost" size="md" aria-label="Remove the photo" onClick={() => set({ image: undefined })}>
                          <X className="size-4" />
                        </Button>
                      ) : null}
                    </div>
                  )}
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
            </Section>

            {/* ---------- pricing ---------- */}
            <Section id="pe-pricing" title="Pricing" description="Offer more than one way to pay: monthly and yearly, or in full and in instalments. Savings are worked out for you.">
              <ul className="flex list-none flex-col gap-2 p-0">
                {draft.prices.map((price, index) => {
                  const saving = savingOf(draft, price)
                  return (
                    <li key={price.id} className="grid items-end gap-2 rounded-2xl border border-line p-3 sm:grid-cols-[minmax(0,1fr)_8rem_10rem_auto]">
                      <Field label="Shown as">
                        {(control) => <Input {...control} value={price.label} onChange={(event) => set({ prices: draft.prices.map((entry) => (entry.id === price.id ? { ...entry, label: event.target.value.slice(0, 40) } : entry)) })} placeholder={EVERY_LABEL[price.every]} />}
                      </Field>
                      <Field label="Price" error={tried && price.amount <= 0 ? 'Required' : undefined}>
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
                      {index === 0 && draft.prices.length > 1 ? <p className="text-xs text-subtle sm:col-span-4">Shown first on the join page.</p> : null}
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
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Joining fee" optional description="Charged once, with the first payment.">
                  {(control) => <Input {...control} inputMode="decimal" suffix={currency} value={toMajor(draft.joinFee)} onChange={(event) => set({ joinFee: toMinor(event.target.value) })} placeholder="0" />}
                </Field>
                {!course ? (
                  <Field label="Free trial" optional description="Days before the first charge. 0 for none.">
                    {(control) => <Input {...control} inputMode="numeric" suffix="days" value={draft.trialDays ? String(draft.trialDays) : ''} onChange={(event) => set({ trialDays: int(event.target.value, 0, 90) })} placeholder="0" />}
                  </Field>
                ) : null}
              </div>
            </Section>

            {/* ---------- included ---------- */}
            <Section id="pe-included" title="What’s included" description="The highlights customers see first, and the limits the desk checks at check-in.">
              <Field label="Highlights" description="One per line: facilities, coaching, kit, perks.">
                <LinesEditor label="Highlight" value={draft.highlights} onChange={(highlights) => set({ highlights })} placeholder={course ? 'Progress report at the end of term' : 'Changing rooms and lockers'} max={8} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label={course ? `${many[0].toUpperCase()}${many.slice(1)} in the course` : `${many[0].toUpperCase()}${many.slice(1)} each period`} description={course ? 'For the record; 0 for every session.' : '0 for unlimited.'}>
                  {(control) => <Input {...control} inputMode="numeric" value={draft.sessions ? String(draft.sessions) : ''} onChange={(event) => set({ sessions: int(event.target.value, 0, 500) })} placeholder="Unlimited" />}
                </Field>
                <Field label={`Most in one day`} description="0 for no limit.">
                  {(control) => <Input {...control} inputMode="numeric" suffix={many} value={draft.perDay ? String(draft.perDay) : ''} onChange={(event) => set({ perDay: int(event.target.value, 0, 20) })} placeholder="No limit" />}
                </Field>
                <Field label="Guest passes" description={course ? 'Over the course.' : 'Each period.'}>
                  {(control) => <Input {...control} inputMode="numeric" value={draft.guestPasses ? String(draft.guestPasses) : ''} onChange={(event) => set({ guestPasses: int(event.target.value, 0, 50) })} placeholder="None" />}
                </Field>
              </div>
              <p className="text-xs text-subtle">
                Members get {draft.sessions > 0 ? plural(draft.sessions, one, many) : `unlimited ${many}`}
                {course ? ' over the course' : ' each period'}
                {draft.perDay > 0 ? `, at most ${plural(draft.perDay, one, many)} a day` : ''}
                {draft.guestPasses > 0 ? `, and ${plural(draft.guestPasses, 'guest pass', 'guest passes')}` : ''}.
              </p>
            </Section>

            {/* ---------- schedule ---------- */}
            <Section id="pe-schedule" title="Schedule" description="When members can come: any time, your opening hours, or a weekly timetable of sessions.">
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
              {draft.schedule.mode === 'timetable' ? <TimetableEditor slots={draft.schedule.slots} error={tried ? (problems.timetable ?? undefined) : undefined} onChange={(slots) => setSchedule({ slots })} /> : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={course ? 'Course starts' : 'Season starts'} required={course} optional={!course} error={tried ? (problems.dates ?? undefined) : undefined}>
                  {(control) => <Input {...control} type="date" value={draft.schedule.startsOn} onChange={(event) => setSchedule({ startsOn: event.target.value })} />}
                </Field>
                <Field label={course ? 'Course ends' : 'Season ends'} required={course} optional={!course}>
                  {(control) => <Input {...control} type="date" value={draft.schedule.endsOn} min={draft.schedule.startsOn || undefined} onChange={(event) => setSchedule({ endsOn: event.target.value })} />}
                </Field>
              </div>
              <Field label="Note" optional>
                {(control) => <Input {...control} value={draft.schedule.note} onChange={(event) => setSchedule({ note: event.target.value.slice(0, 160) })} placeholder="Closed on public holidays." />}
              </Field>
            </Section>

            {/* ---------- who ---------- */}
            <Section id="pe-who" title="Who can join" description="Ages are checked on the join form. Each requirement is confirmed by the person joining.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Youngest age" optional error={tried ? (problems.ages ?? undefined) : undefined}>
                  {(control) => <Input {...control} inputMode="numeric" suffix="years" value={draft.requirements.minAge ? String(draft.requirements.minAge) : ''} onChange={(event) => setRequirements({ minAge: int(event.target.value, 0, 99) })} placeholder="Any" />}
                </Field>
                <Field label="Oldest age" optional description="Under 18: a parent or guardian signs them up.">
                  {(control) => <Input {...control} inputMode="numeric" suffix="years" value={draft.requirements.maxAge ? String(draft.requirements.maxAge) : ''} onChange={(event) => setRequirements({ maxAge: int(event.target.value, 0, 120) })} placeholder="Any" />}
                </Field>
              </div>
              <Field label="Requirements" optional description="Skills, kit, forms or an induction they need first.">
                <LinesEditor label="Requirement" value={draft.requirements.items} onChange={(items) => setRequirements({ items })} placeholder="An induction before the first visit" max={8} />
              </Field>
              <SwitchRow checked={draft.requirements.waiver} onChange={(waiver) => setRequirements({ waiver })} label="They sign a waiver when they join" description="Shown on the join form; the date it was signed is kept on the member." />
              {draft.requirements.waiver ? (
                <Field label="Waiver wording">
                  {(control) => <Textarea {...control} rows={3} value={draft.requirements.waiverText} onChange={(event) => setRequirements({ waiverText: event.target.value.slice(0, 1200) })} placeholder="I take part at my own risk and will follow the safety rules and staff instructions." />}
                </Field>
              ) : null}
            </Section>

            {/* ---------- policies ---------- */}
            <Section id="pe-policies" title="Cancellation, refunds and pausing" description="Applied when a member cancels or pauses from the Members list, and shown on the join page.">
              {!course && recurring ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Minimum term" description="Billing periods before they can cancel. 0 for any time.">
                    {(control) => <Input {...control} inputMode="numeric" suffix="periods" value={draft.policy.minimumPeriods ? String(draft.policy.minimumPeriods) : ''} onChange={(event) => setPolicy({ minimumPeriods: int(event.target.value, 0, 60) })} placeholder="0" />}
                  </Field>
                  <Field label="Notice to cancel" description="The plan ends at the end of the period the notice runs into.">
                    {(control) => <Input {...control} inputMode="numeric" suffix="days" value={draft.policy.noticeDays ? String(draft.policy.noticeDays) : ''} onChange={(event) => setPolicy({ noticeDays: int(event.target.value, 0, 180) })} placeholder="0" />}
                  </Field>
                </div>
              ) : null}
              <div role="radiogroup" aria-label="Refunds" className="grid gap-2 sm:grid-cols-3">
                {REFUNDS.map((rule) => {
                  const on = draft.policy.refund === rule.value
                  return (
                    <button
                      key={rule.value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setPolicy({ refund: rule.value })}
                      className={cn('rounded-2xl border p-3 text-left transition-colors', on ? 'border-primary bg-primary-soft/40 ring-1 ring-primary' : 'border-line hover:border-line-strong')}
                    >
                      <span className="block text-sm font-semibold text-foreground">{rule.label}</span>
                      <span className="mt-0.5 block text-xs text-muted">{rule.help}</span>
                    </button>
                  )
                })}
              </div>
              {draft.policy.refund === 'cooling_off' ? (
                <Field label="Cooling-off period" className="sm:max-w-xs">
                  {(control) => <Input {...control} inputMode="numeric" suffix="days" value={String(draft.policy.coolingOffDays)} onChange={(event) => setPolicy({ coolingOffDays: int(event.target.value, 1, 90) })} />}
                </Field>
              ) : null}
              {!course && recurring ? (
                <>
                  <SwitchRow checked={draft.policy.pause} onChange={(pause) => setPolicy({ pause })} label="Members can pause" description="No charges and no visits while paused; the renewal day moves on." />
                  {draft.policy.pause ? (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Longest pause">
                        {(control) => <Input {...control} inputMode="numeric" suffix="weeks" value={String(draft.policy.pauseMaxWeeks)} onChange={(event) => setPolicy({ pauseMaxWeeks: int(event.target.value, 1, 52) })} />}
                      </Field>
                      <Field label="Fee for each pause" optional>
                        {(control) => <Input {...control} inputMode="decimal" suffix={currency} value={toMajor(draft.policy.pauseFee)} onChange={(event) => setPolicy({ pauseFee: toMinor(event.target.value) })} placeholder="Free" />}
                      </Field>
                    </div>
                  ) : null}
                </>
              ) : null}
              <SwitchRow checked={draft.policy.transfer} onChange={(transfer) => setPolicy({ transfer })} label="Members can transfer their plan" description="Hand the rest of it to someone else, for example a friend or a sibling." />
              <Field label="Anything else" optional>
                {(control) => <Textarea {...control} rows={2} value={draft.policy.text} onChange={(event) => setPolicy({ text: event.target.value.slice(0, 600) })} placeholder="Missed sessions can be made up the same week." />}
              </Field>
              <div className="rounded-2xl bg-surface-sunken p-4">
                <p className="text-xs font-semibold tracking-wide text-subtle uppercase">Customers read</p>
                <dl className="mt-2 grid gap-3 sm:grid-cols-2">
                  {policyLines(draft, currency).map((group) => (
                    <div key={group.title}>
                      <dt className="text-sm font-semibold">{group.title}</dt>
                      {group.lines.map((line) => (
                        <dd key={line} className="text-sm text-muted">
                          {line}
                        </dd>
                      ))}
                    </div>
                  ))}
                </dl>
              </div>
            </Section>

            {/* ---------- selling ---------- */}
            <Section id="pe-selling" title="Selling it" description="Where it shows, how many can join and the reminders members get.">
              <SwitchRow checked={draft.active} onChange={(active) => set({ active })} label="On sale" description="Off: no new members; everyone on it carries on." />
              <Segmented<'public' | 'link'>
                label="Who sees it"
                value={draft.visibility}
                onValueChange={(visibility) => set({ visibility })}
                options={[
                  { value: 'public', label: 'Listed on the join page' },
                  { value: 'link', label: 'Only with its link' },
                ]}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Member limit" optional description="Most people on it at once. Empty for no limit.">
                  {(control) => <Input {...control} inputMode="numeric" value={draft.memberLimit ? String(draft.memberLimit) : ''} onChange={(event) => set({ memberLimit: int(event.target.value, 0, 100000) })} placeholder="No limit" />}
                </Field>
                <Field label="Reminder before each charge" optional>
                  {(control) => <Input {...control} inputMode="numeric" suffix="days" value={draft.reminderDays ? String(draft.reminderDays) : ''} onChange={(event) => set({ reminderDays: int(event.target.value, 0, 30) })} placeholder="None" />}
                </Field>
              </div>
            </Section>
          </div>

          {/* ---------- preview ---------- */}
          <aside className="hidden lg:block">
            <div className="sticky top-0 flex flex-col gap-2">
              <p className="text-xs font-semibold tracking-wide text-subtle uppercase">Preview</p>
              <MembershipPlanCard plan={draft} currency={currency} />
            </div>
          </aside>
        </SheetBody>
        <SheetFooter className="sm:justify-between">
          {plan.id ? (
            memberCount > 0 ? (
              <p className="text-xs text-subtle">{plural(memberCount, 'member is', 'members are')} on it, so it can’t be deleted. Take it off sale instead.</p>
            ) : (
              <Button variant="ghost" size="sm" className="text-danger" leftIcon={<Trash2 />} onClick={() => onDelete(plan.id)}>
                Delete plan
              </Button>
            )
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button size="sm" onClick={save}>
              {plan.id ? 'Save changes' : 'Create plan'}
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

/* ---------- opening hours: one row a day ---------- */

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

/* ---------- timetable: sessions each week ---------- */

function TimetableEditor({ slots, error, onChange }: { slots: ScheduleSlot[]; error?: string; onChange: (slots: ScheduleSlot[]) => void }) {
  const update = (id: string, patch: Partial<ScheduleSlot>) => onChange(slots.map((slot) => (slot.id === id ? { ...slot, ...patch } : slot)))
  return (
    <div className="flex flex-col gap-2">
      {slots.length > 0 ? (
        <ul className="flex list-none flex-col gap-2 p-0">
          {timetable(slots).map((slot) => (
            <li key={slot.id} className="grid items-center gap-2 rounded-2xl border border-line p-2.5 sm:grid-cols-[9rem_auto_minmax(0,1fr)_auto]">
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
