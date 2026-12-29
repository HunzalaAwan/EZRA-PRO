'use client'

import * as React from 'react'
import { Check, Download, FileDown, Printer, RotateCcw } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/components/ui/toaster'
import { ALL_POSTER_TEMPLATES, guessNiche } from '@/lib/qr-poster-designs'
import { PAPER_SIZES, POSTER_ACCENTS, POSTER_H, POSTER_NICHES, POSTER_W, escapeXml, qrMatrix, type PaperSize, type PosterInput, type PosterNiche, type PosterTemplate } from '@/lib/qr-posters'
import { cn } from '@/lib/utils'

/* ==========================================================================
   Poster studio — pick a design for a QR code, make the words yours, choose
   a colour and a paper size, then print it or download it. The preview is
   the exact drawing that prints.
   ========================================================================== */

export interface PosterSubject {
  link: string
  code: string
  label: string
  business: string
  partner?: string
  activity?: string
}

const defaults = (subject: PosterSubject) => ({
  headline: subject.activity ? `Scan to book ${subject.activity}` : 'Scan to book your next adventure',
  subline: 'Live times, instant confirmation, right on your phone.',
  offer: '',
  footer: subject.partner ? `Brought to you by ${subject.partner}` : (() => {
    try {
      return new URL(subject.link).host
    } catch {
      return ''
    }
  })(),
})

function fileBase(subject: PosterSubject, template: string) {
  return `${subject.business}-${subject.code}-${template}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

function download(name: string, type: string, data: BlobPart) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** The poster as a PNG at print resolution (about 300 dpi on A5, 200 on A4). */
async function downloadPng(name: string, svg: string) {
  const scale = 3
  const image = new Image()
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Could not draw the poster'))
      image.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = POSTER_W * scale
    canvas.height = POSTER_H * scale
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No canvas')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    canvas.toBlob((blob) => {
      if (blob) download(name, 'image/png', blob)
    }, 'image/png')
  } catch {
    toast.error('Could not make the image', { description: 'Try Print, or download the SVG instead.' })
  } finally {
    URL.revokeObjectURL(url)
  }
}

function printPoster(svg: string, title: string, paper: PaperSize) {
  const popup = window.open('', '_blank', 'width=760,height=1000')
  if (!popup) {
    toast.error('Allow pop-ups to print the poster')
    return
  }
  const css = PAPER_SIZES.find((entry) => entry.value === paper)?.css ?? 'A4'
  popup.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeXml(title)}</title>
<style>
  @page { size: ${css} portrait; margin: 0 }
  html, body { margin: 0; height: 100%; background: #fff }
  body { display: flex; align-items: center; justify-content: center; -webkit-print-color-adjust: exact; print-color-adjust: exact }
  svg { width: 100vw; height: 100vh; display: block }
</style></head><body>${svg.replace('<svg ', '<svg preserveAspectRatio="xMidYMid meet" ')}<script>window.onload = () => { setTimeout(() => window.print(), 150) }</script></body></html>`)
  popup.document.close()
}

/** Inline SVGs share the page's ids: give each drawing its own, so every poster keeps its own gradients. */
function scopeIds(markup: string, scope: string): string {
  return markup.replace(/id="([^"]+)"/g, `id="${scope}-$1"`).replace(/url\(#([^)]+)\)/g, `url(#${scope}-$1)`)
}

type NicheFilter = 'all' | PosterNiche

