'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { resolveDisputeAction } from '@/server/actions/disputes'
import { validateDecision, type Ruling } from '@/domain/dispute'
import { formatUSD } from '@/domain/money'
import type { DisputeClassification } from '@/domain/types'

const input = 'w-full rounded-md border border-line bg-ink-800 px-3 py-2 text-sm text-snow outline-none focus:border-electric-soft'

const CLASS_LABEL: Record<DisputeClassification, string> = {
  'contractual-failure': 'Contractual failure: an agreed requirement was not met',
  'change-request': 'Change request: the client wants something that was not agreed',
  'unsubstantiated-rejection': 'Unsubstantiated rejection: no agreed requirement is violated',
}

interface Props {
  contractId: string
  priceCents: number | null
  requirements: { id: string; title: string; mandatory: boolean }[]
  suggestedConfirmed: string[]
  provisional: { classification: DisputeClassification; basis: string }
  suggestion: { ruling: Ruling; shareBps: number; note: string }
}

export function ResolveForm({ contractId, priceCents, requirements, suggestedConfirmed, provisional, suggestion }: Props) {
  const router = useRouter()
  const isFailure = (c: DisputeClassification) => c === 'contractual-failure'

  const [classification, setClassification] = useState<DisputeClassification>(provisional.classification)
  const [ruling, setRuling] = useState<Ruling>(suggestion.ruling)
  const [sharePct, setSharePct] = useState(String(suggestion.shareBps / 100 || 50))
  const [confirmed, setConfirmed] = useState<string[]>(isFailure(provisional.classification) ? suggestedConfirmed : [])
  const [reasoning, setReasoning] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string>()
  const [pending, start] = useTransition()

  const failure = isFailure(classification)
  const allowed: Ruling[] = failure ? ['split', 'refund'] : ['release']
  const shareBps = Math.round(Number(sharePct) * 100)

  const decision = {
    classification,
    ruling,
    shareBps: ruling === 'split' ? shareBps : undefined,
    confirmedFailedRequirementIds: failure ? confirmed : [],
    reasoning,
  }
  const problems = validateDecision(decision, { requirements })

  function onClassification(c: DisputeClassification) {
    setClassification(c)
    setConfirming(false)
    if (isFailure(c)) {
      setRuling(suggestion.ruling === 'refund' ? 'refund' : 'split')
      setConfirmed(suggestedConfirmed)
    } else {
      setRuling('release')
      setConfirmed([])
    }
  }
  const toggle = (id: string) => setConfirmed((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))

  const price = priceCents ?? 0
  const payout = ruling === 'release' ? price : ruling === 'split' ? Math.floor((price * shareBps) / 10_000) : 0
  const consequence =
    ruling === 'release'
      ? `The freelancer is paid ${formatUSD(price)} in full, and the agent's commission applies because the agreement was met.`
      : ruling === 'split'
        ? `The freelancer is paid ${formatUSD(payout)} (${(shareBps / 100).toFixed(2)}% of the reserved amount). Everything else returns to the client. No commission.`
        : 'The client is refunded in full and the freelancer is not paid. No commission.'

  function issue() {
    setError(undefined)
    start(async () => {
      const res = await resolveDisputeAction(contractId, decision)
      if ('error' in res) setError(res.error)
      else router.refresh()
    })
  }

  return (
    <div className="space-y-5 rounded-xl border border-electric-soft/40 bg-ink-900 p-5">
      <div>
        <h3 className="font-medium">Reviewer decision</h3>
        <p className="mt-1 text-xs text-mist">The suggestions below are starting points only. You decide, and your reasoning is recorded.</p>
      </div>

      <div className="space-y-1 rounded-lg border border-line p-3 text-sm">
        <p className="text-xs text-mist">Provisional classification (not binding)</p>
        <p>{CLASS_LABEL[provisional.classification]}</p>
        <p className="text-xs text-mist">{provisional.basis}</p>
        <p className="pt-1 text-xs text-mist">
          Suggested outcome (not binding): {suggestion.ruling === 'split' ? `split, ${(suggestion.shareBps / 100).toFixed(2)}% to the freelancer` : suggestion.ruling === 'release' ? 'pay the freelancer in full' : 'refund the client'}. {suggestion.note}
        </p>
      </div>

      <label className="block space-y-1">
        <span className="text-xs text-mist">Your classification</span>
        <select className={input} value={classification} onChange={(e) => onClassification(e.target.value as DisputeClassification)}>
          {(Object.keys(CLASS_LABEL) as DisputeClassification[]).map((c) => <option key={c} value={c}>{CLASS_LABEL[c]}</option>)}
        </select>
      </label>

      {failure && (
        <fieldset className="space-y-1">
          <legend className="text-xs text-mist">Agreed requirements you confirm as failed</legend>
          {requirements.map((r) => (
            <label key={r.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={confirmed.includes(r.id)} onChange={() => toggle(r.id)} />
              {r.title}{r.mandatory && <span className="text-xs text-rose">mandatory</span>}
            </label>
          ))}
        </fieldset>
      )}

      <fieldset className="space-y-2">
        <legend className="text-xs text-mist">Outcome</legend>
        {(['release', 'split', 'refund'] as Ruling[]).map((r) => (
          <label key={r} className={`flex items-center gap-2 text-sm ${allowed.includes(r) ? '' : 'opacity-40'}`}>
            <input type="radio" name="ruling" disabled={!allowed.includes(r)} checked={ruling === r} onChange={() => { setRuling(r); setConfirming(false) }} />
            {r === 'release' ? 'Pay the freelancer in full' : r === 'split' ? 'Split the payment' : 'Refund the client in full'}
          </label>
        ))}
        {ruling === 'split' && (
          <label className="flex items-center gap-2 pl-6 text-sm">
            Freelancer receives
            <input className={`${input} w-24`} type="number" min={0.01} max={99.99} step={0.01} value={sharePct} onChange={(e) => setSharePct(e.target.value)} />
            %
          </label>
        )}
      </fieldset>

      <label className="block space-y-1">
        <span className="text-xs text-mist">Reasoning (at least 20 characters, recorded with the decision)</span>
        <textarea className={input} rows={4} value={reasoning} onChange={(e) => { setReasoning(e.target.value); setConfirming(false) }} />
      </label>

      {problems.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-xs text-amber">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
      )}

      {!confirming ? (
        <button disabled={problems.length > 0} onClick={() => setConfirming(true)}
          className="rounded-md bg-electric px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-40">
          Review decision
        </button>
      ) : (
        <div className="space-y-3 rounded-lg border border-amber/40 bg-amber/5 p-4">
          <p className="text-sm font-medium">This is final and cannot be undone.</p>
          <p className="text-sm text-mist">{consequence}</p>
          <div className="flex gap-2">
            <button disabled={pending} onClick={issue}
              className="rounded-md bg-electric px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
              {pending ? 'Issuing…' : 'Issue final decision'}
            </button>
            <button disabled={pending} onClick={() => setConfirming(false)} className="rounded-md border border-line px-4 py-2 text-sm">Go back</button>
          </div>
        </div>
      )}
      {error && <p className="text-sm text-rose">{error}</p>}
    </div>
  )
}