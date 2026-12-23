'use client'

import { useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, CalendarCheck, Check, Mail, Send } from 'lucide-react'
import { z } from 'zod'

import { Button } from '@/components/ui/button'
import { Field, FieldGroup } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/ui/toaster'
import { useReducedMotionSafe } from '@/hooks/use-reduced-motion-safe'
import { VERTICALS } from '@/lib/data/verticals'
import { submitLead } from '@/lib/leads'
import { EASE_OUT_EXPO, TRANSITION_DEFAULT, TRANSITION_NONE } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { VOLUME_OPTIONS } from '../contact/contact-form'

/* ==========================================================================
   /demo — the request form.

   The /contact demo form plus a phone number with its country code, a
   website (optional, for operators without one) and the booking system
   they use today. It submits through the same `submitLead` as /contact.
   After sending, a confirmation: the team writes back to set the time.
   ========================================================================== */

/** Dial codes, the markets the team sells into first, then the rest A to Z. */
const DIAL_CODES = [
  { code: 'US', dial: '+1', label: 'United States / Canada' },
  { code: 'GB', dial: '+44', label: 'United Kingdom' },
  { code: 'AU', dial: '+61', label: 'Australia' },
  { code: 'NZ', dial: '+64', label: 'New Zealand' },
  { code: 'PT', dial: '+351', label: 'Portugal' },
  { code: 'MX', dial: '+52', label: 'Mexico' },
  { code: 'AE', dial: '+971', label: 'United Arab Emirates' },
  { code: 'AR', dial: '+54', label: 'Argentina' },
  { code: 'AT', dial: '+43', label: 'Austria' },
  { code: 'BR', dial: '+55', label: 'Brazil' },
  { code: 'CL', dial: '+56', label: 'Chile' },
  { code: 'CO', dial: '+57', label: 'Colombia' },
  { code: 'CR', dial: '+506', label: 'Costa Rica' },
  { code: 'HR', dial: '+385', label: 'Croatia' },
  { code: 'DK', dial: '+45', label: 'Denmark' },
  { code: 'EG', dial: '+20', label: 'Egypt' },
  { code: 'FJ', dial: '+679', label: 'Fiji' },
  { code: 'FR', dial: '+33', label: 'France' },
  { code: 'DE', dial: '+49', label: 'Germany' },
  { code: 'GR', dial: '+30', label: 'Greece' },
  { code: 'IS', dial: '+354', label: 'Iceland' },
  { code: 'IN', dial: '+91', label: 'India' },
  { code: 'ID', dial: '+62', label: 'Indonesia' },
  { code: 'IE', dial: '+353', label: 'Ireland' },
  { code: 'IT', dial: '+39', label: 'Italy' },
  { code: 'JP', dial: '+81', label: 'Japan' },
  { code: 'MY', dial: '+60', label: 'Malaysia' },
  { code: 'MV', dial: '+960', label: 'Maldives' },
  { code: 'MT', dial: '+356', label: 'Malta' },
  { code: 'MA', dial: '+212', label: 'Morocco' },
  { code: 'NL', dial: '+31', label: 'Netherlands' },
  { code: 'NO', dial: '+47', label: 'Norway' },
  { code: 'PK', dial: '+92', label: 'Pakistan' },
  { code: 'PE', dial: '+51', label: 'Peru' },
  { code: 'PH', dial: '+63', label: 'Philippines' },
  { code: 'SA', dial: '+966', label: 'Saudi Arabia' },
  { code: 'SG', dial: '+65', label: 'Singapore' },
  { code: 'ZA', dial: '+27', label: 'South Africa' },
  { code: 'ES', dial: '+34', label: 'Spain' },
  { code: 'SE', dial: '+46', label: 'Sweden' },
  { code: 'CH', dial: '+41', label: 'Switzerland' },
  { code: 'TH', dial: '+66', label: 'Thailand' },
  { code: 'TR', dial: '+90', label: 'Türkiye' },
  { code: 'VN', dial: '+84', label: 'Vietnam' },
] as const

const BOOKING_SYSTEMS = ['FareHarbor', 'Peek', 'Rezdy', 'Bókun', 'Other', 'None'] as const

const demoSchema = z.object({
  name: z.string().trim().min(2, 'Tell us who we are talking to.'),
  email: z.email('Use a work email we can reply to.'),
  country: z.string().min(1, 'Pick the country code.'),
  phone: z
    .string()
    .trim()
    .refine((value) => value.replace(/\D/g, '').length >= 6, 'Add a number we can reach you on.')
    .refine((value) => value.replace(/\D/g, '').length <= 15, 'That number looks too long.'),
  company: z.string().trim().min(2, 'What is the business called?'),
  website: z
    .string()
    .trim()
    .refine((value) => value === '' || /^(https?:\/\/)?[^\s.]+(\.[^\s.]+)+(\/\S*)?$/i.test(value), 'That does not look like a web address. Leave it empty if you do not have one.'),
  vertical: z.string().min(1, 'Pick the closest match. We will tailor the demo.'),
  volume: z.string().min(1, 'A rough band is fine.'),
  currentSystem: z.string(),
  message: z.string().trim().max(1200, 'Keep it under 1,200 characters. We will ask the rest on the call.'),
})