export function PosterStudio({ subject, onClose }: { subject: PosterSubject | null; onClose: () => void }) {
  const [templateId, setTemplateId] = React.useState(ALL_POSTER_TEMPLATES[0]!.id)
  const [niche, setNiche] = React.useState<NicheFilter>('all')
  const [words, setWords] = React.useState(() => (subject ? defaults(subject) : { headline: '', subline: '', offer: '', footer: '' }))
  const [accent, setAccent] = React.useState<string | null>(null)
  const [showFooter, setShowFooter] = React.useState(true)
  const [showCode, setShowCode] = React.useState(true)
  const [paper, setPaper] = React.useState<PaperSize>('A4')

  // A new code starts from its own words.
  React.useEffect(() => {
    if (!subject) return
    setWords(defaults(subject))
    setAccent(null)
    // Start on designs for what the code opens, when that is clear.
    const guess = guessNiche(`${subject.activity ?? ''} ${subject.label} ${subject.business}`)
    setNiche(guess ?? 'all')
    const first = guess ? ALL_POSTER_TEMPLATES.find((entry) => entry.niches.includes(guess)) : undefined
    if (first) setTemplateId(first.id)
  }, [subject])

  const matrix = React.useMemo(() => (subject ? qrMatrix(subject.link) : null), [subject])
  const template = ALL_POSTER_TEMPLATES.find((entry) => entry.id === templateId) ?? ALL_POSTER_TEMPLATES[0]!

  const inputFor = React.useCallback(
    (forTemplate: PosterTemplate, useAccent: string | null, useWords: typeof words): PosterInput => ({
      business: subject?.business ?? '',
      headline: useWords.headline.trim() || 'Scan to book',
      subline: useWords.subline.trim(),
      offer: useWords.offer.trim() || undefined,
      footer: showFooter ? useWords.footer.trim() || undefined : undefined,
      code: showCode ? subject?.code : undefined,
      accent: useAccent ?? forTemplate.accent,
    }),
    [subject, showFooter, showCode],
  )

  const poster = React.useMemo(() => (matrix ? template.render(inputFor(template, accent, words), matrix) : ''), [matrix, template, inputFor, accent, words])
  // The picker shows the designs in view with the same words, each in its own colours.
  // It follows the typing a beat behind, so the big preview stays quick.
  const lazyWords = React.useDeferredValue(words)
  const shown = React.useMemo(() => (niche === 'all' ? ALL_POSTER_TEMPLATES : ALL_POSTER_TEMPLATES.filter((entry) => entry.niches.includes(niche))), [niche])
  const thumbs = React.useMemo(
    () => (matrix ? new Map(shown.map((entry) => [entry.id, scopeIds(entry.render(inputFor(entry, null, lazyWords), matrix), `t-${entry.id}`)])) : new Map<string, string>()),
    [matrix, shown, inputFor, lazyWords],
  )
  const counts = React.useMemo(() => {
    const tally = new Map<PosterNiche, number>()
    for (const entry of ALL_POSTER_TEMPLATES) for (const value of entry.niches) tally.set(value, (tally.get(value) ?? 0) + 1)
    return tally
  }, [])

  if (!subject) return null
  const set = (patch: Partial<typeof words>) => setWords((current) => ({ ...current, ...patch }))
  const swatches = [template.accent, ...POSTER_ACCENTS.filter((color) => color.toLowerCase() !== template.accent.toLowerCase())]
  const base = fileBase(subject, template.id)

  return (
    <Dialog open={subject !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="full" className="flex flex-col">
        <DialogHeader divider>
          <DialogTitle>Print a poster for {subject.label}</DialogTitle>
          <DialogDescription>Pick a design, make the words yours and print it. Every scan of it is counted for this code.</DialogDescription>
        </DialogHeader>
        <DialogBody className="min-h-0 flex-1 overflow-y-auto p-0 content-lg:overflow-hidden">
          <div className="grid min-h-full content-lg:h-full content-lg:grid-cols-[17rem_minmax(0,1fr)_20rem]">
            {/* Designs */}
            <aside aria-label="Designs" className="border-b border-line-subtle p-4 content-lg:overflow-y-auto content-lg:border-r content-lg:border-b-0">
              <p className="mb-2 text-xs font-semibold tracking-wide text-subtle uppercase">
                {shown.length} {shown.length === 1 ? 'design' : 'designs'}
                {niche === 'all' ? null : <span className="font-normal normal-case tracking-normal"> of {ALL_POSTER_TEMPLATES.length}</span>}
              </p>
              <div role="group" aria-label="Show designs for" className="mb-4 flex flex-wrap gap-1.5">
                {[{ value: 'all' as NicheFilter, label: 'All', count: ALL_POSTER_TEMPLATES.length }, ...POSTER_NICHES.map((entry) => ({ value: entry.value as NicheFilter, label: entry.label, count: counts.get(entry.value) ?? 0 }))].map((chip) => {
                  const on = chip.value === niche
                  return (
                    <button
                      key={chip.value}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setNiche(chip.value)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors',
                        on ? 'border-primary bg-primary text-white' : 'border-line bg-surface text-muted hover:border-line-strong hover:text-foreground',
                      )}
                    >
                      {chip.label}
                      <span className={cn('tabular-nums', on ? 'text-white/75' : 'text-faint')}>{chip.count}</span>
                    </button>
                  )
                })}
              </div>
              <ul className="grid list-none grid-cols-3 gap-3 p-0 sm:grid-cols-6 content-lg:grid-cols-2">
                {shown.map((entry) => {
                  const on = entry.id === templateId
                  const thumb = thumbs.get(entry.id)
                  return (
                    <li key={entry.id}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => {
                          setTemplateId(entry.id)
                          setAccent(null)
                        }}
                        className="group flex w-full flex-col gap-1.5 text-left"
                      >
                        <span
                          className={cn(
                            'relative block overflow-hidden rounded-lg border bg-white shadow-sm transition-all [&_svg]:block [&_svg]:h-auto [&_svg]:w-full',
                            on ? 'border-primary ring-2 ring-primary ring-offset-2 ring-offset-surface' : 'border-line group-hover:-translate-y-0.5 group-hover:shadow-md',
                          )}
                          dangerouslySetInnerHTML={{ __html: thumb ?? '' }}
                        />
                        <span className={cn('flex items-center gap-1 truncate text-xs', on ? 'font-semibold text-foreground' : 'text-muted')}>
                          {on ? <Check className="size-3 shrink-0 text-primary" aria-hidden="true" /> : null}
                          {entry.name}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </aside>

            {/* Preview */}
            <section aria-label="Preview" className="flex flex-col items-center justify-center gap-3 bg-surface-sunken/60 p-5 sm:p-8 content-lg:overflow-y-auto">
              <div
                className="w-full max-w-[26rem] overflow-hidden rounded-md bg-white shadow-2xl shadow-black/20 ring-1 ring-black/5 [&_svg]:block [&_svg]:h-auto [&_svg]:w-full"
                dangerouslySetInnerHTML={{ __html: scopeIds(poster, 'preview') }}
              />
              <p className="text-center text-xs text-subtle">
                <span className="font-medium text-foreground">{template.name}</span> · {template.description}
              </p>
            </section>

            {/* Controls */}
            <aside aria-label="Make it yours" className="flex flex-col gap-4 border-t border-line-subtle p-4 content-lg:overflow-y-auto content-lg:border-t-0 content-lg:border-l">
              <Field label="Headline">
                {(control) => <Input {...control} value={words.headline} maxLength={70} onChange={(event) => set({ headline: event.target.value })} />}
              </Field>
              <Field label="Line under it">
                {(control) => <Input {...control} value={words.subline} maxLength={90} onChange={(event) => set({ subline: event.target.value })} />}
              </Field>
              <Field label="Offer" optional description="Shown on a badge, like “10% off when you book here”.">
                {(control) => <Input {...control} value={words.offer} maxLength={34} placeholder="None" onChange={(event) => set({ offer: event.target.value })} />}
              </Field>

              <div className="flex flex-col gap-2">
                <span className="text-sm font-medium text-foreground">Colour</span>
                <div role="radiogroup" aria-label="Colour" className="flex flex-wrap gap-2">
                  {swatches.map((color) => {
                    const on = (accent ?? template.accent).toLowerCase() === color.toLowerCase()
                    return (
                      <button
                        key={color}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        aria-label={color === template.accent ? 'The design’s own colour' : color}
                        onClick={() => setAccent(color === template.accent ? null : color)}
                        className={cn('grid size-8 place-items-center rounded-full ring-offset-2 ring-offset-surface transition-transform hover:scale-110', on && 'ring-2 ring-foreground')}
                        style={{ backgroundColor: color }}
                      >
                        {on ? <Check className="size-3.5 text-white mix-blend-difference" aria-hidden="true" /> : null}
                      </button>
                    )
                  })}
                  <label className="relative grid size-8 cursor-pointer place-items-center rounded-full border border-dashed border-line-strong text-xs text-subtle hover:border-foreground" title="Any colour">
                    +
                    <input type="color" aria-label="Any colour" value={accent ?? template.accent} onChange={(event) => setAccent(event.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
                  </label>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <label className="flex items-center justify-between gap-3 text-sm">
                  <span>
                    <span className="block font-medium text-foreground">Small print</span>
                    <span className="block text-xs text-subtle">Who it&rsquo;s from, at the foot.</span>
                  </span>
                  <Switch size="sm" checked={showFooter} onCheckedChange={setShowFooter} aria-label="Show the small print" />
                </label>
                {showFooter ? <Input size="sm" aria-label="Small print" value={words.footer} maxLength={60} onChange={(event) => set({ footer: event.target.value })} /> : null}
                <label className="flex items-center justify-between gap-3 text-sm">
                  <span>
                    <span className="block font-medium text-foreground">Code {subject.code}</span>
                    <span className="block text-xs text-subtle">Printed on designs that have room for it.</span>
                  </span>
                  <Switch size="sm" checked={showCode} onCheckedChange={setShowCode} aria-label="Show the code" />
                </label>
              </div>

              <Field label="Paper">
                {({ id }) => (
                  <Select value={paper} onValueChange={(value) => setPaper(value as PaperSize)}>
                    <SelectTrigger id={id}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PAPER_SIZES.map((entry) => (
                        <SelectItem key={entry.value} value={entry.value}>
                          {entry.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </Field>

              <div className="mt-auto flex flex-col gap-2 pt-2">
                <Button leftIcon={<Printer />} onClick={() => printPoster(poster, `${subject.business} · ${template.name}`, paper)}>
                  Print poster
                </Button>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" size="sm" leftIcon={<Download />} onClick={() => void downloadPng(`${base}.png`, poster)}>
                    PNG
                  </Button>
                  <Button variant="secondary" size="sm" leftIcon={<FileDown />} onClick={() => download(`${base}.svg`, 'image/svg+xml', poster)}>
                    SVG
                  </Button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setWords(defaults(subject))
                    setAccent(null)
                    setShowFooter(true)
                    setShowCode(true)
                  }}
                  className="inline-flex items-center justify-center gap-1 text-xs text-subtle hover:text-foreground"
                >
                  <RotateCcw className="size-3" aria-hidden="true" />
                  Start the words again
                </button>
              </div>
            </aside>
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
