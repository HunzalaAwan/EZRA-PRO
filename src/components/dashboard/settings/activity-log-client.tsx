'use client'

import * as React from 'react'
import Link from 'next/link'
import { ArrowRight, ChevronDown, Download, History, Minus, Pencil, Plus, Trash2, Users, type LucideIcon } from 'lucide-react'

import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { SearchInput } from '@/components/ui/search-input'
import { Segmented } from '@/components/ui/segmented'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from '@/components/ui/toaster'
import { AUDIT_EVENT, auditKey, readAudit, writeAudit, type AuditAction, type AuditActor, type AuditEntry } from '@/lib/audit-log'
import { cn } from '@/lib/utils'
import type { Tenant } from '@/types'

/* ==========================================================================
   ACTIVITY LOG
   Every change anyone on the team made in the dashboard: who, what, where
   and when, with the value before and after. Filter by person, area and
   period, search, and download it as a spreadsheet.
   ========================================================================== */

type Period = 'today' | '7d' | '30d' | 'all'
const EVERYONE = '__everyone'
const EVERYWHERE = '__everywhere'
const PAGE = 40

const ACTION: Record<AuditAction, { label: string; icon: LucideIcon; tint: string }> = {
  created: { label: 'Added', icon: Plus, tint: 'bg-success-soft text-success' },
  updated: { label: 'Changed', icon: Pencil, tint: 'bg-info-soft text-info' },
  deleted: { label: 'Removed', icon: Trash2, tint: 'bg-danger-soft text-danger' },
}

/** The log, live: a change made in another tab or on another page shows straight away. */
function useAuditLog(slug: string): AuditEntry[] {
  const subscribe = React.useCallback((onChange: () => void) => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === auditKey(slug)) onChange()
    }
    window.addEventListener(AUDIT_EVENT, onChange)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(AUDIT_EVENT, onChange)
      window.removeEventListener('storage', onStorage)
    }
  }, [slug])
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
  return React.useMemo(() => (raw ? readAudit(slug) : []), [raw, slug])
}

const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

function dayHeading(key: string): string {
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  if (key === dayKey(today)) return 'Today'
  if (key === dayKey(yesterday)) return 'Yesterday'
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(y!, m! - 1, d!)
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', ...(y !== today.getFullYear() ? { year: 'numeric' as const } : {}) })
}

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

function ago(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.round(hours / 24)
  return `${days} ${days === 1 ? 'day' : 'days'} ago`
}

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

