'use client'

import * as React from 'react'

import { useWorkspace } from '@/components/dashboard/workspace-provider'
import { areaForKey, describeWrite, readAudit, writeAudit, auditKey, type AuditActor, type AuditEntry } from '@/lib/audit-log'
import { defaultNotificationPrefs } from '@/lib/notification-prefs'
import { defaultGiftCards, defaultPromos, defaultRules } from '@/lib/pricing'
import type { Tenant } from '@/types'

/* ==========================================================================
   <AuditRecorder> — signs every change made in the dashboard.

   Mounted once in the dashboard shell. It wraps the browser's storage writes:
   when one of this business's stores is saved, it remembers the value from
   before the first write of a burst, waits for the edits to settle (typing a
   name is one change, not twelve), then files one entry comparing before and
   after, signed by the person signed in.

   Only writes that follow something the person did (a click, a key, a drag)
   are logged, so the app seeding its own data on a first visit, or a timer
   tidying up, is never blamed on anyone.
   ========================================================================== */

const SETTLE_MS = 1500
/** How long after a click or key a save still counts as the person's. */
const INTENT_MS = 10_000

interface Pending {
  before: string | null
  after: string | null
  timer: ReturnType<typeof setTimeout>
}

/** What a store holds before anyone saves it: the defaults its page shows, so a first edit reads as that edit. */
function baselineFor(key: string, tenant: Tenant): unknown {
  if (key === `ezra:pricing:${tenant.slug}`) return { rules: defaultRules(tenant.slug), promos: defaultPromos(tenant.slug), giftCards: defaultGiftCards(tenant.slug) }
  if (key === `ezra:notifications:${tenant.slug}`) return defaultNotificationPrefs(tenant.contact)
  return undefined
}

declare global {
  interface Window {
    __ezraAuditPatched?: boolean
    __ezraAuditListener?: (key: string, before: string | null, after: string | null) => void
    __ezraAuditOriginalSet?: (key: string, value: string) => void
  }
}

/** Patch storage once per page; the listener is swapped as the workspace or person changes. */
function patchStorage() {
  if (window.__ezraAuditPatched) return
  window.__ezraAuditPatched = true
  const proto = Storage.prototype
  const originalSet = proto.setItem
  const originalRemove = proto.removeItem
  const originalGet = proto.getItem
  window.__ezraAuditOriginalSet = (key, value) => originalSet.call(window.localStorage, key, value)
  proto.setItem = function setItem(this: Storage, key: string, value: string) {
    const watched = this === window.localStorage && key.startsWith('ezra:') && !key.startsWith('ezra:audit') && window.__ezraAuditListener
    const before = watched ? originalGet.call(this, key) : null
    originalSet.call(this, key, value)
    if (watched && before !== value) window.__ezraAuditListener?.(key, before, value)
  }
  proto.removeItem = function removeItem(this: Storage, key: string) {
    const watched = this === window.localStorage && key.startsWith('ezra:') && !key.startsWith('ezra:audit') && window.__ezraAuditListener
    const before = watched ? originalGet.call(this, key) : null
    originalRemove.call(this, key)
    if (watched && before !== null) window.__ezraAuditListener?.(key, before, null)
  }
}

export function AuditRecorder({ actor }: { actor: AuditActor; team?: AuditActor[] }) {
  const { tenant } = useWorkspace()

  // Tidy the saved log once per visit: entries past 30 days, and the example entries earlier versions added, go.
  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(auditKey(tenant.slug))
      if (raw === null) return
      const saved = JSON.parse(raw) as AuditEntry[]
      const kept = readAudit(tenant.slug).filter((entry) => !entry.example)
      if (Array.isArray(saved) && kept.length !== saved.length) writeAudit(tenant.slug, kept, window.__ezraAuditOriginalSet)
    } catch {
      /* blocked storage or an unreadable log: left as it is */
    }
  }, [tenant.slug])

  React.useEffect(() => {
    patchStorage()
    let lastIntent = 0
    const mark = () => {
      lastIntent = Date.now()
    }
    const intentEvents = ['pointerdown', 'keydown', 'input', 'change', 'drop'] as const
    for (const name of intentEvents) window.addEventListener(name, mark, { capture: true, passive: true })

    const pending = new Map<string, Pending>()
    const file = (key: string) => {
      const entry = pending.get(key)
      if (!entry) return
      clearTimeout(entry.timer)
      pending.delete(key)
      const area = areaForKey(key, tenant)
      if (!area || entry.before === entry.after) return
      const record = describeWrite(area, entry.before, entry.after, actor, entry.before === null ? baselineFor(key, tenant) : undefined)
      if (!record) return
      const set = window.__ezraAuditOriginalSet ?? ((k: string, v: string) => window.localStorage.setItem(k, v))
      writeAudit(tenant.slug, [record, ...readAudit(tenant.slug)], set)
    }

    window.__ezraAuditListener = (key, before, after) => {
      if (!areaForKey(key, tenant)) return
      const existing = pending.get(key)
      if (!existing && Date.now() - lastIntent > INTENT_MS) return
      if (existing) clearTimeout(existing.timer)
      pending.set(key, { before: existing ? existing.before : before, after, timer: setTimeout(() => file(key), SETTLE_MS) })
    }

    // Leaving the page or switching tab files whatever is still settling.
    const flush = () => {
      for (const key of [...pending.keys()]) file(key)
    }
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onHide)

    return () => {
      flush()
      window.__ezraAuditListener = undefined
      for (const name of intentEvents) window.removeEventListener(name, mark, { capture: true })
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [tenant, actor])

  return null
}
