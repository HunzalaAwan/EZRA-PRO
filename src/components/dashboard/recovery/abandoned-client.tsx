'use client'

import * as React from 'react'
import Link from 'next/link'
import {
  ArrowUpRight,
  BadgePercent,
  Check,
  CircleCheck,
  Clock,
  Copy,
  CreditCard,
  Mail,
  MailOpen,
  Monitor,
  MoreHorizontal,
  MousePointerClick,
  Send,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Trophy,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react'

import { ACTIVITY_COLOR_VAR } from '@/components/charts/chart-container'
import { RadialGauge } from '@/components/charts/radial-gauge'
import { Sparkline } from '@/components/charts/sparkline'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DataTable, type DataTableColumn, type DataTableSort } from '@/components/ui/data-table'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { SearchInput } from '@/components/ui/search-input'
import { Segmented } from '@/components/ui/segmented'
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { toast } from '@/components/ui/toaster'
import {
  ABANDONED_STAGE_LABEL,
  ABANDONED_STATUS_META,
  LOST_REASON_LABEL,
  RECOVERED_BY_LABEL,
  RECOVERY_EMAILS,
  nextRecoveryEmail,
  type AbandonedCheckout,
  type AbandonedStage,
  type AbandonedStatus,
  type RecoveredBy,
} from '@/lib/data/abandoned'
import { cn, formatCurrency, formatDateShort, formatDateTime, formatNumber, formatRelative, formatTime } from '@/lib/utils'
import type { CurrencyCode } from '@/types'

import { RecoveryAutomationCard } from './recovery-automation-card'

/* ==========================================================================
   <AbandonedClient> — abandoned carts and what the follow-up brings back.

   Top: the money recovered and the recovery rate. Then what each of the
   automation's three emails does (sent, opened, clicked, booked), and where
   people leave checkout. Below, every cart with its email trail; a click
   opens the full timeline. Actions apply in memory in the demo.
   ========================================================================== */

type View = 'all' | 'active' | 'recovered' | 'lost'

const VIEW_OF: Record<AbandonedStatus, Exclude<View, 'all'>> = { open: 'active', reminded: 'active', recovered: 'recovered', expired: 'lost' }

const STAGE_ICON: Record<AbandonedStage, LucideIcon> = { details: UserRound, payment: CreditCard, declined: X }

const DAY = 86_400_000
const WINDOW_DAYS = 30

const name = (row: AbandonedCheckout) => `${row.customer.firstName} ${row.customer.lastName}`
const active = (row: AbandonedCheckout) => row.status === 'open' || row.status === 'reminded'
const pct = (part: number, whole: number) => (whole === 0 ? 0 : Math.round((part / whole) * 100))
const plural = (n: number, one: string, many = `${one}s`) => `${formatNumber(n)} ${n === 1 ? one : many}`

export interface AbandonedClientProps {
  rows: AbandonedCheckout[]
  currency: CurrencyCode
  nowIso: string
  tenant: { id: string; slug: string }
  activities: { slug: string; name: string }[]
  recoveryDiscountPercent: number
}

