'use client'

import * as React from 'react'
import {
  Banknote,
  Copy,
  Download,
  FileDown,
  Handshake,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  Plus,
  Printer,
  QrCode as QrIcon,
  ScanLine,
  Share2,
  Ticket,
  Trash2,
  Wallet,
} from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { EmptyState } from '@/components/ui/empty-state'
import { Field } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { StatCard, StatGrid } from '@/components/ui/stat'
import { TicketQr } from '@/components/ui/ticket-qr'
import { toast } from '@/components/ui/toaster'
import { useQrCodes } from '@/hooks/use-qr-codes'
import {
  ATTRIBUTION_DAYS,
  PARTNER_KINDS,
  PLACEMENTS,
  newId,
  newQrCode,
  qrLink,
  qrSvg,
  seedQrStore,
  type CommissionType,
  type Partner,
  type QrCode,
  type QrStore,
} from '@/lib/qr-codes'
import { cn, formatCurrency, formatDateShort } from '@/lib/utils'
import type { CurrencyCode } from '@/types'
import type { PricingActivity } from './pricing-client'

/* ==========================================================================
   QR CODES
   Make a QR code for every place that sends you guests: a hotel lobby, a
   tour desk, a café counter, a sign at the beach. Every scan and every
   booking from it is counted, and the partner behind it earns their
   commission automatically. Three views: the codes, the partners (what each
   has earned, been paid and is owed) and the bookings that came through.
   ========================================================================== */

type View = 'codes' | 'partners' | 'bookings'

const commissionLabel = (partner: Pick<Partner, 'commission'>, currency: CurrencyCode) =>
  partner.commission.type === 'percent'
    ? `${partner.commission.value}% of each booking`
    : partner.commission.type === 'per_guest'
      ? `${formatCurrency(partner.commission.value, currency, { decimals: partner.commission.value % 100 !== 0 })} per guest`
      : `${formatCurrency(partner.commission.value, currency, { decimals: partner.commission.value % 100 !== 0 })} per booking`

const kindLabel = (kind: Partner['kind']) => PARTNER_KINDS.find((entry) => entry.value === kind)?.label ?? 'Partner'
const placementLabel = (placement: QrCode['placement']) => PLACEMENTS.find((entry) => entry.value === placement)?.label ?? 'Somewhere else'

function download(name: string, type: string, data: BlobPart) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function downloadPng(name: string, svg: string, size = 1024) {
  const image = new Image()
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve()
    image.onerror = () => reject(new Error('Could not draw the QR code'))
    image.src = url
  })
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  canvas.getContext('2d')?.drawImage(image, 0, 0, size, size)
  URL.revokeObjectURL(url)
  canvas.toBlob((blob) => {
    if (blob) download(name, 'image/png', blob)
  }, 'image/png')
}

const escapeHtml = (value: string) => value.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] ?? char)

function printPoster({ business, link, label, partner, activity }: { business: string; link: string; label: string; partner?: string; activity?: string }) {
  const popup = window.open('', '_blank', 'width=720,height=960')
  if (!popup) return toast.error('Allow pop-ups to print the poster')
  popup.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(business)} QR poster</title>
