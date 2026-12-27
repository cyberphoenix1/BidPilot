'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { respondAction, retryAgentTurnAction } from '@/server/actions/negotiation'
import { formatUSD } from '@/domain/money'

const input = 'w-full rounded-md border border-line bg-ink-800 px-3 py-2 text-sm text-snow outline-none focus:border-electric-soft'
const primary = 'rounded-md bg-electric px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50'
const ghost = 'rounded-md border border-line px-4 py-2 text-sm transition hover:bg-ink-800 disabled:opacity-50'

interface Props {
  negotiationId: string
  awaiting: 'freelancer' | 'agent' | 'none'
  acceptablePrice: number | null // cents
  justifyPending: boolean
  lastAsk: number | null // cents
}

export function NegotiationPanel({ negotiationId, awaiting, acceptablePrice, justifyPending, lastAsk }: Props) {
  const router = useRouter()
  const [price, setPrice] = useState('')
  const [message, setMessage] = useState('')
  const [confirmLow, setConfirmLow] = useState(false)
  const [error, setError] = useState<string>()
  const [pending, start] = useTransition()

  function run(fn: () => Promise<{ ok: true } | { error: string }>) {
    setError(undefined)
    start(async () => {
      const res = await fn()
      if ('error' in res) setError(res.error)
      else {
        setPrice(''); setMessage(''); setConfirmLow(false)
        router.refresh()
      }
    })
  }

  if (awaiting === 'none') return null

  if (awaiting === 'agent') {
    return (
      <div className="space-y-3 rounded-xl border border-line bg-ink-900 p-5">
        <p className="text-sm text-mist">Waiting for the agent&apos;s reply. If nothing arrives after a minute, you can ask it to try again.</p>
        {error && <p className="text-sm text-rose">{error}</p>}
        <button className={ghost} disabled={pending} onClick={() => run(() => retryAgentTurnAction(negotiationId))}>
          {pending ? 'Asking the agent…' : 'Retry'}
        </button>
      </div>
    )
  }

  const priceCents = price ? Math.round(Number(price) * 100) : null
  const belowOffer = priceCents !== null && acceptablePrice !== null && priceCents < acceptablePrice

  function sendCounter() {
    if (belowOffer && !confirmLow) { setConfirmLow(true); return }
    run(() => respondAction(negotiationId, { kind: 'counter', priceUsd: price ? Number(price) : undefined, message }))
  }

  return (
    <div className="space-y-4 rounded-xl border border-line bg-ink-900 p-5">
      <h3 className="font-medium">Your move</h3>

      {justifyPending ? (
        <>
          <p className="text-sm text-mist">The agent asked you to justify your price. Explain it, or send a revised price.</p>
          <textarea className={input} rows={4} value={message} onChange={(e) => setMessage(e.target.value)}
            placeholder="Relevant past work, speed, tooling, anything that supports your rate" />
          <label className="block space-y-1">
            <span className="text-xs text-mist">Price in whole dollars (leave empty to keep {lastAsk ? formatUSD(lastAsk) : 'your price'})</span>
            <input className={input} type="number" min={5} step={1} value={price} onChange={(e) => setPrice(e.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button className={primary} disabled={pending} onClick={sendCounter}>
              {pending ? 'The agent is responding…' : 'Send justification'}
            </button>
            <button className={ghost} disabled={pending} onClick={() => run(() => respondAction(negotiationId, { kind: 'reject' }))}>
              Decline and leave
            </button>
          </div>
        </>
      ) : (
        <>
          {acceptablePrice !== null && (
            <div className="flex flex-wrap items-center gap-2">
              <button className={primary} disabled={pending} onClick={() => run(() => respondAction(negotiationId, { kind: 'accept' }))}>
                Accept {formatUSD(acceptablePrice)}
              </button>
              <button className={ghost} disabled={pending} onClick={() => run(() => respondAction(negotiationId, { kind: 'reject' }))}>
                Decline
              </button>
            </div>
          )}
          <div className="space-y-2 border-t border-line pt-4">
            <p className="text-sm text-mist">Or make a counteroffer:</p>
            <input className={input} type="number" min={5} step={1} value={price}
              onChange={(e) => { setPrice(e.target.value); setConfirmLow(false) }} placeholder="Price in whole dollars" />
            <textarea className={input} rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Message (optional)" />
            {confirmLow && acceptablePrice !== null && (
              <p className="rounded-md border border-amber/40 bg-amber/10 p-2 text-xs text-amber">
                This is below the agent&apos;s current offer of {formatUSD(acceptablePrice)}. The agent will very likely accept it
                at this lower price. Press the button again to send it anyway.
              </p>
            )}
            <button className={primary} disabled={pending || !price} onClick={sendCounter}>
              {pending ? 'The agent is responding…' : confirmLow ? 'Send anyway' : 'Send counteroffer'}
            </button>
          </div>
        </>
      )}
      {error && <p className="text-sm text-rose">{error}</p>}
    </div>
  )
}