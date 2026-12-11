'use client'

import * as React from 'react'
import Link from 'next/link'
import { CalendarClock, CreditCard, ExternalLink, Pause, Pencil, Play, Plus, RefreshCcw, RotateCcw, Search, Send, Trash2, UserPlus, X } from 'lucide-react'

import { Badge, type BadgeVariant } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Segmented } from '@/components/ui/segmented'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/ui/toaster'
import { useMemberships } from '@/hooks/use-memberships'
import {
  BLANK_PLAN,
  EVERY_LABEL,
  STATUS_LABEL,
  addDaysKey,
  allowanceOf,
  chargesOf,
  commitmentLabel,
  coversLabel,
  dateWords,
  minimumUntil,
  monthlyValue,
  newMemberId,
  newPlanId,
  nextChargeOf,
  perPeriod,
  periodEndOf,
  perkLabel,
  priceLabel,
  renewsOnLabel,
  type BillingEvery,
  type Member,
  type MemberPerk,
  type MemberStatus,
  type MembershipPlan,
} from '@/lib/memberships'
import { cn, formatCurrency, initials } from '@/lib/utils'
import type { CurrencyCode } from '@/types'

/* ==========================================================================
   Memberships — the people on a plan and the plans themselves.
   Members: who is on which plan, what they have left this period and when
   their card is charged next, with pause, cancel and charge-again on each.
   Plans: price and how often, what members get, which activities.
   ========================================================================== */

interface PlanActivity {
  slug: string
  name: string
  kind: string
}

type Tab = 'members' | 'plans'
type Filter = 'all' | 'active' | 'past_due' | 'paused' | 'ending'

const STATUS_VARIANT: Record<MemberStatus, BadgeVariant> = {
  active: 'success',
  past_due: 'danger',
  paused: 'warning',
  cancelling: 'neutral',
  cancelled: 'outline',
}

