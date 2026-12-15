'use client'

import Link from 'next/link'

import { useMemberships } from '@/hooks/use-memberships'
import { isListed } from '@/lib/memberships'

/* ==========================================================================
   Where the storefront mentions memberships: a footer link while any plan
   is listed. Memberships stand on their own; they aren't sold on, or used
   for, anything booked.
   ========================================================================== */

export function MembershipsFooterLink({ tenantSlug }: { tenantSlug: string }) {
  const { plans } = useMemberships(tenantSlug, '')
  if (!plans.some(isListed)) return null
  return (
    <li>
      <Link href={`/book/${tenantSlug}/memberships`} className="text-sm text-muted transition-colors hover:text-primary">
        Memberships
      </Link>
    </li>
  )
}
