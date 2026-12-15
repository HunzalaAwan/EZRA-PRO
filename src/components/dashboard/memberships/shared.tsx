'use client'

import * as React from 'react'
import { Plus, X } from 'lucide-react'

import type { BadgeVariant } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import type { MemberStatus } from '@/lib/memberships'

/* ==========================================================================
   Small pieces the Memberships screens share.
   ========================================================================== */

export const STATUS_VARIANT: Record<MemberStatus, BadgeVariant> = {
  active: 'success',
  past_due: 'danger',
  paused: 'warning',
  cancelling: 'neutral',
  cancelled: 'outline',
}

export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`
export const int = (text: string, min: number, max: number) => Math.max(min, Math.min(max, Number.parseInt(text, 10) || 0))
/** Major units in a field ("49.50") to minor units. */
export const toMinor = (text: string) => Math.max(0, Math.round((Number.parseFloat(text) || 0) * 100))
export const toMajor = (value: number) => (value > 0 ? String(value / 100) : '')

export function csvDownload(rows: string[][], filename: string) {
  const csv = rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export function Section({ id, title, description, children }: { id?: string; title: string; description?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-4 flex-col gap-4 border-t border-line-subtle pt-6 first:border-0 first:pt-0">
      <div>
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
        {description ? <p className="mt-0.5 text-sm text-muted">{description}</p> : null}
      </div>
      {children}
    </section>
  )
}

export function SwitchRow({ checked, onChange, label, description }: { checked: boolean; onChange: (value: boolean) => void; label: string; description?: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-line px-4 py-3">
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">{label}</span>
        {description ? <span className="mt-0.5 block text-xs text-muted">{description}</span> : null}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </label>
  )
}

/** A list of one-line entries: add, edit in place, remove. */
export function LinesEditor({ value, onChange, placeholder, max = 12, label }: { value: string[]; onChange: (next: string[]) => void; placeholder: string; max?: number; label: string }) {
  const [draft, setDraft] = React.useState('')
  const add = () => {
    const line = draft.trim()
    if (!line || value.length >= max) return
    onChange([...value, line.slice(0, 90)])
    setDraft('')
  }
  return (
    <div className="flex flex-col gap-2">
      {value.length > 0 ? (
        <ul className="flex list-none flex-col gap-1.5 p-0">
          {value.map((line, index) => (
            <li key={index} className="flex items-center gap-2">
              <Input aria-label={`${label} ${index + 1}`} value={line} onChange={(event) => onChange(value.map((entry, at) => (at === index ? event.target.value.slice(0, 90) : entry)))} />
              <Button variant="ghost" size="sm" aria-label={`Remove ${line || 'line'}`} onClick={() => onChange(value.filter((_, at) => at !== index))}>
                <X className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {value.length < max ? (
        <div className="flex gap-2">
          <Input
            aria-label={`Add ${label.toLowerCase()}`}
            value={draft}
            placeholder={placeholder}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                add()
              }
            }}
          />
          <Button variant="secondary" size="sm" leftIcon={<Plus />} onClick={add} disabled={!draft.trim()}>
            Add
          </Button>
        </div>
      ) : null}
    </div>
  )
}
