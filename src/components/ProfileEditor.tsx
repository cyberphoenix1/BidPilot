'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { updateProfileAction } from '@/server/actions/profile'

const input = 'w-full rounded-md border border-line bg-ink-800 px-3 py-2 text-sm text-snow outline-none focus:border-electric-soft'

export function ProfileEditor({ headline, skills }: { headline: string; skills: string[] }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [h, setH] = useState(headline)
  const [s, setS] = useState(skills.join(', '))
  const [error, setError] = useState<string>()
  const [pending, start] = useTransition()

  function save() {
    setError(undefined)
    start(async () => {
      const res = await updateProfileAction({ headline: h, skills: s.split(',').map((x) => x.trim()).filter(Boolean) })
      if ('error' in res) setError(res.error)
      else { setOpen(false); router.refresh() }
    })
  }

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="rounded-md border border-line px-3 py-1.5 text-sm hover:bg-ink-800">
        Edit profile
      </button>
    )
  }
  return (
    <div className="w-full space-y-3 rounded-xl border border-line bg-ink-900 p-5">
      <label className="block space-y-1">
        <span className="text-xs text-mist">Headline</span>
        <input className={input} value={h} onChange={(e) => setH(e.target.value)} />
      </label>
      <label className="block space-y-1">
        <span className="text-xs text-mist">Skills (comma-separated)</span>
        <input className={input} value={s} onChange={(e) => setS(e.target.value)} placeholder="React, Tailwind, Accessibility" />
      </label>
      {error && <p className="text-sm text-rose">{error}</p>}
      <div className="flex gap-2">
        <button onClick={save} disabled={pending} className="rounded-md bg-electric px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50">
          {pending ? 'Saving…' : 'Save'}
        </button>
        <button onClick={() => setOpen(false)} disabled={pending} className="rounded-md border border-line px-4 py-2 text-sm">Cancel</button>
      </div>
    </div>
  )
}