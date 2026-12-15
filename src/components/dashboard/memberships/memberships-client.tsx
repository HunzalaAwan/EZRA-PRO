'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CalendarDays, CheckCircle2, Download, ExternalLink, Link2, LogIn, Pencil, Plus, Search, Sparkles, UserPlus, Users } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Segmented } from '@/components/ui/segmented'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/components/ui/toaster'
import { KIND_ICON, PLAN_ACCENT } from '@/components/storefront/membership-plan-card'
import { readMembershipsRaw, useMemberships } from '@/hooks/use-memberships'
import type { GuestPick } from '@/lib/actions/guests'
import { isDataImage } from '@/lib/image-file'
import {
  BLANK_PLAN,
  DAY_LONG,
  KIND_META,
  PLAN_TEMPLATES,
  STATUS_LABEL,
  addDaysKey,
  checkInProblem,
  clock,
  dateWords,
  membersOn,
  monthlyOf,
  newId,
  nextChargeOf,
  normalizePlan,
  onTrial,
  priceLabel,
  priceOf,
  scheduleSummary,
  statusOn,
  timetable,
  usageOf,
  type Member,
  type MembershipPlan,
  type PlanKind,
} from '@/lib/memberships'
import { cn, formatCurrency, initials } from '@/lib/utils'
import type { CurrencyCode } from '@/types'

import { AddMemberDialog } from './add-member-dialog'
import { MemberSheet } from './member-sheet'
import { PlanEditor } from './plan-editor'
import { STATUS_VARIANT, csvDownload, plural } from './shared'

/* ==========================================================================
   Memberships — plans people pay for on their own, and the people on them.
   Today: the desk. Find a member, check them in, see today's sessions.
   Members: everyone, by status and plan, with what they've used and when
   they're charged next.
   Plans: each plan's members and income, on sale or not, its link, and the
   full editor.
   ========================================================================== */

type Tab = 'today' | 'members' | 'plans'
type Filter = 'all' | 'active' | 'trial' | 'past_due' | 'paused' | 'ending'

