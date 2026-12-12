import { requireRole } from '@/server/authz'
import { db } from '@/server/db'

export default async function ReviewerHome() {
  await requireRole('reviewer')
  const open = await db.dispute.count({ where: { status: 'open' } })

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Reviewer queue</h1>
      <div className={`rounded-xl border bg-ink-900 p-5 ${open === 0 ? 'border-mint/25' : 'border-amber/30'}`}>
        <p className="text-sm text-mist">Open disputes</p>
        <p className={`mt-1 text-3xl font-semibold ${open === 0 ? 'text-mint' : 'text-amber'}`}>{open}</p>
        <p className="mt-2 text-xs text-mist">
          {open === 0 ? 'All caught up — no disputes waiting for review.' : `${open} dispute${open === 1 ? '' : 's'} awaiting resolution.`}
        </p>
      </div>
    </div>
  )
}