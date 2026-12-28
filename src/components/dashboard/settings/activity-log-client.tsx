'use client'

import * as React from 'react'
import Link from 'next/link'
import { ArrowRight, ChevronDown, History, Pencil, Plus, Trash2, type LucideIcon } from 'lucide-react'

import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { SearchInput } from '@/components/ui/search-input'
import { AUDIT_EVENT, AUDIT_RETENTION_DAYS, auditKey, readAudit, type AuditAction, type AuditActor, type AuditEntry } from '@/lib/audit-log'
import { cn } from '@/lib/utils'
import type { Tenant } from '@/types'

/* ==========================================================================
   ACTIVITY LOG
   A plain list of the changes made in the last 30 days, newest first. Open
   one to see who made it, when, and what each value was before and after.
   ========================================================================== */

const PAGE = 50

const ACTION: Record<AuditAction, { icon: LucideIcon; tint: string }> = {
  created: { icon: Plus, tint: 'bg-success-soft text-success' },
  updated: { icon: Pencil, tint: 'bg-info-soft text-info' },
  deleted: { icon: Trash2, tint: 'bg-danger-soft text-danger' },
}

const ROLE: Record<string, string> = { owner: 'Owner', admin: 'Admin', manager: 'Manager', staff: 'Staff', guide: 'Guide' }

/** The log, live: a change saved on another page or tab shows straight away. Example entries are left out. */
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