export function AbandonedClient({ rows: initialRows, currency, nowIso, tenant, activities, recoveryDiscountPercent }: AbandonedClientProps) {
  const now = React.useMemo(() => new Date(nowIso), [nowIso])
  const [rows, setRows] = React.useState(initialRows)
  const [view, setView] = React.useState<View>('all')
  const [by, setBy] = React.useState<RecoveredBy | null>(null)
  const [stage, setStage] = React.useState<AbandonedStage | null>(null)
  const [query, setQuery] = React.useState('')
  const [sort, setSort] = React.useState<DataTableSort>({ id: 'abandoned', dir: 'desc' })
  const [selectedIds, setSelectedIds] = React.useState<string[]>([])
  const [openId, setOpenId] = React.useState<string | null>(null)
  const money = React.useCallback((value: number, compact = false) => formatCurrency(value, currency, compact ? { compact: true } : undefined), [currency])

  /* ---------- numbers ---------- */

  const stats = React.useMemo(() => {
    const recovered = rows.filter((row) => row.status === 'recovered')
    const lost = rows.filter((row) => row.status === 'expired')
    const live = rows.filter(active)
    const sum = (list: AbandonedCheckout[], pick: (row: AbandonedCheckout) => number) => list.reduce((total, row) => total + pick(row), 0)
    const revenueOf = (keys: RecoveredBy[]) => sum(recovered.filter((row) => row.recoveredBy && keys.includes(row.recoveredBy)), (row) => row.recoveredTotal ?? row.total)

    // Recovered money per day, oldest first, for the trend line.
    const start = now.getTime() - (WINDOW_DAYS - 1) * DAY
    const daily = Array.from({ length: WINDOW_DAYS }, () => 0)
    const leftDaily = Array.from({ length: WINDOW_DAYS }, () => 0)
    for (const row of rows) {
      const left = Math.floor((new Date(row.abandonedAt).getTime() - start) / DAY)
      if (left >= 0 && left < WINDOW_DAYS) leftDaily[left]++
      if (!row.recoveredAt) continue
      const back = Math.floor((new Date(row.recoveredAt).getTime() - start) / DAY)
      if (back >= 0 && back < WINDOW_DAYS) daily[back] += (row.recoveredTotal ?? row.total) / 100
    }
    const cumulative = daily.reduce<number[]>((out, value) => [...out, (out[out.length - 1] ?? 0) + value], [])

    const emails = RECOVERY_EMAILS.map((plan) => {
      const sent = rows.filter((row) => row.emails.some((email) => email.step === plan.step))
      const opened = sent.filter((row) => row.emails.some((email) => email.step === plan.step && email.openedAt))
      const clicked = sent.filter((row) => row.emails.some((email) => email.step === plan.step && email.clickedAt))
      const booked = recovered.filter((row) => row.recoveredBy === plan.key)
      return { ...plan, sent: sent.length, opened: opened.length, clicked: clicked.length, booked: booked.length, revenue: revenueOf([plan.key]) }
    })
    const best = emails.reduce((top, email) => (email.revenue > top.revenue ? email : top), emails[0])

    const stages = (['details', 'payment', 'declined'] as const).map((key) => {
      const list = rows.filter((row) => row.stage === key)
      const back = list.filter((row) => row.status === 'recovered')
      const closed = list.filter((row) => row.status === 'recovered' || row.status === 'expired')
      return { key, count: list.length, value: sum(list, (row) => row.total), recovered: back.length, rate: pct(back.length, closed.length) }
    })

    const closed = recovered.length + lost.length
    return {
      total: rows.length,
      totalValue: sum(rows, (row) => row.total),
      recovered: recovered.length,
      recoveredRevenue: revenueOf(['email_1', 'email_2', 'email_3', 'own', 'team']),
      fromEmails: revenueOf(['email_1', 'email_2', 'email_3']),
      fromEmailsCount: recovered.filter((row) => row.recoveredBy?.startsWith('email_')).length,
      own: revenueOf(['own']),
      team: revenueOf(['team']),
      rate: pct(recovered.length, closed),
      live: live.length,
      liveValue: sum(live, (row) => row.total),
      lost: lost.length,
      lostValue: sum(lost, (row) => row.total),
      emailsSent: sum(rows, (row) => row.emails.length),
      codesUsed: recovered.filter((row) => row.codeUsed).length,
      cumulative,
      leftDaily,
      emails,
      best,
      stages,
    }
  }, [rows, now])

  /* ---------- filter and sort ---------- */

  const filtered = React.useMemo(() => {
    const needle = query.trim().toLowerCase()
    return rows.filter((row) => {
      if (view !== 'all' && VIEW_OF[row.status] !== view) return false
      if (by && row.recoveredBy !== by) return false
      if (stage && row.stage !== stage) return false
      if (!needle) return true
      return name(row).toLowerCase().includes(needle) || row.customer.email.toLowerCase().includes(needle) || row.activity.name.toLowerCase().includes(needle)
    })
  }, [rows, view, by, stage, query])

  const sorted = React.useMemo(() => {
    const dir = sort.dir === 'asc' ? 1 : -1
    return [...filtered].sort((a, b) => {
      switch (sort.id) {
        case 'guest':
          return name(a).localeCompare(name(b)) * dir
        case 'cart':
          return a.departure.startsAt.localeCompare(b.departure.startsAt) * dir
        case 'total':
          return (a.total - b.total) * dir
        case 'journey':
          return (a.emails.length - b.emails.length) * dir
        default:
          return a.abandonedAt.localeCompare(b.abandonedAt) * dir
      }
    })
  }, [filtered, sort])

  const counts = React.useMemo(
    () => ({
      all: rows.length,
      active: rows.filter(active).length,
      recovered: rows.filter((row) => row.status === 'recovered').length,
      lost: rows.filter((row) => row.status === 'expired').length,
    }),
    [rows],
  )

  /* ---------- actions ---------- */

  const update = React.useCallback((ids: string[], change: (row: AbandonedCheckout) => AbandonedCheckout) => setRows((current) => current.map((row) => (ids.includes(row.id) ? change(row) : row))), [])

  const remind = React.useCallback(
    (ids: string[], discount = false) => {
      const stamp = now.toISOString()
      update(ids, (row) =>
        active(row)
          ? { ...row, status: 'reminded', manualReminders: row.manualReminders + 1, remindersSent: row.remindersSent + 1, lastReminderAt: stamp, discountPercent: discount ? recoveryDiscountPercent : row.discountPercent }
          : row,
      )
      const what = discount ? `${recoveryDiscountPercent}% off` : 'a reminder'
      toast.success(ids.length === 1 ? `Sent ${what}` : `Sent ${what} to ${ids.length} guests`, { description: 'The link reopens their checkout with the same spots.' })
      setSelectedIds([])
    },
    [now, recoveryDiscountPercent, update],
  )

  const recover = React.useCallback(
    (ids: string[]) => {
      update(ids, (row) => ({ ...row, status: 'recovered', recoveredAt: now.toISOString(), recoveredBy: 'team', recoveredTotal: row.total, lostReason: null }))
      toast.success(ids.length === 1 ? 'Marked as recovered' : `${ids.length} marked as recovered`)
      setSelectedIds([])
    },
    [now, update],
  )

  const dismiss = React.useCallback(
    (ids: string[]) => {
      update(ids, (row) => ({ ...row, status: 'expired', lostReason: 'dismissed' }))
      toast(ids.length === 1 ? 'Dismissed' : `${ids.length} dismissed`, { description: 'No more emails go to them, and their spots go back on sale.' })
      setSelectedIds([])
    },
    [update],
  )

  const copyLink = React.useCallback(async (row: AbandonedCheckout) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${row.checkoutUrl}`)
      toast.success('Checkout link copied')
    } catch {
      toast.error('Could not copy the link')
    }
  }, [])

  const selectedActive = selectedIds.filter((id) => {
    const row = rows.find((entry) => entry.id === id)
    return row ? active(row) : false
  })

  const showBy = (key: RecoveredBy) => {
    const same = by === key
    setBy(same ? null : key)
    setView(same ? 'all' : 'recovered')
    document.getElementById('carts')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const showStage = (key: AbandonedStage) => {
    setStage(stage === key ? null : key)
    document.getElementById('carts')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  /* ---------- columns ---------- */

  const columns = React.useMemo<DataTableColumn<AbandonedCheckout>[]>(
    () => [
      {
        id: 'guest',
        header: 'Guest',
        sortable: true,
        cell: (row) => (
          <span className="flex min-w-[10rem] max-w-[15rem] items-center gap-2.5">
            <Avatar name={name(row)} src={row.customer.avatarUrl} size="sm" />
            <span className="min-w-0">
              <span className="block truncate text-[0.8125rem] font-medium text-foreground">{name(row)}</span>
              <span className="block truncate text-xs text-subtle">{row.customer.email}</span>
            </span>
          </span>
        ),
      },
      {
        id: 'cart',
        header: 'In their cart',
        sortable: true,
        hideBelow: 'lg',
        cell: (row) => (
          <span className="flex min-w-[10rem] max-w-[16rem] items-center gap-2.5">
            <span aria-hidden="true" className="h-8 w-1 shrink-0 rounded-full" style={{ background: ACTIVITY_COLOR_VAR[row.activity.colorKey] }} />
            <span className="min-w-0">
              <span className="block truncate text-[0.8125rem] text-foreground">{row.activity.name}</span>
              <span className="block truncate text-xs text-subtle tabular-nums">
                {formatDateShort(row.departure.startsAt)} · {formatTime(row.departure.startsAt)} · {plural(row.partySize, 'guest')}
              </span>
            </span>
          </span>
        ),
      },
      {
        id: 'total',
        header: 'Value',
        sortable: true,
        align: 'right',
        numeric: true,
        width: '6rem',
        defaultSortDir: 'desc',
        cell: (row) => (
          <span className="flex flex-col items-end tabular-nums">
            <span className={cn('text-[0.8125rem]', row.status === 'expired' ? 'text-subtle line-through decoration-line-strong' : 'text-foreground')}>{money(row.total)}</span>
            {row.codeUsed ? <span className="text-[0.6875rem] text-success">paid {money(row.recoveredTotal ?? row.total)}</span> : null}
          </span>
        ),
      },
      {
        id: 'journey',
        header: 'Follow-up',
        sortable: true,
        width: '15rem',
        cell: (row) => <Journey row={row} now={now} money={money} />,
      },
      {
        id: 'abandoned',
        header: 'Left',
        sortable: true,
        defaultSortDir: 'desc',
        width: '8.5rem',
        hideBelow: 'xl',
        cell: (row) => {
          const Icon = row.device === 'phone' ? Smartphone : Monitor
          return (
            <span className="flex flex-col">
              <span className="whitespace-nowrap text-[0.8125rem] text-muted">{formatRelative(row.abandonedAt, now)}</span>
              <span className="inline-flex items-center gap-1 text-xs text-subtle">
                <Icon className="size-3" aria-hidden="true" />
                {ABANDONED_STAGE_LABEL[row.stage].replace('Left at ', 'at ')}
              </span>
            </span>
          )
        },
      },
      {
        id: 'actions',
        header: <span className="sr-only">Actions</span>,
        align: 'right',
        width: '3rem',
        cellClassName: 'pl-0',
        cell: (row) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton variant="ghost" size="xs" aria-label={`Actions for ${name(row)}`} onClick={(event) => event.stopPropagation()}>
                <MoreHorizontal />
              </IconButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" onClick={(event) => event.stopPropagation()}>
              <DropdownMenuLabel>
                {money(row.total)} · {row.activity.name}
              </DropdownMenuLabel>
              {active(row) ? (
                <>
                  <DropdownMenuItem onSelect={() => remind([row.id])}>
                    <Mail />
                    Send a reminder now
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => remind([row.id], true)}>
                    <BadgePercent />
                    Send {recoveryDiscountPercent}% off now
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              ) : null}
              <DropdownMenuItem onSelect={() => copyLink(row)}>
                <Copy />
                Copy checkout link
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/dashboard/customers/${row.customer.id}`}>
                  <ArrowUpRight />
                  Open guest profile
                </Link>
              </DropdownMenuItem>
              {active(row) ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => recover([row.id])}>
                    <Check />
                    Mark as recovered
                  </DropdownMenuItem>
                  <DropdownMenuItem tone="danger" onSelect={() => dismiss([row.id])}>
                    <X />
                    Stop following up
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ),
      },
    ],
    [now, money, recoveryDiscountPercent, remind, recover, dismiss, copyLink],
  )

  const opened = rows.find((row) => row.id === openId) ?? null
  const filtersOn = view !== 'all' || by !== null || stage !== null || query.trim() !== ''
  const maxStage = Math.max(1, ...stats.stages.map((entry) => entry.count))

  return (
    <div className="flex flex-col gap-6">
      {/* ---------- hero: what came back ---------- */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="relative min-w-0 overflow-hidden p-0">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_0%_0%,color-mix(in_oklab,var(--success)_14%,transparent),transparent_60%)]" />
          <div className="relative grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_auto]">
            <div className="flex min-w-0 flex-col">
              <p className="inline-flex items-center gap-2 text-[0.8125rem] font-medium text-success">
                <Sparkles className="size-4" aria-hidden="true" />
                Recovered in the last {WINDOW_DAYS} days
              </p>
              <p className="mt-2 font-display text-[2.75rem] leading-none font-semibold tracking-tight text-foreground tabular-nums sm:text-5xl">{money(stats.recoveredRevenue)}</p>
              <p className="mt-2 text-sm text-muted">
                {plural(stats.recovered, 'cart')} came back out of {plural(stats.total, 'abandoned cart')} worth {money(stats.totalValue, true)}.
              </p>
              <div className="mt-5 -mx-1">
                <Sparkline values={stats.cumulative} width={560} height={64} color="var(--success)" fill showLastDot strokeWidth={2} className="h-16 w-full max-w-full" ariaLabel={`Money recovered, adding up over the last ${WINDOW_DAYS} days`} />
              </div>
              <dl className="mt-5 grid grid-cols-3 gap-3">
                <HeroSplit label="From the emails" value={money(stats.fromEmails, true)} hint={plural(stats.fromEmailsCount, 'booking')} tone="bg-success" />
                <HeroSplit label="On their own" value={money(stats.own, true)} hint="before any email" tone="bg-info" />
                <HeroSplit label="By your team" value={money(stats.team, true)} hint="after a personal follow-up" tone="bg-primary" />
              </dl>
            </div>
            <div className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-line-subtle bg-surface/70 px-6 py-4 backdrop-blur-sm">
              <RadialGauge value={stats.rate} size={160} label="Recovery rate" sublabel="of carts that closed" thresholds={{ warning: 20, good: 35 }} ariaLabel={`Recovery rate ${stats.rate}%`} />
            </div>
          </div>
          <div className="relative grid grid-cols-2 border-t border-line-subtle sm:grid-cols-4">
            <Tile icon={Clock} label="Still in follow-up" value={formatNumber(stats.live)} hint={`${money(stats.liveValue, true)} to win back`} onClick={() => { setView('active'); setBy(null) }} />
            <Tile icon={Send} label="Emails sent" value={formatNumber(stats.emailsSent)} hint={`${formatNumber(stats.codesUsed)} booked with a code`} />
            <Tile icon={CircleCheck} label="Recovered" value={formatNumber(stats.recovered)} hint={`${stats.rate}% of closed carts`} onClick={() => { setView('recovered'); setBy(null) }} />
            <Tile icon={X} label="Lost" value={formatNumber(stats.lost)} hint={`${money(stats.lostValue, true)} not recovered`} onClick={() => { setView('lost'); setBy(null) }} />
          </div>
        </Card>

        <RecoveryAutomationCard tenant={tenant} nowIso={nowIso} activities={activities} />
      </div>

      {/* ---------- the emails, side by side ---------- */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="min-w-0 p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-foreground">What each email brings back</h2>
              <p className="mt-0.5 text-[0.8125rem] text-muted">Sent, opened, clicked and booked, for each step of the follow-up. Click one to see those guests.</p>
            </div>
          </div>
          <ol className="mt-5 grid gap-3 md:grid-cols-3">
            {stats.emails.map((email) => {
              const isBest = email.key === stats.best.key && email.revenue > 0
              const on = by === email.key
              return (
                <li key={email.key}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => showBy(email.key)}
                    className={cn(
                      'group flex h-full w-full flex-col rounded-2xl border p-4 text-left transition-[border-color,background-color,box-shadow] duration-200',
                      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                      on ? 'border-primary/60 bg-primary-soft/40' : 'border-line bg-surface hover:border-line-strong hover:shadow-sm',
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2">
                        <span className="grid size-7 place-items-center rounded-full bg-surface-sunken text-xs font-semibold text-foreground tabular-nums">{email.step}</span>
                        <span className="text-sm font-semibold text-foreground">{email.name}</span>
                      </span>
                      {isBest ? (
                        <Badge variant="success" size="sm">
                          <Trophy aria-hidden="true" />
                          Best
                        </Badge>
                      ) : email.offer ? (
                        <Badge variant="warning" size="sm">
                          <BadgePercent aria-hidden="true" />
                          Code
                        </Badge>
                      ) : null}
                    </span>
                    <span className="mt-1 text-xs text-subtle">{email.when}</span>
                    <span className="mt-4 flex items-baseline gap-2">
                      <span className="font-display text-2xl leading-none font-semibold text-foreground tabular-nums">{money(email.revenue, true)}</span>
                      <span className="text-xs text-muted">from {plural(email.booked, 'booking')}</span>
                    </span>
                    <span className="mt-4 flex flex-col gap-2">
                      <Meter icon={Mail} label="Sent" value={email.sent} of={email.sent} tone="bg-line-strong" />
                      <Meter icon={MailOpen} label="Opened" value={email.opened} of={email.sent} tone="bg-info" />
                      <Meter icon={MousePointerClick} label="Clicked" value={email.clicked} of={email.sent} tone="bg-primary" />
                      <Meter icon={CircleCheck} label="Booked" value={email.booked} of={email.sent} tone="bg-success" />
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </Card>

        {/* ---------- where they leave ---------- */}
        <Card className="h-fit p-5 sm:p-6">
          <h2 className="text-base font-semibold text-foreground">Where they leave</h2>
          <p className="mt-0.5 text-[0.8125rem] text-muted">The checkout step they stopped at, and how many came back.</p>
          <ul className="mt-5 flex flex-col gap-2">
            {stats.stages.map((entry) => {
              const Icon = STAGE_ICON[entry.key]
              const on = stage === entry.key
              return (
                <li key={entry.key}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => showStage(entry.key)}
                    className={cn(
                      'w-full rounded-xl border px-3 py-2.5 text-left transition-colors',
                      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                      on ? 'border-primary/60 bg-primary-soft/40' : 'border-transparent hover:bg-surface-sunken',
                    )}
                  >
                    <span className="flex items-center justify-between gap-2 text-[0.8125rem]">
                      <span className="inline-flex items-center gap-2 font-medium text-foreground">
                        <Icon className="size-3.5 text-muted" aria-hidden="true" />
                        {ABANDONED_STAGE_LABEL[entry.key].replace('Left at ', 'At ')}
                      </span>
                      <span className="text-muted tabular-nums">{formatNumber(entry.count)}</span>
                    </span>
                    <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-surface-sunken">
                      <span className="block h-full rounded-full bg-warning" style={{ width: `${(entry.count / maxStage) * 100}%` }} />
                    </span>
                    <span className="mt-1.5 flex justify-between text-xs text-subtle tabular-nums">
                      <span>{money(entry.value, true)} in carts</span>
                      <span className={cn(entry.rate >= 35 && 'text-success')}>{entry.rate}% came back</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-surface-sunken px-3 py-2.5">
            <span className="text-xs text-muted">Carts left, last {WINDOW_DAYS} days</span>
            <Sparkline values={stats.leftDaily} width={110} height={24} color="var(--warning)" ariaLabel="Carts left per day" />
          </div>
        </Card>
      </div>

      {/* ---------- every cart ---------- */}
      <Card id="carts" className="min-w-0 scroll-mt-6 p-0">
        <div className="flex flex-col gap-3 border-b border-line-subtle px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <Segmented<View>
              size="sm"
              label="Show carts"
              options={[
                { value: 'all', label: 'All', count: counts.all },
                { value: 'active', label: 'In follow-up', count: counts.active },
                { value: 'recovered', label: 'Recovered', count: counts.recovered },
                { value: 'lost', label: 'Lost', count: counts.lost },
              ]}
              value={view}
              onValueChange={(next) => {
                setView(next)
                if (next !== 'recovered') setBy(null)
              }}
            />
            <SearchInput value={query} onValueChange={setQuery} placeholder="Search guest, email or activity…" size="sm" aria-label="Search abandoned carts" fieldClassName="w-full sm:w-60" />
            {by ? (
              <Badge variant="primary" size="md">
                Recovered by {RECOVERED_BY_LABEL[by]}
                <button type="button" aria-label="Clear" onClick={() => setBy(null)} className="-mr-1 rounded-full p-0.5 hover:bg-primary/10">
                  <X className="size-3" />
                </button>
              </Badge>
            ) : null}
            {stage ? (
              <Badge variant="warning" size="md">
                {ABANDONED_STAGE_LABEL[stage]}
                <button type="button" aria-label="Clear" onClick={() => setStage(null)} className="-mr-1 rounded-full p-0.5 hover:bg-warning/10">
                  <X className="size-3" />
                </button>
              </Badge>
            ) : null}
            {filtersOn ? (
              <Button variant="ghost" size="xs" onClick={() => { setView('all'); setBy(null); setStage(null); setQuery('') }}>
                Clear all
              </Button>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {selectedActive.length > 0 ? (
              <>
                <Button size="sm" leftIcon={<Send />} onClick={() => remind(selectedActive)}>
                  Remind {selectedActive.length}
                </Button>
                <Button size="sm" variant="secondary" leftIcon={<BadgePercent />} onClick={() => remind(selectedActive, true)}>
                  Send {recoveryDiscountPercent}% off
                </Button>
              </>
            ) : (
              <p className="hidden text-xs text-subtle tabular-nums sm:block">{sorted.length === 0 ? 'None' : plural(sorted.length, 'cart')}</p>
            )}
          </div>
        </div>

        <div className="hidden md:block">
          <DataTable
            columns={columns}
            rows={sorted}
            getRowId={(row) => row.id}
            sort={sort}
            onSortChange={setSort}
            selectable
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
            onRowClick={(row) => setOpenId(row.id)}
            getRowClassName={(row) => (row.status === 'recovered' ? 'bg-success-soft/30' : undefined)}
            stickyHeader
            ariaLabel="Abandoned carts"
            empty={
              <EmptyState
                variant="no-results"
                size="sm"
                icon={ShoppingCart}
                title={rows.length === 0 ? 'No abandoned carts' : 'Nothing matches those filters'}
                description={rows.length === 0 ? 'Everyone who started checkout in the last 30 days paid.' : 'Try another view, or search by guest or activity.'}
              />
            }
          />
        </div>

        {/* ---------- phone ---------- */}
        <div className="md:hidden">
          {sorted.length === 0 ? (
            <div className="p-4">
              <EmptyState variant="no-results" size="sm" icon={ShoppingCart} title="Nothing matches" description="Try another view or search term." />
            </div>
          ) : (
            <ul className="divide-y divide-line-subtle">
              {sorted.map((row) => (
                <li key={row.id}>
                  <button type="button" onClick={() => setOpenId(row.id)} className="flex w-full items-start gap-3 px-4 py-3 text-left">
                    <Avatar name={name(row)} src={row.customer.avatarUrl} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-medium text-foreground">{name(row)}</span>
                        <span className="shrink-0 text-sm text-foreground tabular-nums">{money(row.total)}</span>
                      </span>
                      <span className="block truncate text-xs text-subtle">
                        {row.activity.name} · {formatDateShort(row.departure.startsAt)} · {formatRelative(row.abandonedAt, now)}
                      </span>
                      <span className="mt-2 block">
                        <Journey row={row} now={now} money={money} />
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <CartSheet
        row={opened}
        now={now}
        money={money}
        discount={recoveryDiscountPercent}
        onClose={() => setOpenId(null)}
        onRemind={(discount) => opened && remind([opened.id], discount)}
        onRecover={() => opened && recover([opened.id])}
        onDismiss={() => opened && dismiss([opened.id])}
        onCopy={() => opened && copyLink(opened)}
      />
    </div>
  )
}

/* ==========================================================================
   Pieces
   ========================================================================== */

function HeroSplit({ label, value, hint, tone }: { label: string; value: string; hint: string; tone: string }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 truncate text-xs text-muted">
        <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', tone)} />
        {label}
      </dt>
      <dd className="mt-1 text-lg font-semibold text-foreground tabular-nums">{value}</dd>
      <dd className="truncate text-xs text-subtle">{hint}</dd>
    </div>
  )
}

function Tile({ icon: Icon, label, value, hint, onClick }: { icon: LucideIcon; label: string; value: string; hint: string; onClick?: () => void }) {
  const body = (
    <>
      <span className="flex items-center gap-1.5 text-xs text-muted">
        <Icon className="size-3.5" aria-hidden="true" />
        {label}
      </span>
      <span className="mt-1.5 text-xl font-semibold text-foreground tabular-nums">{value}</span>
      <span className="mt-0.5 truncate text-xs text-subtle">{hint}</span>
    </>
  )
  const base = 'flex min-w-0 flex-col px-5 py-4 text-left [&:not(:last-child)]:border-r border-line-subtle max-sm:[&:nth-child(2)]:border-r-0 max-sm:[&:nth-child(-n+2)]:border-b'
  return onClick ? (
    <button type="button" onClick={onClick} className={cn(base, 'transition-colors hover:bg-surface-sunken/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary')}>
      {body}
    </button>
  ) : (
    <div className={base}>{body}</div>
  )
}

function Meter({ icon: Icon, label, value, of, tone }: { icon: LucideIcon; label: string; value: number; of: number; tone: string }) {
  const share = pct(value, of)
  return (
    <span className="grid grid-cols-[5.25rem_minmax(0,1fr)_3.5rem] items-center gap-2 text-xs">
      <span className="inline-flex items-center gap-1.5 text-muted">
        <Icon className="size-3.5" aria-hidden="true" />
        {label}
      </span>
      <span className="h-1.5 overflow-hidden rounded-full bg-surface-sunken">
        <span className={cn('block h-full rounded-full transition-[width] duration-500', tone)} style={{ width: `${of === 0 ? 0 : share}%` }} />
      </span>
      <span className="text-right text-foreground tabular-nums">
        {formatNumber(value)}
        {label !== 'Sent' ? <span className="text-subtle"> · {share}%</span> : null}
      </span>
    </span>
  )
}

/* ---------- the email trail on one cart ---------- */

type PipState = 'waiting' | 'due' | 'sent' | 'opened' | 'clicked' | 'booked' | 'skipped'

const PIP_STYLE: Record<PipState, string> = {
  waiting: 'border-dashed border-line-strong text-faint',
  due: 'border-warning/60 bg-warning-soft text-warning',
  sent: 'border-line-strong bg-surface-sunken text-muted',
  opened: 'border-info/40 bg-info-soft text-info',
  clicked: 'border-primary/40 bg-primary-soft text-primary',
  booked: 'border-success/50 bg-success text-white',
  skipped: 'border-line-subtle text-faint opacity-50',
}

const PIP_ICON: Record<PipState, LucideIcon> = {
  waiting: Mail,
  due: Clock,
  sent: Mail,
  opened: MailOpen,
  clicked: MousePointerClick,
  booked: Check,
  skipped: Mail,
}

function pipsOf(row: AbandonedCheckout, now: Date): { step: 1 | 2 | 3; state: PipState; tip: string }[] {
  const next = nextRecoveryEmail(row)
  return RECOVERY_EMAILS.map((plan) => {
    const email = row.emails.find((entry) => entry.step === plan.step)
    const title = `Email ${plan.step} · ${plan.name}`
    if (email) {
      if (row.recoveredBy === plan.key) return { step: plan.step, state: 'booked', tip: `${title}: booked after it` }
      if (email.clickedAt) return { step: plan.step, state: 'clicked', tip: `${title}: clicked ${formatRelative(email.clickedAt, now)}` }
      if (email.openedAt) return { step: plan.step, state: 'opened', tip: `${title}: opened ${formatRelative(email.openedAt, now)}` }
      return { step: plan.step, state: 'sent', tip: `${title}: sent ${formatRelative(email.sentAt, now)}, not opened` }
    }
    if (next && next.step === plan.step) return { step: plan.step, state: 'due', tip: `${title}: goes ${formatRelative(next.dueAt, now)}` }
    if (active(row)) return { step: plan.step, state: 'waiting', tip: `${title}: later, if they still haven’t booked` }
    return { step: plan.step, state: 'skipped', tip: `${title}: not sent` }
  })
}

function Journey({ row, now, money }: { row: AbandonedCheckout; now: Date; money: (value: number, compact?: boolean) => string }) {
  const pips = pipsOf(row, now)
  const next = nextRecoveryEmail(row)
  let line: React.ReactNode
  if (row.status === 'recovered') {
    line = (
      <span className="font-medium text-success">
        {row.recoveredBy && row.recoveredBy.startsWith('email_') ? `Booked from ${RECOVERED_BY_LABEL[row.recoveredBy]}` : row.recoveredBy === 'own' ? 'Came back on their own' : 'Booked after your follow-up'}
        {row.codeUsed ? ' · used code' : ''}
      </span>
    )
  } else if (row.status === 'expired') line = <span className="text-subtle">{row.lostReason ? LOST_REASON_LABEL[row.lostReason] : 'Lost'}</span>
  else if (next) line = <span className="text-muted">Email {next.step} {formatRelative(next.dueAt, now)}</span>
  else line = <span className="text-muted">All 3 emails sent · waiting</span>

  return (
    <span className="flex min-w-0 flex-col gap-1">
      <span className="flex items-center gap-1" role="list" aria-label="Follow-up emails">
        {row.recoveredBy === 'own' ? (
          <SimpleTooltip label={`Came back on their own ${row.recoveredAt ? formatRelative(row.recoveredAt, now) : ''}`}>
            <span role="listitem" className={cn('grid size-6 place-items-center rounded-full border', PIP_STYLE.booked)}>
              <Check className="size-3.5" aria-hidden="true" />
            </span>
          </SimpleTooltip>
        ) : null}
        {pips.map((pip, index) => {
          const Icon = PIP_ICON[pip.state]
          return (
            <React.Fragment key={pip.step}>
              {index > 0 ? <span aria-hidden="true" className={cn('h-px w-2.5', pip.state === 'waiting' || pip.state === 'skipped' || pip.state === 'due' ? 'bg-line' : 'bg-line-strong')} /> : null}
              <SimpleTooltip label={pip.tip}>
                <span role="listitem" aria-label={pip.tip} className={cn('grid size-6 place-items-center rounded-full border text-[0.625rem]', PIP_STYLE[pip.state])}>
                  <Icon className="size-3" aria-hidden="true" />
                </span>
              </SimpleTooltip>
            </React.Fragment>
          )
        })}
        {row.manualReminders > 0 ? (
          <SimpleTooltip label={`${plural(row.manualReminders, 'reminder')} sent by hand`}>
            <span className="ml-1 inline-flex h-5 items-center gap-0.5 rounded-full bg-surface-sunken px-1.5 text-[0.625rem] text-muted tabular-nums">
              <UserRound className="size-2.5" aria-hidden="true" />+{row.manualReminders}
            </span>
          </SimpleTooltip>
        ) : null}
        {row.status === 'recovered' && row.recoveredTotal !== null ? <span className="ml-auto pl-2 text-xs font-medium text-success tabular-nums">+{money(row.recoveredTotal)}</span> : null}
      </span>
      <span className="truncate text-xs">{line}</span>
    </span>
  )
}

/* ---------- one cart, in full ---------- */

interface TimelineEvent {
  at: string
  icon: LucideIcon
  tone: string
  title: string
  detail?: string
  future?: boolean
}

function timelineOf(row: AbandonedCheckout, money: (value: number) => string): TimelineEvent[] {
  const events: TimelineEvent[] = [
    { at: row.abandonedAt, icon: ShoppingCart, tone: 'bg-warning-soft text-warning', title: `Left checkout ${ABANDONED_STAGE_LABEL[row.stage].replace('Left at ', 'at ')}`, detail: `${money(row.total)} for ${plural(row.partySize, 'guest')}, on ${row.device === 'phone' ? 'a phone' : 'a computer'}` },
  ]
  for (const email of row.emails) {
    const plan = RECOVERY_EMAILS[email.step - 1]
    events.push({ at: email.sentAt, icon: Mail, tone: 'bg-surface-sunken text-muted', title: `Email ${email.step} sent · ${plan.name}`, detail: plan.offer ? 'With a 10% code just for them' : undefined })
    if (email.openedAt) events.push({ at: email.openedAt, icon: MailOpen, tone: 'bg-info-soft text-info', title: `Opened email ${email.step}` })
    if (email.clickedAt) events.push({ at: email.clickedAt, icon: MousePointerClick, tone: 'bg-primary-soft text-primary', title: `Clicked back to their checkout` })
  }
  if (row.manualReminders > 0 && row.lastReminderAt && row.status !== 'recovered') {
    events.push({ at: row.lastReminderAt, icon: UserRound, tone: 'bg-surface-sunken text-muted', title: `${plural(row.manualReminders, 'reminder')} sent by your team` })
  }
  if (row.status === 'recovered' && row.recoveredAt) {
    events.push({
      at: row.recoveredAt,
      icon: CircleCheck,
      tone: 'bg-success text-white',
      title: `Booked and paid ${money(row.recoveredTotal ?? row.total)}`,
      detail: row.recoveredBy ? (row.codeUsed ? `${RECOVERED_BY_LABEL[row.recoveredBy]} · code ${row.codeUsed}` : RECOVERED_BY_LABEL[row.recoveredBy]) : undefined,
    })
  }
  const next = nextRecoveryEmail(row)
  if (next) events.push({ at: next.dueAt, icon: Clock, tone: 'border border-dashed border-warning/60 text-warning', title: `Email ${next.step} goes next`, detail: 'Only if they still haven’t booked', future: true })
  events.sort((a, b) => a.at.localeCompare(b.at))
  if (row.status === 'expired') {
    events.push({ at: row.lastReminderAt ?? row.abandonedAt, icon: X, tone: 'bg-surface-sunken text-subtle', title: 'Lost', detail: row.lostReason ? LOST_REASON_LABEL[row.lostReason] : undefined })
  }
  return events
}

function CartSheet({
  row,
  now,
  money,
  discount,
  onClose,
  onRemind,
  onRecover,
  onDismiss,
  onCopy,
}: {
  row: AbandonedCheckout | null
  now: Date
  money: (value: number, compact?: boolean) => string
  discount: number
  onClose: () => void
  onRemind: (discount: boolean) => void
  onRecover: () => void
  onDismiss: () => void
  onCopy: () => void
}) {
  return (
    <Sheet open={row !== null} onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="right" size="md">
        {row ? (
          <>
            <SheetHeader>
              <SheetTitle className="flex items-center gap-3">
                <Avatar name={name(row)} src={row.customer.avatarUrl} size="md" />
                <span className="min-w-0">
                  <span className="block truncate">{name(row)}</span>
                  <span className="block truncate text-xs font-normal text-subtle">{row.customer.email}</span>
                </span>
              </SheetTitle>
              <SheetDescription className="flex items-center gap-2">
                <span aria-hidden="true" className={cn('size-2 rounded-full', ABANDONED_STATUS_META[row.status].tone)} />
                {ABANDONED_STATUS_META[row.status].label} · left {formatRelative(row.abandonedAt, now)}
              </SheetDescription>
            </SheetHeader>
            <SheetBody className="flex flex-col gap-5">
              {/* the cart */}
              <div className="overflow-hidden rounded-2xl border border-line">
                <div className="flex items-start gap-3 p-4">
                  <span aria-hidden="true" className="mt-0.5 h-10 w-1 shrink-0 rounded-full" style={{ background: ACTIVITY_COLOR_VAR[row.activity.colorKey] }} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">{row.activity.name}</p>
                    <p className="mt-0.5 text-xs text-muted tabular-nums">
                      {formatDateTime(row.departure.startsAt)} · {plural(row.partySize, 'guest')}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-xl leading-none font-semibold text-foreground tabular-nums">{money(row.total)}</p>
                    {row.recoveredTotal !== null && row.recoveredTotal !== row.total ? <p className="mt-1 text-xs text-success tabular-nums">paid {money(row.recoveredTotal)}</p> : null}
                  </div>
                </div>
                <dl className="grid grid-cols-3 border-t border-line-subtle text-xs">
                  <div className="px-4 py-2.5">
                    <dt className="text-subtle">Left at</dt>
                    <dd className="mt-0.5 text-foreground">{ABANDONED_STAGE_LABEL[row.stage].replace('Left at ', '')}</dd>
                  </div>
                  <div className="border-l border-line-subtle px-4 py-2.5">
                    <dt className="text-subtle">Device</dt>
                    <dd className="mt-0.5 text-foreground">{row.device === 'phone' ? 'Phone' : 'Computer'}</dd>
                  </div>
                  <div className="border-l border-line-subtle px-4 py-2.5">
                    <dt className="text-subtle">Came from</dt>
                    <dd className="mt-0.5 text-foreground">{row.source === 'storefront' ? 'Your site' : row.source === 'widget' ? 'Booking widget' : 'Google'}</dd>
                  </div>
                </dl>
              </div>

              {/* the follow-up */}
              <div>
                <h3 className="text-sm font-semibold text-foreground">What happened</h3>
                <ol className="relative mt-3 flex flex-col gap-4 before:absolute before:top-2 before:bottom-2 before:left-[0.9375rem] before:w-px before:bg-line">
                  {timelineOf(row, money).map((event, index) => {
                    const Icon = event.icon
                    return (
                      <li key={`${event.title}-${index}`} className={cn('relative flex gap-3', event.future && 'opacity-80')}>
                        <span className={cn('relative z-10 grid size-8 shrink-0 place-items-center rounded-full ring-4 ring-surface', event.tone)}>
                          <Icon className="size-3.5" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 pt-1">
                          <span className="block text-[0.8125rem] font-medium text-foreground">{event.title}</span>
                          <span className="block text-xs text-subtle">
                            {formatDateTime(event.at)} · {formatRelative(event.at, now)}
                            {event.detail ? ` · ${event.detail}` : ''}
                          </span>
                        </span>
                      </li>
                    )
                  })}
                </ol>
              </div>
            </SheetBody>
            <SheetFooter className="flex-wrap gap-2 sm:justify-between">
              <div className="flex flex-wrap gap-2">
                <Button variant="ghost" size="sm" leftIcon={<Copy />} onClick={onCopy}>
                  Copy link
                </Button>
                <Button variant="ghost" size="sm" asChild>
                  <Link href={`/dashboard/customers/${row.customer.id}`}>Guest profile</Link>
                </Button>
              </div>
              {active(row) ? (
                <div className="flex flex-wrap gap-2">
                  <Button variant="ghost" size="sm" onClick={onDismiss}>
                    Stop
                  </Button>
                  <Button variant="secondary" size="sm" onClick={onRecover}>
                    Mark recovered
                  </Button>
                  <Button size="sm" leftIcon={<BadgePercent />} onClick={() => onRemind(true)}>
                    Send {discount}% off
                  </Button>
                </div>
              ) : null}
            </SheetFooter>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}
