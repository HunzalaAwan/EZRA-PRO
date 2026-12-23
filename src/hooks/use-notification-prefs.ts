'use client'

import * as React from 'react'

import { defaultNotificationPrefs, mergeNotificationPrefs, type NotificationPrefs } from '@/lib/notification-prefs'

/* ==========================================================================
   The team's notification settings for one business, kept in the browser
   for the demo. Changes save as they are made and reach other open tabs.
   ========================================================================== */

const keyFor = (slug: string) => `ezra:notifications:${slug}`
const EVENT = 'ezra:notifications'

interface TenantLike {
  slug: string
  contact: { email: string; phone: string }
}

function read(tenant: TenantLike): NotificationPrefs {
  const base = defaultNotificationPrefs(tenant.contact)
  try {
    const raw = window.localStorage.getItem(keyFor(tenant.slug))
    return mergeNotificationPrefs(base, raw ? (JSON.parse(raw) as Partial<NotificationPrefs>) : null)
  } catch {
    return base
  }
}

export function useNotificationPrefs(tenant: TenantLike) {
  const [prefs, setPrefs] = React.useState<NotificationPrefs>(() => defaultNotificationPrefs(tenant.contact))
  const [ready, setReady] = React.useState(false)

  React.useEffect(() => {
    setPrefs(read(tenant))
    setReady(true)
    const sync = () => setPrefs(read(tenant))
    window.addEventListener(EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(EVENT, sync)
      window.removeEventListener('storage', sync)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant.slug])

  const save = React.useCallback(
    (next: NotificationPrefs | ((current: NotificationPrefs) => NotificationPrefs)) =>
      setPrefs((current) => {
        const value = typeof next === 'function' ? next(current) : next
        try {
          window.localStorage.setItem(keyFor(tenant.slug), JSON.stringify(value))
          window.setTimeout(() => window.dispatchEvent(new Event(EVENT)), 0)
        } catch {
          /* storage blocked: lives until reload */
        }
        return value
      }),
    [tenant.slug],
  )

  return { prefs, save, ready }
}
