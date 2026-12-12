'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import {
  TaskInputSchema, CATEGORIES, CATEGORY_LABELS, REQUIREMENT_CATEGORIES,
} from '@/domain/taskInput'
import { computeOpeningOffer, openingOfferBounds, resolveOpeningOffer, DEFAULT_COMMISSION_BPS } from '@/domain/pricing'
import { computeSettlement, formatUSD, toCents } from '@/domain/money'
import type { TaskCategory } from '@/domain/types'
import { createTaskAction } from '@/server/actions/tasks'

interface Draft {
  title: string
  description: string
  category: string
  skillsText: string
  deadlineDays: string
  deliverablesText: string
  requirements: { title: string; category: string; expected: string; mandatory: boolean }[]
  referencesText: string
  allowedRevisions: string
  evaluatorNotes: string
  maxBudgetUsd: string
  openingMode: 'auto' | 'custom'
  openingOfferUsd: string
  milestones: { title: string; percentOfPayment: string; dueInDays: string }[]
}

const INITIAL: Draft = {
  title: '',
  description: '',
  category: 'web-development',
  skillsText: '',
  deadlineDays: '7',
  deliverablesText: '',
  requirements: [{ title: '', category: 'functional', expected: '', mandatory: true }],
  referencesText: '',
  allowedRevisions: '2',
  evaluatorNotes: '',
  maxBudgetUsd: '',
  openingMode: 'auto',
  openingOfferUsd: '',
  milestones: [
    { title: 'Design preview', percentOfPayment: '30', dueInDays: '3' },
    { title: 'Final delivery', percentOfPayment: '70', dueInDays: '7' },
  ],
}

const STEPS = ['Basics', 'Requirements', 'Milestones & budget', 'Review']
const STEP_FIELDS: string[][] = [
  ['title', 'description', 'category', 'skills', 'deadlineDays'],
  ['deliverables', 'requirements', 'references', 'allowedRevisions', 'evaluatorNotes'],
  ['maxBudgetUsd', 'milestones', 'openingOfferUsd'],
  [],
]

const lines = (t: string) => t.split('\n').map((s) => s.trim()).filter(Boolean)

function toInput(d: Draft) {
  return {
    title: d.title,
    description: d.description,
    category: d.category,
    skills: d.skillsText.split(',').map((s) => s.trim()).filter(Boolean),
    deadlineDays: Number(d.deadlineDays),
    deliverables: lines(d.deliverablesText),
    requirements: d.requirements,
    references: lines(d.referencesText),
    allowedRevisions: Number(d.allowedRevisions),
    evaluatorNotes: d.evaluatorNotes,
    maxBudgetUsd: Number(d.maxBudgetUsd),
    openingOfferUsd: d.openingMode === 'custom' ? Number(d.openingOfferUsd) : undefined,
    milestones: d.milestones.map((m) => ({
      title: m.title,
      percentOfPayment: Number(m.percentOfPayment),
      dueInDays: Number(m.dueInDays),
    })),
  }
}

function stepErrors(d: Draft, step: number): string[] {
  const res = TaskInputSchema.safeParse(toInput(d))
  if (res.success) return []
  const msgs = res.error.issues
    .filter((i) => STEP_FIELDS[step].includes(String(i.path[0])))
    .map((i) => i.message)
  return [...new Set(msgs)]
}

const input = 'w-full rounded-md border border-line bg-ink-800 px-3 py-2 text-sm text-snow outline-none focus:border-electric-soft'
const card = 'rounded-xl border border-line bg-ink-900 p-5'
const primary = 'rounded-md bg-electric px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50'
const ghost = 'rounded-md border border-line px-4 py-2 text-sm hover:bg-ink-800'

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-mist">{hint}</span>}
    </label>
  )
}

