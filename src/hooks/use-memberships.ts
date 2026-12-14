'use client'

import * as React from 'react'

import { defaultMembers, defaultPlans, type Member, type MemberUse, type MembershipPlan } from '@/lib/memberships'

/* ==========================================================================
   useMemberships — the plans a business sells and the people on them, kept
   in the browser (`ezra:memberships:<slug>`) over the demo defaults. The
   dashboard, the storefront's join page and checkout all read this one
   store, so a guest who joins can book with it straight away.
   ========================================================================== */

export const MEMBERSHIPS_EVENT = 'ezra:memberships'
const keyFor = (slug: string) => `ezra:memberships:${slug}`

interface MembershipStore {
  plans?: MembershipPlan[]
  members?: Member[]
}

function read(slug: string) {
  try {
    return window.localStorage.getItem(keyFor(slug)) ?? ''
  } catch {
    return ''
  }
}

/** What's saved right now, to check a large photo really went in. */
export const readMembershipsRaw = read

export function useMemberships(slug: string, todayKey: string) {
  const subscribe = React.useCallback((onChange: () => void) => {
    window.addEventListener('storage', onChange)
    window.addEventListener(MEMBERSHIPS_EVENT, onChange)
    return () => {
      window.removeEventListener('storage', onChange)
      window.removeEventListener(MEMBERSHIPS_EVENT, onChange)
    }
  }, [])
  const raw = React.useSyncExternalStore(subscribe, () => read(slug), () => '')
  const store = React.useMemo<MembershipStore>(() => {
    if (!raw) return {}
    try {
      return JSON.parse(raw) as MembershipStore
    } catch {
      return {}
    }
  }, [raw])

  const plans = React.useMemo(() => store.plans ?? defaultPlans(slug), [store.plans, slug])
  const members = React.useMemo(() => store.members ?? (todayKey ? defaultMembers(slug, todayKey) : []), [store.members, slug, todayKey])

  const write = React.useCallback(
    (patch: MembershipStore | null) => {
      try {
        if (patch) window.localStorage.setItem(keyFor(slug), JSON.stringify({ plans, members, ...patch }))
        else window.localStorage.removeItem(keyFor(slug))
      } catch {
        /* storage blocked */
      }
      window.dispatchEvent(new Event(MEMBERSHIPS_EVENT))
    },
    [slug, plans, members],
  )

  return {
    plans,
    members,
    savePlan: (plan: MembershipPlan) =>
      write({ plans: plans.some((entry) => entry.id === plan.id) ? plans.map((entry) => (entry.id === plan.id ? plan : entry)) : [...plans, plan] }),
    deletePlan: (id: string) => write({ plans: plans.filter((entry) => entry.id !== id) }),
    addMember: (member: Member) => write({ members: [member, ...members] }),
    updateMember: (id: string, patch: Partial<Member>) => write({ members: members.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)) }),
    /** After a booking paid with a membership. */
    recordUse: (id: string, use: MemberUse) => write({ members: members.map((entry) => (entry.id === id ? { ...entry, uses: [...entry.uses, use] } : entry)) }),
    reset: () => write(null),
    hasEdits: raw !== '',
  }
}
