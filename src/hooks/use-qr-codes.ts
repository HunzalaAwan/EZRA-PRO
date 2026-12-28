'use client'

import * as React from 'react'

import { QR_EVENT, readQrStore, writeQrStore, type QrStore } from '@/lib/qr-codes'

/* ==========================================================================
   QR codes, partners and what they brought in, for one business. The first
   visit starts from an example set; scans and bookings from the storefront
   arrive through the same store, in this tab or another.
   ========================================================================== */

export function useQrCodes(tenantSlug: string, seed: () => QrStore) {
  const [store, setStore] = React.useState<QrStore | null>(null)

  React.useEffect(() => {
    const load = () => {
      const saved = readQrStore(tenantSlug)
      if (saved) return setStore(saved)
      const first = seed()
      writeQrStore(tenantSlug, first)
      setStore(first)
    }
    load()
    const sync = () => setStore(readQrStore(tenantSlug))
    window.addEventListener(QR_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(QR_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantSlug])

  const save = React.useCallback(
    (next: (current: QrStore) => QrStore) =>
      setStore((current) => {
        if (!current) return current
        const value = next(current)
        writeQrStore(tenantSlug, value)
        return value
      }),
    [tenantSlug],
  )

  return { store, save }
}
