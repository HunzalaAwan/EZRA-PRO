'use client'

import * as React from 'react'

import { recordQrVisit } from '@/lib/qr-codes'

/**
 * On any storefront page opened from a QR code (?qr=<code>): count the scan and
 * remember the code, so a booking made in the next 30 days is credited to it.
 */
export function QrVisit({ tenantSlug }: { tenantSlug: string }) {
  React.useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('qr')
    if (code) recordQrVisit(tenantSlug, code)
  }, [tenantSlug])
  return null
}
