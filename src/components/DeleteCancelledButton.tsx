'use client'

import { useState, useTransition } from 'react'
import { deleteCancelledTaskAction } from '@/server/actions/tasks'

export function DeleteCancelledButton({ taskId, compact = false }: { taskId: string; compact?: boolean }) {
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string>()
  const [pending, start] = useTransition()

  function remove() {
    start(async () => {
      const res = await deleteCancelledTaskAction(taskId)
      if (res?.error) setError(res.error)
    })
  }

  const buttons = !confirming ? (
    <button onClick={() => setConfirming(true)} className="rounded-md border border-rose/50 px-3 py-1.5 text-sm text-rose hover:bg-rose/10">
      Delete
    </button>
  ) : (
    <>
      <button onClick={remove} disabled={pending} className="rounded-md bg-rose px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50">
        {pending ? 'Deleting…' : 'Yes, delete it'}
      </button>
      <button onClick={() => setConfirming(false)} disabled={pending} className="rounded-md border border-line px-3 py-1.5 text-sm">
        Keep
      </button>
    </>
  )

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {buttons}
        {error && <span className="text-sm text-rose">{error}</span>}
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-rose/30 bg-ink-900 p-5">
      <h3 className="font-medium">Delete task</h3>
      <p className="mt-1 text-sm text-mist">
        Removes this cancelled task from your dashboard for good. Its payment history is kept for the audit trail.
      </p>
      {error && <p className="mt-2 text-sm text-rose">{error}</p>}
      <div className="mt-3 flex gap-2">{buttons}</div>
    </div>
  )
}