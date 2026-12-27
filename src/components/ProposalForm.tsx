'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { submitProposalAction } from '@/server/actions/negotiation'

const input = 'w-full rounded-md border border-line bg-ink-800 px-3 py-2 text-sm text-snow outline-none focus:border-electric-soft'

export function ProposalForm({ taskId, openingOfferLabel }: { taskId: string; openingOfferLabel: string }) {
  const router = useRouter()
  const [price, setPrice] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState<string>()
  const [pending, start] = useTransition()

  function submit() {
    setError(undefined)
    start(async () => {
      const res = await submitProposalAction(taskId, { priceUsd: Number(price), message })
      if ('error' in res) setError(res.error)
      else router.push(`/freelancer/negotiations/${res.negotiationId}`)
    })
  }

  return (
    <div className="space-y-3">
      <h3 className="font-medium">Send a proposal</h3>
      <label className="block space-y-1">
        <span className="text-xs text-mist">Your price in whole dollars (opening offer: {openingOfferLabel})</span>
        <input className={input} type="number" min={5} step={1} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="190" />
      </label>
      <label className="block space-y-1">
        <span className="text-xs text-mist">Message (optional)</span>
        <textarea className={input} rows={4} value={message} onChange={(e) => setMessage(e.target.value)}
          placeholder="Why you are a good fit, and what the price covers" />
      </label>
      {error && <p className="text-sm text-rose">{error}</p>}
      <button onClick={submit} disabled={pending || !price}
        className="w-full rounded-md bg-electric px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50">
        {pending ? 'The agent is reviewing your proposal…' : 'Send proposal'}
      </button>
      {pending && <p className="text-xs text-mist">This can take a few seconds.</p>}
    </div>
  )
}