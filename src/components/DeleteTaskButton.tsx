'use client'

import { useState, useTransition } from 'react'
import { deleteTaskAction } from '@/server/actions/tasks'

export function DeleteTaskButton({ taskId }: { taskId: string }) {
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string>()
  const [pending, start] = useTransition()

  function cancel() {
    start(async () => {
      const res = await deleteTaskAction(taskId)
      if (res?.error) setError(res.error)
    })
  }

  return (
    <div className="rounded-xl border border-rose/30 bg-ink-900 p-5">
      <h3 className="font-medium">Cancel task</h3>
      <p className="mt-1 text-sm text-mist">
        Available only until a freelancer is engaged. Your full deposit is refunded and open
        negotiations are closed.
      </p>
      {error && <p className="mt-2 text-sm text-rose">{error}</p>}
      <div className="mt-3 flex gap-2">
        {!confirming ? (
          <button onClick={() => setConfirming(true)} className="rounded-md border border-rose/50 px-3 py-1.5 text-sm text-rose hover:bg-rose/10">
            Cancel task
          </button>
        ) : (
          <>
            <button onClick={cancel} disabled={pending} className="rounded-md bg-rose px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50">
              {pending ? 'Cancelling…' : 'Yes, cancel it'}
            </button>
            <button onClick={() => setConfirming(false)} disabled={pending} className="rounded-md border border-line px-3 py-1.5 text-sm">
              Keep task
            </button>
          </>
        )}
      </div>
    </div>
  )
}