export function ActivityLogClient({ tenant, team, initialPerson }: { tenant: Tenant; team: AuditActor[]; initialPerson?: string }) {
  const entries = useAuditLog(tenant.slug)
  const [query, setQuery] = React.useState('')
  const [person, setPerson] = React.useState(initialPerson && team.some((member) => member.id === initialPerson) ? initialPerson : EVERYONE)
  const [area, setArea] = React.useState(EVERYWHERE)
  const [period, setPeriod] = React.useState<Period>('30d')
  const [shown, setShown] = React.useState(PAGE)
  const [open, setOpen] = React.useState<string | null>(null)

  // Everyone who appears in the log, team first, then anyone since removed from it.
  const people = React.useMemo(() => {
    const map = new Map(team.map((member) => [member.id, member]))
    for (const entry of entries) if (!map.has(entry.actor.id)) map.set(entry.actor.id, entry.actor)
    return [...map.values()]
  }, [entries, team])
  const areas = React.useMemo(() => [...new Set(entries.map((entry) => entry.area))].sort(), [entries])

  const filtered = React.useMemo(() => {
    const since = period === 'all' ? 0 : period === 'today' ? new Date(new Date().setHours(0, 0, 0, 0)).getTime() : Date.now() - (period === '7d' ? 7 : 30) * 86_400_000
    const needle = query.trim().toLowerCase()
    return entries.filter((entry) => {
      if (person !== EVERYONE && entry.actor.id !== person) return false
      if (area !== EVERYWHERE && entry.area !== area) return false
      if (new Date(entry.at).getTime() < since) return false
      if (!needle) return true
      const text = [entry.summary, entry.area, entry.actor.name, entry.target, ...entry.changes.flatMap((change) => [change.path, change.before ?? '', change.after ?? ''])].join(' ').toLowerCase()
      return text.includes(needle)
    })
  }, [entries, person, area, period, query])

  React.useEffect(() => setShown(PAGE), [person, area, period, query])

  const stats = React.useMemo(() => {
    const startOfToday = new Date(new Date().setHours(0, 0, 0, 0)).getTime()
    const weekAgo = Date.now() - 7 * 86_400_000
    const week = entries.filter((entry) => new Date(entry.at).getTime() >= weekAgo)
    const byArea = new Map<string, number>()
    for (const entry of week) byArea.set(entry.area, (byArea.get(entry.area) ?? 0) + 1)
    const busiest = [...byArea.entries()].sort((a, b) => b[1] - a[1])[0]
    return {
      today: entries.filter((entry) => new Date(entry.at).getTime() >= startOfToday).length,
      week: week.length,
      people: new Set(week.map((entry) => entry.actor.id)).size,
      busiest: busiest ? `${busiest[0]} · ${busiest[1]}` : '—',
    }
  }, [entries])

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

  const hasExamples = entries.some((entry) => entry.example)
  const clearExamples = () => {
    writeAudit(tenant.slug, readAudit(tenant.slug).filter((entry) => !entry.example))
    toast('Example entries removed', { description: 'Only real changes are left in the log.' })
  }

  const download = () => {
    const rows = [['When', 'Who', 'Role', 'Area', 'What', 'Field', 'Before', 'After']]
    for (const entry of filtered) {
      const lines = entry.changes.length > 0 ? entry.changes : [{ path: '', before: '', after: '' }]
      for (const change of lines) rows.push([new Date(entry.at).toLocaleString('en-US'), entry.actor.name, entry.actor.title, entry.area, entry.summary, change.path, change.before ?? '', change.after ?? ''])
    }
    const blob = new Blob([rows.map((row) => row.map(csvCell).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${tenant.slug}-activity-log-${dayKey(new Date())}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const filtering = person !== EVERYONE || area !== EVERYWHERE || query.trim() !== '' || period !== '30d'

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="flex flex-col gap-4 content-lg:flex-row content-lg:items-start content-lg:justify-between">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2">
              <History className="size-4 text-primary" aria-hidden="true" />
              Activity log
            </CardTitle>
            <CardDescription>
              Every change made in the dashboard, signed by the person who made it, with what it was before and after. If something looks wrong, this is where to find out who changed it and when.
            </CardDescription>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {hasExamples ? (
              <Button variant="ghost" size="sm" onClick={clearExamples}>Remove examples</Button>
            ) : null}
            <Button variant="secondary" size="sm" leftIcon={<Download />} onClick={download} disabled={filtered.length === 0}>
              Download CSV
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-3 content-lg:grid-cols-4">
            {[
              ['Changes today', String(stats.today)],
              ['Last 7 days', String(stats.week)],
              ['People editing, 7 days', String(stats.people)],
              ['Most changed, 7 days', stats.busiest],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-line-subtle bg-surface-sunken/60 px-4 py-3">
                <dt className="text-xs text-subtle">{label}</dt>
                <dd className="mt-1 truncate text-lg font-semibold tracking-tight text-foreground tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 content-lg:flex-row content-lg:items-center">
            <SearchInput label="Search the log" placeholder="Search changes, people, values…" value={query} onValueChange={setQuery} debounceMs={150} fieldClassName="content-lg:max-w-xs w-full" />
            <div className="flex flex-wrap items-center gap-2 content-lg:ml-auto">
              <Select value={person} onValueChange={setPerson}>
                <SelectTrigger size="sm" aria-label="Person" className="w-48">
                  <Users className="size-3.5 text-faint" aria-hidden="true" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={EVERYONE}>Everyone</SelectItem>
                  {people.map((member) => (
                    <SelectItem key={member.id} value={member.id}>{member.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={area} onValueChange={setArea}>
                <SelectTrigger size="sm" aria-label="Area" className="w-44"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={EVERYWHERE}>All areas</SelectItem>
                  {areas.map((name) => (
                    <SelectItem key={name} value={name}>{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Segmented<Period>
                label="Period"
                size="sm"
                value={period}
                onValueChange={setPeriod}
                options={[
                  { value: 'today', label: 'Today' },
                  { value: '7d', label: '7 days' },
                  { value: '30d', label: '30 days' },
                  { value: 'all', label: 'All' },
                ]}
              />
            </div>
          </div>
          <p className="text-xs text-subtle">
            {filtered.length} {filtered.length === 1 ? 'change' : 'changes'}
            {filtering ? (
              <>
                {' · '}
                <button
                  type="button"
                  className="font-medium text-primary hover:underline"
                  onClick={() => {
                    setPerson(EVERYONE)
                    setArea(EVERYWHERE)
                    setQuery('')
                    setPeriod('30d')
                  }}
                >
                  Clear filters
                </button>
              </>
            ) : null}
          </p>
        </CardHeader>
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <EmptyState
              variant={entries.length === 0 ? 'no-data' : 'no-results'}
              title={entries.length === 0 ? 'Nothing changed yet' : 'No changes match'}
              description={entries.length === 0 ? 'Changes to prices, activities, settings and bookings appear here as soon as anyone makes them.' : 'Try another person, area or period.'}
              className="py-12"
            />
          ) : (
            <div className="flex flex-col">
              {groups.map((group) => (
                <section key={group.key} aria-label={dayHeading(group.key)}>
                  <h3 className="sticky top-0 z-[1] border-y border-line-subtle bg-surface-sunken/90 px-5 py-2 text-xs font-semibold tracking-wide text-muted uppercase backdrop-blur">
                    {dayHeading(group.key)}
                  </h3>
                  <ol className="flex list-none flex-col divide-y divide-line-subtle p-0">
                    {group.items.map((entry) => (
                      <EntryRow key={entry.id} entry={entry} open={open === entry.id} onToggle={() => setOpen(open === entry.id ? null : entry.id)} />
                    ))}
                  </ol>
                </section>
              ))}
              {filtered.length > shown ? (
                <div className="border-t border-line-subtle p-4 text-center">
                  <Button variant="ghost" size="sm" onClick={() => setShown(shown + PAGE)}>
                    Show {Math.min(PAGE, filtered.length - shown)} more
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </CardContent>
      </Card>

      <p className="px-1 text-xs text-subtle">
        The log keeps the latest 1,500 changes. Each person is shown as whoever was signed in when the change was saved, so everyone on the team should sign in with their own account.
      </p>
    </div>
  )
}

function EntryRow({ entry, open, onToggle }: { entry: AuditEntry; open: boolean; onToggle: () => void }) {
  const action = ACTION[entry.action]
  const Icon = action.icon
  const count = entry.changes.length + (entry.more ?? 0)
  return (
    <li>
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-start gap-3 px-5 py-3.5 text-left transition-colors hover:bg-surface-sunken/50 sm:gap-4">
        <span className="relative shrink-0">
          <Avatar name={entry.actor.name} src={entry.actor.avatarUrl} size="sm" alt="" />
          <span aria-hidden="true" className={cn('absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full ring-2 ring-surface', action.tint)}>
            <Icon className="size-2.5" />
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-foreground">
            <span className="font-semibold">{entry.actor.name}</span> <span className="text-muted">{entry.summary.charAt(0).toLowerCase() + entry.summary.slice(1)}</span>
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-subtle">
            <Badge variant="neutral" size="sm">{entry.area}</Badge>
            <span>{entry.actor.title}</span>
            <span aria-hidden="true">·</span>
            <span>{count} {count === 1 ? 'change' : 'changes'}</span>
            {entry.example ? <Badge variant="outline" size="sm">Example</Badge> : null}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="text-right">
            <span className="block text-xs font-medium text-foreground tabular-nums">{timeOf(entry.at)}</span>
            <span className="hidden text-[0.6875rem] text-faint sm:block">{ago(entry.at)}</span>
          </span>
          <ChevronDown className={cn('size-4 text-faint transition-transform', open && 'rotate-180')} aria-hidden="true" />
        </span>
      </button>
      {open ? (
        <div className="px-5 pb-4 sm:pl-[4.25rem]">
          <div className="overflow-hidden rounded-xl border border-line-subtle">
            <table className="w-full text-sm">
              <thead className="bg-surface-sunken/70 text-left text-xs text-subtle">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">What</th>
                  <th scope="col" className="px-3 py-2 font-medium">Before</th>
                  <th scope="col" className="w-6 px-0 py-2" aria-label="to" />
                  <th scope="col" className="px-3 py-2 font-medium">After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-subtle">
                {entry.changes.map((change, index) => (
                  <tr key={`${change.path}-${index}`} className="align-top">
                    <td className="px-3 py-2 text-foreground">
                      <span className="flex items-center gap-1.5">
                        {change.kind === 'added' ? <Plus className="size-3 shrink-0 text-success" aria-label="Added" /> : change.kind === 'removed' ? <Minus className="size-3 shrink-0 text-danger" aria-label="Removed" /> : null}
                        <span className="break-words">{change.path}</span>
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      {change.before !== undefined ? <span className="rounded bg-danger-soft/60 px-1.5 py-0.5 break-words text-danger line-through decoration-danger/40">{change.before}</span> : <span className="text-faint">—</span>}
                    </td>
                    <td className="px-0 py-2 text-faint"><ArrowRight className="size-3.5" aria-hidden="true" /></td>
                    <td className="px-3 py-2">
                      {change.after !== undefined ? <span className="rounded bg-success-soft/60 px-1.5 py-0.5 break-words text-success">{change.after}</span> : <span className="text-faint">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-subtle">
            <span>
              {new Date(entry.at).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' })}
              {entry.more ? ` · ${entry.more} more changes not shown` : ''}
            </span>
            {entry.href ? (
              <Link href={entry.href} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                Open {entry.area}
                <ArrowRight className="size-3" aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
    </li>
  )
}
