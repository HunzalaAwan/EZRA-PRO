'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  CalendarClock,
  CreditCard,
  Download,
  ExternalLink,
  ImagePlus,
  Link2,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCcw,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Trash2,
  UserPlus,
  UserRound,
  X,
} from 'lucide-react'

import { Badge, type BadgeVariant } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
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
import { MembershipPlanCard, PLAN_ACCENT } from '@/components/storefront/membership-plan-card'
import { readMembershipsRaw, useMemberships } from '@/hooks/use-memberships'
import { findGuests, guestById, guestsByEmail, type GuestPick } from '@/lib/actions/guests'
import { isDataImage, shrinkImage } from '@/lib/image-file'
import {
  BLANK_PLAN,
  EVERY_LABEL,
  PLAN_TEMPLATES,
  STATUS_LABEL,
  addDaysKey,
  allowanceOf,
  chargesOf,
  commitmentLabel,
  coversLabel,
  dateWords,
  firstChargeDay,
  membersOn,
  minimumUntil,
  monthlyValue,
  newMemberId,
  newPlanId,
  nextChargeOf,
  onTrial,
  otherDiscountOf,
  peopleOf,
  periodEndOf,
  perPeriod,
  perkLabel,
  placesLeft,
  priceLabel,
  renewsOnLabel,
  trialDaysOf,
  type BillingEvery,
  type Member,
  type MemberPerk,
  type MemberStatus,
  type MembershipPlan,
  type PlanColor,
} from '@/lib/memberships'
import { cn, formatCurrency, initials } from '@/lib/utils'
import type { CurrencyCode } from '@/types'

/* ==========================================================================
   Memberships — recurring plans and the people on them, as part of the
   guest book.
   Members: who is on which plan, what they have left this period, when
   their card is charged next and their guest profile, with pause, cancel,
   charge again and notes on each.
   Plans: what customers see (photo, colour, label, benefits), price and
   billing, what members get, what it covers, the rules and where it sells.
   Words stay general so any business that takes bookings can use it.
   ========================================================================== */

interface PlanActivity {
  slug: string
  name: string
  kind: string
}

type Tab = 'members' | 'plans'
type Filter = 'all' | 'active' | 'trial' | 'past_due' | 'paused' | 'ending'

const STATUS_VARIANT: Record<MemberStatus, BadgeVariant> = {
  active: 'success',
  past_due: 'danger',
  paused: 'warning',
  cancelling: 'neutral',
  cancelled: 'outline',
}

const EVERY_OPTIONS: BillingEvery[] = ['week', 'month', 'quarter', 'half', 'year']
const COLOR_OPTIONS: { value: PlanColor; label: string }[] = [
  { value: 'lagoon', label: 'Teal' },
  { value: 'reef', label: 'Violet' },
  { value: 'coral', label: 'Coral' },
  { value: 'sunset', label: 'Gold' },
  { value: 'ink', label: 'Charcoal' },
]

