'use client'

import * as React from 'react'
import Link from 'next/link'
import { ArrowRight, ChevronLeft, ChevronRight, Download, FilterX, History, Info, Pencil, Plus, Trash2, Users, type LucideIcon } from 'lucide-react'

import { Avatar } from '@/components/ui/avatar'
import { Badge, type BadgeVariant } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { SearchInput } from '@/components/ui/search-input'
import { Segmented } from '@/components/ui/segmented'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { AUDIT_EVENT, AUDIT_RETENTION_DAYS, auditKey, exampleEntries, readAudit, type AuditAction, type AuditActor, type AuditEntry } from '@/lib/audit-log'
import { cn } from '@/lib/utils'
import type { Tenant } from '@/types'

/* ==========================================================================
   ACTIVITY LOG
   An audit trail of every change made in the workspace over the last 30 days:
   who, what, where and when. Filter by person, area, kind of change and
   period; open an entry for the full before → after record; export what is
   filtered as a CSV.
   ========================================================================== */

const PAGE = 40

const ACTION: Record<AuditAction, { icon: LucideIcon; label: string; badge: BadgeVariant; tint: string }> = {
  created: { icon: Plus, label: 'Added', badge: 'success', tint: 'bg-success-soft text-success' },
  updated: { icon: Pencil, label: 'Updated', badge: 'info', tint: 'bg-info-soft text-info' },
  deleted: { icon: Trash2, label: 'Removed', badge: 'danger', tint: 'bg-danger-soft text-danger' },
}

const ROLE: Record<string, string> = { owner: 'Owner', admin: 'Admin', manager: 'Manager', staff: 'Staff', guide: 'Guide' }

type Period = '1' | '7' | '30'
const PERIODS: { value: Period; label: string }[] = [
  { value: '1', label: '24 hours' },
  { value: '7', label: '7 days' },
  { value: '30', label: `${AUDIT_RETENTION_DAYS} days` },
]

const ALL = 'all'
const noop = () => () => {}

/** The log, live: a change saved on another page or tab shows straight away. */
function useAuditLog(slug: string): AuditEntry[] {
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      const onStorage = (event: StorageEvent) => {
        if (event.key === auditKey(slug)) onChange()
      }
      window.addEventListener(AUDIT_EVENT, onChange)
      window.addEventListener('storage', onStorage)
      return () => {
        window.removeEventListener(AUDIT_EVENT, onChange)
        window.removeEventListener('storage', onStorage)
      }
    },
    [slug],
  )
  const raw = React.useSyncExternalStore(
    subscribe,
    () => {
      try {
        return window.localStorage.getItem(auditKey(slug)) ?? ''
      } catch {
        return ''
      }
    },
    () => '',
  )
  return React.useMemo(() => (raw ? readAudit(slug).filter((entry) => !entry.example) : []), [raw, slug])
}

const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

function dayHeading(key: string): string {
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  if (key === dayKey(today)) return 'Today'
  if (key === dayKey(yesterday)) return 'Yesterday'
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y!, m! - 1, d!).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
}

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const fullTime = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' })

