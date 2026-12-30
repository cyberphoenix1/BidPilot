'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { startWorkAction, submitWorkAction, abandonWorkAction } from '@/server/actions/delivery'

const input = 'w-full rounded-md border border-line bg-ink-800 px-3 py-2 text-sm text-snow outline-none focus:border-electric-soft'
const primary = 'rounded-md bg-electric px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50'
const ghost = 'rounded-md border border-line px-4 py-2 text-sm transition hover:bg-ink-800 disabled:opacity-50'

type Res = { ok: true } | { error: string }

export function DeliveryActions({ contractId, state, demo }: { contractId: string; state: string; demo: boolean }) {
  const router = useRouter()
  const [url, setUrl] = useState('')
  const [note, setNote] = useState('')
  const [confirmAbandon, setConfirmAbandon] = useState(false)
  const [error, setError] = useState<string>()
  const [pending, start] = useTransition()

  function run(fn: () => Promise<Res>, after?: () => void) {
    setError(undefined)
    start(async () => {
      const r = await fn()
      if ('error' in r) setError(r.error)
      else { after?.(); router.refresh() }
    })
  }

  const canSubmit = state === 'in-progress' || state === 'revision-requested'

  return (
    <div className="space-y-5 rounded-xl border border-line bg-ink-900 p-5">
      {state === 'agreed' && (
        <div className="space-y-2">
          <p className="text-sm text-mist">The payment is reserved and the terms are locked. Start when you are ready.</p>
          <button className={primary} disabled={pending} onClick={() => run(() => startWorkAction(contractId))}>
            {pending ? 'Starting…' : 'Start work'}
          </button>
        </div>
      )}

      {canSubmit && (
        <div className="space-y-3">
          <h3 className="font-medium">{state === 'revision-requested' ? 'Submit the revised deliverable' : 'Submit your deliverable'}</h3>
          <label className="block space-y-1">
            <span className="text-xs text-mist">Link to the work (must start with https://)</span>
            <input className={input} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://your-preview.example.com" />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-mist">Note for the client (optional)</span>
            <textarea className={input} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          {demo && (
            <p className="rounded-md bg-amber/10 p-2 text-xs text-amber">
              Demo mode: evaluation is simulated and everything passes. Add <span className="font-mono">[sim:fail=r2,r4]</span> to
              your note to make those requirements fail.
            </p>
          )}
          <button className={primary} disabled={pending || !url}
            onClick={() => run(() => submitWorkAction(contractId, { url, note }), () => { setUrl(''); setNote('') })}>
            {pending ? 'Submitting…' : 'Submit for evaluation'}
          </button>
        </div>
      )}

      {(state === 'agreed' || canSubmit) && (
        <div className="space-y-2 border-t border-line pt-4">
          {!confirmAbandon ? (
            <button className="text-sm text-rose hover:underline" onClick={() => setConfirmAbandon(true)}>Abandon this job</button>
          ) : (
            <div className="space-y-2">
              <p className="text-sm text-mist">
                The client is refunded in full and you are not paid. This counts as a job on your record and lowers your reliability score.
              </p>
              <div className="flex gap-2">
                <button className="rounded-md bg-rose px-4 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={pending}
                  onClick={() => run(() => abandonWorkAction(contractId))}>Yes, abandon it</button>
                <button className={ghost} disabled={pending} onClick={() => setConfirmAbandon(false)}>Keep working</button>
              </div>
            </div>
          )}
        </div>
      )}
      {error && <p className="text-sm text-rose">{error}</p>}
    </div>
  )
}