<style>
  @page { size: A5; margin: 14mm }
  * { box-sizing: border-box }
  body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; color: #0b0b12; display: grid; place-items: center; min-height: 100vh }
  .card { width: 100%; max-width: 520px; border: 2px solid #0b0b12; border-radius: 28px; padding: 40px 36px; text-align: center }
  .eyebrow { font-size: 13px; letter-spacing: .18em; text-transform: uppercase; opacity: .65 }
  h1 { margin: 10px 0 6px; font-size: 34px; line-height: 1.1 }
  p { margin: 0; font-size: 16px; opacity: .8 }
  .qr { margin: 26px auto 18px; width: 300px; height: 300px }
  .qr svg { width: 100%; height: 100% }
  .link { font-size: 12px; opacity: .6; word-break: break-all }
  .partner { margin-top: 18px; font-size: 13px; opacity: .7 }
</style></head><body><div class="card">
  <div class="eyebrow">${escapeHtml(business)}</div>
  <h1>Scan to book${activity ? `<br>${escapeHtml(activity)}` : ''}</h1>
  <p>Live availability and instant confirmation on your phone.</p>
  <div class="qr">${qrSvg(link, 600)}</div>
  <div class="link">${escapeHtml(link)}</div>
  ${partner ? `<div class="partner">Brought to you by ${escapeHtml(partner)} · ${escapeHtml(label)}</div>` : ''}
</div><script>window.onload = () => { window.print() }</script></body></html>`)
  popup.document.close()
}

export function QrCodesTab({ tenantSlug, tenantName, currency, activities, todayKey }: { tenantSlug: string; tenantName: string; currency: CurrencyCode; activities: PricingActivity[]; todayKey: string }) {
  const { store, save } = useQrCodes(tenantSlug, () => seedQrStore(activities, todayKey))
  const [view, setView] = React.useState<View>('codes')
  const [origin, setOrigin] = React.useState('')
  const [editingCode, setEditingCode] = React.useState<QrCode | 'new' | null>(null)
  const [editingPartner, setEditingPartner] = React.useState<Partner | 'new' | null>(null)
  const [payoutFor, setPayoutFor] = React.useState<Partner | null>(null)
  React.useEffect(() => setOrigin(window.location.origin), [])

  if (!store) return <div className="h-64 animate-pulse rounded-2xl bg-surface-sunken/60" aria-label="Loading QR codes" />

  const partnerById = new Map(store.partners.map((partner) => [partner.id, partner]))
  const activityBySlug = new Map(activities.map((activity) => [activity.slug, activity]))

  /* What each code and each partner brought in. */
  const byCode = new Map<string, { bookings: number; total: number; commission: number }>()
  const byPartner = new Map<string, { bookings: number; total: number; earned: number; paid: number; codes: number }>()
  for (const partner of store.partners) byPartner.set(partner.id, { bookings: 0, total: 0, earned: 0, paid: 0, codes: 0 })
  for (const code of store.codes) {
    byCode.set(code.id, { bookings: 0, total: 0, commission: 0 })
    const entry = byPartner.get(code.partnerId)
    if (entry) entry.codes += 1
  }
  for (const booking of store.bookings) {
    const code = byCode.get(booking.codeId)
    if (code) {
      code.bookings += 1
      code.total += booking.total
      code.commission += booking.commission
    }
    const partner = byPartner.get(booking.partnerId)
    if (partner) {
      partner.bookings += 1
      partner.total += booking.total
      partner.earned += booking.commission
    }
  }
  for (const payout of store.payouts) {
    const partner = byPartner.get(payout.partnerId)
    if (partner) partner.paid += payout.amount
  }

  const scans = Object.values(store.scans).reduce((sum, count) => sum + count, 0)
  const bookings = store.bookings.length
  const booked = store.bookings.reduce((sum, booking) => sum + booking.total, 0)
  const owed = [...byPartner.values()].reduce((sum, entry) => sum + Math.max(0, entry.earned - entry.paid), 0)

  const linkOf = (code: QrCode) => qrLink(origin, tenantSlug, code)

  const copyLink = async (code: QrCode) => {
    try {
      await navigator.clipboard.writeText(linkOf(code))
      toast.success('Link copied')
    } catch {
      toast.error('Could not copy')
    }
  }
  const share = async (code: QrCode) => {
    const link = linkOf(code)
    if (navigator.share) {
      try {
        await navigator.share({ title: `Book with ${tenantName}`, text: `Scan or tap to book with ${tenantName}`, url: link })
      } catch {
        /* closed the share sheet */
      }
    } else void copyLink(code)
  }
  const fileName = (code: QrCode) => `${tenantSlug}-qr-${code.code.toLowerCase()}`

  const statement = (partner: Partner) => {
    const rows = store.bookings.filter((booking) => booking.partnerId === partner.id)
    const csv = [
      ['Date', 'Reference', 'Activity', 'QR code', 'Guests', 'Booking total', 'Commission'].join(','),
      ...rows.map((booking) => {
        const code = store.codes.find((entry) => entry.id === booking.codeId)
        return [booking.at.slice(0, 10), booking.reference, `"${booking.activityName.replace(/"/g, '""')}"`, `"${(code?.label ?? '').replace(/"/g, '""')}"`, booking.party, (booking.total / 100).toFixed(2), (booking.commission / 100).toFixed(2)].join(',')
      }),
    ].join('\n')
    download(`${partner.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-commission.csv`, 'text/csv;charset=utf-8', csv)
  }

  return (
    <div className="flex flex-col gap-5">
      {/* ---------- what QR codes have brought in ---------- */}
      <StatGrid columns={4}>
        <StatCard accent="lagoon" icon={ScanLine} stat={{ label: 'Scans', value: scans, format: 'number', hint: 'Each phone counted once per visit.' }} />
        <StatCard accent="reef" icon={Ticket} stat={{ label: 'Bookings from QR codes', value: bookings, format: 'number', hint: scans > 0 ? `${((bookings / scans) * 100).toFixed(1)}% of scans became a booking.` : undefined }} />
        <StatCard accent="sunset" icon={Wallet} stat={{ label: 'Booked through QR codes', value: booked, format: 'currency', currency }} compact />
        <StatCard accent="coral" icon={Handshake} stat={{ label: 'Commission owed to partners', value: owed, format: 'currency', currency, hint: 'Earned and not yet paid.' }} compact />
      </StatGrid>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="QR code views"
          value={view}
          onValueChange={setView}
          options={[
            { value: 'codes', label: 'QR codes', count: store.codes.filter((code) => code.active).length },
            { value: 'partners', label: 'Partners', count: store.partners.filter((partner) => partner.active).length },
            { value: 'bookings', label: 'Bookings', count: bookings },
          ]}
        />
        {view === 'codes' ? (
          <Button leftIcon={<Plus />} onClick={() => setEditingCode('new')}>
            New QR code
          </Button>
        ) : view === 'partners' ? (
          <Button leftIcon={<Plus />} onClick={() => setEditingPartner('new')}>
            Add partner
          </Button>
        ) : null}
      </div>

      {/* ================= codes ================= */}
      {view === 'codes' ? (
        store.codes.length === 0 ? (
          <EmptyState
            icon={QrIcon}
            title="No QR codes yet"
            description="Make one for each hotel, desk or spot that sends you guests, and see exactly what each brings in."
            action={<Button leftIcon={<Plus />} onClick={() => setEditingCode('new')}>New QR code</Button>}
          />
        ) : (
          <ul className="grid list-none gap-4 p-0 content-lg:grid-cols-2 content-xl:grid-cols-3">
            {store.codes.map((code) => {
              const partner = partnerById.get(code.partnerId)
              const stats = byCode.get(code.id) ?? { bookings: 0, total: 0, commission: 0 }
              const scanned = store.scans[code.id] ?? 0
              const activity = code.activitySlug ? activityBySlug.get(code.activitySlug) : undefined
              return (
                <li key={code.id}>
                  <Card className={cn('h-full', !code.active && 'opacity-70')}>
                    <CardContent className="flex h-full flex-col gap-4 pt-5">
                      <div className="flex items-start gap-4">
                        <div className="shrink-0 rounded-xl border border-line bg-white p-1.5">
                          {origin ? <TicketQr value={linkOf(code)} size={96} label={`QR code for ${code.label}`} /> : <div className="size-24" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className="line-clamp-2 text-sm font-semibold text-foreground">{code.label}</p>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <IconButton variant="ghost" size="xs" aria-label={`More for ${code.label}`} className="-mt-1 -mr-1 shrink-0">
                                  <MoreHorizontal />
                                </IconButton>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onSelect={() => setEditingCode(code)}>
                                  <Pencil /> Edit
                                </DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => void downloadPng(`${fileName(code)}.png`, qrSvg(linkOf(code), 1024))}>
                                  <Download /> Download PNG
                                </DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => download(`${fileName(code)}.svg`, 'image/svg+xml', qrSvg(linkOf(code), 1024))}>
                                  <FileDown /> Download SVG (for printers)
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onSelect={() => save((current) => ({ ...current, codes: current.codes.map((entry) => (entry.id === code.id ? { ...entry, active: !entry.active } : entry)) }))}
                                >
                                  {code.active ? <Pause /> : <Play />} {code.active ? 'Pause' : 'Turn back on'}
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-danger"
                                  onSelect={() => {
                                    save((current) => ({ ...current, codes: current.codes.filter((entry) => entry.id !== code.id) }))
                                    toast('QR code deleted', { description: 'Its bookings stay in the history.' })
                                  }}
                                >
                                  <Trash2 /> Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-subtle">
                            {partner ? partner.name : 'Your own spot, no commission'} · {placementLabel(code.placement)}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-subtle">Opens {activity ? activity.name : 'your storefront'}</p>
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <span className="rounded-md bg-surface-sunken px-1.5 py-0.5 font-mono text-[0.6875rem] font-semibold tracking-wider">{code.code}</span>
                            {!code.active ? (
                              <Badge variant="neutral" size="sm">
                                Paused
                              </Badge>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <dl className="grid grid-cols-4 gap-2 rounded-xl bg-surface-sunken/50 px-3 py-2.5 text-center">
                        {[
                          ['Scans', String(scanned)],
                          ['Bookings', String(stats.bookings)],
                          ['Booked', formatCurrency(stats.total, currency, { compact: true })],
                          ['Commission', partner ? formatCurrency(stats.commission, currency, { compact: true }) : '—'],
                        ].map(([label, value]) => (
                          <div key={label} className="min-w-0">
                            <dt className="truncate text-[0.6875rem] text-subtle">{label}</dt>
                            <dd className="truncate text-sm font-semibold text-foreground tabular-nums">{value}</dd>
                          </div>
                        ))}
                      </dl>

                      <div className="mt-auto flex flex-wrap gap-2">
                        <Button size="sm" variant="secondary" leftIcon={<Printer />} onClick={() => printPoster({ business: tenantName, link: linkOf(code), label: code.label, partner: partner?.name, activity: activity?.name })}>
                          Print poster
                        </Button>
                        <Button size="sm" variant="ghost" leftIcon={<Download />} onClick={() => void downloadPng(`${fileName(code)}.png`, qrSvg(linkOf(code), 1024))}>
                          PNG
                        </Button>
                        <Button size="sm" variant="ghost" leftIcon={<Copy />} onClick={() => void copyLink(code)}>
                          Link
                        </Button>
                        <Button size="sm" variant="ghost" leftIcon={<Share2 />} onClick={() => void share(code)}>
                          Share
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </li>
              )
            })}
          </ul>
        )
      ) : null}

      {/* ================= partners ================= */}
      {view === 'partners' ? (
        store.partners.length === 0 ? (
          <EmptyState
            icon={Handshake}
            title="No partners yet"
            description="Add the hotels, desks and shops that send you guests, with the commission each earns."
            action={<Button leftIcon={<Plus />} onClick={() => setEditingPartner('new')}>Add partner</Button>}
          />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Partners and their commission</CardTitle>
              <CardDescription>Commission is worked out on each booking from a partner&rsquo;s QR codes, at their rate on the day.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[56rem] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-y border-line bg-surface-sunken/60 text-xs font-semibold text-muted">
                      <th className="px-4 py-2.5">Partner</th>
                      <th className="px-3 py-2.5">Commission</th>
                      <th className="px-3 py-2.5 text-right">Codes</th>
                      <th className="px-3 py-2.5 text-right">Bookings</th>
                      <th className="px-3 py-2.5 text-right">Booked</th>
                      <th className="px-3 py-2.5 text-right">Earned</th>
                      <th className="px-3 py-2.5 text-right">Paid</th>
                      <th className="px-3 py-2.5 text-right">Owed</th>
                      <th className="px-4 py-2.5">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {store.partners.map((partner) => {
                      const stats = byPartner.get(partner.id) ?? { bookings: 0, total: 0, earned: 0, paid: 0, codes: 0 }
                      const due = Math.max(0, stats.earned - stats.paid)
                      return (
                        <tr key={partner.id} className={cn('border-b border-line-subtle last:border-0', !partner.active && 'opacity-60')}>
                          <td className="px-4 py-3">
                            <p className="font-medium text-foreground">{partner.name}</p>
                            <p className="text-xs text-subtle">
                              {kindLabel(partner.kind)}
                              {partner.email ? ` · ${partner.email}` : ''}
                            </p>
                          </td>
                          <td className="px-3 py-3 text-muted">{commissionLabel(partner, currency)}</td>
                          <td className="px-3 py-3 text-right tabular-nums">{stats.codes}</td>
                          <td className="px-3 py-3 text-right tabular-nums">{stats.bookings}</td>
                          <td className="px-3 py-3 text-right tabular-nums">{formatCurrency(stats.total, currency)}</td>
                          <td className="px-3 py-3 text-right tabular-nums">{formatCurrency(stats.earned, currency, { decimals: true })}</td>
                          <td className="px-3 py-3 text-right text-muted tabular-nums">{formatCurrency(stats.paid, currency, { decimals: true })}</td>
                          <td className={cn('px-3 py-3 text-right font-semibold tabular-nums', due > 0 ? 'text-warning' : 'text-success')}>{formatCurrency(due, currency, { decimals: true })}</td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1">
                              <Button size="xs" variant="secondary" leftIcon={<Banknote />} disabled={due === 0} onClick={() => setPayoutFor(partner)}>
                                Pay
                              </Button>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <IconButton variant="ghost" size="xs" aria-label={`More for ${partner.name}`}>
                                    <MoreHorizontal />
                                  </IconButton>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onSelect={() => setEditingPartner(partner)}>
                                    <Pencil /> Edit
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onSelect={() => statement(partner)}>
                                    <FileDown /> Download statement (CSV)
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onSelect={() => {
                                      setEditingCode({ id: '', code: '', label: `${partner.name}, front desk`, placement: partner.kind === 'hotel' ? 'front_desk' : 'counter', partnerId: partner.id, activitySlug: '', active: true, createdAt: '' })
                                    }}
                                  >
                                    <QrIcon /> New QR code for {partner.name}
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onSelect={() => save((current) => ({ ...current, partners: current.partners.map((entry) => (entry.id === partner.id ? { ...entry, active: !entry.active } : entry)) }))}>
                                    {partner.active ? <Pause /> : <Play />} {partner.active ? 'Pause commission' : 'Resume commission'}
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )
      ) : null}

      {/* ================= bookings ================= */}
      {view === 'bookings' ? (
        store.bookings.length === 0 ? (
          <EmptyState icon={Ticket} title="No bookings from QR codes yet" description={`When someone scans a code and books within ${ATTRIBUTION_DAYS} days, the booking shows here.`} />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Bookings that came through a QR code</CardTitle>
              <CardDescription>A booking counts when it is made within {ATTRIBUTION_DAYS} days of scanning, on the same phone. The most recent scan wins.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[48rem] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-y border-line bg-surface-sunken/60 text-xs font-semibold text-muted">
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-3 py-2.5">Booking</th>
                      <th className="px-3 py-2.5">QR code</th>
                      <th className="px-3 py-2.5 text-right">Guests</th>
                      <th className="px-3 py-2.5 text-right">Total</th>
                      <th className="px-4 py-2.5 text-right">Commission</th>
                    </tr>
                  </thead>
                  <tbody>
                    {store.bookings.map((booking) => {
                      const code = store.codes.find((entry) => entry.id === booking.codeId)
                      const partner = partnerById.get(booking.partnerId)
                      return (
                        <tr key={booking.reference} className="border-b border-line-subtle last:border-0">
                          <td className="px-4 py-3 whitespace-nowrap text-muted">{formatDateShort(booking.at)}</td>
                          <td className="px-3 py-3">
                            <p className="font-medium text-foreground">{booking.activityName}</p>
                            <p className="font-mono text-xs text-subtle">{booking.reference}</p>
                          </td>
                          <td className="px-3 py-3">
                            <p className="text-foreground">{code?.label ?? 'Deleted code'}</p>
                            <p className="text-xs text-subtle">{partner ? partner.name : 'Your own spot'}</p>
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums">{booking.party}</td>
                          <td className="px-3 py-3 text-right tabular-nums">{formatCurrency(booking.total, currency)}</td>
                          <td className="px-4 py-3 text-right font-medium tabular-nums">{booking.commission > 0 ? formatCurrency(booking.commission, currency, { decimals: true }) : '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )
      ) : null}

      <p className="text-xs text-subtle">
        How tracking works: each QR code opens your storefront with its own code in the link. The scan is counted, and any booking made on that phone in the next {ATTRIBUTION_DAYS} days is credited to the code and its partner.
      </p>

      {editingCode ? (
        <CodeDialog
          initial={editingCode === 'new' ? null : editingCode}
          store={store}
          activities={activities}
          currency={currency}
          onClose={() => setEditingCode(null)}
          onAddPartner={() => {
            setEditingCode(null)
            setEditingPartner('new')
          }}
          onSave={(code) => {
            save((current) => {
              const exists = current.codes.some((entry) => entry.id === code.id)
              return { ...current, codes: exists ? current.codes.map((entry) => (entry.id === code.id ? code : entry)) : [code, ...current.codes] }
            })
            toast.success(editingCode !== 'new' && editingCode.id ? 'QR code saved' : 'QR code ready', { description: editingCode !== 'new' && editingCode.id ? undefined : 'Print the poster or download it for your partner.' })
            setEditingCode(null)
            setView('codes')
          }}
        />
      ) : null}

      {editingPartner ? (
        <PartnerDialog
          initial={editingPartner === 'new' ? null : editingPartner}
          currency={currency}
          onClose={() => setEditingPartner(null)}
          onSave={(partner) => {
            save((current) => {
              const exists = current.partners.some((entry) => entry.id === partner.id)
              return { ...current, partners: exists ? current.partners.map((entry) => (entry.id === partner.id ? partner : entry)) : [...current.partners, partner] }
            })
            toast.success(editingPartner === 'new' ? `${partner.name} added` : 'Partner saved', { description: editingPartner === 'new' ? 'Now make a QR code for them.' : undefined })
            setEditingPartner(null)
          }}
        />
      ) : null}

      {payoutFor ? (
        <PayoutDialog
          partner={payoutFor}
          owed={Math.max(0, (byPartner.get(payoutFor.id)?.earned ?? 0) - (byPartner.get(payoutFor.id)?.paid ?? 0))}
          currency={currency}
          onClose={() => setPayoutFor(null)}
          onSave={(amount, note) => {
            save((current) => ({ ...current, payouts: [...current.payouts, { id: newId('pay'), partnerId: payoutFor.id, amount, note, at: new Date().toISOString().slice(0, 19) }] }))
            toast.success(`${formatCurrency(amount, currency, { decimals: true })} recorded as paid to ${payoutFor.name}`)
            setPayoutFor(null)
          }}
        />
      ) : null}
    </div>
  )
}

/* ==========================================================================
   DIALOGS
   ========================================================================== */

function CodeDialog({
  initial,
  store,
  activities,
  currency,
  onClose,
  onAddPartner,
  onSave,
}: {
  initial: QrCode | null
  store: QrStore
  activities: PricingActivity[]
  currency: CurrencyCode
  onClose: () => void
  onAddPartner: () => void
  onSave: (code: QrCode) => void
}) {
  const editing = Boolean(initial?.id)
  const [label, setLabel] = React.useState(initial?.label ?? '')
  const [placement, setPlacement] = React.useState<QrCode['placement']>(initial?.placement ?? 'front_desk')
  const [partnerId, setPartnerId] = React.useState(initial?.partnerId ?? '')
  const [activitySlug, setActivitySlug] = React.useState(initial?.activitySlug ?? '')
  const partner = store.partners.find((entry) => entry.id === partnerId)
  const valid = label.trim().length >= 2

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit QR code' : 'New QR code'}</DialogTitle>
          <DialogDescription>One code for each place, so you can see exactly what each one brings in.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <Field label="Where it goes" required description="So you know which code is which, e.g. “Seaview lobby, by the lifts”.">
            {(control) => <Input {...control} value={label} autoFocus onChange={(e) => setLabel(e.target.value.slice(0, 80))} />}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Kind of place">
              {(control) => (
                <Select value={placement} onValueChange={(value) => setPlacement(value as QrCode['placement'])}>
                  <SelectTrigger {...control}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PLACEMENTS.map((entry) => (
                      <SelectItem key={entry.value} value={entry.value}>
                        {entry.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
            <Field label="Opens">
              {(control) => (
                <Select value={activitySlug || 'store'} onValueChange={(value) => setActivitySlug(value === 'store' ? '' : value)}>
                  <SelectTrigger {...control}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="store">Your whole storefront</SelectItem>
                    {activities.map((activity) => (
                      <SelectItem key={activity.slug} value={activity.slug}>
                        {activity.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
          </div>
          <Field label="Partner who earns commission" description={partner ? `Earns ${commissionLabel(partner, currency)}.` : 'Leave as your own spot for signs and flyers that earn nobody commission.'}>
            {(control) => (
              <div className="flex gap-2">
                <Select value={partnerId || 'none'} onValueChange={(value) => setPartnerId(value === 'none' ? '' : value)}>
                  <SelectTrigger {...control} className="min-w-0 flex-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Your own spot, no commission</SelectItem>
                    {store.partners.map((entry) => (
                      <SelectItem key={entry.id} value={entry.id}>
                        {entry.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button variant="secondary" leftIcon={<Plus />} onClick={onAddPartner}>
                  Partner
                </Button>
              </div>
            )}
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            leftIcon={<QrIcon />}
            disabled={!valid}
            onClick={() =>
              onSave({
                id: initial?.id || newId('qr'),
                code: initial?.code || newQrCode(store.codes.map((entry) => entry.code)),
                label: label.trim(),
                placement,
                partnerId,
                activitySlug,
                active: initial?.active ?? true,
                createdAt: initial?.createdAt || new Date().toISOString().slice(0, 19),
              })
            }
          >
            {editing ? 'Save' : 'Make QR code'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PartnerDialog({ initial, currency, onClose, onSave }: { initial: Partner | null; currency: CurrencyCode; onClose: () => void; onSave: (partner: Partner) => void }) {
  const [name, setName] = React.useState(initial?.name ?? '')
  const [kind, setKind] = React.useState<Partner['kind']>(initial?.kind ?? 'hotel')
  const [contactName, setContactName] = React.useState(initial?.contactName ?? '')
  const [email, setEmail] = React.useState(initial?.email ?? '')
  const [phone, setPhone] = React.useState(initial?.phone ?? '')
  const [type, setType] = React.useState<CommissionType>(initial?.commission.type ?? 'percent')
  // Percent as typed; fixed amounts in major units while editing.
  const [value, setValue] = React.useState(() => (initial ? String(initial.commission.type === 'percent' ? initial.commission.value : initial.commission.value / 100) : '10'))
  const amount = Number(value)
  const valid = name.trim().length >= 2 && Number.isFinite(amount) && amount > 0 && (type !== 'percent' || amount <= 100)

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{initial ? 'Edit partner' : 'Add a partner'}</DialogTitle>
          <DialogDescription>A hotel, desk or shop that sends you guests, and what they earn for each booking.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" required>
              {(control) => <Input {...control} value={name} autoFocus placeholder="Seaview Hotel" onChange={(e) => setName(e.target.value.slice(0, 80))} />}
            </Field>
            <Field label="Kind">
              {(control) => (
                <Select value={kind} onValueChange={(next) => setKind(next as Partner['kind'])}>
                  <SelectTrigger {...control}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PARTNER_KINDS.map((entry) => (
                      <SelectItem key={entry.value} value={entry.value}>
                        {entry.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
            <Field label="Contact" optional>
              {(control) => <Input {...control} value={contactName} placeholder="Who to talk to" onChange={(e) => setContactName(e.target.value)} />}
            </Field>
            <Field label="Email" optional description="For their commission statements.">
              {(control) => <Input {...control} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
            </Field>
            <Field label="Phone" optional className="sm:col-span-2">
              {(control) => <Input {...control} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />}
            </Field>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-line p-4">
            <p className="text-sm font-medium text-foreground">Commission</p>
            <Segmented
              label="Commission type"
              value={type}
              onValueChange={(next) => {
                setType(next)
                setValue(next === 'percent' ? '10' : '5')
              }}
              options={[
                { value: 'percent', label: '% of booking' },
                { value: 'per_booking', label: 'Per booking' },
                { value: 'per_guest', label: 'Per guest' },
              ]}
              size="sm"
            />
            <Field label={type === 'percent' ? 'Percentage' : 'Amount'} error={!valid && value !== '' && name.trim().length >= 2 ? 'Enter an amount above zero (no more than 100%).' : undefined}>
              {(control) => <Input {...control} type="number" inputMode="decimal" min={0} step={type === 'percent' ? 0.5 : 0.5} value={value} onChange={(e) => setValue(e.target.value)} suffix={type === 'percent' ? '%' : currency} className="w-40" />}
            </Field>
            <p className="text-xs text-subtle">
              On a {formatCurrency(20000, currency)} booking for 2 guests they would earn{' '}
              <span className="font-medium text-foreground">
                {Number.isFinite(amount) && amount > 0 ? formatCurrency(type === 'percent' ? Math.round(200 * amount) : type === 'per_guest' ? Math.round(amount * 100) * 2 : Math.round(amount * 100), currency, { decimals: true }) : '—'}
              </span>
              .
            </p>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!valid}
            onClick={() =>
              onSave({
                id: initial?.id ?? newId('ptn'),
                name: name.trim(),
                kind,
                contactName: contactName.trim(),
                email: email.trim(),
                phone: phone.trim(),
                commission: { type, value: type === 'percent' ? amount : Math.round(amount * 100) },
                active: initial?.active ?? true,
                createdAt: initial?.createdAt ?? new Date().toISOString().slice(0, 19),
              })
            }
          >
            {initial ? 'Save' : 'Add partner'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PayoutDialog({ partner, owed, currency, onClose, onSave }: { partner: Partner; owed: number; currency: CurrencyCode; onClose: () => void; onSave: (amount: number, note: string) => void }) {
  const [value, setValue] = React.useState((owed / 100).toFixed(2))
  const [note, setNote] = React.useState('Bank transfer')
  const amount = Math.round(Number(value) * 100)
  const valid = Number.isFinite(amount) && amount > 0
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Record a payment to {partner.name}</DialogTitle>
          <DialogDescription>
            They are owed {formatCurrency(owed, currency, { decimals: true })}. Pay them your usual way, then record it here.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <Field label="Amount paid">
            {(control) => <Input {...control} type="number" inputMode="decimal" min={0} step={0.01} value={value} onChange={(e) => setValue(e.target.value)} suffix={currency} />}
          </Field>
          <Field label="How" optional>
            {(control) => <Input {...control} value={note} onChange={(e) => setNote(e.target.value.slice(0, 80))} />}
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button leftIcon={<Banknote />} disabled={!valid} onClick={() => onSave(amount, note.trim())}>
            Record payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