function ago(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} hr ago`
  const days = Math.round(hours / 24)
  return days === 1 ? 'Yesterday' : `${days} days ago`
}

const roleOf = (actor: AuditActor) => ROLE[actor.role] ?? actor.role

/** The filtered log as a CSV, one row per changed field. */
function downloadCsv(entries: AuditEntry[], slug: string) {
  const cell = (value: string) => `"${value.replace(/"/g, '""')}"`
  const rows = [['Time', 'Person', 'Role', 'Action', 'Area', 'Summary', 'Field', 'Before', 'After']]
  for (const entry of entries) {
    const base = [entry.at, entry.actor.name, roleOf(entry.actor), ACTION[entry.action].label, entry.area, entry.summary]
    if (entry.changes.length === 0) rows.push([...base, '', '', ''])
    for (const change of entry.changes) rows.push([...base, change.path, change.before ?? '', change.after ?? ''])
  }
  const blob = new Blob([rows.map((row) => row.map(cell).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `activity-log-${slug}-${dayKey(new Date())}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

export function ActivityLogClient({ tenant, team = [], initialPerson }: { tenant: Tenant; team?: AuditActor[]; initialPerson?: string }) {
  const saved = useAuditLog(tenant.slug)
  // Times and days are the viewer's own, so nothing is drawn until the page is in their browser.
  const ready = React.useSyncExternalStore(noop, () => true, () => false)
  // Until anyone changes anything, sample entries show how the log reads.
  const samples = React.useMemo(() => (ready ? exampleEntries(team) : []), [team, ready])
  const sample = saved.length === 0 && samples.length > 0
  const entries = sample ? samples : saved

  const [query, setQuery] = React.useState('')
  const [person, setPerson] = React.useState(initialPerson ?? ALL)
  const [area, setArea] = React.useState(ALL)
  const [action, setAction] = React.useState<AuditAction | typeof ALL>(ALL)
  const [period, setPeriod] = React.useState<Period>('30')
  const [openId, setOpenId] = React.useState<string | null>(null)
  const [shown, setShown] = React.useState(PAGE)

  // Everyone who appears in the log or on the team, for the person filter.
  const people = React.useMemo(() => {
    const byId = new Map<string, AuditActor>()
    for (const member of team) byId.set(member.id, member)
    for (const entry of entries) if (!byId.has(entry.actor.id)) byId.set(entry.actor.id, entry.actor)
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name))
  }, [team, entries])
  const areas = React.useMemo(() => [...new Set(entries.map((entry) => entry.area))].sort(), [entries])

  const inPeriod = React.useMemo(() => {
    const since = Date.now() - Number(period) * 86_400_000
    return entries.filter((entry) => new Date(entry.at).getTime() >= since)
  }, [entries, period])

  const filtered = React.useMemo(() => {
    const needle = query.trim().toLowerCase()
    return inPeriod.filter((entry) => {
      if (person !== ALL && entry.actor.id !== person) return false
      if (area !== ALL && entry.area !== area) return false
      if (action !== ALL && entry.action !== action) return false
      if (!needle) return true
      return [entry.summary, entry.area, entry.actor.name, entry.target, ...entry.changes.flatMap((change) => [change.path, change.before ?? '', change.after ?? ''])]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    })
  }, [inPeriod, query, person, area, action])

  React.useEffect(() => setShown(PAGE), [query, person, area, action, period])

  const filtering = query.trim() !== '' || person !== ALL || area !== ALL || action !== ALL
  const clear = () => {
    setQuery('')
    setPerson(ALL)
    setArea(ALL)
    setAction(ALL)
  }

  // The figures follow the filters, so "Leilani, Pricing" reads as hers.
  const stats = React.useMemo(() => {
    const byArea = new Map<string, number>()
    const byPerson = new Map<string, { actor: AuditActor; count: number }>()
    let removed = 0
    for (const entry of filtered) {
      byArea.set(entry.area, (byArea.get(entry.area) ?? 0) + 1)
      const current = byPerson.get(entry.actor.id)
      byPerson.set(entry.actor.id, { actor: entry.actor, count: (current?.count ?? 0) + 1 })
      if (entry.action === 'deleted') removed++
    }
    const topArea = [...byArea.entries()].sort((a, b) => b[1] - a[1])[0]
    const topPerson = [...byPerson.values()].sort((a, b) => b.count - a.count)[0]
    return { total: filtered.length, people: byPerson.size, removed, topArea, topPerson }
  }, [filtered])

  const groups = React.useMemo(() => {
    const out: { key: string; items: AuditEntry[] }[] = []
    for (const entry of filtered.slice(0, shown)) {
      const key = dayKey(new Date(entry.at))
      const last = out[out.length - 1]
      if (last && last.key === key) last.items.push(entry)
      else out.push({ key, items: [entry] })
    }
    return out
  }, [filtered, shown])

  const openIndex = openId ? filtered.findIndex((entry) => entry.id === openId) : -1
  const opened = openIndex >= 0 ? filtered[openIndex] : undefined
  const periodLabel = PERIODS.find((entry) => entry.value === period)?.label ?? ''

  return (
    <div className="flex flex-col gap-5">
      {/* Title */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight text-foreground">
            <History className="size-5 text-primary" aria-hidden="true" />
            Activity log
          </h2>
          <p className="mt-1 text-sm text-muted">Every change made in the workspace: who made it, what changed and when. Kept for {AUDIT_RETENTION_DAYS} days.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => downloadCsv(filtered, tenant.slug)} disabled={filtered.length === 0}>
          <Download className="size-4" aria-hidden="true" />
          Export CSV
        </Button>
      </div>

      {sample ? (
        <div className="flex items-start gap-3 rounded-xl border border-info/30 bg-info-soft px-4 py-3 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />
          <p className="text-foreground">
            <span className="font-medium">These are sample entries</span>
            <span className="text-muted"> to show how the log reads. They disappear as soon as anyone in the workspace changes something.</span>
          </p>
        </div>
      ) : null}

      {/* Figures for what's in view */}
      <dl className="grid grid-cols-2 gap-3 content-lg:grid-cols-4">
        <Stat label="Changes" value={String(stats.total)} hint={`In the last ${periodLabel}`} />
        <Stat label="People" value={String(stats.people)} hint={stats.topPerson ? `Most: ${stats.topPerson.actor.name.split(' ')[0]} (${stats.topPerson.count})` : 'No one yet'} />
        <Stat label="Most changed" value={stats.topArea?.[0] ?? '—'} hint={stats.topArea ? `${stats.topArea[1]} ${stats.topArea[1] === 1 ? 'change' : 'changes'}` : 'Nothing yet'} small />
        <Stat label="Removals" value={String(stats.removed)} hint={stats.removed > 0 ? 'Worth a look' : 'Nothing removed'} tone={stats.removed > 0 ? 'danger' : undefined} />
      </dl>

      <Card className="overflow-hidden p-0">
        {/* Filters */}
        <div className="flex flex-col gap-3 border-b border-line-subtle p-4">
          <div className="flex flex-col gap-3 content-lg:flex-row content-lg:items-center">
            <SearchInput label="Search the log" placeholder="Search changes, people, values…" value={query} onValueChange={setQuery} debounceMs={150} fieldClassName="w-full content-lg:max-w-xs" />
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 content-lg:flex content-lg:flex-1">
              <Select value={person} onValueChange={setPerson}>
                <SelectTrigger size="sm" aria-label="Person" icon={<Users aria-hidden="true" />} className="content-lg:w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Everyone</SelectItem>
                  {people.map((member) => (
                    <SelectItem key={member.id} value={member.id}>
                      {member.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={area} onValueChange={setArea}>
                <SelectTrigger size="sm" aria-label="Area" className="content-lg:w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All areas</SelectItem>
                  {areas.map((name) => (
                    <SelectItem key={name} value={name}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={action} onValueChange={(value) => setAction(value as AuditAction | typeof ALL)}>
                <SelectTrigger size="sm" aria-label="Kind of change" className="content-lg:w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All changes</SelectItem>
                  <SelectItem value="created">Added</SelectItem>
                  <SelectItem value="updated">Updated</SelectItem>
                  <SelectItem value="deleted">Removed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Segmented<Period> label="Period" size="sm" options={PERIODS} value={period} onValueChange={setPeriod} />
          </div>
          {filtering ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-subtle">
              <span>
                {filtered.length} of {inPeriod.length} {inPeriod.length === 1 ? 'change' : 'changes'} match
              </span>
              <button type="button" onClick={clear} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                <FilterX className="size-3.5" aria-hidden="true" />
                Clear filters
              </button>
            </div>
          ) : null}
        </div>

        {!ready ? (
          <div aria-hidden="true" className="flex flex-col gap-3 p-5">
            {[0, 1, 2, 3, 4].map((index) => (
              <div key={index} className="h-10 animate-pulse rounded-lg bg-surface-sunken" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            variant={entries.length === 0 ? 'no-data' : 'no-results'}
            title={entries.length === 0 ? 'No changes yet' : 'Nothing matches'}
            description={entries.length === 0 ? 'Changes to prices, activities, bookings and settings show up here as soon as anyone makes them.' : 'Try another person, area or period, or clear the filters.'}
            className="py-14"
          />
        ) : (
          <>
            {/* Column headings, wide screens */}
            <div className="hidden grid-cols-[5.5rem_13rem_minmax(0,1fr)_10rem_6rem] gap-4 border-b border-line-subtle bg-surface-sunken/50 px-5 py-2 text-[0.6875rem] font-semibold tracking-wide text-subtle uppercase content-lg:grid">
              <span>Time</span>
              <span>Person</span>
              <span>Change</span>
              <span>Area</span>
              <span className="text-right">Action</span>
            </div>
            {groups.map((group) => (
              <section key={group.key} aria-label={dayHeading(group.key)}>
                <h3 className="border-b border-line-subtle bg-surface-sunken/30 px-5 py-2 text-xs font-semibold text-foreground">
                  {dayHeading(group.key)}
                  <span className="ml-1.5 font-normal text-subtle">· {group.items.length}</span>
                </h3>
                <ol className="list-none p-0">
                  {group.items.map((entry) => (
                    <Row key={entry.id} entry={entry} active={entry.id === openId} onOpen={() => setOpenId(entry.id)} sample={sample} />
                  ))}
                </ol>
              </section>
            ))}
            <div className="flex flex-col items-center gap-2 border-t border-line-subtle px-5 py-3 text-center">
              {filtered.length > shown ? (
                <Button variant="ghost" size="sm" onClick={() => setShown(shown + PAGE)}>
                  Show {Math.min(PAGE, filtered.length - shown)} more
                </Button>
              ) : null}
              <p className="text-xs text-faint">
                Showing {Math.min(shown, filtered.length)} of {filtered.length}. Changes older than {AUDIT_RETENTION_DAYS} days are removed automatically.
              </p>
            </div>
          </>
        )}
      </Card>

      <EntrySheet
        entry={opened}
        sample={sample}
        onClose={() => setOpenId(null)}
        onPrevious={openIndex > 0 ? () => setOpenId(filtered[openIndex - 1]!.id) : undefined}
        onNext={openIndex >= 0 && openIndex < filtered.length - 1 ? () => setOpenId(filtered[openIndex + 1]!.id) : undefined}
        onPerson={(id) => {
          setPerson(id)
          setOpenId(null)
        }}
        position={openIndex >= 0 ? `${openIndex + 1} of ${filtered.length}` : ''}
      />
    </div>
  )
}

function Stat({ label, value, hint, tone, small }: { label: string; value: string; hint: string; tone?: 'danger'; small?: boolean }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-3 shadow-xs">
      <dt className="text-xs text-subtle">{label}</dt>
      <dd className={cn('mt-1 truncate font-display font-semibold tracking-tight tabular-nums', small ? 'text-lg' : 'text-2xl', tone === 'danger' ? 'text-danger' : 'text-foreground')}>{value}</dd>
      <dd className="mt-0.5 truncate text-xs text-faint">{hint}</dd>
    </div>
  )
}

function Row({ entry, active, onOpen, sample }: { entry: AuditEntry; active: boolean; onOpen: () => void; sample: boolean }) {
  const meta = ACTION[entry.action]
  const Icon = meta.icon
  const fields = entry.changes.length + (entry.more ?? 0)
  return (
    <li className="border-b border-line-subtle last:border-b-0">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${entry.summary}, by ${entry.actor.name}, ${timeOf(entry.at)}`}
        className={cn(
          'grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-surface-sunken/60 focus-visible:bg-surface-sunken/60 focus-visible:outline-none',
          'content-lg:grid-cols-[5.5rem_13rem_minmax(0,1fr)_10rem_6rem] content-lg:gap-4',
          active && 'bg-primary-soft/50',
        )}
      >
        {/* Time (wide) / icon (narrow) */}
        <span className="hidden text-xs text-subtle tabular-nums content-lg:block">{timeOf(entry.at)}</span>
        <span aria-hidden="true" className={cn('grid size-8 place-items-center rounded-lg content-lg:hidden', meta.tint)}>
          <Icon className="size-3.5" />
        </span>

        {/* Person (wide) */}
        <span className="hidden min-w-0 items-center gap-2.5 content-lg:flex">
          <Avatar name={entry.actor.name} src={entry.actor.avatarUrl} size="sm" alt="" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-foreground">{entry.actor.name}</span>
            <span className="block truncate text-xs text-subtle">{roleOf(entry.actor)}</span>
          </span>
        </span>

        {/* Change */}
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="truncate text-sm font-medium text-foreground">{entry.summary}</span>
            {sample ? (
              <Badge variant="outline" size="sm" className="shrink-0">
                Sample
              </Badge>
            ) : null}
          </span>
          <span className="block truncate text-xs text-subtle">
            <span className="content-lg:hidden">
              {entry.actor.name} · {entry.area} ·{' '}
            </span>
            {fields > 0 ? `${fields} ${fields === 1 ? 'field' : 'fields'} changed` : 'No field details'}
            {entry.changes[0]?.kind === 'changed' ? (
              <span className="hidden sm:inline">
                {' '}
                · {entry.changes[0].before} → {entry.changes[0].after}
              </span>
            ) : null}
          </span>
        </span>

        {/* Area (wide) */}
        <span className="hidden truncate text-sm text-muted content-lg:block">{entry.area}</span>

        {/* Action */}
        <span className="flex items-center justify-end gap-2">
          <span className="text-xs text-subtle tabular-nums content-lg:hidden">{timeOf(entry.at)}</span>
          <Badge variant={meta.badge} size="sm" className="hidden content-lg:inline-flex">
            {meta.label}
          </Badge>
        </span>
      </button>
    </li>
  )
}