export function TaskWizard() {
  const [step, setStep] = useState(0)
  const [d, setD] = useState<Draft>(INITIAL)
  const [errors, setErrors] = useState<string[]>([])
  const [serverError, setServerError] = useState<string>()
  const [agreed, setAgreed] = useState(false)
  const [pending, start] = useTransition()

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setD((p) => ({ ...p, [key]: value }))

  function next() {
    const errs = stepErrors(d, step)
    setErrors(errs)
    if (errs.length === 0) setStep((s) => s + 1)
  }

  function submit() {
    setServerError(undefined)
    start(async () => {
      const res = await createTaskAction(toInput(d))
      if (res?.error) setServerError(res.error)
    })
  }

  // Review-step numbers
  const budgetCents = toCents(Number(d.maxBudgetUsd) || 0)
  const category = d.category as TaskCategory
  const recommended = computeOpeningOffer(category, budgetCents)
  const bounds = openingOfferBounds(budgetCents)
  const customCents = d.openingMode === 'custom' ? toCents(Number(d.openingOfferUsd) || 0) : undefined
  const opening = resolveOpeningOffer(category, budgetCents, customCents).offer
  const example = budgetCents > 0 ? computeSettlement(budgetCents, opening, DEFAULT_COMMISSION_BPS) : null
  const milestoneTotal = d.milestones.reduce((s, m) => s + (Number(m.percentOfPayment) || 0), 0)

  return (
    <div className="space-y-5">
      <ol className="flex flex-wrap gap-2">
        {STEPS.map((label, i) => (
          <li key={label} className={`rounded-full border px-3 py-1 text-xs ${
            i < step ? 'border-mint/40 bg-mint/10 text-mint' : i === step ? 'border-electric-soft bg-electric/10 text-electric-soft' : 'border-line text-mist'
          }`}>
            {i < step ? '✓' : i + 1}. {label}
          </li>
        ))}
      </ol>

      {/* STEP 1: BASICS */}
      {step === 0 && (
        <div className={`${card} space-y-4`}>
          <Field label="Task title">
            <input className={input} value={d.title} onChange={(e) => set('title', e.target.value)} placeholder="Build a responsive landing page" />
          </Field>
          <Field label="Description" hint="What needs doing and why. Freelancers see this.">
            <textarea className={input} rows={5} value={d.description} onChange={(e) => set('description', e.target.value)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Category">
              <select className={input} value={d.category} onChange={(e) => set('category', e.target.value)}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
              </select>
            </Field>
            <Field label="Deadline (days)">
              <input className={input} type="number" min={1} value={d.deadlineDays} onChange={(e) => set('deadlineDays', e.target.value)} />
            </Field>
          </div>
          <Field label="Required skills" hint="Comma-separated, e.g. React, Tailwind, Accessibility">
            <input className={input} value={d.skillsText} onChange={(e) => set('skillsText', e.target.value)} />
          </Field>
        </div>
      )}

      {/* STEP 2: REQUIREMENTS */}
      {step === 1 && (
        <div className="space-y-4">
          <div className={`${card} space-y-4`}>
            <h2 className="font-medium">Contractual terms <span className="text-xs font-normal text-mist">(shown to freelancers, locked on acceptance)</span></h2>
            <Field label="Deliverables" hint="One per line.">
              <textarea className={input} rows={4} value={d.deliverablesText} onChange={(e) => set('deliverablesText', e.target.value)} />
            </Field>

            <div className="space-y-3">
              <span className="text-sm font-medium">Acceptance requirements</span>
              {d.requirements.map((r, i) => (
                <div key={i} className="space-y-2 rounded-lg border border-line p-3">
                  <div className="grid gap-2 sm:grid-cols-[1fr_160px]">
                    <input className={input} placeholder="Requirement, e.g. Responsive layout" value={r.title}
                      onChange={(e) => set('requirements', d.requirements.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
                    <select className={input} value={r.category}
                      onChange={(e) => set('requirements', d.requirements.map((x, j) => (j === i ? { ...x, category: e.target.value } : x)))}>
                      {REQUIREMENT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <textarea className={input} rows={2} placeholder="Expected result: what does a pass look like?" value={r.expected}
                    onChange={(e) => set('requirements', d.requirements.map((x, j) => (j === i ? { ...x, expected: e.target.value } : x)))} />
                  <div className="flex items-center justify-between text-sm">
                    <label className="flex items-center gap-2">
                      <input type="checkbox" className="accent-mint" checked={r.mandatory}
                        onChange={(e) => set('requirements', d.requirements.map((x, j) => (j === i ? { ...x, mandatory: e.target.checked } : x)))} />
                      Mandatory
                    </label>
                    {d.requirements.length > 1 && (
                      <button type="button" className="text-rose hover:underline"
                        onClick={() => set('requirements', d.requirements.filter((_, j) => j !== i))}>Remove</button>
                    )}
                  </div>
                </div>
              ))}
              {d.requirements.length < 20 && (
                <button type="button" className={ghost}
                  onClick={() => set('requirements', [...d.requirements, { title: '', category: 'functional', expected: '', mandatory: true }])}>
                  + Add requirement
                </button>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Allowed revisions">
                <input className={input} type="number" min={0} max={5} value={d.allowedRevisions} onChange={(e) => set('allowedRevisions', e.target.value)} />
              </Field>
              <Field label="References and supporting files" hint="One per line: links or file names.">
                <textarea className={input} rows={2} value={d.referencesText} onChange={(e) => set('referencesText', e.target.value)} />
              </Field>
            </div>
          </div>

          <div className={`${card} space-y-2 border-amber/30`}>
            <h2 className="font-medium">Private evaluation notes <span className="text-xs font-normal text-mist">(never shown to freelancers)</span></h2>
            <textarea className={input} rows={3} value={d.evaluatorNotes} onChange={(e) => set('evaluatorNotes', e.target.value)}
              placeholder="Optional guidance for the evaluator. It cannot add new requirements after acceptance." />
          </div>
        </div>
      )}

      {/* STEP 3: MILESTONES & BUDGET */}
      {step === 2 && (
        <div className="space-y-4">
          <div className={`${card} space-y-4`}>
            <Field label="Maximum budget (USD)" hint="The most the agent may ever commit. Freelancers never see this number. You deposit it into escrow when you publish.">
              <input className={input} type="number" min={10} value={d.maxBudgetUsd} onChange={(e) => set('maxBudgetUsd', e.target.value)} placeholder="200" />
            </Field>
          </div>
          <div className={`${card} space-y-3`}>
            <h2 className="font-medium">Starting price</h2>
            <p className="text-xs text-mist">
              The first offer freelancers see. Freelancers can&apos;t tell whether you or the agent set it.
            </p>
            {budgetCents === 0 ? (
              <p className="text-sm text-mist">Enter your maximum budget first to see the recommendation.</p>
            ) : (
              <>
                <label className="flex items-start gap-2 text-sm">
                  <input type="radio" className="mt-1 accent-mint" checked={d.openingMode === 'auto'} onChange={() => set('openingMode', 'auto')} />
                  <span>Let the agent decide <span className="text-mint">({formatUSD(recommended)} recommended)</span></span>
                </label>
                <label className="flex items-start gap-2 text-sm">
                  <input type="radio" className="mt-1 accent-mint" checked={d.openingMode === 'custom'} onChange={() => set('openingMode', 'custom')} />
                  <span>I&apos;ll set it</span>
                </label>
                {d.openingMode === 'custom' && (
                  <div className="space-y-2 pl-6">
                    <input className={input} type="number" min={5} value={d.openingOfferUsd}
                      onChange={(e) => set('openingOfferUsd', e.target.value)}
                      placeholder={String(recommended / 100)} />
                    <p className="text-xs text-mist">
                      Allowed: {formatUSD(bounds.min)} to {formatUSD(bounds.max)} (at most 90% of your budget, so there is room to negotiate).
                    </p>
                    {customCents !== undefined && customCents > recommended && (
                      <p className="text-xs text-amber">Above the recommendation: attracts proposals faster, but reduces how much the agent can save you.</p>
                    )}
                    {customCents !== undefined && customCents > 0 && customCents < recommended * 0.6 && (
                      <p className="text-xs text-amber">Well below what is typical for this kind of work. Strong freelancers may ignore the listing, or the agent may have to raise it quickly.</p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
          <div className={`${card} space-y-3`}>
            <div className="flex items-center justify-between">
              <h2 className="font-medium">Milestones</h2>
              <span className={`text-sm ${milestoneTotal === 100 ? 'text-mint' : 'text-amber'}`}>Total {milestoneTotal}% / 100%</span>
            </div>
            {d.milestones.map((m, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-[1fr_110px_110px_auto]">
                <input className={input} placeholder="Milestone title" value={m.title}
                  onChange={(e) => set('milestones', d.milestones.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
                <input className={input} type="number" min={1} placeholder="% of pay" value={m.percentOfPayment}
                  onChange={(e) => set('milestones', d.milestones.map((x, j) => (j === i ? { ...x, percentOfPayment: e.target.value } : x)))} />
                <input className={input} type="number" min={1} placeholder="Due (day)" value={m.dueInDays}
                  onChange={(e) => set('milestones', d.milestones.map((x, j) => (j === i ? { ...x, dueInDays: e.target.value } : x)))} />
                {d.milestones.length > 1 && (
                  <button type="button" className="px-2 text-sm text-rose hover:underline"
                    onClick={() => set('milestones', d.milestones.filter((_, j) => j !== i))}>Remove</button>
                )}
              </div>
            ))}
            {d.milestones.length < 6 && (
              <button type="button" className={ghost}
                onClick={() => set('milestones', [...d.milestones, { title: '', percentOfPayment: '', dueInDays: '' }])}>
                + Add milestone
              </button>
            )}
          </div>
        </div>
      )}

      {/* STEP 4: REVIEW */}
      {step === 3 && (
        <div className="space-y-4">
          <div className={`${card} space-y-3`}>
            <h2 className="font-medium">What freelancers will see</h2>
            <div className="text-sm">
              <p className="text-base font-medium">{d.title}</p>
              <p className="mt-1 text-mist">{CATEGORY_LABELS[category]} · {d.deadlineDays} days · {d.allowedRevisions} revisions · 48h review window</p>
              <p className="mt-2 text-mist">Opening offer set by the agent: <span className="font-medium text-mint">{formatUSD(opening)}</span></p>
              <p className="mt-2">Deliverables: <span className="text-mist">{lines(d.deliverablesText).length}</span> · Requirements: <span className="text-mist">{d.requirements.length}</span> · Milestones: <span className="text-mist">{d.milestones.map((m) => `${m.title} (${m.percentOfPayment}%)`).join(', ')}</span></p>
            </div>
          </div>

          <div className={`${card} space-y-2 border-amber/30`}>
            <h2 className="font-medium">Private to you</h2>
            <p className="text-sm text-mist">Maximum budget: <span className="font-medium text-snow">{formatUSD(budgetCents)}</span></p>
            <p className="text-sm text-mist">Evaluator notes: {d.evaluatorNotes ? 'provided' : 'none'}</p>
          </div>

          <div className={`${card} space-y-2`}>
            <h2 className="font-medium">Fees and escrow</h2>
            <p className="text-sm text-mist">
              BidPilot keeps <span className="font-medium text-snow">{DEFAULT_COMMISSION_BPS / 100}% of the savings</span> it
              negotiates, and only after successful settlement. No commission on failed, abandoned or rejected work.
            </p>
            {example && (
              <p className="rounded-md border border-mint/20 bg-ink-800 p-3 text-sm text-mist">
                Example, if agreed at the opening offer of {formatUSD(opening)}: freelancer receives {formatUSD(example.freelancerPayment)},
                savings <span className="font-medium text-mint">{formatUSD(example.savings)}</span>, agent commission {formatUSD(example.agentCommission)},
                you get back <span className="font-medium text-mint">{formatUSD(example.clientRefund)}</span>.
              </p>
            )}
            <p className="text-sm text-mist">
              Publishing deposits <span className="font-medium text-snow">{formatUSD(budgetCents)}</span> into simulated escrow. No real money moves.
            </p>
            <label className="flex items-start gap-2 pt-2 text-sm">
              <input type="checkbox" className="mt-1 accent-mint" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              I understand the acceptance requirements become locked once a freelancer accepts, and I cannot change them afterwards.
            </label>
          </div>
          {serverError && <p className="text-sm text-rose">{serverError}</p>}
        </div>
      )}

      {errors.length > 0 && step < 3 && (
        <ul className="space-y-1 rounded-md border border-rose/40 bg-rose/10 p-3 text-sm text-rose">
          {errors.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}

      <div className="flex justify-between">
        {step === 0 ? (
          <Link href="/client" className={ghost}>Cancel</Link>
        ) : (
          <button type="button" className={ghost} onClick={() => { setErrors([]); setStep((s) => s - 1) }}>Back</button>
        )}
        {step < 3 ? (
          <button type="button" className={primary} onClick={next}>Next</button>
        ) : (
          <button type="button" className={primary} disabled={!agreed || pending} onClick={submit}>
            {pending ? 'Publishing…' : `Deposit ${formatUSD(budgetCents)} and publish`}
          </button>
        )}
      </div>
    </div>
  )
}