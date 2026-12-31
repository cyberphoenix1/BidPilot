'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { addEvidenceAction } from '@/server/actions/disputes'

const input = 'w-full rounded-md border border-line bg-ink-800 px-3 py-2 text-sm text-snow outline-none focus:border-electric-soft'

export function EvidenceForm({ contractId, requirements }: { contractId: string; requirements: { id: string; title: string }[] }) {
  const router = useRouter()
  const [text, setText] = useState('')
  const [requirementId, setRequirementId] = useState('')
  const [error, setError] = useState<string>()
  const [pending, start] = useTransition()

  function submit() {
    setError(undefined)
    start(async () => {
      const res = await addEvidenceAction(contractId, { text, requirementId: requirementId || undefined })
      if ('error' in res) setError(res.error)
      else { setText(''); setRequirementId(''); router.refresh() }
    })
  }

  return (
    <div className="space-y-3 rounded-xl border border-line bg-ink-900 p-5">
      <h3 className="font-medium">Add evidence</h3>
      <p className="text-xs text-mist">Stick to what the agreed terms say and what the work shows. The reviewer sees everything here.</p>
      <label className="block space-y-1">
        <span className="text-xs text-mist">About which requirement? (optional)</span>
        <select className={input} value={requirementId} onChange={(e) => setRequirementId(e.target.value)}>
          <option value="">The dispute in general</option>
          {requirements.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
        </select>
      </label>
      <textarea className={input} rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="What should the reviewer know?" />
      {error && <p className="text-sm text-rose">{error}</p>}
      <button onClick={submit} disabled={pending || !text.trim()}
        className="rounded-md bg-electric px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50">
        {pending ? 'Adding…' : 'Add evidence'}
      </button>
    </div>
  )
}