export function MembershipsClient({ tenantSlug, currency, activities, todayKey }: { tenantSlug: string; currency: CurrencyCode; activities: PlanActivity[]; todayKey: string }) {
  const store = useMemberships(tenantSlug, todayKey)
  const { plans, members } = store
  const [tab, setTab] = React.useState<Tab>('members')
  const [filter, setFilter] = React.useState<Filter>('all')
  const [query, setQuery] = React.useState('')
  const [openId, setOpenId] = React.useState<string | null>(null)
  const [editing, setEditing] = React.useState<MembershipPlan | null>(null)
  const [adding, setAdding] = React.useState(false)

  const planOf = (member: Member) => plans.find((plan) => plan.id === member.planId)
  const current = members.filter((member) => member.status !== 'cancelled')
  const counts = {
    all: members.length,
    active: members.filter((member) => member.status === 'active').length,
    past_due: members.filter((member) => member.status === 'past_due').length,
    paused: members.filter((member) => member.status === 'paused').length,
    ending: members.filter((member) => member.status === 'cancelling' || member.status === 'cancelled').length,
  }
  const weekAhead = addDaysKey(todayKey, 7)
  const renewing = current
    .map((member) => {
      const plan = planOf(member)
      return plan ? nextChargeOf(member, plan, todayKey) : null
    })
    .filter((next): next is NonNullable<typeof next> => Boolean(next && next.on <= weekAhead && !next.retry))
  const monthly = members
    .filter((member) => member.status === 'active' || member.status === 'past_due')
    .reduce((sum, member) => {
      const plan = planOf(member)
      return plan ? sum + monthlyValue(member.price, plan.every) : sum
    }, 0)

  const shown = members
    .filter((member) => {
      if (filter === 'active') return member.status === 'active'
      if (filter === 'past_due') return member.status === 'past_due'
      if (filter === 'paused') return member.status === 'paused'
      if (filter === 'ending') return member.status === 'cancelling' || member.status === 'cancelled'
      return true
    })
    .filter((member) => {
      const q = query.trim().toLowerCase()
      return !q || member.name.toLowerCase().includes(q) || member.email.toLowerCase().includes(q)
    })
  const open = members.find((member) => member.id === openId) ?? null

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Members', value: String(counts.active + counts.past_due), hint: `On ${plans.length} ${plans.length === 1 ? 'plan' : 'plans'}` },
          { label: 'Renewing this week', value: String(renewing.length), hint: renewing.length > 0 ? `${formatCurrency(renewing.reduce((sum, next) => sum + next.amount, 0), currency)} charged automatically` : 'Nobody in the next 7 days' },
          { label: 'Card problems', value: String(counts.past_due), hint: counts.past_due > 0 ? 'Tried again every 3 days' : 'Every card went through', tone: counts.past_due > 0 },
          { label: 'Comes in each month', value: formatCurrency(monthly, currency), hint: 'From active members' },
        ].map((tile) => (
          <div key={tile.label} className="rounded-2xl border border-line bg-surface px-4 py-3.5">
            <p className="text-xs font-medium text-muted">{tile.label}</p>
            <p className={cn('mt-1 font-display text-2xl font-semibold tabular-nums', tile.tone && 'text-danger')}>{tile.value}</p>
            <p className="text-xs text-subtle">{tile.hint}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Section"
          value={tab}
          onValueChange={setTab}
          options={[
            { value: 'members', label: 'Members', count: current.length },
            { value: 'plans', label: 'Plans', count: plans.length },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          {store.hasEdits ? (
            <Button variant="ghost" size="sm" leftIcon={<RotateCcw />} onClick={() => { store.reset(); toast('Memberships restored to the example') }}>
              Restore example
            </Button>
          ) : null}
          <Button variant="secondary" size="sm" rightIcon={<ExternalLink />} asChild>
            <Link href={`/book/${tenantSlug}/memberships`} target="_blank">Join page</Link>
          </Button>
          {tab === 'members' ? (
            <Button size="sm" leftIcon={<UserPlus />} disabled={plans.length === 0} onClick={() => setAdding(true)}>Add a member</Button>
          ) : (
            <Button size="sm" leftIcon={<Plus />} onClick={() => setEditing({ ...BLANK_PLAN })}>New plan</Button>
          )}
        </div>
      </div>

      {tab === 'members' ? (
        plans.length === 0 ? (
          <EmptyState
            title="No plans yet"
            description="Make a plan first: a monthly price, and what members get for it, such as 4 lessons a month."
            action={<Button leftIcon={<Plus />} onClick={() => { setTab('plans'); setEditing({ ...BLANK_PLAN }) }}>Make a plan</Button>}
          />
        ) : (
          <Card>
            <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <Segmented
                label="Show"
                size="sm"
                value={filter}
                onValueChange={setFilter}
                options={[
                  { value: 'all', label: 'All', count: counts.all },
                  { value: 'active', label: 'Active', count: counts.active },
                  { value: 'past_due', label: 'Card problem', count: counts.past_due },
                  { value: 'paused', label: 'Paused', count: counts.paused },
                  { value: 'ending', label: 'Ending or ended', count: counts.ending },
                ]}
              />
              <Input className="lg:w-64" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name or email" aria-label="Find a member" leftIcon={<Search />} />
            </CardHeader>
            <CardContent className="p-0">
              {shown.length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-muted">No members here.</p>
              ) : (
                <ul className="flex list-none flex-col divide-y divide-line-subtle p-0">
                  {shown.map((member) => {
                    const plan = planOf(member)
                    const next = plan ? nextChargeOf(member, plan, todayKey) : null
                    const allowance = plan ? allowanceOf(member, plan, todayKey) : null
                    return (
                      <li key={member.id}>
                        <button
                          type="button"
                          onClick={() => setOpenId(member.id)}
                          className="grid w-full grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-5 py-3.5 text-left transition-colors hover:bg-surface-sunken md:grid-cols-[2.5rem_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_7.5rem]"
                        >
                          <span className="flex size-10 items-center justify-center rounded-full bg-surface-sunken text-sm font-semibold text-muted">{initials(member.name)}</span>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold">{member.name}</span>
                            <span className="block truncate text-xs text-subtle">{member.email}</span>
                          </span>
                          <span className="hidden min-w-0 md:block">
                            <span className="block truncate text-sm">{plan?.name ?? 'Removed plan'}</span>
                            <span className="block text-xs text-subtle">{plan ? priceLabel(member.price, plan.every, currency) : ''}</span>
                          </span>
                          <span className="hidden text-sm md:block">
                            {plan?.perk === 'credits' && allowance ? (
                              <>
                                <span className="font-medium tabular-nums">{allowance.left} of {allowance.allowance} left</span>
                                <Progress className="mt-1.5 max-w-28" size="sm" value={allowance.allowance - allowance.left} max={Math.max(1, allowance.allowance)} tone={allowance.left === 0 ? 'warning' : 'primary'} aria-label="Bookings used" />
                              </>
                            ) : plan?.perk === 'unlimited' ? (
                              <span className="text-muted">Unlimited · {member.uses.length} booked</span>
                            ) : plan ? (
                              <span className="text-muted">{plan.discount}% off</span>
                            ) : null}
                          </span>
                          <span className="hidden text-sm md:block">
                            {next ? (
                              <>
                                <span className={cn('block tabular-nums', next.retry && 'text-danger')}>{next.retry ? 'Try again ' : ''}{dateWords(next.on)}</span>
                                <span className="block text-xs text-subtle tabular-nums">{formatCurrency(next.amount, currency)} · {member.card.brand} •{member.card.last4}</span>
                              </>
                            ) : member.endsOn ? (
                              <span className="block text-muted">{member.status === 'cancelled' ? 'Ended' : 'Ends'} {dateWords(member.endsOn)}</span>
                            ) : null}
                          </span>
                          <Badge variant={STATUS_VARIANT[member.status]} size="sm" className="justify-self-end">{STATUS_LABEL[member.status]}</Badge>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        )
      ) : (
        <PlansList plans={plans} members={members} activities={activities} currency={currency} onEdit={setEditing} onToggle={(plan) => store.savePlan({ ...plan, active: !plan.active })} />
      )}

      <MemberSheet
        member={open}
        plan={open ? planOf(open) : undefined}
        plans={plans}
        currency={currency}
        todayKey={todayKey}
        onClose={() => setOpenId(null)}
        onUpdate={(patch) => open && store.updateMember(open.id, patch)}
      />
      <PlanDialog
        plan={editing}
        activities={activities}
        currency={currency}
        memberCount={editing ? members.filter((member) => member.planId === editing.id && member.status !== 'cancelled').length : 0}
        onClose={() => setEditing(null)}
        onSave={(plan) => {
          store.savePlan(plan)
          toast.success(`${plan.name} saved`)
          setEditing(null)
        }}
        onDelete={(id) => {
          store.deletePlan(id)
          toast('Plan deleted')
          setEditing(null)
        }}
      />
      <AddMemberDialog
        open={adding}
        plans={plans}
        currency={currency}
        todayKey={todayKey}
        onClose={() => setAdding(false)}
        onAdd={(member) => {
          store.addMember(member)
          const plan = plans.find((entry) => entry.id === member.planId)
          toast.success(`${member.name} joined ${plan?.name ?? 'the plan'}`, { description: plan ? `${formatCurrency(member.price + plan.joinFee, currency)} charged to ${member.card.brand} •${member.card.last4}.` : undefined })
          setAdding(false)
          setOpenId(member.id)
        }}
      />
    </div>
  )
}

/* --------------------------------------------------------------------------
   Plans
   -------------------------------------------------------------------------- */

function PlansList({
  plans,
  members,
  activities,
  currency,
  onEdit,
  onToggle,
}: {
  plans: MembershipPlan[]
  members: Member[]
  activities: PlanActivity[]
  currency: CurrencyCode
  onEdit: (plan: MembershipPlan) => void
  onToggle: (plan: MembershipPlan) => void
}) {
  if (plans.length === 0) {
    return (
      <EmptyState
        title="No plans yet"
        description="A plan is a price charged every week, month or year, and what members get for it: a number of bookings, unlimited bookings or a discount."
        action={<Button leftIcon={<Plus />} onClick={() => onEdit({ ...BLANK_PLAN })}>Make a plan</Button>}
      />
    )
  }
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {plans.map((plan) => {
        const on = members.filter((member) => member.planId === plan.id && (member.status === 'active' || member.status === 'past_due' || member.status === 'paused' || member.status === 'cancelling'))
        return (
          <Card key={plan.id} className={cn('flex flex-col', !plan.active && 'opacity-70')}>
            <CardHeader>
              <div className="flex min-w-0 flex-col gap-1.5">
                <div className="flex items-start justify-between gap-3">
                  <CardTitle>{plan.name}</CardTitle>
                  <Badge variant={plan.active ? 'success' : 'neutral'} size="sm">{plan.active ? 'On sale' : 'Not on sale'}</Badge>
                </div>
                <p className="font-display text-2xl font-semibold tabular-nums">
                  {formatCurrency(plan.price, currency)}
                  <span className="ml-1 text-sm font-normal text-muted">{perPeriod(plan.every)}</span>
                </p>
                {plan.description ? <CardDescription>{plan.description}</CardDescription> : null}
              </div>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col gap-4">
              <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
                <dt className="text-muted">Members get</dt>
                <dd className="font-medium">
                  {perkLabel(plan)}
                  {plan.perk === 'credits' && plan.rollover > 0 ? <span className="block text-xs font-normal text-subtle">Up to {plan.rollover} unused carry over</span> : null}
                </dd>
                <dt className="text-muted">For</dt>
                <dd>{coversLabel(plan, activities)}</dd>
                <dt className="text-muted">Terms</dt>
                <dd>
                  {commitmentLabel(plan)}
                  {plan.joinFee > 0 ? `, ${formatCurrency(plan.joinFee, currency)} to join` : ''}
                  {plan.allowPause ? ', can pause' : ''}
                </dd>
                <dt className="text-muted">Members</dt>
                <dd className="tabular-nums">{on.length}</dd>
              </dl>
              <div className="mt-auto flex items-center justify-between gap-3 border-t border-line-subtle pt-3">
                <label className="flex items-center gap-2 text-sm">
                  <Switch checked={plan.active} onCheckedChange={() => onToggle(plan)} aria-label={`Sell ${plan.name} on the storefront`} />
                  On the storefront
                </label>
                <Button variant="ghost" size="sm" leftIcon={<Pencil />} onClick={() => onEdit(plan)}>Edit</Button>
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

const EVERY_OPTIONS: BillingEvery[] = ['week', 'month', 'quarter', 'year']

function PlanDialog({
  plan,
  activities,
  currency,
  memberCount,
  onClose,
  onSave,
  onDelete,
}: {
  plan: MembershipPlan | null
  activities: PlanActivity[]
  currency: CurrencyCode
  memberCount: number
  onClose: () => void
  onSave: (plan: MembershipPlan) => void
  onDelete: (id: string) => void
}) {
  const [draft, setDraft] = React.useState<MembershipPlan>(BLANK_PLAN)
  const [tried, setTried] = React.useState(false)
  React.useEffect(() => {
    if (plan) {
      setDraft(plan)
      setTried(false)
    }
  }, [plan])
  const set = (patch: Partial<MembershipPlan>) => setDraft((current) => ({ ...current, ...patch }))
  const money = (value: number) => (value > 0 ? String(value / 100) : '')
  const toMinor = (text: string) => Math.max(0, Math.round((Number.parseFloat(text) || 0) * 100))
  const chosen = draft.activitySlugs.length > 0
  const problems = {
    name: draft.name.trim().length < 2 ? 'Give the plan a name' : null,
    price: draft.price <= 0 ? 'Set a price' : null,
    credits: draft.perk === 'credits' && draft.credits < 1 ? 'At least 1' : null,
    discount: draft.perk === 'discount' && (draft.discount < 1 || draft.discount > 100) ? 'Between 1 and 100' : null,
  }
  const valid = !Object.values(problems).some(Boolean)
  const save = () => {
    setTried(true)
    if (!valid) return
    onSave({ ...draft, id: draft.id || newPlanId(), name: draft.name.trim(), description: draft.description.trim() })
  }

  return (
    <Dialog open={Boolean(plan)} onOpenChange={(next) => !next && onClose()}>
      <DialogContent size="lg">
        <DialogHeader divider>
          <DialogTitle>{plan?.id ? `Edit ${plan.name}` : 'New plan'}</DialogTitle>
          <DialogDescription>Members pay this every period, on the same day, to the card they joined with.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-6 py-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" required error={tried ? problems.name ?? undefined : undefined}>
              {(control) => <Input {...control} value={draft.name} onChange={(event) => set({ name: event.target.value.slice(0, 60) })} placeholder="Surf club" />}
            </Field>
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
              <Field label="Price" required error={tried ? problems.price ?? undefined : undefined}>
                {(control) => <Input {...control} type="number" min={1} step="0.01" value={money(draft.price)} onChange={(event) => set({ price: toMinor(event.target.value) })} placeholder="149" />}
              </Field>
              <Field label="Charged every">
                <Select value={draft.every} onValueChange={(value) => set({ every: value as BillingEvery })}>
                  <SelectTrigger aria-label="Charged every"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {EVERY_OPTIONS.map((every) => <SelectItem key={every} value={every}>{EVERY_LABEL[every]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
            </div>
          </div>
          <Field label="A line for guests" optional>
            {(control) => <Textarea {...control} rows={2} value={draft.description} onChange={(event) => set({ description: event.target.value.slice(0, 200) })} placeholder="Four lessons every month, board included." />}
          </Field>

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-sm font-semibold">What members get</legend>
            <Segmented
              label="What members get"
              value={draft.perk}
              onValueChange={(perk: MemberPerk) => set({ perk })}
              options={[
                { value: 'credits', label: 'A number of bookings' },
                { value: 'unlimited', label: 'Unlimited' },
                { value: 'discount', label: 'A discount' },
              ]}
            />
            {draft.perk === 'credits' ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={`Bookings ${perPeriod(draft.every)}`} description="Each one covers one person." error={tried ? problems.credits ?? undefined : undefined}>
                  {(control) => <Input {...control} type="number" min={1} max={100} value={draft.credits || ''} onChange={(event) => set({ credits: Math.max(0, Math.min(100, Number.parseInt(event.target.value, 10) || 0)) })} />}
                </Field>
                <Field label="Unused ones carry over, up to" description="0: they don't carry over.">
                  {(control) => <Input {...control} type="number" min={0} max={100} value={draft.rollover} onChange={(event) => set({ rollover: Math.max(0, Math.min(100, Number.parseInt(event.target.value, 10) || 0)) })} />}
                </Field>
              </div>
            ) : draft.perk === 'unlimited' ? (
              <p className="text-sm text-muted">Members book as often as they like. It covers the member; anyone they bring pays.</p>
            ) : (
              <Field label="Percent off" description="Off the tickets of every booking they make." error={tried ? problems.discount ?? undefined : undefined} className="sm:max-w-xs">
                {(control) => <Input {...control} type="number" min={1} max={100} value={draft.discount || ''} onChange={(event) => set({ discount: Math.max(0, Math.min(100, Number.parseInt(event.target.value, 10) || 0)) })} />}
              </Field>
            )}
          </fieldset>

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-sm font-semibold">Which activities</legend>
            <Segmented
              label="Which activities"
              value={chosen ? 'some' : 'all'}
              onValueChange={(value) => set({ activitySlugs: value === 'all' ? [] : activities.slice(0, 1).map((activity) => activity.slug) })}
              options={[
                { value: 'all', label: 'Every activity' },
                { value: 'some', label: 'Chosen ones' },
              ]}
            />
            {chosen ? (
              <ul className="grid max-h-56 list-none gap-1 overflow-y-auto rounded-xl border border-line p-2 sm:grid-cols-2">
                {activities.map((activity) => {
                  const checked = draft.activitySlugs.includes(activity.slug)
                  return (
                    <li key={activity.slug}>
                      <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-surface-sunken">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(next) =>
                            set({ activitySlugs: next ? [...draft.activitySlugs, activity.slug] : draft.activitySlugs.filter((slug) => slug !== activity.slug).length > 0 ? draft.activitySlugs.filter((slug) => slug !== activity.slug) : draft.activitySlugs })
                          }
                        />
                        <span className="min-w-0 truncate">{activity.name}</span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            ) : null}
          </fieldset>

          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-2 text-sm font-semibold">Terms</legend>
            <Field label="Joining fee" optional description="Charged once, with the first payment.">
              {(control) => <Input {...control} type="number" min={0} step="0.01" value={money(draft.joinFee)} onChange={(event) => set({ joinFee: toMinor(event.target.value) })} placeholder="0" />}
            </Field>
            <Field label="Minimum stay" description={`${EVERY_LABEL[draft.every] === 'Week' ? 'Weeks' : draft.every === 'year' ? 'Years' : draft.every === 'quarter' ? 'Periods of 3 months' : 'Months'} before they can cancel. 0: any time.`}>
              {(control) => <Input {...control} type="number" min={0} max={24} value={draft.minimumPeriods} onChange={(event) => set({ minimumPeriods: Math.max(0, Math.min(24, Number.parseInt(event.target.value, 10) || 0)) })} />}
            </Field>
            <label className="flex items-center gap-3 text-sm sm:col-span-2">
              <Switch checked={draft.allowPause} onCheckedChange={(allowPause) => set({ allowPause })} />
              Members can pause. Nothing is charged while paused, and they can't book with it.
            </label>
            <label className="flex items-center gap-3 text-sm sm:col-span-2">
              <Switch checked={draft.active} onCheckedChange={(active) => set({ active })} />
              Sell it on the storefront
            </label>
          </fieldset>

          <div className="rounded-xl bg-surface-sunken px-4 py-3 text-sm">
            <p className="text-xs font-medium text-muted">Guests see</p>
            <p className="mt-1 font-semibold">{draft.name.trim() || 'Your plan'} · {draft.price > 0 ? priceLabel(draft.price, draft.every, currency) : 'no price yet'}</p>
            <p className="text-muted">
              {perkLabel(draft)} · {coversLabel(draft, activities)} · {commitmentLabel(draft)}
              {draft.joinFee > 0 ? ` · ${formatCurrency(draft.joinFee, currency)} to join` : ''}
            </p>
          </div>
        </DialogBody>
        <DialogFooter divider className="sm:justify-between">
          {plan?.id ? (
            memberCount > 0 ? (
              <p className="text-xs text-subtle">{memberCount} {memberCount === 1 ? 'member is' : 'members are'} on it, so it can't be deleted. Take it off the storefront instead.</p>
            ) : (
              <Button variant="ghost" size="sm" leftIcon={<Trash2 />} className="text-danger" onClick={() => onDelete(plan.id)}>Delete plan</Button>
            )
          ) : <span />}
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
            <Button size="sm" onClick={save}>Save plan</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* --------------------------------------------------------------------------
   One member
   -------------------------------------------------------------------------- */

function MemberSheet({
  member,
  plan,
  plans,
  currency,
  todayKey,
  onClose,
  onUpdate,
}: {
  member: Member | null
  plan: MembershipPlan | undefined
  plans: MembershipPlan[]
  currency: CurrencyCode
  todayKey: string
  onClose: () => void
  onUpdate: (patch: Partial<Member>) => void
}) {
  const [action, setAction] = React.useState<'pause' | 'cancel' | null>(null)
  const [pauseWeeks, setPauseWeeks] = React.useState('4')
  const [cancelWhen, setCancelWhen] = React.useState<'end' | 'now'>('end')
  React.useEffect(() => setAction(null), [member?.id])
  if (!member) return <Sheet open={false} onOpenChange={() => undefined} />

  const next = plan ? nextChargeOf(member, plan, todayKey) : null
  const allowance = plan ? allowanceOf(member, plan, todayKey) : null
  const charges = plan ? chargesOf(member, plan, todayKey) : []
  const periodEnd = plan ? periodEndOf(member, plan, todayKey) : todayKey
  const minimum = plan ? minimumUntil(member, plan, todayKey) : null
  const history = [
    ...charges.map((charge) => ({ on: charge.on, key: `c${charge.on}`, kind: 'charge' as const, charge })),
    ...member.uses.map((use) => ({ on: use.on, key: use.id, kind: 'use' as const, use })),
  ].sort((a, b) => (a.on < b.on ? 1 : a.on > b.on ? -1 : 0))

  const chargeAgain = () => {
    onUpdate({ status: 'active', failedOn: undefined })
    toast.success(`${formatCurrency(member.price, currency)} charged`, { description: `${member.card.brand} •${member.card.last4} went through. ${member.name} is active again.` })
  }

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent size="lg">
        <SheetHeader>
          <div className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-full bg-surface-sunken text-sm font-semibold text-muted">{initials(member.name)}</span>
            <div className="min-w-0">
              <SheetTitle className="truncate">{member.name}</SheetTitle>
              <SheetDescription className="truncate">{member.email}</SheetDescription>
            </div>
            <Badge variant={STATUS_VARIANT[member.status]} className="ml-auto mr-8">{STATUS_LABEL[member.status]}</Badge>
          </div>
        </SheetHeader>
        <SheetBody className="flex flex-col gap-6">
          {member.status === 'past_due' ? (
            <div className="rounded-xl border border-[color-mix(in_oklab,var(--danger)_30%,transparent)] bg-danger-soft px-4 py-3 text-sm">
              <p className="font-semibold text-danger">The card was refused on {dateWords(member.failedOn ?? todayKey)}</p>
              <p className="mt-0.5 text-muted">We try again every 3 days{next ? `, next on ${dateWords(next.on)}` : ''}. They can't book with the plan until it goes through.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" leftIcon={<RefreshCcw />} onClick={chargeAgain}>Charge again now</Button>
                <Button size="sm" variant="secondary" leftIcon={<Send />} onClick={() => toast.success('Card update link sent', { description: `${member.name} gets an email to add a new card.` })}>Send a card update link</Button>
              </div>
            </div>
          ) : null}

          <section className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-line px-4 py-3">
              <p className="text-xs font-medium text-muted">Plan</p>
              <p className="mt-0.5 font-semibold">{plan?.name ?? 'Removed plan'}</p>
              <p className="text-sm text-muted">{plan ? `${priceLabel(member.price, plan.every, currency)}, on ${renewsOnLabel(member.startedOn, plan.every)}` : ''}</p>
            </div>
            <div className="rounded-xl border border-line px-4 py-3">
              <p className="text-xs font-medium text-muted">{next ? (next.retry ? 'Tries the card again' : 'Next charge') : member.status === 'cancelled' ? 'Ended' : member.status === 'cancelling' ? 'Ends' : 'Next charge'}</p>
              <p className="mt-0.5 font-semibold tabular-nums">{next ? `${dateWords(next.on)} · ${formatCurrency(next.amount, currency)}` : member.endsOn ? dateWords(member.endsOn) : '—'}</p>
              <p className="flex items-center gap-1.5 text-sm text-muted"><CreditCard className="size-3.5" aria-hidden="true" />{member.card.brand} •{member.card.last4}, automatically</p>
            </div>
          </section>

          {plan ? (
            <section className="rounded-xl border border-line px-4 py-3">
              <p className="text-xs font-medium text-muted">This period · until {dateWords(periodEnd)}</p>
              {plan.perk === 'credits' && allowance ? (
                <>
                  <p className="mt-1 text-sm"><span className="font-semibold tabular-nums">{allowance.left} of {allowance.allowance}</span> bookings left{allowance.carried > 0 ? ` (${allowance.carried} carried over)` : ''}</p>
                  <Progress className="mt-2" value={allowance.used} max={Math.max(1, allowance.allowance)} tone={allowance.left === 0 ? 'warning' : 'primary'} aria-label="Bookings used" />
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-subtle">{plan.credits} new on {next ? dateWords(next.on) : 'renewal'}{plan.rollover > 0 ? `, up to ${plan.rollover} unused carry over` : ', unused ones don’t carry over'}.</p>
                    <Button size="sm" variant="ghost" leftIcon={<Plus />} onClick={() => { onUpdate({ extra: [...(member.extra ?? []), { on: todayKey, spots: 1 }] }); toast.success('1 booking added for this period') }}>Give 1 more</Button>
                  </div>
                </>
              ) : plan.perk === 'unlimited' ? (
                <p className="mt-1 text-sm">Unlimited bookings. {member.uses.filter((use) => use.on >= addDaysKey(periodEnd, -31)).length} booked lately.</p>
              ) : (
                <p className="mt-1 text-sm">{plan.discount}% off every booking.</p>
              )}
            </section>
          ) : null}

          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Change it</h3>
            {member.status === 'active' ? (
              <div className="flex flex-wrap gap-2">
                {plan?.allowPause ? <Button size="sm" variant="secondary" leftIcon={<Pause />} onClick={() => setAction(action === 'pause' ? null : 'pause')}>Pause</Button> : null}
                <Button size="sm" variant="secondary" leftIcon={<X />} onClick={() => setAction(action === 'cancel' ? null : 'cancel')}>Cancel membership</Button>
              </div>
            ) : member.status === 'paused' ? (
              <Button size="sm" variant="secondary" leftIcon={<Play />} className="w-fit" onClick={() => { onUpdate({ status: 'active', pausedUntil: todayKey }); toast.success(`${member.name} is active again`) }}>Resume now</Button>
            ) : member.status === 'cancelling' ? (
              <Button size="sm" variant="secondary" leftIcon={<RotateCcw />} className="w-fit" onClick={() => { onUpdate({ status: 'active', endsOn: undefined }); toast.success('Membership kept', { description: 'It renews as before.' }) }}>Keep the membership</Button>
            ) : member.status === 'cancelled' ? (
              <Button size="sm" variant="secondary" leftIcon={<RotateCcw />} className="w-fit" onClick={() => { onUpdate({ status: 'active', startedOn: todayKey, endsOn: undefined, price: plan?.price ?? member.price }); toast.success(`${member.name} rejoined`, { description: `${formatCurrency(plan?.price ?? member.price, currency)} charged today.` }) }}>Rejoin today</Button>
            ) : null}

            {action === 'pause' ? (
              <div className="flex flex-col gap-3 rounded-xl bg-surface-sunken p-4">
                <Field label="Pause for">
                  <Select value={pauseWeeks} onValueChange={setPauseWeeks}>
                    <SelectTrigger aria-label="Pause for" className="sm:w-56"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {['2', '4', '8', '12'].map((weeks) => <SelectItem key={weeks} value={weeks}>{weeks} weeks</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Field>
                <p className="text-sm text-muted">No charges until {dateWords(addDaysKey(todayKey, Number(pauseWeeks) * 7))}, then it carries on as before.</p>
                <Button size="sm" className="w-fit" leftIcon={<Pause />} onClick={() => { onUpdate({ status: 'paused', pausedFrom: todayKey, pausedUntil: addDaysKey(todayKey, Number(pauseWeeks) * 7) }); setAction(null); toast.success('Membership paused') }}>Pause membership</Button>
              </div>
            ) : null}
            {action === 'cancel' ? (
              <div className="flex flex-col gap-3 rounded-xl bg-surface-sunken p-4">
                {minimum ? <p className="text-sm font-medium text-warning">They agreed to stay until {dateWords(minimum)}. You can still cancel it for them.</p> : null}
                <Segmented
                  label="When it ends"
                  size="sm"
                  value={cancelWhen}
                  onValueChange={setCancelWhen}
                  options={[
                    { value: 'end', label: `End of this period (${dateWords(periodEnd)})` },
                    { value: 'now', label: 'Right away' },
                  ]}
                />
                <p className="text-sm text-muted">{cancelWhen === 'end' ? 'Nothing more is charged. They can book with it until then.' : 'Nothing more is charged and it stops today. Refund any part of this period from Payments.'}</p>
                <Button size="sm" variant="danger" className="w-fit" onClick={() => {
                  onUpdate(cancelWhen === 'end' ? { status: 'cancelling', endsOn: periodEnd } : { status: 'cancelled', endsOn: todayKey })
                  setAction(null)
                  toast.success(cancelWhen === 'end' ? `Ends on ${dateWords(periodEnd)}` : 'Membership ended')
                }}>Cancel membership</Button>
              </div>
            ) : null}
            {plan && member.status !== 'cancelled' && plans.length > 1 ? (
              <Field label="Move to another plan" className="mt-2">
                <Select
                  value={member.planId}
                  onValueChange={(planId) => {
                    const target = plans.find((entry) => entry.id === planId)
                    if (!target) return
                    onUpdate({ planId, price: target.price })
                    toast.success(`Moved to ${target.name}`, { description: `${priceLabel(target.price, target.every, currency)} from the next charge.` })
                  }}
                >
                  <SelectTrigger aria-label="Plan" className="sm:w-72"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {plans.map((entry) => <SelectItem key={entry.id} value={entry.id}>{entry.name} · {priceLabel(entry.price, entry.every, currency)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
            ) : null}
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">History</h3>
            <ul className="flex list-none flex-col divide-y divide-line-subtle rounded-xl border border-line p-0">
              {history.length === 0 ? <li className="px-4 py-3 text-sm text-muted">Nothing yet.</li> : null}
              {history.slice(0, 30).map((entry) => (
                <li key={entry.key} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="w-24 shrink-0 text-xs text-subtle tabular-nums">{dateWords(entry.on)}</span>
                  {entry.kind === 'charge' ? (
                    <>
                      <span className="min-w-0 flex-1">{entry.charge.label}</span>
                      <span className={cn('tabular-nums', entry.charge.status === 'failed' ? 'text-danger line-through' : 'font-medium')}>{formatCurrency(entry.charge.amount, currency)}</span>
                      {entry.charge.status === 'failed' ? <Badge variant="danger" size="sm">Refused</Badge> : null}
                    </>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1 truncate">
                        <CalendarClock className="mr-1.5 inline size-3.5 text-subtle" aria-hidden="true" />
                        Booked {entry.use.activityName}{entry.use.spots > 1 ? ` for ${entry.use.spots}` : ''}
                        {entry.use.reference ? <span className="text-subtle"> · {entry.use.reference}</span> : null}
                      </span>
                      <span className="text-xs text-subtle tabular-nums">{formatCurrency(entry.use.amount, currency)} covered</span>
                    </>
                  )}
                </li>
              ))}
            </ul>
            <p className="text-xs text-subtle">Joined {dateWords(member.startedOn)} {member.source === 'desk' ? 'at the desk' : 'on the storefront'}.</p>
          </section>
        </SheetBody>
        <SheetFooter>
          <Button variant="ghost" size="sm" onClick={onClose}>Close</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

/* --------------------------------------------------------------------------
   Sign someone up at the desk
   -------------------------------------------------------------------------- */

function AddMemberDialog({ open, plans, currency, todayKey, onClose, onAdd }: { open: boolean; plans: MembershipPlan[]; currency: CurrencyCode; todayKey: string; onClose: () => void; onAdd: (member: Member) => void }) {
  const [form, setForm] = React.useState({ name: '', email: '', phone: '', planId: '', last4: '' })
  const [tried, setTried] = React.useState(false)
  React.useEffect(() => {
    if (open) {
      setForm({ name: '', email: '', phone: '', planId: plans.find((plan) => plan.active)?.id ?? plans[0]?.id ?? '', last4: '' })
      setTried(false)
    }
  }, [open, plans])
  const plan = plans.find((entry) => entry.id === form.planId)
  const problems = {
    name: form.name.trim().length < 2 ? 'Their name' : null,
    email: !/^\S+@\S+\.\S+$/.test(form.email) ? 'For receipts and reminders' : null,
    last4: !/^\d{4}$/.test(form.last4) ? 'The last 4 digits of the card' : null,
  }
  const add = () => {
    setTried(true)
    if (!plan || Object.values(problems).some(Boolean)) return
    onAdd({
      id: newMemberId(),
      planId: plan.id,
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim() || undefined,
      startedOn: todayKey,
      price: plan.price,
      card: { brand: 'Card', last4: form.last4 },
      status: 'active',
      uses: [],
      source: 'desk',
    })
  }
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent size="md">
        <DialogHeader divider>
          <DialogTitle>Add a member</DialogTitle>
          <DialogDescription>For someone joining at the desk. Their card is charged today and then automatically each period.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4 py-4">
          <Field label="Plan">
            <Select value={form.planId} onValueChange={(planId) => setForm((f) => ({ ...f, planId }))}>
              <SelectTrigger aria-label="Plan"><SelectValue /></SelectTrigger>
              <SelectContent>
                {plans.map((entry) => <SelectItem key={entry.id} value={entry.id}>{entry.name} · {priceLabel(entry.price, entry.every, currency)}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" required error={tried ? problems.name ?? undefined : undefined}>{(control) => <Input {...control} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />}</Field>
            <Field label="Email" required error={tried ? problems.email ?? undefined : undefined}>{(control) => <Input {...control} type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />}</Field>
            <Field label="Mobile" optional>{(control) => <Input {...control} type="tel" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />}</Field>
            <Field label="Card, last 4 digits" required description="Taken on the card reader." error={tried ? problems.last4 ?? undefined : undefined}>{(control) => <Input {...control} inputMode="numeric" maxLength={4} value={form.last4} onChange={(e) => setForm((f) => ({ ...f, last4: e.target.value.replace(/\D/g, '').slice(0, 4) }))} placeholder="4242" />}</Field>
          </div>
          {plan ? (
            <p className="rounded-xl bg-surface-sunken px-4 py-3 text-sm text-muted">
              <span className="font-semibold text-foreground">{formatCurrency(plan.price + plan.joinFee, currency)} today</span>
              {plan.joinFee > 0 ? ` (with the ${formatCurrency(plan.joinFee, currency)} joining fee)` : ''}, then {priceLabel(plan.price, plan.every, currency)} on {renewsOnLabel(todayKey, plan.every)}. {commitmentLabel(plan)}.
            </p>
          ) : null}
        </DialogBody>
        <DialogFooter divider>
          <Button variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" leftIcon={<UserPlus />} onClick={add}>Add and charge</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
