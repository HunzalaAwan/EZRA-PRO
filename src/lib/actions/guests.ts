'use server'

import { getCustomerById, getCustomersByTenant } from '@/lib/demo'
import { getWorkspaceTenant } from '@/lib/workspace'

/* ==========================================================================
   Guest lookups for client screens (Memberships), run on the server so the
   guest list — thousands of rows — never ships to the browser. Always
   scoped to the workspace the dashboard is showing.
   ========================================================================== */

export interface GuestPick {
  id: string
  name: string
  email: string
  phone: string
  totalBookings: number
}

const toPick = (customer: { id: string; firstName: string; lastName: string; email: string; phone: string; totalBookings: number }): GuestPick => ({
  id: customer.id,
  name: `${customer.firstName} ${customer.lastName}`,
  email: customer.email,
  phone: customer.phone,
  totalBookings: customer.totalBookings,
})

/** Up to 8 guests whose name, email or phone has the words typed. */
export async function findGuests(query: string): Promise<GuestPick[]> {
  const q = query.trim().toLowerCase()
  if (q.length < 2) return []
  const tenant = await getWorkspaceTenant()
  const words = q.split(/\s+/)
  const found: GuestPick[] = []
  for (const customer of getCustomersByTenant(tenant.id)) {
    const text = `${customer.firstName} ${customer.lastName} ${customer.email} ${customer.phone}`.toLowerCase()
    if (words.every((word) => text.includes(word))) found.push(toPick(customer))
    if (found.length >= 8) break
  }
  return found
}

/** The guest records for these emails, so members can link to their profile. Lowercased email → guest. */
export async function guestsByEmail(emails: string[]): Promise<Record<string, GuestPick>> {
  const wanted = new Set(emails.map((email) => email.trim().toLowerCase()).filter(Boolean))
  if (wanted.size === 0) return {}
  const tenant = await getWorkspaceTenant()
  const out: Record<string, GuestPick> = {}
  for (const customer of getCustomersByTenant(tenant.id)) {
    const email = customer.email.toLowerCase()
    if (wanted.has(email)) out[email] = toPick(customer)
  }
  return out
}

/** One guest by id, only within this workspace. */
export async function guestById(id: string): Promise<GuestPick | null> {
  const tenant = await getWorkspaceTenant()
  const customer = getCustomerById(id)
  return customer && customer.tenantId === tenant.id ? toPick(customer) : null
}