export function ActivityLogClient({ tenant, initialPerson }: { tenant: Tenant; team?: AuditActor[]; initialPerson?: string }) {
  const entries = useAuditLog(tenant.slug)
  const [query, setQuery] = React.useState('')
  const [open, setOpen] = React.useState<string | null>(null)
  const [shown, setShown] = React.useState(PAGE)

  // From the Team page: one person's changes. Cleared with a click.
  const [person, setPerson] = React.useState(initialPerson ?? '')
  const personName = person ? entries.find((entry) => entry.actor.id === person)?.actor.name : undefined

  const filtered = React.useMemo(() => {
    const needle = query.trim().toLowerCase()
    return entries.filter((entry) => {
      if (person && entry.actor.id !== person) return false
      if (!needle) return true
      return [entry.summary, entry.area, entry.actor.name, ...entry.changes.flatMap((change) => [change.path, change.before ?? '', change.after ?? ''])].join(' ').toLowerCase().includes(needle)
    })
  }, [entries, query, person])

  React.useEffect(() => setShown(PAGE), [query, person])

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

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 content-lg:flex-row content-lg:items-start content-lg:justify-between">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2">
            <History className="size-4 text-primary" aria-hidden="true" />
            Activity log
          </CardTitle>
          <CardDescription>Every change made in the dashboard over the last {AUDIT_RETENTION_DAYS} days. Open one to see who made it.</CardDescription>
        </div>
        <SearchInput label="Search the log" placeholder="Search…" value={query} onValueChange={setQuery} debounceMs={150} fieldClassName="w-full content-lg:w-64" />
      </CardHeader>

      {personName ? (
        <div className="mx-5 mb-3 flex items-center justify-between gap-3 rounded-xl bg-surface-sunken px-3.5 py-2 text-sm">
          <span className="text-muted">
            Showing changes by <span className="font-medium text-foreground">{personName}</span>
          </span>
          <button type="button" onClick={() => setPerson('')} className="text-xs font-medium text-primary hover:underline">
            Show everyone
          </button>
        </div>
      ) : null}

      <CardContent className="p-0">
        {filtered.length === 0 ? (
          <EmptyState
            variant={entries.length === 0 ? 'no-data' : 'no-results'}
            title={entries.length === 0 ? 'No changes yet' : 'Nothing matches'}
            description={entries.length === 0 ? 'Changes to prices, activities, bookings and settings show up here as soon as anyone makes them.' : 'Try a different word.'}
            className="py-12"
          />
        ) : (
          <div className="border-t border-line-subtle">
            {groups.map((group) => (
              <section key={group.key} aria-label={dayHeading(group.key)}>
                <h3 className="px-5 pt-4 pb-1.5 text-xs font-medium text-subtle">{dayHeading(group.key)}</h3>
                <ol className="flex list-none flex-col p-0">
                  {group.items.map((entry) => (
                    <EntryRow key={entry.id} entry={entry} open={open === entry.id} onToggle={() => setOpen(open === entry.id ? null : entry.id)} />
                  ))}
                </ol>
              </section>
            ))}
            {filtered.length > shown ? (
              <div className="border-t border-line-subtle p-3 text-center">
                <Button variant="ghost" size="sm" onClick={() => setShown(shown + PAGE)}>
                  Show more
                </Button>
              </div>
            ) : (
              <p className="border-t border-line-subtle px-5 py-3 text-center text-xs text-faint">Changes older than {AUDIT_RETENTION_DAYS} days are removed automatically.</p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function EntryRow({ entry, open, onToggle }: { entry: AuditEntry; open: boolean; onToggle: () => void }) {
  const action = ACTION[entry.action]
  const Icon = action.icon
  return (
    <li className={cn('border-b border-line-subtle last:border-b-0', open && 'bg-surface-sunken/40')}>
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-surface-sunken/50">
        <span aria-hidden="true" className={cn('grid size-8 shrink-0 place-items-center rounded-lg', action.tint)}>
          <Icon className="size-3.5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-foreground">{entry.summary}</span>
          <span className="block truncate text-xs text-subtle">{entry.area}</span>
        </span>
        <span className="shrink-0 text-xs text-subtle tabular-nums">{timeOf(entry.at)}</span>
        <ChevronDown className={cn('size-4 shrink-0 text-faint transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>

      {open ? (
        <div className="flex flex-col gap-4 px-5 pt-1 pb-5 sm:pl-16">
          {/* Who did it */}
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3">
            <Avatar name={entry.actor.name} src={entry.actor.avatarUrl} size="md" alt="" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground">{entry.actor.name}</p>
              <p className="text-xs text-subtle">
                {[entry.actor.title, ROLE[entry.actor.role] && ROLE[entry.actor.role] !== entry.actor.title ? ROLE[entry.actor.role] : null].filter(Boolean).join(' · ')}
              </p>
            </div>
            <div className="text-right text-xs text-subtle">
              <p className="font-medium text-foreground">{new Date(entry.at).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</p>
              <p className="tabular-nums">{new Date(entry.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</p>
            </div>
          </div>

          {/* What changed */}
          {entry.changes.length > 0 ? (
            <ul className="flex list-none flex-col gap-2 p-0">
              {entry.changes.map((change, index) => (
                <li key={`${change.path}-${index}`} className="text-sm">
                  <p className="text-xs text-subtle">{change.path}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    {change.kind === 'added' ? (
                      <span className="text-foreground">
                        <span className="text-success">Added</span> {change.after && change.after !== '—' ? change.after : ''}
                      </span>
                    ) : change.kind === 'removed' ? (
                      <span className="text-foreground">
                        <span className="text-danger">Removed</span> {change.before && change.before !== '—' ? change.before : ''}
                      </span>
                    ) : (
                      <>
                        <span className="text-muted line-through decoration-faint">{change.before}</span>
                        <ArrowRight className="size-3 text-faint" aria-hidden="true" />
                        <span className="font-medium text-foreground">{change.after}</span>
                      </>
                    )}
                  </p>
                </li>
              ))}
              {entry.more ? <li className="text-xs text-subtle">and {entry.more} more</li> : null}
            </ul>
          ) : null}

          {entry.href ? (
            <Link href={entry.href} className="inline-flex items-center gap-1 self-start text-xs font-medium text-primary hover:underline">
              Go to {entry.area}
              <ArrowRight className="size-3" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      ) : null}
    </li>
  )
}
