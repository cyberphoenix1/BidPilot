'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { approveAction, requestRevisionAction, raiseDisputeAction } from '@/server/actions/delivery'

const input = 'w-full rounded-md border border-line bg-ink-800 px-3 py-2 text-sm text-snow outline-none focus:border-electric-soft'
const primary = 'rounded-md bg-electric px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50'
const ghost = 'rounded-md border border-line px-4 py-2 text-sm transition hover:bg-ink-800 disabled:opacity-50'

type Res = { ok: true } | { error: string }
interface Props {
  contractId: string
  requirements: { id: string; title: string }[]
  revisionsLeft: number
}

export function ReviewActions({ contractId, requirements, revisionsLeft }: Props) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string>()
  const [mode, setMode] = useState<'approve' | 'revise' | 'dispute' | null>(null)
  const [rating, setRating] = useState('')
  const [reason, setReason] = useState('')
  const [cited, setCited] = useState<string[]>([])
  const [wantsNew, setWantsNew] = useState(false)

  function run(fn: () => Promise<Res>) {
    setError(undefined)
    start(async () => {
      const r = await fn()
      if ('error' in r) setError(r.error)
      else { setMode(null); router.refresh() }
    })
  }
  const toggle = (id: string) => setCited((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))

  return (
    <div className="space-y-4 rounded-xl border border-line bg-ink-900 p-5">
      <h3 className="font-medium">Your decision</h3>
      <div className="flex flex-wrap gap-2">
        <button className={primary} disabled={pending} onClick={() => setMode('approve')}>Approve and release payment</button>
        <button className={ghost} disabled={pending || revisionsLeft === 0} onClick={() => setMode('revise')}
          title={revisionsLeft === 0 ? 'No revisions remain under the agreed terms' : undefined}>
          Request a revision ({revisionsLeft} left)
        </button>
        <button className="rounded-md border border-rose/50 px-4 py-2 text-sm text-rose hover:bg-rose/10 disabled:opacity-50" disabled={pending} onClick={() => setMode('dispute')}>
          Raise a dispute
        </button>
      </div>

      {mode === 'approve' && (
        <div className="space-y-3 rounded-lg border border-line p-4">
          <p className="text-sm text-mist">Approving releases the payment and cannot be undone. The agent&apos;s commission and your refund are paid out as shown on the finance page.</p>
          <label className="block space-y-1">
            <span className="text-xs text-mist">Rate the work (optional)</span>
            <select className={input} value={rating} onChange={(e) => setRating(e.target.value)}>
              <option value="">No rating</option>
              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} / 5</option>)}
            </select>
          </label>
          <div className="flex gap-2">
            <button className={primary} disabled={pending}
              onClick={() => run(() => approveAction(contractId, rating ? { rating: Number(rating) } : {}))}>
              {pending ? 'Approving…' : 'Confirm approval'}
            </button>
            <button className={ghost} disabled={pending} onClick={() => setMode(null)}>Cancel</button>
          </div>
        </div>
      )}

      {mode === 'revise' && (
        <div className="space-y-3 rounded-lg border border-line p-4">
          <p className="text-sm text-mist">
            The freelancer can resubmit. This uses one of the {revisionsLeft} revision{revisionsLeft === 1 ? '' : 's'} left under the agreed terms,
            and the review window starts again after the next submission.
          </p>
          <div className="flex gap-2">
            <button className={primary} disabled={pending} onClick={() => run(() => requestRevisionAction(contractId))}>
              {pending ? 'Sending…' : 'Request revision'}
            </button>
            <button className={ghost} disabled={pending} onClick={() => setMode(null)}>Cancel</button>
          </div>
        </div>
      )}

      {mode === 'dispute' && (
        <div className="space-y-3 rounded-lg border border-rose/30 p-4">
          <p className="text-sm text-mist">
            A dispute locks the payment until an independent reviewer decides. Only agreed requirements count: disliking the work, or wanting
            something different, is not a failure to meet the agreement.
          </p>
          <fieldset className="space-y-1">
            <legend className="text-xs text-mist">Which agreed requirement was not met?</legend>
            {requirements.map((r) => (
              <label key={r.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={cited.includes(r.id)} onChange={() => toggle(r.id)} /> {r.title}
              </label>
            ))}
          </fieldset>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={wantsNew} onChange={(e) => setWantsNew(e.target.checked)} />
            I want something that is not in the agreed terms (a change request)
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-mist">What is wrong? (at least 20 characters)</span>
            <textarea className={input} rows={4} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <div className="flex gap-2">
            <button className="rounded-md bg-rose px-4 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={pending}
              onClick={() => run(() => raiseDisputeAction(contractId, { reason, citedRequirementIds: cited, wantsSomethingNew: wantsNew }))}>
              {pending ? 'Submitting…' : 'Raise dispute'}
            </button>
            <button className={ghost} disabled={pending} onClick={() => setMode(null)}>Cancel</button>
          </div>
        </div>
      )}
      {error && <p className="text-sm text-rose">{error}</p>}
    </div>
  )
}