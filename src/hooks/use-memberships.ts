'use client'

import * as React from 'react'

import { defaultMembers, defaultPlans, normalizeMember, normalizePlan, type Member, type MembershipPlan, type Visit } from '@/lib/memberships'

/* ==========================================================================
   useMemberships — the plans a business sells and the people on them, kept
   in the browser (`ezra:memberships:v2:<slug>`) over the demo defaults. The
   dashboard, a guest's profile and the storefront's join page all read this
   one store, so someone who joins online shows up at the desk straight away.
   ========================================================================== */

export const MEMBERSHIPS_EVENT = 'ezra:memberships'
const keyFor = (slug: string) => `ezra:memberships:v2:${slug}`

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
  const store = React.useMemo<{ plans?: unknown[]; members?: unknown[] }>(() => {
    if (!raw) return {}
    try {
      const parsed = JSON.parse(raw) as { plans?: unknown; members?: unknown }
      return { plans: Array.isArray(parsed.plans) ? parsed.plans : undefined, members: Array.isArray(parsed.members) ? parsed.members : undefined }
    } catch {
      return {}
    }
  }, [raw])

  const plans = React.useMemo<MembershipPlan[]>(
    () => (store.plans ? store.plans.filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === 'object').map((entry) => normalizePlan(entry)).filter((plan) => plan.id) : defaultPlans(slug, todayKey)),
    [store.plans, slug, todayKey],
  )
  const members = React.useMemo<Member[]>(
    () =>
      store.members
        ? store.members
            .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === 'object')
            .map((entry) => normalizeMember(entry, plans))
            .filter((member): member is Member => member !== null)
        : defaultMembers(slug, todayKey),
    [store.members, plans, slug, todayKey],
  )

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

  const updateMember = (id: string, patch: Partial<Member>) => write({ members: members.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)) })

  return {
    plans,
    members,
    savePlan: (plan: MembershipPlan) => write({ plans: plans.some((entry) => entry.id === plan.id) ? plans.map((entry) => (entry.id === plan.id ? plan : entry)) : [...plans, plan] }),
    deletePlan: (id: string) => write({ plans: plans.filter((entry) => entry.id !== id) }),
    addMember: (member: Member) => write({ members: [member, ...members] }),
    updateMember,
    checkIn: (id: string, visit: Visit) => write({ members: members.map((entry) => (entry.id === id ? { ...entry, visits: [...entry.visits, visit] } : entry)) }),
    undoVisit: (id: string, visitId: string) => write({ members: members.map((entry) => (entry.id === id ? { ...entry, visits: entry.visits.filter((visit) => visit.id !== visitId) } : entry)) }),
    reset: () => write(null),
    hasEdits: raw !== '',
  }
}