type FieldName = keyof z.infer<typeof demoSchema>

const EMPTY: Record<FieldName, string> = {
  name: '',
  email: '',
  country: 'US',
  phone: '',
  company: '',
  website: '',
  vertical: '',
  volume: '',
  currentSystem: '',
  message: '',
}

export function DemoForm({ className }: { className?: string }) {
  const reduceMotion = useReducedMotionSafe()
  const [values, setValues] = useState<Record<FieldName, string>>(EMPTY)
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({})
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success'>('idle')
  const formRef = useRef<HTMLFormElement>(null)

  const setValue = (field: FieldName, next: string) => {
    setValues((current) => ({ ...current, [field]: next }))
    setErrors((current) => {
      if (!current[field]) return current
      const { [field]: _removed, ...rest } = current
      return rest
    })
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (status === 'submitting') return

    const parsed = demoSchema.safeParse(values)
    if (!parsed.success) {
      const next: Partial<Record<FieldName, string>> = {}
      for (const issue of parsed.error.issues) {
        const field = issue.path[0]
        if (typeof field === 'string' && !(field in next)) next[field as FieldName] = issue.message
      }
      setErrors(next)
      const first = Object.keys(next)[0]
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
      return
    }

    const dial = DIAL_CODES.find((entry) => entry.code === values.country)?.dial ?? ''
    setStatus('submitting')
    await submitLead('demo', {
      name: parsed.data.name,
      email: parsed.data.email,
      phone: `${dial} ${parsed.data.phone}`.trim(),
      company: parsed.data.company,
      website: parsed.data.website || undefined,
      vertical: parsed.data.vertical,
      volume: parsed.data.volume,
      currentSystem: parsed.data.currentSystem || undefined,
      message: parsed.data.message || undefined,
    })
    setStatus('success')
    toast.success('Demo request received', { description: 'We will email you to set a time.' })
  }

  const enter = reduceMotion ? TRANSITION_NONE : TRANSITION_DEFAULT
  const firstName = values.name.trim().split(' ')[0] || 'there'

  return (
    <div className={cn('relative', className)}>
      <AnimatePresence mode="wait" initial={false}>
        {status === 'success' ? (
          <motion.div
            key="success"
            initial={reduceMotion ? false : { opacity: 0, y: 12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={enter}
            className="relative overflow-hidden rounded-[1.5rem] bg-cal-honeydew p-7 sm:p-10"
          >
            <div role="status" aria-live="polite">
              <motion.span
                initial={reduceMotion ? false : { scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={reduceMotion ? { duration: 0 } : { duration: 0.5, delay: 0.08, ease: EASE_OUT_EXPO }}
                className="relative flex size-14 items-center justify-center rounded-2xl bg-success-soft text-success"
              >
                <span aria-hidden="true" className="absolute inset-0 animate-pulse-ring rounded-2xl bg-success/25" />
                <Check className="relative size-7" strokeWidth={2.75} aria-hidden="true" />
              </motion.span>
              <h2 className="mt-6 font-display text-[1.5rem] leading-[1.2] font-medium tracking-[-0.02em] text-foreground">
                Thanks, {firstName}. Your demo request is in.
              </h2>
              <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted">
                We will email <span className="font-medium text-foreground">{values.email}</span> within one business day with times for your
                20-minute demo. Pick the one that suits you and it is booked.
              </p>
            </div>

            <ol className="mt-7 flex flex-col gap-3 border-t border-line-subtle pt-6">
              {[
                'We look at what you run and how busy you are before the call.',
                'Twenty minutes on a screen share, set up for a business like yours.',
                'You leave knowing what moving would involve, and what it would cost.',
              ].map((line, index) => (
                <li key={line} className="flex items-start gap-3 text-sm leading-relaxed text-muted">
                  <span className="mt-px inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary tabular-nums">
                    {index + 1}
                  </span>
                  {line}
                </li>
              ))}
            </ol>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="md" variant="ink" className="rounded-[10px]" rightIcon={<ArrowRight aria-hidden="true" />}>
                <Link href="/product">Look around the product</Link>
              </Button>
              <Button asChild size="md" variant="ghost" leftIcon={<Mail aria-hidden="true" />}>
                <Link href="/contact">Another question? Contact us</Link>
              </Button>
            </div>
          </motion.div>
        ) : (
          <motion.form
            key="form"
            ref={formRef}
            noValidate
            onSubmit={submit}
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.99 }}
            transition={enter}
            aria-labelledby="demo-form-title"
            className="relative overflow-hidden rounded-[1.75rem] bg-surface p-6 shadow-[0_24px_60px_-24px_rgb(0_0_0/0.25),var(--shadow-sm)] ring-1 ring-black/[0.05] sm:p-9"
          >
            <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-[linear-gradient(90deg,var(--primary),var(--color-cal-lavender),var(--color-cal-sky))]" />
            <div className="flex items-center gap-3">
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <CalendarCheck className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h2 id="demo-form-title" className="font-display text-[1.125rem] font-medium text-foreground">
                  Get a 20-minute demo
                </h2>
                <p className="text-sm text-muted">Takes about a minute. We will email you times.</p>
              </div>
            </div>

            <FieldGroup className="mt-7">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Name" required error={errors.name}>
                  <Input name="name" autoComplete="name" placeholder="Your full name" value={values.name} error={Boolean(errors.name)} onChange={(event) => setValue('name', event.target.value)} />
                </Field>
                <Field label="Work email" required error={errors.email}>
                  <Input
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="you@yourcompany.com"
                    value={values.email}
                    error={Boolean(errors.email)}
                    onChange={(event) => setValue('email', event.target.value)}
                  />
                </Field>
              </div>

              <Field label="Phone" required error={errors.phone ?? errors.country} description="Include the country code, so we can reach you wherever you are.">
                {(control) => (
                  <div className="flex gap-2">
                    <Select value={values.country} onValueChange={(next) => setValue('country', next)}>
                      <SelectTrigger name="country" aria-label="Country code" className="w-[7.5rem] shrink-0" error={Boolean(errors.country)}>
                        <SelectValue placeholder="Code">{DIAL_CODES.find((entry) => entry.code === values.country)?.dial ?? 'Code'}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {DIAL_CODES.map((entry) => (
                          <SelectItem key={entry.code} value={entry.code} description={entry.dial}>
                            {entry.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input
                      {...control}
                      name="phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      placeholder="808 555 0142"
                      className="min-w-0 flex-1"
                      value={values.phone}
                      error={Boolean(errors.phone)}
                      onChange={(event) => setValue('phone', event.target.value)}
                    />
                  </div>
                )}
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Company" required error={errors.company}>
                  <Input name="company" autoComplete="organization" placeholder="Your business name" value={values.company} error={Boolean(errors.company)} onChange={(event) => setValue('company', event.target.value)} />
                </Field>
                <Field label="Website" optional error={errors.website}>
                  <Input
                    name="website"
                    type="url"
                    inputMode="url"
                    autoComplete="url"
                    placeholder="yourcompany.com"
                    value={values.website}
                    error={Boolean(errors.website)}
                    onChange={(event) => setValue('website', event.target.value)}
                  />
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="What do you run?" required error={errors.vertical}>
                  {(control) => (
                    <Select value={values.vertical} onValueChange={(next) => setValue('vertical', next)}>
                      <SelectTrigger {...control} name="vertical" error={Boolean(errors.vertical)} aria-label="What do you run?">
                        <SelectValue placeholder="Choose a category" />
                      </SelectTrigger>
                      <SelectContent>
                        {VERTICALS.map((vertical) => (
                          <SelectItem key={vertical.key} value={vertical.key} description={vertical.sampleActivities.slice(0, 2).join(' · ')}>
                            {vertical.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
                <Field label="Monthly bookings" required error={errors.volume}>
                  {(control) => (
                    <Select value={values.volume} onValueChange={(next) => setValue('volume', next)}>
                      <SelectTrigger {...control} name="volume" error={Boolean(errors.volume)} aria-label="Monthly bookings">
                        <SelectValue placeholder="Choose a range" />
                      </SelectTrigger>
                      <SelectContent>
                        {VOLUME_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value} description={option.hint}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
              </div>

              <Field label="Current booking system" optional error={errors.currentSystem}>
                {(control) => (
                  <Select value={values.currentSystem} onValueChange={(next) => setValue('currentSystem', next)}>
                    <SelectTrigger {...control} name="currentSystem" aria-label="Current booking system">
                      <SelectValue placeholder="Choose one" />
                    </SelectTrigger>
                    <SelectContent>
                      {BOOKING_SYSTEMS.map((system) => (
                        <SelectItem key={system} value={system}>
                          {system}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </Field>

              <Field
                label="Anything we should know?"
                optional
                hint={`${values.message.length}/1200`}
                error={errors.message}
                description="The odd pricing rule, the season you are up against, the thing your current system cannot do."
              >
                <Textarea
                  name="message"
                  rows={4}
                  maxLength={1200}
                  placeholder="We run six boats out of one harbour and need capacity held per boat…"
                  value={values.message}
                  error={Boolean(errors.message)}
                  onChange={(event) => setValue('message', event.target.value)}
                />
              </Field>
            </FieldGroup>

            <Button type="submit" size="lg" variant="ink" fullWidth loading={status === 'submitting'} rightIcon={<Send aria-hidden="true" />} className="mt-7">
              {status === 'submitting' ? 'Sending…' : 'Get my demo'}
            </Button>
            <p className="mt-4 text-center text-xs leading-relaxed text-subtle">
              We use these details only to arrange your demo. Nothing is shared with anyone else.
            </p>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  )
}
