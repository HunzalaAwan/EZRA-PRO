import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'

import { PageHeader } from '@/components/dashboard/page-header'
import { RescheduleClient, type RescheduleSlot } from '@/components/dashboard/bookings/reschedule-client'
import { Button } from '@/components/ui/button'
import { NOW, getActivitiesByTenant, isoLocal, tenantById } from '@/lib/demo-core'
import { getBookingDetail, getStorefrontAvailability } from '@/lib/demo'
import type { ActivityKind } from '@/types'

/*
 * The team moving a booking: any activity of the business on the left, then a
 * day, a time and tickets on the right, with the price for this booking that
 * day editable. What the guest already paid counts toward the new total.
 */

/** Kinds sold by the ticket at a set time, which a booking can be moved between. */
const MOVABLE: ActivityKind[] = ['trip', 'activity', 'lesson', 'charter', 'package']
const DAYS_AHEAD = 90

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const detail = getBookingDetail(id)
  return { title: detail ? `Reschedule ${detail.booking.reference}` : 'Booking not found' }
}

export default async function ReschedulePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const detail = getBookingDetail(id)
  if (!detail) notFound()
  const { booking, activity, customer, departure } = detail
  if (booking.status === 'cancelled' || booking.status === 'refunded' || booking.status === 'completed' || activity.kind === 'transfer') redirect(`/dashboard/bookings/${id}`)

  const tenant = tenantById.get(booking.tenantId)
  if (!tenant) notFound()
  const activities = getActivitiesByTenant(tenant.id).filter((entry) => entry.id === activity.id || (entry.status === 'live' && MOVABLE.includes(entry.kind)))
  if (!activities.some((entry) => entry.id === activity.id)) activities.unshift(activity)

  // Every upcoming time of every activity, small: the browser only needs the seats and the pricing inputs.
  const slots: Record<string, RescheduleSlot[]> = {}
  for (const entry of activities) {
    slots[entry.id] = getStorefrontAvailability(entry.id, DAYS_AHEAD).map((row) => ({
      departureId: row.departure.id,
      startsAt: row.departure.startsAt,
      seatsLeft: row.seatsLeft,
      capacity: row.departure.capacity,
      booked: row.departure.booked,
      priceMultiplier: row.departure.priceMultiplier,
    }))
  }

  return (
    <div className="flex flex-col gap-5 pb-16">
      <PageHeader
        className="mb-0"
        title={`Reschedule ${booking.reference}`}
        description={`${customer.firstName} ${customer.lastName} · currently ${activity.name}`}
        actions={
          <Button asChild variant="secondary" leftIcon={<ArrowLeft />}>
            <Link href={`/dashboard/bookings/${id}`}>Back to booking</Link>
          </Button>
        }
      />
      <RescheduleClient
        tenant={{ id: tenant.id, slug: tenant.slug, name: tenant.name }}
        booking={booking}
        bookedActivity={activity}
        bookedDeparture={{ id: departure.id, startsAt: departure.startsAt, endsAt: departure.endsAt }}
        customer={{ firstName: customer.firstName, lastName: customer.lastName, email: customer.email, phone: customer.phone }}
        activities={activities}
        slots={slots}
        nowIso={isoLocal(NOW)}
      />
    </div>
  )
}
