'use client'

import * as React from 'react'
import { Plus, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { QUESTION_KIND_LABEL } from '@/lib/guest-requirements'
import type { GuestQuestion, GuestQuestionKind } from '@/types'

/* ==========================================================================
   <PlanQuestionsEditor> — what the join form asks, like an activity's
   checkout questions: pick from a library or write your own. Answers are
   kept on the member and shown on their record.
   ========================================================================== */

const KINDS: GuestQuestionKind[] = ['text', 'choice', 'multi', 'yesno', 'number', 'date', 'size']

/** Questions memberships usually ask, ready to add. */
const LIBRARY: { key: string; question: Omit<GuestQuestion, 'id' | 'preset'> }[] = [
  { key: 'emergency', question: { label: 'Emergency contact: name and phone', kind: 'text', scope: 'booking', required: true, short: true } },
  { key: 'medical', question: { label: 'Medical conditions or injuries we should know about', kind: 'text', scope: 'booking', required: false } },
  { key: 'experience', question: { label: 'Your experience so far', kind: 'choice', scope: 'booking', required: true, options: ['Beginner', 'Some experience', 'Confident', 'Advanced'] } },
  { key: 'goals', question: { label: 'What would you like to get out of it?', kind: 'multi', scope: 'booking', required: false, options: ['Fitness', 'Learn a new skill', 'Compete', 'Meet people', 'Have fun'] } },
  { key: 'days', question: { label: 'Which days suit you best?', kind: 'multi', scope: 'booking', required: false, options: ['Weekday mornings', 'Weekday evenings', 'Weekends'] } },
  { key: 'size', question: { label: 'T-shirt size', kind: 'size', scope: 'booking', required: false, options: ['XS', 'S', 'M', 'L', 'XL', 'XXL'] } },
  { key: 'photos', question: { label: 'Can we use photos of you (or your child) in our posts?', kind: 'yesno', scope: 'booking', required: true } },
  { key: 'heard', question: { label: 'How did you hear about us?', kind: 'choice', scope: 'booking', required: false, options: ['A friend', 'Social media', 'Search', 'Walked past', 'Other'] } },
]

const hasOptions = (kind: GuestQuestionKind) => kind === 'choice' || kind === 'multi' || kind === 'size'

/** Why a question can't be saved, or null. */
export function questionProblem(question: GuestQuestion): string | null {
  if (question.label.trim().length < 3) return 'Write the question'
  if (hasOptions(question.kind) && (question.options ?? []).length < 2) return 'Give at least two options'
  return null
}

export function PlanQuestionsEditor({ questions, onChange, showErrors = false }: { questions: GuestQuestion[]; onChange: (questions: GuestQuestion[]) => void; showErrors?: boolean }) {
  const used = new Set(questions.map((question) => question.preset).filter(Boolean))
  const patch = (id: string, change: Partial<GuestQuestion>) => onChange(questions.map((question) => (question.id === id ? { ...question, ...change } : question)))
  const stamp = () => Date.now().toString(36)

  return (
    <div className="flex flex-col gap-3">
      {questions.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line-strong px-4 py-5 text-center text-sm text-subtle">No questions yet. The join form asks for their name, email, phone and card.</p>
      ) : (
        <ul className="flex list-none flex-col gap-2 p-0">
          {questions.map((question, index) => {
            const problem = showErrors ? questionProblem(question) : null
            return (
              <li key={question.id} className="rounded-xl border border-line p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-sunken text-xs font-semibold text-muted tabular">{index + 1}</span>
                  <Input className="min-w-0 flex-1" size="sm" aria-label="Question" placeholder="What do you need to know?" value={question.label} onChange={(event) => patch(question.id, { label: event.target.value.slice(0, 120) })} />
                  <Select value={question.kind} onValueChange={(value) => patch(question.id, { kind: value as GuestQuestionKind, options: hasOptions(value as GuestQuestionKind) ? (question.options ?? []) : undefined })}>
                    <SelectTrigger size="sm" className="w-36" aria-label="Answer type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {KINDS.map((kind) => (
                        <SelectItem key={kind} value={kind}>
                          {QUESTION_KIND_LABEL[kind]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-muted">
                    <Switch size="sm" checked={question.required} onCheckedChange={(required) => patch(question.id, { required })} />
                    Required
                  </label>
                  <IconButton aria-label={`Remove ${question.label || 'question'}`} size="sm" variant="ghost" onClick={() => onChange(questions.filter((entry) => entry.id !== question.id))}>
                    <Trash2 aria-hidden="true" />
                  </IconButton>
                </div>
                {hasOptions(question.kind) ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2 pl-8 text-xs text-muted">
                    Options
                    <Input
                      size="sm"
                      className="min-w-0 flex-1"
                      aria-label="Options, separated by commas"
                      placeholder="Beginner, Improver, Advanced"
                      defaultValue={(question.options ?? []).join(', ')}
                      onBlur={(event) => patch(question.id, { options: event.target.value.split(',').map((option) => option.trim()).filter(Boolean) })}
                    />
                    <span className="text-subtle">{question.kind === 'multi' ? 'They can pick several.' : 'They pick one.'}</span>
                  </div>
                ) : null}
                {question.kind === 'text' ? (
                  <label className="mt-2 flex items-center gap-2 pl-8 text-xs text-muted">
                    <Switch size="sm" checked={!question.short} onCheckedChange={(long) => patch(question.id, { short: long ? undefined : true })} />
                    Room for a longer answer
                  </label>
                ) : null}
                {problem ? <p className="mt-2 pl-8 text-xs font-medium text-danger">{problem}</p> : null}
              </li>
            )
          })}
        </ul>
      )}

      <div>
        <p className="text-xs font-medium text-muted">Add from the library</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {LIBRARY.filter((entry) => !used.has(entry.key)).map((entry) => (
            <button
              key={entry.key}
              type="button"
              onClick={() => onChange([...questions, { id: `q_${entry.key}_${stamp()}`, preset: entry.key, ...entry.question }])}
              className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:border-primary/50 hover:text-foreground"
            >
              <Plus className="size-3" aria-hidden="true" />
              {entry.question.label}
            </button>
          ))}
          <Button type="button" variant="secondary" size="xs" leftIcon={<Plus />} onClick={() => onChange([...questions, { id: `q_custom_${stamp()}`, label: '', kind: 'text', scope: 'booking', required: false, short: true }])}>
            Custom question
          </Button>
        </div>
      </div>
    </div>
  )
}