function EntrySheet({
  entry,
  sample,
  onClose,
  onPrevious,
  onNext,
  onPerson,
  position,
}: {
  entry: AuditEntry | undefined
  sample: boolean
  onClose: () => void
  onPrevious?: () => void
  onNext?: () => void
  onPerson: (id: string) => void
  position: string
}) {
  const meta = entry ? ACTION[entry.action] : undefined
  return (
    <Sheet open={Boolean(entry)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" size="lg" className="flex flex-col">
        {entry && meta ? (
          <>
            <SheetHeader>
              <div className="flex items-center gap-2">
                <Badge variant={meta.badge} size="sm" dot>
                  {meta.label}
                </Badge>
                <span className="text-xs text-subtle">{entry.area}</span>
                {sample ? (
                  <Badge variant="outline" size="sm">
                    Sample
                  </Badge>
                ) : null}
              </div>
              <SheetTitle className="text-lg">{entry.summary}</SheetTitle>
              <SheetDescription>
                {ago(entry.at)} · {fullTime(entry.at)}
              </SheetDescription>
            </SheetHeader>

            <SheetBody className="flex flex-col gap-6">
              {/* Who */}
              <section aria-label="Made by">
                <h4 className="mb-2 text-xs font-semibold tracking-wide text-subtle uppercase">Made by</h4>
                <div className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3">
                  <Avatar name={entry.actor.name} src={entry.actor.avatarUrl} size="md" alt="" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">{entry.actor.name}</p>
                    <p className="truncate text-xs text-subtle">{[entry.actor.title, roleOf(entry.actor) !== entry.actor.title ? roleOf(entry.actor) : null].filter(Boolean).join(' · ')}</p>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => onPerson(entry.actor.id)}>
                    All their changes
                  </Button>
                </div>
              </section>

              {/* Details */}
              <section aria-label="Details">
                <h4 className="mb-2 text-xs font-semibold tracking-wide text-subtle uppercase">Details</h4>
                <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-2 rounded-xl border border-line bg-surface px-4 py-3 text-sm">
                  <dt className="text-subtle">Action</dt>
                  <dd className="text-foreground">{meta.label}</dd>
                  <dt className="text-subtle">Area</dt>
                  <dd className="text-foreground">{entry.area}</dd>
                  <dt className="text-subtle">Item</dt>
                  <dd className="truncate text-foreground">{entry.target}</dd>
                  <dt className="text-subtle">When</dt>
                  <dd className="text-foreground">{fullTime(entry.at)}</dd>
                  <dt className="text-subtle">Entry</dt>
                  <dd className="truncate font-mono text-xs leading-5 text-muted">{entry.id}</dd>
                </dl>
              </section>

              {/* Changes */}
              <section aria-label="What changed">
                <h4 className="mb-2 text-xs font-semibold tracking-wide text-subtle uppercase">
                  What changed
                  <span className="ml-1 font-normal normal-case tracking-normal">
                    · {entry.changes.length + (entry.more ?? 0)} {entry.changes.length + (entry.more ?? 0) === 1 ? 'field' : 'fields'}
                  </span>
                </h4>
                {entry.changes.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-subtle">No field details were recorded for this change.</p>
                ) : (
                  <div className="overflow-hidden rounded-xl border border-line">
                    <div className="hidden grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)] gap-3 bg-surface-sunken/60 px-4 py-2 text-[0.6875rem] font-semibold tracking-wide text-subtle uppercase sm:grid">
                      <span>Field</span>
                      <span>Before</span>
                      <span>After</span>
                    </div>
                    <ul className="list-none divide-y divide-line-subtle p-0">
                      {entry.changes.map((change, index) => (
                        <li key={`${change.path}-${index}`} className="grid gap-1 px-4 py-2.5 text-sm sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)] sm:gap-3">
                          <span className="break-words text-xs text-muted sm:text-sm">{change.path}</span>
                          <span className={cn('break-words', change.kind === 'added' ? 'text-faint' : 'text-danger line-through decoration-danger/40')}>
                            <span className="mr-1 text-xs text-subtle no-underline sm:hidden">Before:</span>
                            {change.kind === 'added' ? '—' : change.before}
                          </span>
                          <span className={cn('break-words', change.kind === 'removed' ? 'text-faint' : 'font-medium text-success')}>
                            <span className="mr-1 text-xs font-normal text-subtle sm:hidden">After:</span>
                            {change.kind === 'removed' ? '—' : change.after}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {entry.more ? <p className="border-t border-line-subtle px-4 py-2 text-xs text-subtle">and {entry.more} more fields</p> : null}
                  </div>
                )}
              </section>
            </SheetBody>

            <SheetFooter className="sm:justify-between">
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="sm" onClick={onPrevious} disabled={!onPrevious} aria-label="Newer change">
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </Button>
                <span className="text-xs text-subtle tabular-nums">{position}</span>
                <Button variant="ghost" size="sm" onClick={onNext} disabled={!onNext} aria-label="Older change">
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
              {entry.href ? (
                <Button variant="outline" size="sm" asChild>
                  <Link href={entry.href}>
                    Go to {entry.area}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </Button>
              ) : null}
            </SheetFooter>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}