const int = (text: string, min: number, max: number) => Math.max(min, Math.min(max, Number.parseInt(text, 10) || 0))
const money = (value: number) => (value > 0 ? String(value / 100) : '')
const toMinor = (text: string) => Math.max(0, Math.round((Number.parseFloat(text) || 0) * 100))
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`

function csvDownload(rows: string[][], filename: string) {
  const csv = rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export function MembershipsClient({
  tenantSlug,
  currency,
  activities,
  todayKey,
  addFor = null,
  openMemberId = null,
}: {
  tenantSlug: string
  currency: CurrencyCode
  activities: PlanActivity[]
  todayKey: string
  /** From a guest's profile: open Add a member for them. */
  addFor?: GuestPick | null
  /** From a guest's profile: open this member. */
  openMemberId?: string | null
}) {
  const router = useRouter()
  const store = useMemberships(tenantSlug, todayKey)
  const { plans, members } = store
  const [tab, setTab] = React.useState<Tab>('members')
  const [filter, setFilter] = React.useState<Filter>('all')
  const [planFilter, setPlanFilter] = React.useState('all')
  const [query, setQuery] = React.useState('')
  const [openId, setOpenId] = React.useState<string | null>(openMemberId)
  const [editing, setEditing] = React.useState<MembershipPlan | null>(null)
  const [picking, setPicking] = React.useState(false)
  const [adding, setAdding] = React.useState<{ guest: GuestPick | null } | null>(addFor ? { guest: addFor } : null)

  // The profile's link has done its job once the page opens; a refresh shouldn't open it again.
  React.useEffect(() => {
    if (addFor || openMemberId) router.replace('/dashboard/memberships', { scroll: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, [])

  const planOf = (member: Member) => plans.find((plan) => plan.id === member.planId)
  const current = members.filter((member) => member.status !== 'cancelled')
  const trial = (member: Member) => member.status === 'active' && onTrial(member, todayKey)
  const counts = {
    all: members.length,
    active: members.filter((member) => member.status === 'active' && !trial(member)).length,
    trial: members.filter(trial).length,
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
    .filter((member) => (member.status === 'active' && !trial(member)) || member.status === 'past_due')
    .reduce((sum, member) => {
      const plan = planOf(member)
      return plan ? sum + monthlyValue(member.price, plan.every) : sum
    }, 0)

  const q = query.trim().toLowerCase()
  const shown = members
    .filter((member) => {
      if (filter === 'active') return member.status === 'active' && !trial(member)
      if (filter === 'trial') return trial(member)
      if (filter === 'past_due') return member.status === 'past_due'
      if (filter === 'paused') return member.status === 'paused'
      if (filter === 'ending') return member.status === 'cancelling' || member.status === 'cancelled'
      return true
    })
    .filter((member) => planFilter === 'all' || member.planId === planFilter)
    .filter((member) => !q || `${member.name} ${member.email} ${member.phone ?? ''}`.toLowerCase().includes(q))
  const open = members.find((member) => member.id === openId) ?? null

  const exportCsv = () => {
    const rows = [['Name', 'Email', 'Phone', 'Plan', 'Status', `Price (${currency})`, 'Charged every', 'Joined', 'Next charge', 'Bookings left this period', 'Notes']]
    for (const member of shown) {
      const plan = planOf(member)
      const next = plan ? nextChargeOf(member, plan, todayKey) : null
      const allowance = plan?.perk === 'credits' ? allowanceOf(member, plan, todayKey) : null
      rows.push([
        member.name,
        member.email,
        member.phone ?? '',
        plan?.name ?? 'Removed plan',
        trial(member) ? 'Free trial' : STATUS_LABEL[member.status],
        String(member.price / 100),
        plan ? EVERY_LABEL[plan.every] : '',
        member.trialFrom ?? member.startedOn,
        next ? next.on : '',
        allowance ? String(allowance.left) : '',
        member.notes ?? '',
      ])
    }
    csvDownload(rows, 'members.csv')
    toast.success(`${plural(shown.length, 'member')} exported`)
  }

  const savePlan = (plan: MembershipPlan) => {
    store.savePlan(plan)
    // An uploaded photo is large; say so if the browser had no room for it.
    if (isDataImage(plan.image) && !readMembershipsRaw(tenantSlug).includes(plan.image!.slice(-64))) {
      toast.error('Saved, but the photo didn’t fit', { description: 'This browser’s storage is full. Try a smaller photo or a photo link.' })
    } else toast.success(`${plan.name} saved`)
    setEditing(null)
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Members', value: String(current.length), hint: counts.trial > 0 ? `${counts.trial} on a free trial` : `On ${plural(plans.length, 'plan')}` },
          { label: 'Renewing in 7 days', value: String(renewing.length), hint: renewing.length > 0 ? `${formatCurrency(renewing.reduce((sum, next) => sum + next.amount, 0), currency)} charged automatically` : 'Nobody this week' },
          { label: 'Card problems', value: String(counts.past_due), hint: counts.past_due > 0 ? 'Tried again every 3 days' : 'Every card went through', tone: counts.past_due > 0 },
          { label: 'Recurring each month', value: formatCurrency(monthly, currency), hint: 'From paying members' },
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
          {tab === 'members' ? (
            <>
              <Button variant="secondary" size="sm" leftIcon={<Download />} disabled={shown.length === 0} onClick={exportCsv}>
                Export
              </Button>
              <Button size="sm" leftIcon={<UserPlus />} disabled={plans.length === 0} onClick={() => setAdding({ guest: null })}>
                Add a member
              </Button>
            </>
          ) : (
            <>
              <Button variant="secondary" size="sm" rightIcon={<ExternalLink />} asChild>
                <Link href={`/book/${tenantSlug}/memberships`} target="_blank">
                  Join page
                </Link>
              </Button>
              <Button size="sm" leftIcon={<Plus />} onClick={() => setPicking(true)}>
                New plan
              </Button>
            </>
          )}
        </div>
      </div>

      {tab === 'members' ? (
        plans.length === 0 ? (
          <EmptyState
            title="No plans yet"
            description="Make a plan first: a price charged every period, and what members get for it, such as 4 bookings a month."
            action={
              <Button
                leftIcon={<Plus />}
                onClick={() => {
                  setTab('plans')
                  setPicking(true)
                }}
              >
                Make a plan
              </Button>
            }
          />
        ) : (
          <Card>
            <CardHeader className="flex flex-col gap-3">
              <Segmented
                label="Show"
                size="sm"
                value={filter}
                onValueChange={setFilter}
                className="max-w-full overflow-x-auto"
                options={[
                  { value: 'all', label: 'All', count: counts.all },
                  { value: 'active', label: 'Active', count: counts.active },
                  { value: 'trial', label: 'Free trial', count: counts.trial },
                  { value: 'past_due', label: 'Card problem', count: counts.past_due },
                  { value: 'paused', label: 'Paused', count: counts.paused },
                  { value: 'ending', label: 'Ending or ended', count: counts.ending },
                ]}
              />
              <div className="flex flex-col gap-2 sm:flex-row">
                <Select value={planFilter} onValueChange={setPlanFilter}>
                  <SelectTrigger aria-label="Plan" className="sm:w-56">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All plans</SelectItem>
                    {plans.map((plan) => (
                      <SelectItem key={plan.id} value={plan.id}>
                        {plan.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input className="sm:w-72" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, email or phone" aria-label="Find a member" leftIcon={<Search />} />
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {shown.length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-muted">No members match.</p>
              ) : (
                <ul className="flex list-none flex-col divide-y divide-line-subtle p-0">
                  {shown.map((member) => (
                    <MemberRow key={member.id} member={member} plan={planOf(member)} currency={currency} todayKey={todayKey} onOpen={() => setOpenId(member.id)} />
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        )
      ) : (
        <PlansGrid
          tenantSlug={tenantSlug}
          plans={plans}
          members={members}
          activities={activities}
          currency={currency}
          onEdit={setEditing}
          onNew={() => setPicking(true)}
          onToggle={(plan) => store.savePlan({ ...plan, active: !plan.active })}
          onShowMembers={(plan) => {
            setPlanFilter(plan.id)
            setFilter('all')
            setTab('members')
          }}
        />
      )}

      <MemberSheet
        member={open}
        plan={open ? planOf(open) : undefined}
        plans={plans}
        members={members}
        currency={currency}
        todayKey={todayKey}
        onClose={() => setOpenId(null)}
        onUpdate={(patch) => open && store.updateMember(open.id, patch)}
      />
      <TemplatePicker
        open={picking}
        currency={currency}
        onClose={() => setPicking(false)}
        onPick={(start) => {
          setPicking(false)
          setEditing({ ...BLANK_PLAN, ...start, id: '' })
        }}
      />
      {editing ? (
        <PlanEditor
          key={editing.id || 'new'}
          plan={editing}
          activities={activities}
          currency={currency}
          memberCount={editing.id ? membersOn(editing, members).length : 0}
          onClose={() => setEditing(null)}
          onSave={savePlan}
          onDelete={(id) => {
            store.deletePlan(id)
            toast('Plan deleted')
            setEditing(null)
          }}
        />
      ) : null}
      {adding ? (
        <AddMemberDialog
          plans={plans}
          members={members}
          currency={currency}
          todayKey={todayKey}
          initialGuest={adding.guest}
          onClose={() => setAdding(null)}
          onAdd={(member) => {
            store.addMember(member)
            const plan = plans.find((entry) => entry.id === member.planId)
            const trialing = member.startedOn > todayKey
            toast.success(`${member.name} joined ${plan?.name ?? 'the plan'}`, {
              description: plan
                ? trialing
                  ? `Free until ${dateWords(addDaysKey(member.startedOn, -1))}. First charge of ${formatCurrency(member.price + plan.joinFee, currency)} on ${dateWords(member.startedOn)}.`
                  : `${formatCurrency(member.price + plan.joinFee, currency)} charged to ${member.card.brand} •${member.card.last4}.`
                : undefined,
            })
            setAdding(null)
            setTab('members')
            setOpenId(member.id)
          }}
        />
      ) : null}
    </div>
  )
}

/* --------------------------------------------------------------------------
   Members list
   -------------------------------------------------------------------------- */

function MemberRow({ member, plan, currency, todayKey, onOpen }: { member: Member; plan: MembershipPlan | undefined; currency: CurrencyCode; todayKey: string; onOpen: () => void }) {
  const next = plan ? nextChargeOf(member, plan, todayKey) : null
  const allowance = plan?.perk === 'credits' ? allowanceOf(member, plan, todayKey) : null
  const trialing = member.status === 'active' && onTrial(member, todayKey)
  const accent = PLAN_ACCENT[plan?.color ?? 'lagoon']
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="grid w-full grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-5 py-3.5 text-left transition-colors hover:bg-surface-sunken md:grid-cols-[2.5rem_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_7.5rem]"
      >
        <span className="flex size-10 items-center justify-center rounded-full bg-surface-sunken text-sm font-semibold text-muted">{initials(member.name)}</span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{member.name}</span>
          <span className="block truncate text-xs text-subtle">{member.email}</span>
        </span>
        <span className="hidden min-w-0 md:block">
          <span className="flex items-center gap-1.5 truncate text-sm">
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: accent }} />
            <span className="truncate">{plan?.name ?? 'Removed plan'}</span>
          </span>
          <span className="block text-xs text-subtle">{plan ? priceLabel(member.price, plan.every, currency) : ''}</span>
        </span>
        <span className="hidden text-sm md:block">
          {allowance ? (
            <>
              <span className="font-medium tabular-nums">
                {allowance.left} of {allowance.allowance} left
              </span>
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
              <span className={cn('block tabular-nums', next.retry && 'text-danger')}>
                {next.retry ? 'Try again ' : trialing ? 'First charge ' : ''}
                {dateWords(next.on)}
              </span>
              <span className="block text-xs text-subtle tabular-nums">
                {formatCurrency(next.amount, currency)} · {member.card.brand} •{member.card.last4}
              </span>
            </>
          ) : member.endsOn ? (
            <span className="block text-muted">
              {member.status === 'cancelled' ? 'Ended' : 'Ends'} {dateWords(member.endsOn)}
            </span>
          ) : null}
        </span>
        <Badge variant={trialing ? 'info' : STATUS_VARIANT[member.status]} size="sm" className="justify-self-end">
          {trialing ? 'Free trial' : STATUS_LABEL[member.status]}
        </Badge>
      </button>
    </li>
  )
}

/* --------------------------------------------------------------------------
   Plans
   -------------------------------------------------------------------------- */

function PlansGrid({
  tenantSlug,
  plans,
  members,
  activities,
  currency,
  onEdit,
  onNew,
  onToggle,
  onShowMembers,
}: {
  tenantSlug: string
  plans: MembershipPlan[]
  members: Member[]
  activities: PlanActivity[]
  currency: CurrencyCode
  onEdit: (plan: MembershipPlan) => void
  onNew: () => void
  onToggle: (plan: MembershipPlan) => void
  onShowMembers: (plan: MembershipPlan) => void
}) {
  if (plans.length === 0) {
    return (
      <EmptyState
        title="No plans yet"
        description="A plan is a price charged every week, month or year, and what members get for it: a set number of bookings, unlimited bookings or a members’ price. Start from a template or from scratch."
        action={
          <Button leftIcon={<Plus />} onClick={onNew}>
            Make a plan
          </Button>
        }
      />
    )
  }
  const copyLink = (plan: MembershipPlan) => {
    const url = `${window.location.origin}/book/${tenantSlug}/memberships?plan=${plan.id}`
    void navigator.clipboard?.writeText(url).then(
      () => toast.success('Link copied', { description: 'Anyone with it can join this plan.' }),
      () => toast(url),
    )
  }
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {plans.map((plan) => {
        const on = membersOn(plan, members)
        const places = placesLeft(plan, members)
        const linkOnly = plan.visibility === 'link'
        return (
          <div key={plan.id} className={cn('flex flex-col overflow-hidden rounded-2xl border border-line bg-surface', !plan.active && 'opacity-75')}>
            <div className="relative aspect-[16/6] overflow-hidden" style={{ background: `color-mix(in oklab, ${PLAN_ACCENT[plan.color ?? 'lagoon']} 16%, transparent)` }}>
              {plan.image ? (
                // eslint-disable-next-line @next/next/no-img-element -- links and uploaded photos of any size
                <img src={plan.image} alt="" className="size-full object-cover" />
              ) : null}
              <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                <Badge variant={plan.active ? 'success' : 'neutral'} size="sm">
                  {plan.active ? (linkOnly ? 'On sale · link only' : 'On sale') : 'Not on sale'}
                </Badge>
                {plan.badge?.trim() ? (
                  <span className="rounded-full px-2 py-0.5 text-xs font-semibold text-white" style={{ background: PLAN_ACCENT[plan.color ?? 'lagoon'] }}>
                    {plan.badge.trim()}
                  </span>
                ) : null}
              </div>
            </div>
            <div className="flex flex-1 flex-col gap-4 p-5">
              <div>
                <h3 className="font-display text-lg font-semibold [overflow-wrap:anywhere]">{plan.name}</h3>
                <p className="font-display text-2xl font-semibold tabular-nums">
                  {formatCurrency(plan.price, currency)}
                  <span className="ml-1 text-sm font-normal text-muted">{perPeriod(plan.every)}</span>
                </p>
                {plan.description ? <p className="mt-1 line-clamp-2 text-sm text-muted">{plan.description}</p> : null}
              </div>
              <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
                <dt className="text-muted">Members get</dt>
                <dd className="font-medium">
                  {perkLabel(plan)}
                  {plan.perk === 'credits' && plan.rollover > 0 ? <span className="block text-xs font-normal text-subtle">Up to {plan.rollover} unused carry over</span> : null}
                  {plan.perk !== 'discount' && otherDiscountOf(plan) > 0 ? <span className="block text-xs font-normal text-subtle">{otherDiscountOf(plan)}% off anything else</span> : null}
                </dd>
                <dt className="text-muted">Covers</dt>
                <dd>{coversLabel(plan, activities)}</dd>
                <dt className="text-muted">Terms</dt>
                <dd>
                  {commitmentLabel(plan)}
                  {trialDaysOf(plan) > 0 ? `, ${trialDaysOf(plan)}-day free trial` : ''}
                  {plan.joinFee > 0 ? `, ${formatCurrency(plan.joinFee, currency)} to join` : ''}
                  {plan.allowPause ? ', can pause' : ''}
                </dd>
                <dt className="text-muted">Members</dt>
                <dd>
                  <button type="button" className="font-medium text-primary tabular-nums underline-offset-4 hover:underline" onClick={() => onShowMembers(plan)}>
                    {on.length}
                    {plan.memberLimit ? ` of ${plan.memberLimit}` : ''}
                  </button>
                  {places === 0 ? <span className="ml-2 text-xs text-warning">Full</span> : null}
                </dd>
              </dl>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3">
                <label className="flex items-center gap-2 text-sm">
                  <Switch checked={plan.active} onCheckedChange={() => onToggle(plan)} aria-label={`Sell ${plan.name}`} />
                  On sale
                </label>
                <div className="flex gap-1">
                  <Button variant="ghost" size="sm" leftIcon={<Link2 />} onClick={() => copyLink(plan)}>
                    Link
                  </Button>
                  <Button variant="ghost" size="sm" leftIcon={<Pencil />} onClick={() => onEdit(plan)}>
                    Edit
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function TemplatePicker({ open, currency, onClose, onPick }: { open: boolean; currency: CurrencyCode; onClose: () => void; onPick: (plan: Partial<MembershipPlan>) => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent size="lg">
        <DialogHeader divider>
          <DialogTitle>New plan</DialogTitle>
          <DialogDescription>Start from a common kind of plan and change anything, or start from scratch.</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-2 py-4 sm:grid-cols-2">
          {PLAN_TEMPLATES.map((template) => (
            <button
              key={template.id}
              type="button"
              onClick={() => onPick(template.plan)}
              className="flex flex-col items-start gap-1 rounded-xl border border-line p-4 text-left transition-colors hover:border-primary hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="text-sm font-semibold">{template.title}</span>
              <span className="text-xs text-subtle">{template.suits}</span>
              <span className="mt-1 text-[0.8125rem] text-muted">
                {perkLabel({ ...BLANK_PLAN, ...template.plan })} · {priceLabel(template.plan.price ?? BLANK_PLAN.price, template.plan.every ?? BLANK_PLAN.every, currency)}
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => onPick({})}
            className="flex flex-col items-start gap-1 rounded-xl border border-dashed border-line-strong p-4 text-left transition-colors hover:border-primary hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span className="flex items-center gap-1.5 text-sm font-semibold">
              <Sparkles className="size-4 text-primary" aria-hidden="true" />
              From scratch
            </span>
            <span className="text-xs text-subtle">Set every detail yourself</span>
          </button>
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}

/* --------------------------------------------------------------------------
   Plan editor
   -------------------------------------------------------------------------- */

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-line-subtle pt-5 first:border-t-0 first:pt-0">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        {description ? <p className="mt-0.5 text-[0.8125rem] text-subtle">{description}</p> : null}
      </div>
      {children}
    </section>
  )
}

function SwitchRow({ checked, onChange, label, description }: { checked: boolean; onChange: (value: boolean) => void; label: string; description?: string }) {
  return (
    <label className="flex items-start gap-3 text-sm">
      <Switch checked={checked} onCheckedChange={onChange} className="mt-0.5" />
      <span>
        <span className="font-medium">{label}</span>
        {description ? <span className="block text-[0.8125rem] text-subtle">{description}</span> : null}
      </span>
    </label>
  )
}

function PlanEditor({
  plan,
  activities,
  currency,
  memberCount,
  onClose,
  onSave,
  onDelete,
}: {
  plan: MembershipPlan
  activities: PlanActivity[]
  currency: CurrencyCode
  memberCount: number
  onClose: () => void
  onSave: (plan: MembershipPlan) => void
  onDelete: (id: string) => void
}) {
  const [draft, setDraft] = React.useState<MembershipPlan>({ ...BLANK_PLAN, ...plan })
  const [tried, setTried] = React.useState(false)
  const [uploading, setUploading] = React.useState(false)
  const [newBenefit, setNewBenefit] = React.useState('')
  const [serviceQuery, setServiceQuery] = React.useState('')
  const fileRef = React.useRef<HTMLInputElement>(null)
  const set = (patch: Partial<MembershipPlan>) => setDraft((current) => ({ ...current, ...patch }))
  const chosen = draft.activitySlugs.length > 0
  const benefits = draft.benefits ?? []
  const unit = draft.every === 'week' ? 'Weeks' : draft.every === 'year' ? 'Years' : draft.every === 'month' ? 'Months' : `Periods of ${EVERY_LABEL[draft.every]}`

  const problems = {
    name: draft.name.trim().length < 2 ? 'Give the plan a name' : null,
    price: draft.price <= 0 ? 'Set a price' : null,
    credits: draft.perk === 'credits' && draft.credits < 1 ? 'At least 1' : null,
    discount: draft.perk === 'discount' && (draft.discount < 1 || draft.discount > 100) ? 'Between 1 and 100' : null,
    covers: chosen && activities.length > 0 && !draft.activitySlugs.some((slug) => activities.some((activity) => activity.slug === slug)) ? 'Pick at least one' : null,
  }
  const valid = !Object.values(problems).some(Boolean)
  const save = () => {
    setTried(true)
    if (!valid) {
      toast.error('A few details are missing', { description: 'Check the fields marked in red.' })
      return
    }
    onSave({
      ...draft,
      id: draft.id || newPlanId(),
      name: draft.name.trim(),
      description: draft.description.trim(),
      badge: draft.badge?.trim() ?? '',
      terms: draft.terms?.trim() ?? '',
      benefits: benefits.map((line) => line.trim()).filter(Boolean),
    })
  }

  const upload = async (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error('Pick a photo', { description: 'A JPG, PNG or WebP image.' })
      return
    }
    setUploading(true)
    try {
      set({ image: await shrinkImage(file, { max: 1200, quality: 0.78 }) })
    } catch {
      toast.error('That photo could not be read', { description: 'Try another one.' })
    } finally {
      setUploading(false)
    }
  }

  const addBenefit = () => {
    const line = newBenefit.trim()
    if (!line) return
    set({ benefits: [...benefits, line.slice(0, 80)] })
    setNewBenefit('')
  }

  const sq = serviceQuery.trim().toLowerCase()
  const listed = sq ? activities.filter((activity) => activity.name.toLowerCase().includes(sq)) : activities

  return (
    <Sheet open onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="right" size="xl">
        <SheetHeader>
          <SheetTitle>{plan.id ? `Edit ${plan.name}` : draft.name.trim() || 'New plan'}</SheetTitle>
          <SheetDescription>Members pay this every period, on the same day, to the card they joined with. The preview at the bottom is what customers see.</SheetDescription>
        </SheetHeader>
        <SheetBody className="flex flex-col gap-6">
          <Section title="Name and look" description="How the plan appears on your join page and wherever it’s offered.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" required error={tried ? (problems.name ?? undefined) : undefined}>
                {(control) => <Input {...control} value={draft.name} onChange={(event) => set({ name: event.target.value.slice(0, 60) })} placeholder="Monthly bundle" />}
              </Field>
              <Field label="Label on the card" optional description="A few words, e.g. Most popular or Best value.">
                {(control) => <Input {...control} value={draft.badge ?? ''} onChange={(event) => set({ badge: event.target.value.slice(0, 24) })} placeholder="Most popular" />}
              </Field>
            </div>
            <Field label="Short description" optional hint={`${draft.description.length}/240`}>
              {(control) => <Textarea {...control} rows={2} value={draft.description} onChange={(event) => set({ description: event.target.value.slice(0, 240) })} placeholder="What it’s for and who it suits, in a sentence or two." />}
            </Field>

            <div className="flex flex-col gap-2">
              <p className="text-sm font-medium">Photo</p>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden rounded-xl border border-line sm:w-56" style={{ background: `color-mix(in oklab, ${PLAN_ACCENT[draft.color ?? 'lagoon']} 16%, transparent)` }}>
                  {draft.image ? (
                    // eslint-disable-next-line @next/next/no-img-element -- links and uploaded photos of any size
                    <img src={draft.image} alt="" className="size-full object-cover" />
                  ) : (
                    <span className="grid size-full place-items-center text-xs text-subtle">No photo yet</span>
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <input ref={fileRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = '' }} />
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" leftIcon={<ImagePlus />} loading={uploading} onClick={() => fileRef.current?.click()}>
                      Upload a photo
                    </Button>
                    {draft.image ? (
                      <Button size="sm" variant="ghost" leftIcon={<X />} onClick={() => set({ image: undefined })}>
                        Remove
                      </Button>
                    ) : null}
                  </div>
                  <Input
                    value={draft.image && !isDataImage(draft.image) ? draft.image : ''}
                    onChange={(event) => set({ image: event.target.value.trim() || undefined })}
                    placeholder={isDataImage(draft.image) ? 'Using your uploaded photo' : 'Or paste a photo link (https://…)'}
                    aria-label="Photo link"
                  />
                  <p className="text-xs text-subtle">Wide photos work best. Large photos are made smaller when uploaded.</p>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <p className="text-sm font-medium">Colour</p>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colour">
                {COLOR_OPTIONS.map((option) => {
                  const selected = (draft.color ?? 'lagoon') === option.value
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => set({ color: option.value })}
                      className={cn('flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[0.8125rem] transition-colors', selected ? 'border-foreground font-medium' : 'border-line hover:bg-surface-sunken')}
                    >
                      <span aria-hidden="true" className="size-3.5 rounded-full" style={{ background: PLAN_ACCENT[option.value] }} />
                      {option.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </Section>

          <Section title="Price and billing" description="Charged automatically on the same day each period.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Price" required error={tried ? (problems.price ?? undefined) : undefined}>
                {(control) => <Input {...control} type="number" min={1} step="0.01" value={money(draft.price)} onChange={(event) => set({ price: toMinor(event.target.value) })} placeholder="99" />}
              </Field>
              <Field label="Charged every">
                <Select value={draft.every} onValueChange={(value) => set({ every: value as BillingEvery })}>
                  <SelectTrigger aria-label="Charged every">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EVERY_OPTIONS.map((every) => (
                      <SelectItem key={every} value={every}>
                        {EVERY_LABEL[every]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Joining fee" optional description="Charged once, with the first payment.">
                {(control) => <Input {...control} type="number" min={0} step="0.01" value={money(draft.joinFee)} onChange={(event) => set({ joinFee: toMinor(event.target.value) })} placeholder="0" />}
              </Field>
              <Field label="Free trial" optional description="Days free before the first charge. Members can book during it. 0: no trial.">
                {(control) => <Input {...control} type="number" min={0} max={90} value={draft.trialDays ?? 0} onChange={(event) => set({ trialDays: int(event.target.value, 0, 90) })} />}
              </Field>
            </div>
          </Section>

          <Section title="What members get">
            <Segmented
              label="What members get"
              value={draft.perk}
              onValueChange={(perk: MemberPerk) => set({ perk })}
              className="self-start"
              options={[
                { value: 'credits', label: 'A number of bookings' },
                { value: 'unlimited', label: 'Unlimited bookings' },
                { value: 'discount', label: 'A members’ price' },
              ]}
            />
            {draft.perk === 'credits' ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={`Bookings ${perPeriod(draft.every)}`} error={tried ? (problems.credits ?? undefined) : undefined}>
                  {(control) => <Input {...control} type="number" min={1} max={500} value={draft.credits || ''} onChange={(event) => set({ credits: int(event.target.value, 0, 500) })} />}
                </Field>
                <Field label="Unused ones carry over, up to" description="0: they don’t carry over.">
                  {(control) => <Input {...control} type="number" min={0} max={500} value={draft.rollover} onChange={(event) => set({ rollover: int(event.target.value, 0, 500) })} />}
                </Field>
              </div>
            ) : draft.perk === 'discount' ? (
              <Field label="Percent off" description="Off every booking they make with it." error={tried ? (problems.discount ?? undefined) : undefined} className="sm:max-w-xs">
                {(control) => <Input {...control} type="number" min={1} max={100} value={draft.discount || ''} onChange={(event) => set({ discount: int(event.target.value, 0, 100) })} />}
              </Field>
            ) : (
              <p className="text-sm text-muted">Members book as often as they like, within the daily limit below if you set one.</p>
            )}
            {draft.perk !== 'discount' ? (
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="People per booking" description="1 for one person. More for couples, families or teams.">
                  {(control) => <Input {...control} type="number" min={1} max={20} value={peopleOf(draft)} onChange={(event) => set({ peoplePerBooking: int(event.target.value, 1, 20) })} />}
                </Field>
                <Field label="Bookings a day, at most" description="0: no daily limit.">
                  {(control) => <Input {...control} type="number" min={0} max={20} value={draft.perDayLimit ?? 0} onChange={(event) => set({ perDayLimit: int(event.target.value, 0, 20) })} />}
                </Field>
                <Field label="% off everything else" description="Other services and extra people. 0: none.">
                  {(control) => <Input {...control} type="number" min={0} max={100} value={draft.otherDiscount ?? 0} onChange={(event) => set({ otherDiscount: int(event.target.value, 0, 100) })} />}
                </Field>
              </div>
            ) : null}
          </Section>

          <Section title="What it covers" description="The services members can book with it.">
            <Segmented
              label="What it covers"
              value={chosen ? 'some' : 'all'}
              onValueChange={(value) => set({ activitySlugs: value === 'all' ? [] : activities.slice(0, 1).map((activity) => activity.slug) })}
              className="self-start"
              options={[
                { value: 'all', label: 'Everything you sell' },
                { value: 'some', label: 'Only these' },
              ]}
            />
            {chosen ? (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {activities.length > 8 ? <Input size="sm" className="sm:w-64" value={serviceQuery} onChange={(event) => setServiceQuery(event.target.value)} placeholder="Find a service" aria-label="Find a service" leftIcon={<Search />} /> : null}
                  <Button size="sm" variant="ghost" onClick={() => set({ activitySlugs: activities.map((activity) => activity.slug) })}>
                    Select all
                  </Button>
                  <span className="text-xs text-subtle">{plural(draft.activitySlugs.length, 'chosen', 'chosen')}</span>
                </div>
                <ul className="grid max-h-60 list-none gap-1 overflow-y-auto rounded-xl border border-line p-2 sm:grid-cols-2">
                  {listed.map((activity) => {
                    const checked = draft.activitySlugs.includes(activity.slug)
                    return (
                      <li key={activity.slug}>
                        <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-surface-sunken">
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(next) => {
                              const without = draft.activitySlugs.filter((slug) => slug !== activity.slug)
                              // The last one stays ticked: switch to Everything you sell to cover it all.
                              set({ activitySlugs: next ? [...draft.activitySlugs, activity.slug] : without.length > 0 ? without : draft.activitySlugs })
                            }}
                          />
                          <span className="min-w-0 truncate">{activity.name}</span>
                        </label>
                      </li>
                    )
                  })}
                  {listed.length === 0 ? <li className="px-2 py-1.5 text-sm text-subtle">Nothing matches.</li> : null}
                </ul>
                {tried && problems.covers ? <p className="text-xs font-medium text-danger">{problems.covers}</p> : null}
              </div>
            ) : null}
          </Section>

          <Section title="Extra benefits" description="Anything else members get, one line each. Shown with a tick on the plan.">
            {benefits.length > 0 ? (
              <ul className="flex list-none flex-col gap-1.5 p-0">
                {benefits.map((line, index) => (
                  <li key={index} className="flex items-center gap-2">
                    <Input
                      value={line}
                      onChange={(event) => set({ benefits: benefits.map((entry, at) => (at === index ? event.target.value.slice(0, 80) : entry)) })}
                      aria-label={`Benefit ${index + 1}`}
                    />
                    <Button size="sm" variant="ghost" aria-label="Remove this benefit" onClick={() => set({ benefits: benefits.filter((_, at) => at !== index) })}>
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                addBenefit()
              }}
            >
              <Input value={newBenefit} onChange={(event) => setNewBenefit(event.target.value)} placeholder="Free equipment, priority booking, a welcome gift…" aria-label="New benefit" />
              <Button type="submit" size="sm" variant="secondary" leftIcon={<Plus />} disabled={!newBenefit.trim() || benefits.length >= 10}>
                Add
              </Button>
            </form>
          </Section>

          <Section title="Rules">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Minimum stay" description={`${unit} before they can cancel. 0: any time.`}>
                {(control) => <Input {...control} type="number" min={0} max={36} value={draft.minimumPeriods} onChange={(event) => set({ minimumPeriods: int(event.target.value, 0, 36) })} />}
              </Field>
              <Field label="Most members at once" description="Join page shows it as full. 0: no limit.">
                {(control) => <Input {...control} type="number" min={0} max={100000} value={draft.memberLimit ?? 0} onChange={(event) => set({ memberLimit: int(event.target.value, 0, 100000) })} />}
              </Field>
              <Field label="Reminder before each charge" description="Days before. 0: no reminder.">
                {(control) => <Input {...control} type="number" min={0} max={30} value={draft.reminderDays ?? 0} onChange={(event) => set({ reminderDays: int(event.target.value, 0, 30) })} />}
              </Field>
            </div>
            <SwitchRow checked={draft.allowPause} onChange={(allowPause) => set({ allowPause })} label="Members can pause" description="Nothing is charged while paused, and they can’t book with it." />
          </Section>

          <Section title="Selling it">
            <SwitchRow checked={draft.active} onChange={(active) => set({ active })} label="On sale" description="Off: nobody new can join. Current members carry on." />
            <div className="flex flex-col gap-1.5">
              <p className="text-xs font-medium text-subtle">Where</p>
              <Segmented
                label="Where it’s sold"
                value={draft.visibility ?? 'public'}
                onValueChange={(visibility) => set({ visibility })}
                className="self-start"
                options={[
                  { value: 'public', label: 'On your join page' },
                  { value: 'link', label: 'Only with its link' },
                ]}
              />
              <p className="text-[0.8125rem] text-subtle">
                {(draft.visibility ?? 'public') === 'public'
                  ? 'Listed on your join page and offered on the services it covers.'
                  : 'Hidden from the join page. Send the plan’s link to the people you choose, e.g. staff, partners or a corporate group.'}
              </p>
            </div>
            <Field label="Your terms" optional description="Shown where people agree to join, e.g. how to cancel or what happens with no-shows." hint={`${(draft.terms ?? '').length}/600`}>
              {(control) => <Textarea {...control} rows={3} value={draft.terms ?? ''} onChange={(event) => set({ terms: event.target.value.slice(0, 600) })} placeholder="Cancel with 7 days’ notice before your renewal date. Missed bookings count as used." />}
            </Field>
          </Section>

          <Section title="Preview" description="What customers see on your join page.">
            <div className="max-w-sm">
              <MembershipPlanCard plan={draft} currency={currency} activities={activities} note={draft.memberLimit ? `${draft.memberLimit} places` : undefined} />
            </div>
          </Section>
        </SheetBody>
        <SheetFooter className="sm:justify-between">
          {plan.id ? (
            memberCount > 0 ? (
              <p className="text-xs text-subtle">{plural(memberCount, 'member is', 'members are')} on it, so it can’t be deleted. Take it off sale instead.</p>
            ) : (
              <Button variant="ghost" size="sm" leftIcon={<Trash2 />} className="text-danger" onClick={() => onDelete(plan.id)}>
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
              Save plan
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

/* --------------------------------------------------------------------------
   One member
   -------------------------------------------------------------------------- */

function MemberSheet({
  member,
  plan,
  plans,
  members,
  currency,
  todayKey,
  onClose,
  onUpdate,
}: {
  member: Member | null
  plan: MembershipPlan | undefined
  plans: MembershipPlan[]
  members: Member[]
  currency: CurrencyCode
  todayKey: string
  onClose: () => void
  onUpdate: (patch: Partial<Member>) => void
}) {
  const [action, setAction] = React.useState<'pause' | 'cancel' | null>(null)
  const [pauseWeeks, setPauseWeeks] = React.useState('4')
  const [cancelWhen, setCancelWhen] = React.useState<'end' | 'now'>('end')
  const [notes, setNotes] = React.useState('')
  const [guest, setGuest] = React.useState<GuestPick | null | undefined>(undefined)
  const memberId = member?.id
  const memberEmail = member?.email
  const customerId = member?.customerId

  React.useEffect(() => {
    setAction(null)
    setNotes(member?.notes ?? '')
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset when another member opens
  }, [memberId])

  // Their guest record: linked when added from the guest list, else found by email.
  React.useEffect(() => {
    if (!memberId) return
    let live = true
    setGuest(undefined)
    const lookup = customerId ? guestById(customerId) : guestsByEmail([memberEmail ?? '']).then((found) => found[(memberEmail ?? '').toLowerCase()] ?? null)
    lookup.then(
      (found) => live && setGuest(found),
      () => live && setGuest(null),
    )
    return () => {
      live = false
    }
  }, [memberId, memberEmail, customerId])

  if (!member) return null

  const next = plan ? nextChargeOf(member, plan, todayKey) : null
  const allowance = plan ? allowanceOf(member, plan, todayKey) : null
  const charges = plan ? chargesOf(member, plan, todayKey) : []
  const periodEnd = plan ? periodEndOf(member, plan, todayKey) : todayKey
  const minimum = plan ? minimumUntil(member, plan, todayKey) : null
  const trialing = member.status === 'active' && onTrial(member, todayKey)
  const otherPlans = members.filter((entry) => entry.id !== member.id && entry.email.toLowerCase() === member.email.toLowerCase() && entry.status !== 'cancelled')
  const history = [
    ...charges.map((charge) => ({ on: charge.on, key: `c${charge.on}`, kind: 'charge' as const, charge })),
    ...member.uses.map((use) => ({ on: use.on, key: use.id, kind: 'use' as const, use })),
  ].sort((a, b) => (a.on < b.on ? 1 : a.on > b.on ? -1 : 0))

  const chargeAgain = () => {
    onUpdate({ status: 'active', failedOn: undefined })
    toast.success(`${formatCurrency(member.price, currency)} charged`, { description: `${member.card.brand} •${member.card.last4} went through. ${member.name} is active again.` })
  }

  return (
    <Sheet open onOpenChange={(value) => !value && onClose()}>
      <SheetContent size="lg">
        <SheetHeader>
          <div className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-full bg-surface-sunken text-sm font-semibold text-muted">{initials(member.name)}</span>
            <div className="min-w-0">
              <SheetTitle className="truncate">{member.name}</SheetTitle>
              <SheetDescription className="truncate">
                {member.email}
                {member.phone ? ` · ${member.phone}` : ''}
              </SheetDescription>
            </div>
            <Badge variant={trialing ? 'info' : STATUS_VARIANT[member.status]} className="mr-8 ml-auto">
              {trialing ? 'Free trial' : STATUS_LABEL[member.status]}
            </Badge>
          </div>
        </SheetHeader>
        <SheetBody className="flex flex-col gap-6">
          {member.status === 'past_due' ? (
            <div className="rounded-xl border border-[color-mix(in_oklab,var(--danger)_30%,transparent)] bg-danger-soft px-4 py-3 text-sm">
              <p className="font-semibold text-danger">The card was refused on {dateWords(member.failedOn ?? todayKey)}</p>
              <p className="mt-0.5 text-muted">We try again every 3 days{next ? `, next on ${dateWords(next.on)}` : ''}. They can’t book with the plan until it goes through.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" leftIcon={<RefreshCcw />} onClick={chargeAgain}>
                  Charge again now
                </Button>
                <Button size="sm" variant="secondary" leftIcon={<Send />} onClick={() => toast.success('Card update link sent', { description: `${member.name} gets an email to add a new card.` })}>
                  Send a card update link
                </Button>
              </div>
            </div>
          ) : null}
          {trialing ? (
            <div className="rounded-xl border border-[color-mix(in_oklab,var(--info)_30%,transparent)] bg-info-soft px-4 py-3 text-sm">
              <p className="font-semibold text-info">On a free trial until {dateWords(addDaysKey(member.startedOn, -1))}</p>
              <p className="mt-0.5 text-muted">They can book with the plan now. The first charge goes on {member.card.brand} •{member.card.last4} on {dateWords(member.startedOn)}.</p>
            </div>
          ) : null}

          {/* ---------- guest profile ---------- */}
          <section className="flex items-center gap-3 rounded-xl border border-line px-4 py-3">
            <UserRound className="size-4 shrink-0 text-subtle" aria-hidden="true" />
            {guest === undefined ? (
              <p className="text-sm text-subtle">Looking for their guest profile…</p>
            ) : guest ? (
              <>
                <p className="min-w-0 flex-1 text-sm">
                  <span className="font-medium">On your guest list</span>
                  <span className="text-muted"> · {plural(guest.totalBookings, 'booking')} with you</span>
                </p>
                <Button size="sm" variant="secondary" rightIcon={<ExternalLink />} asChild>
                  <Link href={`/dashboard/customers/${guest.id}`}>Guest profile</Link>
                </Button>
              </>
            ) : (
              <p className="text-sm text-muted">Not on your guest list yet. They’re added when they first book.</p>
            )}
          </section>

          <section className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-line px-4 py-3">
              <p className="text-xs font-medium text-muted">Plan</p>
              <p className="mt-0.5 font-semibold">{plan?.name ?? 'Removed plan'}</p>
              <p className="text-sm text-muted">{plan ? `${priceLabel(member.price, plan.every, currency)}, on ${renewsOnLabel(member.startedOn, plan.every)}` : ''}</p>
            </div>
            <div className="rounded-xl border border-line px-4 py-3">
              <p className="text-xs font-medium text-muted">{next ? (next.retry ? 'Tries the card again' : trialing ? 'First charge' : 'Next charge') : member.status === 'cancelled' ? 'Ended' : member.status === 'cancelling' ? 'Ends' : 'Next charge'}</p>
              <p className="mt-0.5 font-semibold tabular-nums">{next ? `${dateWords(next.on)} · ${formatCurrency(next.amount, currency)}` : member.endsOn ? dateWords(member.endsOn) : '—'}</p>
              <p className="flex items-center gap-1.5 text-sm text-muted">
                <CreditCard className="size-3.5" aria-hidden="true" />
                {member.card.brand} •{member.card.last4}
                {plan?.reminderDays ? `, reminder ${plural(plan.reminderDays, 'day')} before` : ''}
              </p>
            </div>
          </section>

          {plan ? (
            <section className="rounded-xl border border-line px-4 py-3">
              <p className="text-xs font-medium text-muted">{trialing ? 'During the trial' : 'This period'} · until {dateWords(periodEnd)}</p>
              {plan.perk === 'credits' && allowance ? (
                <>
                  <p className="mt-1 text-sm">
                    <span className="font-semibold tabular-nums">
                      {allowance.left} of {allowance.allowance}
                    </span>{' '}
                    bookings left{allowance.carried > 0 ? ` (${allowance.carried} carried over)` : ''}
                    {peopleOf(plan) > 1 ? `, each for up to ${peopleOf(plan)} people` : ''}
                  </p>
                  <Progress className="mt-2" value={allowance.used} max={Math.max(1, allowance.allowance)} tone={allowance.left === 0 ? 'warning' : 'primary'} aria-label="Bookings used" />
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-subtle">
                      {plan.credits} new on {next ? dateWords(next.on) : 'renewal'}
                      {plan.rollover > 0 ? `, up to ${plan.rollover} unused carry over` : ', unused ones don’t carry over'}.
                    </p>
                    <Button
                      size="sm"
                      variant="ghost"
                      leftIcon={<Plus />}
                      onClick={() => {
                        onUpdate({ extra: [...(member.extra ?? []), { on: todayKey, spots: 1 }] })
                        toast.success('1 booking added for this period')
                      }}
                    >
                      Give 1 more
                    </Button>
                  </div>
                </>
              ) : plan.perk === 'unlimited' ? (
                <p className="mt-1 text-sm">
                  Unlimited bookings{plan.perDayLimit ? `, up to ${plan.perDayLimit} a day` : ''}. {member.uses.filter((use) => use.on >= addDaysKey(periodEnd, -31)).length} booked lately.
                </p>
              ) : (
                <p className="mt-1 text-sm">{plan.discount}% off every booking.</p>
              )}
            </section>
          ) : null}

          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Change it</h3>
            {member.status === 'active' ? (
              <div className="flex flex-wrap gap-2">
                {plan?.allowPause ? (
                  <Button size="sm" variant="secondary" leftIcon={<Pause />} onClick={() => setAction(action === 'pause' ? null : 'pause')}>
                    Pause
                  </Button>
                ) : null}
                <Button size="sm" variant="secondary" leftIcon={<X />} onClick={() => setAction(action === 'cancel' ? null : 'cancel')}>
                  Cancel membership
                </Button>
              </div>
            ) : member.status === 'paused' ? (
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Play />}
                className="w-fit"
                onClick={() => {
                  onUpdate({ status: 'active', pausedUntil: todayKey })
                  toast.success(`${member.name} is active again`)
                }}
              >
                Resume now
              </Button>
            ) : member.status === 'cancelling' ? (
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<RotateCcw />}
                className="w-fit"
                onClick={() => {
                  onUpdate({ status: 'active', endsOn: undefined })
                  toast.success('Membership kept', { description: 'It renews as before.' })
                }}
              >
                Keep the membership
              </Button>
            ) : member.status === 'cancelled' ? (
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<RotateCcw />}
                className="w-fit"
                onClick={() => {
                  onUpdate({ status: 'active', startedOn: todayKey, trialFrom: undefined, endsOn: undefined, price: plan?.price ?? member.price })
                  toast.success(`${member.name} rejoined`, { description: `${formatCurrency(plan?.price ?? member.price, currency)} charged today.` })
                }}
              >
                Rejoin today
              </Button>
            ) : null}

            {action === 'pause' ? (
              <div className="flex flex-col gap-3 rounded-xl bg-surface-sunken p-4">
                <Field label="Pause for">
                  <Select value={pauseWeeks} onValueChange={setPauseWeeks}>
                    <SelectTrigger aria-label="Pause for" className="sm:w-56">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {['1', '2', '4', '8', '12', '26'].map((weeks) => (
                        <SelectItem key={weeks} value={weeks}>
                          {plural(Number(weeks), 'week')}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <p className="text-sm text-muted">No charges until {dateWords(addDaysKey(todayKey, Number(pauseWeeks) * 7))}, then it carries on as before.</p>
                <Button
                  size="sm"
                  className="w-fit"
                  leftIcon={<Pause />}
                  onClick={() => {
                    onUpdate({ status: 'paused', pausedFrom: todayKey, pausedUntil: addDaysKey(todayKey, Number(pauseWeeks) * 7) })
                    setAction(null)
                    toast.success('Membership paused')
                  }}
                >
                  Pause membership
                </Button>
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
                <Button
                  size="sm"
                  variant="danger"
                  className="w-fit"
                  onClick={() => {
                    onUpdate(cancelWhen === 'end' ? { status: 'cancelling', endsOn: periodEnd } : { status: 'cancelled', endsOn: todayKey })
                    setAction(null)
                    toast.success(cancelWhen === 'end' ? `Ends on ${dateWords(periodEnd)}` : 'Membership ended')
                  }}
                >
                  Cancel membership
                </Button>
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
                  <SelectTrigger aria-label="Plan" className="sm:w-80">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {plans.map((entry) => (
                      <SelectItem key={entry.id} value={entry.id}>
                        {entry.name} · {priceLabel(entry.price, entry.every, currency)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            ) : null}
            {otherPlans.length > 0 ? <p className="text-xs text-subtle">Also on {otherPlans.map((entry) => plans.find((p) => p.id === entry.planId)?.name ?? 'a removed plan').join(', ')}.</p> : null}
          </section>

          <section className="flex flex-col gap-2">
            <Field label="Notes for your team" optional description="Never shown to the member. Saved when you click away.">
              {(control) => (
                <Textarea
                  {...control}
                  rows={3}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value.slice(0, 1000))}
                  onBlur={() => {
                    if (notes !== (member.notes ?? '')) {
                      onUpdate({ notes: notes.trim() || undefined })
                      toast.success('Notes saved')
                    }
                  }}
                  placeholder="Prefers mornings. Paid the joining fee in cash."
                />
              )}
            </Field>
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
                      {entry.charge.status === 'failed' ? (
                        <Badge variant="danger" size="sm">
                          Refused
                        </Badge>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1 truncate">
                        <CalendarClock className="mr-1.5 inline size-3.5 text-subtle" aria-hidden="true" />
                        Booked {entry.use.activityName}
                        {entry.use.spots > 1 ? ` (${entry.use.spots} bookings)` : ''}
                        {entry.use.reference ? <span className="text-subtle"> · {entry.use.reference}</span> : null}
                      </span>
                      <span className="text-xs text-subtle tabular-nums">{formatCurrency(entry.use.amount, currency)} covered</span>
                    </>
                  )}
                </li>
              ))}
            </ul>
            <p className="text-xs text-subtle">
              Joined {dateWords(member.trialFrom ?? member.startedOn)} {member.source === 'desk' ? 'at the desk' : 'online'}
              {member.trialFrom ? ', on a free trial' : ''}.
            </p>
          </section>
        </SheetBody>
        <SheetFooter>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

/* --------------------------------------------------------------------------
   Add someone: from the guest list, or someone new
   -------------------------------------------------------------------------- */

function AddMemberDialog({
  plans,
  members,
  currency,
  todayKey,
  initialGuest,
  onClose,
  onAdd,
}: {
  plans: MembershipPlan[]
  members: Member[]
  currency: CurrencyCode
  todayKey: string
  initialGuest: GuestPick | null
  onClose: () => void
  onAdd: (member: Member) => void
}) {
  const available = plans.filter((plan) => placesLeft(plan, members) !== 0)
  const [form, setForm] = React.useState({
    name: initialGuest?.name ?? '',
    email: initialGuest?.email ?? '',
    phone: initialGuest?.phone ?? '',
    planId: (available.find((plan) => plan.active) ?? available[0])?.id ?? '',
    last4: '',
  })
  const [guest, setGuest] = React.useState<GuestPick | null>(initialGuest)
  const [search, setSearch] = React.useState('')
  const [results, setResults] = React.useState<GuestPick[]>([])
  const [searching, setSearching] = React.useState(false)
  const [useTrial, setUseTrial] = React.useState(true)
  const [tried, setTried] = React.useState(false)
  const plan = plans.find((entry) => entry.id === form.planId)
  const trialDays = plan ? trialDaysOf(plan) : 0
  const withTrial = trialDays > 0 && useTrial

  // Guests as you type, from the server.
  React.useEffect(() => {
    const q = search.trim()
    if (q.length < 2) {
      setResults([])
      return
    }
    let live = true
    setSearching(true)
    const timer = window.setTimeout(() => {
      findGuests(q).then(
        (found) => {
          if (!live) return
          setResults(found)
          setSearching(false)
        },
        () => live && setSearching(false),
      )
    }, 220)
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [search])

  const pick = (found: GuestPick) => {
    setGuest(found)
    setForm((current) => ({ ...current, name: found.name, email: found.email, phone: found.phone }))
    setSearch('')
    setResults([])
  }

  const already = plan ? members.some((member) => member.planId === plan.id && member.email.toLowerCase() === form.email.trim().toLowerCase() && member.status !== 'cancelled') : false
  const problems = {
    name: form.name.trim().length < 2 ? 'Their name' : null,
    email: !/^\S+@\S+\.\S+$/.test(form.email) ? 'For receipts and to book with the plan' : already ? `Already on ${plan?.name}` : null,
    last4: !/^\d{4}$/.test(form.last4) ? 'The last 4 digits of the card' : null,
  }
  const add = () => {
    setTried(true)
    if (!plan || Object.values(problems).some(Boolean)) return
    const email = form.email.trim()
    onAdd({
      id: newMemberId(),
      planId: plan.id,
      name: form.name.trim(),
      email,
      phone: form.phone.trim() || undefined,
      customerId: guest && guest.email.toLowerCase() === email.toLowerCase() ? guest.id : undefined,
      startedOn: withTrial ? firstChargeDay(plan, todayKey) : todayKey,
      trialFrom: withTrial ? todayKey : undefined,
      price: plan.price,
      card: { brand: 'Card', last4: form.last4 },
      status: 'active',
      uses: [],
      source: 'desk',
    })
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent size="md">
        <DialogHeader divider>
          <DialogTitle>Add a member</DialogTitle>
          <DialogDescription>Pick someone from your guest list or add someone new. Their card is charged automatically each period.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4 py-4">
          {available.length === 0 ? (
            <p className="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning">Every plan is full. Raise a plan’s member limit to add someone.</p>
          ) : (
            <Field label="Plan">
              <Select value={form.planId} onValueChange={(planId) => setForm((current) => ({ ...current, planId }))}>
                <SelectTrigger aria-label="Plan">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {available.map((entry) => (
                    <SelectItem key={entry.id} value={entry.id}>
                      {entry.name} · {priceLabel(entry.price, entry.every, currency)}
                      {entry.active ? '' : ' (not on sale)'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}

          {guest ? (
            <div className="flex items-center gap-3 rounded-xl border border-line px-3.5 py-2.5 text-sm">
              <UserRound className="size-4 shrink-0 text-subtle" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">
                <span className="font-medium">{guest.name}</span>
                <span className="text-muted"> · from your guest list, {plural(guest.totalBookings, 'booking')}</span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setGuest(null)
                  setForm((current) => ({ ...current, name: '', email: '', phone: '' }))
                }}
              >
                Change
              </Button>
            </div>
          ) : (
            <div className="relative">
              <Field label="Find a guest" optional description="Or fill in the details below for someone new.">
                {(control) => <Input {...control} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, email or phone" leftIcon={<Search />} autoComplete="off" />}
              </Field>
              {search.trim().length >= 2 ? (
                <ul className="mt-1.5 flex max-h-56 list-none flex-col overflow-y-auto rounded-xl border border-line bg-surface-raised p-1 shadow-sm">
                  {searching && results.length === 0 ? <li className="px-3 py-2 text-sm text-subtle">Searching…</li> : null}
                  {!searching && results.length === 0 ? <li className="px-3 py-2 text-sm text-subtle">No guest matches. Fill in their details below.</li> : null}
                  {results.map((found) => (
                    <li key={found.id}>
                      <button type="button" onClick={() => pick(found)} className="flex w-full flex-col rounded-lg px-3 py-2 text-left hover:bg-surface-sunken">
                        <span className="text-sm font-medium">{found.name}</span>
                        <span className="text-xs text-subtle">
                          {found.email} · {plural(found.totalBookings, 'booking')}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" required error={tried ? (problems.name ?? undefined) : undefined}>
              {(control) => <Input {...control} value={form.name} onChange={(e) => setForm((current) => ({ ...current, name: e.target.value }))} />}
            </Field>
            <Field label="Email" required error={tried || already ? (problems.email ?? undefined) : undefined}>
              {(control) => <Input {...control} type="email" value={form.email} onChange={(e) => setForm((current) => ({ ...current, email: e.target.value }))} />}
            </Field>
            <Field label="Mobile" optional>
              {(control) => <Input {...control} type="tel" value={form.phone} onChange={(e) => setForm((current) => ({ ...current, phone: e.target.value }))} />}
            </Field>
            <Field label="Card, last 4 digits" required description="Taken on the card reader." error={tried ? (problems.last4 ?? undefined) : undefined}>
              {(control) => <Input {...control} inputMode="numeric" maxLength={4} value={form.last4} onChange={(e) => setForm((current) => ({ ...current, last4: e.target.value.replace(/\D/g, '').slice(0, 4) }))} placeholder="4242" />}
            </Field>
          </div>

          {plan && trialDays > 0 ? <SwitchRow checked={useTrial} onChange={setUseTrial} label={`Start with the ${trialDays}-day free trial`} description="They can book with it straight away and pay when the trial ends." /> : null}

          {plan ? (
            <p className="rounded-xl bg-surface-sunken px-4 py-3 text-sm text-muted">
              {withTrial ? (
                <>
                  <span className="font-semibold text-foreground">Free today</span>, then {formatCurrency(plan.price + plan.joinFee, currency)} on {dateWords(firstChargeDay(plan, todayKey))}
                  {plan.joinFee > 0 ? ` (with the ${formatCurrency(plan.joinFee, currency)} joining fee)` : ''} and {priceLabel(plan.price, plan.every, currency)} after that.
                </>
              ) : (
                <>
                  <span className="font-semibold text-foreground">{formatCurrency(plan.price + plan.joinFee, currency)} today</span>
                  {plan.joinFee > 0 ? ` (with the ${formatCurrency(plan.joinFee, currency)} joining fee)` : ''}, then {priceLabel(plan.price, plan.every, currency)} on {renewsOnLabel(todayKey, plan.every)}.
                </>
              )}{' '}
              {commitmentLabel(plan)}.
            </p>
          ) : null}
        </DialogBody>
        <DialogFooter divider>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" leftIcon={<UserPlus />} disabled={!plan} onClick={add}>
            {withTrial ? 'Add and start the trial' : 'Add and charge'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