export function MembershipsClient({
  tenantSlug,
  currency,
  todayKey,
  addFor = null,
  openMemberId = null,
}: {
  tenantSlug: string
  currency: CurrencyCode
  todayKey: string
  /** From a guest's profile: open Add a member for them. */
  addFor?: GuestPick | null
  /** From a guest's profile: open this member. */
  openMemberId?: string | null
}) {
  const router = useRouter()
  const store = useMemberships(tenantSlug, todayKey)
  const { plans, members } = store
  const [tab, setTab] = React.useState<Tab>(openMemberId ? 'members' : 'today')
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

  const planOf = React.useCallback((member: Member) => plans.find((plan) => plan.id === member.planId), [plans])
  const statusOf = React.useCallback((member: Member) => {
    const plan = planOf(member)
    return plan ? statusOn(member, plan, todayKey) : member.status
  }, [planOf, todayKey])
  const trial = (member: Member) => statusOf(member) === 'active' && onTrial(member, todayKey)
  const current = members.filter((member) => statusOf(member) !== 'cancelled')

  const counts = {
    all: members.length,
    active: members.filter((member) => statusOf(member) === 'active' && !trial(member)).length,
    trial: members.filter(trial).length,
    past_due: members.filter((member) => statusOf(member) === 'past_due').length,
    paused: members.filter((member) => statusOf(member) === 'paused').length,
    ending: members.filter((member) => statusOf(member) === 'cancelling' || statusOf(member) === 'cancelled').length,
  }
  const monthly = members
    .filter((member) => (statusOf(member) === 'active' && !trial(member)) || statusOf(member) === 'past_due' || statusOf(member) === 'cancelling')
    .reduce((sum, member) => {
      const plan = planOf(member)
      return plan ? sum + monthlyOf(plan, member.price, member.every) : sum
    }, 0)
  const todayVisits = members.flatMap((member) => member.visits.filter((visit) => visit.on === todayKey).map((visit) => ({ member, visit })))
  const joinedThisMonth = members.filter((member) => member.joinedOn >= addDaysKey(todayKey, -30)).length

  const q = query.trim().toLowerCase()
  const shown = members
    .filter((member) => {
      const status = statusOf(member)
      if (filter === 'active') return status === 'active' && !trial(member)
      if (filter === 'trial') return trial(member)
      if (filter === 'past_due') return status === 'past_due'
      if (filter === 'paused') return status === 'paused'
      if (filter === 'ending') return status === 'cancelling' || status === 'cancelled'
      return true
    })
    .filter((member) => planFilter === 'all' || member.planId === planFilter)
    .filter((member) => !q || `${member.name} ${member.email} ${member.phone ?? ''} ${member.guardian ?? ''}`.toLowerCase().includes(q))
  const open = members.find((member) => member.id === openId) ?? null

  const checkIn = (member: Member, what: string, guest?: string) => {
    const plan = planOf(member)
    const problem = checkInProblem(member, plan, todayKey, Boolean(guest))
    if (problem) {
      toast.error(`Can’t check in ${guest ?? member.name.split(' ')[0]}`, { description: problem })
      return
    }
    const now = new Date()
    store.checkIn(member.id, { id: newId('visit'), on: todayKey, at: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, what, guest })
    const usage = plan ? usageOf(member, plan, todayKey) : null
    toast.success(guest ? `${guest} checked in as ${member.name.split(' ')[0]}’s guest` : `${member.name} checked in`, {
      description: !guest && usage && usage.left !== null ? `${Math.max(0, usage.left - 1)} left this period.` : undefined,
    })
  }

  const exportCsv = () => {
    const rows = [['Name', 'Parent or guardian', 'Email', 'Phone', 'Plan', 'Pays', 'Status', `Price (${currency})`, 'Joined', 'Next charge', 'Visits this period', 'Left this period', 'Notes']]
    for (const member of shown) {
      const plan = planOf(member)
      const next = plan ? nextChargeOf(member, plan, todayKey) : null
      const usage = plan ? usageOf(member, plan, todayKey) : null
      rows.push([
        member.name,
        member.guardian ?? '',
        member.email,
        member.phone ?? '',
        plan?.name ?? 'Removed plan',
        plan ? priceOf(plan, member.priceId).label : '',
        trial(member) ? 'Free trial' : STATUS_LABEL[statusOf(member)],
        String(member.price / 100),
        member.joinedOn,
        next ? next.on : '',
        usage ? String(usage.used) : '',
        usage?.left !== null && usage ? String(usage.left) : 'Unlimited',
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
      {/* ---------- numbers ---------- */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Members', value: String(current.length), hint: counts.trial > 0 ? `${counts.trial} on a free trial · ${joinedThisMonth} joined in 30 days` : `${joinedThisMonth} joined in the last 30 days` },
          { label: 'Recurring each month', value: formatCurrency(monthly, currency), hint: `From ${plural(plans.length, 'plan')}` },
          { label: 'Checked in today', value: String(todayVisits.length), hint: todayVisits.length > 0 ? `Latest: ${todayVisits[todayVisits.length - 1].member.name.split(' ')[0]}` : 'Nobody yet' },
          { label: 'Need attention', value: String(counts.past_due + members.filter((member) => statusOf(member) === 'cancelling').length), hint: `${counts.past_due} card ${counts.past_due === 1 ? 'problem' : 'problems'} · ${members.filter((member) => statusOf(member) === 'cancelling').length} ending`, tone: counts.past_due > 0 },
        ].map((tile) => (
          <div key={tile.label} className="rounded-2xl border border-line bg-surface px-4 py-3.5">
            <p className="text-xs font-medium text-muted">{tile.label}</p>
            <p className={cn('mt-1 font-display text-2xl font-semibold tabular-nums', tile.tone && 'text-danger')}>{tile.value}</p>
            <p className="truncate text-xs text-subtle">{tile.hint}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<Tab>
          label="Section"
          value={tab}
          onValueChange={setTab}
          options={[
            { value: 'today', label: 'Today', icon: LogIn, count: todayVisits.length },
            { value: 'members', label: 'Members', icon: Users, count: current.length },
            { value: 'plans', label: 'Plans', icon: Sparkles, count: plans.length },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          {tab === 'plans' ? (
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
          ) : (
            <>
              {tab === 'members' ? (
                <Button variant="secondary" size="sm" leftIcon={<Download />} disabled={shown.length === 0} onClick={exportCsv}>
                  Export
                </Button>
              ) : null}
              <Button size="sm" leftIcon={<UserPlus />} disabled={plans.length === 0} onClick={() => setAdding({ guest: null })}>
                Add a member
              </Button>
            </>
          )}
        </div>
      </div>

      {plans.length === 0 && tab !== 'plans' ? (
        <EmptyState
          title="No plans yet"
          description="Make your first plan: a gym membership, weekly lessons, unlimited classes or an academy term. Start from an example and change anything."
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
      ) : tab === 'today' ? (
        <TodayDesk plans={plans} members={members} todayKey={todayKey} statusOf={statusOf} onOpen={setOpenId} onCheckIn={checkIn} />
      ) : tab === 'members' ? (
        <Card>
          <CardHeader className="flex flex-col gap-3">
            <Segmented<Filter>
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
              <Input className="sm:w-72" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, email, phone or parent" aria-label="Find a member" leftIcon={<Search />} />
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
      ) : (
        <PlansGrid
          tenantSlug={tenantSlug}
          plans={plans}
          members={members}
          currency={currency}
          todayKey={todayKey}
          onEdit={setEditing}
          onNew={() => setPicking(true)}
          onToggle={(plan) => {
            store.savePlan({ ...plan, active: !plan.active })
            toast.success(plan.active ? `${plan.name} is off sale` : `${plan.name} is on sale`)
          }}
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
        currency={currency}
        todayKey={todayKey}
        onClose={() => setOpenId(null)}
        onUpdate={(patch) => open && store.updateMember(open.id, patch)}
        onCheckIn={(what, guest) => open && checkIn(open, what, guest)}
        onUndoVisit={(visitId) => {
          if (!open) return
          store.undoVisit(open.id, visitId)
          toast('Check-in undone')
        }}
      />
      <TemplatePicker
        open={picking}
        todayKey={todayKey}
        onClose={() => setPicking(false)}
        onPick={(start) => {
          setPicking(false)
          setEditing(normalizePlan({ ...BLANK_PLAN, ...start, id: '' }))
        }}
      />
      {editing ? (
        <PlanEditor
          key={editing.id || 'new'}
          plan={editing}
          currency={currency}
          memberCount={editing.id ? membersOn(editing, members, todayKey).length : 0}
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
            const plan = planOf(member)
            toast.success(`${member.name} joined ${plan?.name ?? 'the plan'}`, {
              description: member.trialFrom ? `Free trial until ${dateWords(addDaysKey(member.startedOn, -1))}.` : `${formatCurrency(member.price + (plan?.joinFee ?? 0), currency)} charged.`,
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
   Today — the desk
   -------------------------------------------------------------------------- */

function TodayDesk({
  plans,
  members,
  todayKey,
  statusOf,
  onOpen,
  onCheckIn,
}: {
  plans: MembershipPlan[]
  members: Member[]
  todayKey: string
  statusOf: (member: Member) => ReturnType<typeof statusOn>
  onOpen: (id: string) => void
  onCheckIn: (member: Member, what: string) => void
}) {
  const [query, setQuery] = React.useState('')
  const q = query.trim().toLowerCase()
  const weekday = new Date(`${todayKey}T00:00:00Z`).getUTCDay()
  const found = q.length >= 2 ? members.filter((member) => statusOf(member) !== 'cancelled' && `${member.name} ${member.email} ${member.phone ?? ''} ${member.guardian ?? ''}`.toLowerCase().includes(q)).slice(0, 8) : []
  const sessions = plans
    .filter((plan) => plan.schedule.mode === 'timetable')
    .flatMap((plan) => timetable(plan.schedule.slots).filter((slot) => slot.day === weekday).map((slot) => ({ plan, slot })))
    .sort((a, b) => a.slot.from.localeCompare(b.slot.from))
  const visits = members.flatMap((member) => member.visits.filter((visit) => visit.on === todayKey).map((visit) => ({ member, visit }))).sort((a, b) => (b.visit.at ?? '').localeCompare(a.visit.at ?? ''))
  const defaultWhat = (plan: MembershipPlan | undefined) => {
    const slot = plan && plan.schedule.mode === 'timetable' ? timetable(plan.schedule.slots).find((entry) => entry.day === weekday) : undefined
    return slot ? `${slot.label || 'Session'} · ${clock(slot.from)}` : plan?.kind === 'access' ? 'Visit' : 'Session'
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-5">
        <Card>
          <CardContent className="flex flex-col gap-3 p-5">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <LogIn className="size-4 text-primary" aria-hidden="true" />
              Check someone in
            </p>
            <Input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Type a name, email, phone or parent’s name" aria-label="Find a member to check in" leftIcon={<Search />} size="lg" />
            {q.length >= 2 ? (
              found.length === 0 ? (
                <p className="px-1 py-3 text-sm text-muted">No current member matches “{query.trim()}”.</p>
              ) : (
                <ul className="flex list-none flex-col divide-y divide-line-subtle rounded-2xl border border-line p-0">
                  {found.map((member) => {
                    const plan = plans.find((entry) => entry.id === member.planId)
                    const problem = checkInProblem(member, plan, todayKey)
                    const usage = plan ? usageOf(member, plan, todayKey) : null
                    const here = member.visits.some((visit) => visit.on === todayKey && !visit.guest)
                    return (
                      <li key={member.id} className="flex items-center gap-3 px-3.5 py-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold text-white" style={{ background: PLAN_ACCENT[plan?.color ?? 'lagoon'] }}>
                          {initials(member.name)}
                        </span>
                        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onOpen(member.id)}>
                          <span className="block truncate text-sm font-medium">{member.name}</span>
                          <span className="block truncate text-xs text-subtle">
                            {plan?.name ?? 'Removed plan'}
                            {usage ? (usage.left === null ? ` · ${usage.used} this period` : ` · ${usage.left} of ${usage.allowed} left`) : ''}
                            {here ? ' · already in today' : ''}
                          </span>
                        </button>
                        {problem ? (
                          <span className="max-w-40 text-right text-xs font-medium text-warning">{problem}</span>
                        ) : (
                          <Button size="sm" leftIcon={<CheckCircle2 />} onClick={() => onCheckIn(member, defaultWhat(plan))}>
                            Check in
                          </Button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <p className="text-sm font-semibold">Checked in today</p>
          </CardHeader>
          <CardContent className="p-0">
            {visits.length === 0 ? (
              <p className="px-5 pb-6 text-sm text-muted">Nobody yet. Find a member above to check them in.</p>
            ) : (
              <ul className="flex list-none flex-col divide-y divide-line-subtle p-0">
                {visits.map(({ member, visit }) => {
                  const plan = plans.find((entry) => entry.id === member.planId)
                  return (
                    <li key={visit.id}>
                      <button type="button" onClick={() => onOpen(member.id)} className="flex w-full items-center gap-3 px-5 py-2.5 text-left hover:bg-surface-sunken">
                        <span className="w-16 shrink-0 text-xs text-subtle tabular-nums">{visit.at ? clock(visit.at) : ''}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{visit.guest ? `${visit.guest} (guest of ${member.name.split(' ')[0]})` : member.name}</span>
                          <span className="block truncate text-xs text-subtle">
                            {visit.what} · {plan?.name ?? ''}
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="h-fit">
        <CardHeader>
          <p className="flex items-center gap-2 text-sm font-semibold">
            <CalendarDays className="size-4 text-muted" aria-hidden="true" />
            {DAY_LONG[weekday]}’s sessions
          </p>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {sessions.length === 0 ? (
            <p className="text-sm text-muted">No timetabled sessions today.</p>
          ) : (
            sessions.map(({ plan, slot }) => {
              const label = `${slot.label || 'Session'} · ${clock(slot.from)}`
              const came = members.filter((member) => member.planId === plan.id && member.visits.some((visit) => visit.on === todayKey && visit.what === label)).length
              return (
                <div key={`${plan.id}-${slot.id}`} className="rounded-xl border border-line-subtle px-3.5 py-2.5">
                  <p className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium tabular-nums">
                      {clock(slot.from)}–{clock(slot.to)}
                    </span>
                    <span className="text-xs text-subtle">{plural(came, 'checked in', 'checked in')}</span>
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                    <span aria-hidden="true" className="size-2 rounded-full" style={{ background: PLAN_ACCENT[plan.color] }} />
                    {slot.label || 'Session'} · {plan.name}
                  </p>
                </div>
              )
            })
          )}
        </CardContent>
      </Card>
    </div>
  )
}

/* --------------------------------------------------------------------------
   Members list
   -------------------------------------------------------------------------- */

function MemberRow({ member, plan, currency, todayKey, onOpen }: { member: Member; plan: MembershipPlan | undefined; currency: CurrencyCode; todayKey: string; onOpen: () => void }) {
  const status = plan ? statusOn(member, plan, todayKey) : member.status
  const trialing = status === 'active' && onTrial(member, todayKey)
  const next = plan ? nextChargeOf(member, plan, todayKey) : null
  const usage = plan && status !== 'cancelled' ? usageOf(member, plan, todayKey) : null
  const unit = plan ? KIND_META[plan.kind].unit[1] : 'visits'
  return (
    <li>
      <button type="button" onClick={onOpen} className="grid w-full gap-x-4 gap-y-1 px-5 py-3.5 text-left transition-colors hover:bg-surface-sunken sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_9rem_8rem] sm:items-center">
        <span className="flex min-w-0 items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold text-white" style={{ background: PLAN_ACCENT[plan?.color ?? 'lagoon'] }}>
            {initials(member.name)}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{member.name}</span>
            <span className="block truncate text-xs text-subtle">{member.guardian ? `Parent: ${member.guardian}` : member.email}</span>
          </span>
        </span>
        <span className="min-w-0 text-sm">
          <span className="block truncate">{plan?.name ?? 'Removed plan'}</span>
          <span className="block truncate text-xs text-subtle">{priceLabel(member.price, member.every, currency)}</span>
        </span>
        <span className="min-w-0">
          {usage ? (
            usage.allowed === null ? (
              <span className="text-xs text-muted tabular-nums">
                {usage.used} {unit}, unlimited
              </span>
            ) : (
              <>
                <span className="text-xs text-muted tabular-nums">
                  {usage.left} of {usage.allowed} left
                </span>
                <Progress className="mt-1" size="sm" value={usage.used} max={Math.max(1, usage.allowed)} tone={usage.left === 0 ? 'warning' : 'primary'} aria-label={`${unit} used`} />
              </>
            )
          ) : null}
        </span>
        <span className="flex flex-col items-start gap-1 sm:items-end">
          <Badge variant={trialing ? 'info' : STATUS_VARIANT[status]} size="sm">
            {trialing ? 'Free trial' : STATUS_LABEL[status]}
          </Badge>
          <span className="text-xs text-subtle tabular-nums">{next ? `${next.retry ? 'Retry' : 'Next'} ${dateWords(next.on, false)}` : member.endsOn ? `${status === 'cancelled' ? 'Ended' : 'Ends'} ${dateWords(member.endsOn, false)}` : ''}</span>
        </span>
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
  currency,
  todayKey,
  onEdit,
  onNew,
  onToggle,
  onShowMembers,
}: {
  tenantSlug: string
  plans: MembershipPlan[]
  members: Member[]
  currency: CurrencyCode
  todayKey: string
  onEdit: (plan: MembershipPlan) => void
  onNew: () => void
  onToggle: (plan: MembershipPlan) => void
  onShowMembers: (plan: MembershipPlan) => void
}) {
  const copyLink = async (plan: MembershipPlan) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/book/${tenantSlug}/memberships?plan=${plan.id}`)
      toast.success('Link copied', { description: plan.visibility === 'link' ? 'Only people with this link can join.' : undefined })
    } catch {
      toast.error('Could not copy the link')
    }
  }
  return (
    <ul className="grid list-none gap-4 p-0 md:grid-cols-2 xl:grid-cols-3">
      {plans.map((plan) => {
        const on = membersOn(plan, members, todayKey)
        const income = on.filter((member) => statusOn(member, plan, todayKey) !== 'paused' && !onTrial(member, todayKey)).reduce((sum, member) => sum + monthlyOf(plan, member.price, member.every), 0)
        const Icon = KIND_ICON[plan.kind]
        const accent = PLAN_ACCENT[plan.color]
        return (
          <li key={plan.id}>
            <Card className={cn('flex h-full flex-col overflow-hidden p-0', !plan.active && 'opacity-80')}>
              <div className="relative aspect-[16/7] overflow-hidden" style={{ background: `color-mix(in oklab, ${accent} 16%, transparent)` }}>
                {plan.image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- links and uploaded photos of any size
                  <img src={plan.image} alt="" className="size-full object-cover" />
                ) : (
                  <span className="grid size-full place-items-center" style={{ color: accent }}>
                    <Icon className="size-9" aria-hidden="true" />
                  </span>
                )}
                <span className="absolute top-3 left-3 flex gap-1.5">
                  <Badge size="sm" className="border-transparent bg-black/55 text-white backdrop-blur-sm">
                    <Icon aria-hidden="true" />
                    {KIND_META[plan.kind].short}
                  </Badge>
                  {!plan.active ? <Badge size="sm">Off sale</Badge> : plan.visibility === 'link' ? <Badge size="sm" variant="info">Link only</Badge> : null}
                </span>
              </div>
              <div className="flex flex-1 flex-col p-5">
                <h3 className="font-display text-lg font-semibold [overflow-wrap:anywhere]">{plan.name}</h3>
                <p className="mt-0.5 text-sm text-muted">{plan.prices.map((price) => priceLabel(price.amount, price.every, currency)).join(' · ')}</p>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-subtle">
                  <CalendarDays className="size-3.5" aria-hidden="true" />
                  {scheduleSummary(plan)}
                </p>
                <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-surface-sunken p-3 text-sm">
                  <div>
                    <dt className="text-xs text-muted">Members</dt>
                    <dd className="font-semibold tabular-nums">
                      {on.length}
                      {plan.memberLimit > 0 ? <span className="font-normal text-subtle"> / {plan.memberLimit}</span> : null}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Each month</dt>
                    <dd className="font-semibold tabular-nums">{formatCurrency(income, currency)}</dd>
                  </div>
                </dl>
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                  <Button size="sm" variant="secondary" leftIcon={<Pencil />} onClick={() => onEdit(plan)}>
                    Edit
                  </Button>
                  <Button size="sm" variant="ghost" leftIcon={<Users />} onClick={() => onShowMembers(plan)}>
                    Members
                  </Button>
                  <Button size="sm" variant="ghost" aria-label={`Copy ${plan.name}’s link`} onClick={() => copyLink(plan)}>
                    <Link2 className="size-4" />
                  </Button>
                  <label className="ml-auto flex items-center gap-2 text-xs text-muted">
                    On sale
                    <Switch checked={plan.active} onCheckedChange={() => onToggle(plan)} aria-label={`${plan.name} on sale`} />
                  </label>
                </div>
              </div>
            </Card>
          </li>
        )
      })}
      <li>
        <button type="button" onClick={onNew} className="flex h-full min-h-64 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line text-muted transition-colors hover:border-line-strong hover:text-foreground">
          <Plus className="size-6" aria-hidden="true" />
          <span className="text-sm font-medium">New plan</span>
          <span className="max-w-56 text-center text-xs text-subtle">Gym, club, lessons, classes or an academy term</span>
        </button>
      </li>
    </ul>
  )
}

/* --------------------------------------------------------------------------
   Starting points
   -------------------------------------------------------------------------- */

function TemplatePicker({ open, todayKey, onClose, onPick }: { open: boolean; todayKey: string; onClose: () => void; onPick: (plan: Partial<MembershipPlan>) => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent size="lg">
        <DialogHeader divider>
          <DialogTitle>New plan</DialogTitle>
          <DialogDescription>Start from an example with sensible prices, schedule and policies, then change anything. Or start blank.</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-2 py-4 sm:grid-cols-2">
          {PLAN_TEMPLATES.map((template) => {
            const start = template.make(todayKey)
            const Icon = KIND_ICON[start.kind ?? 'access']
            return (
              <button key={template.id} type="button" onClick={() => onPick(template.make(todayKey))} className="flex gap-3 rounded-2xl border border-line p-4 text-left transition-colors hover:border-line-strong hover:bg-surface-sunken">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
                  <Icon className="size-4.5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{template.title}</span>
                  <span className="block text-xs text-muted">{template.suits}</span>
                </span>
              </button>
            )
          })}
          {(['access', 'classes', 'course'] as PlanKind[]).map((kind) => {
            const Icon = KIND_ICON[kind]
            return (
              <button key={kind} type="button" onClick={() => onPick({ kind, prices: [{ id: newId('price'), label: kind === 'course' ? 'Pay for the course' : 'Monthly', amount: 0, every: kind === 'course' ? 'once' : 'month' }], schedule: { mode: kind === 'access' ? 'anytime' : 'timetable', slots: [], startsOn: '', endsOn: '', note: '' } })} className="flex gap-3 rounded-2xl border border-dashed border-line p-4 text-left transition-colors hover:border-line-strong hover:bg-surface-sunken">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface-sunken text-muted">
                  <Icon className="size-4.5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">Blank: {KIND_META[kind].label.toLowerCase()}</span>
                  <span className="block text-xs text-muted">{KIND_META[kind].help}</span>
                </span>
              </button>
            )
          })}
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
