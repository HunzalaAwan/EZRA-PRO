import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { TODAY_KEY, getStorefront } from '@/lib/demo'
import { MembershipShop } from '@/components/storefront/membership-shop'

export const metadata: Metadata = {
  title: 'Memberships',
}

export default async function MembershipsPage({ params, searchParams }: { params: Promise<{ tenant: string }>; searchParams: Promise<{ plan?: string }> }) {
  const { tenant: slug } = await params
  const { plan } = await searchParams
  const storefront = getStorefront(slug)
  if (!storefront) notFound()
  const { tenant, activities } = storefront
  return (
    <MembershipShop
      tenantSlug={tenant.slug}
      tenantName={tenant.name}
      currency={tenant.currency}
      todayKey={TODAY_KEY}
      activities={activities.map((activity) => ({ slug: activity.slug, name: activity.name }))}
      initialPlan={plan}
    />
  )
}
