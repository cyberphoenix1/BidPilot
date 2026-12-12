import Link from 'next/link'
import { requireRole } from '@/server/authz'
import { listPublicTasks } from '@/server/queries/marketplace'
import { formatUSD } from '@/domain/money'

export default async function FreelancerHome() {
  await requireRole('freelancer')
  const listings = await listPublicTasks()

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-semibold">Marketplace</h1>
        <span className="rounded-full border border-mint/30 bg-mint/10 px-2.5 py-0.5 text-xs font-medium text-mint">
          {listings.length} open
        </span>
      </div>
      <div className="space-y-3">
        {listings.map((t) => (
          <Link key={t.id} href={`/freelancer/tasks/${t.id}`}
            className="block rounded-xl border border-line bg-ink-900 p-5 transition hover:border-electric-soft">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-medium">{t.title}</h2>
              <span className="text-lg font-semibold text-mint">{formatUSD(t.openingOffer)}</span>
            </div>
            <p className="mt-2 line-clamp-2 text-sm text-mist">{t.description}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-mist">
              <span>Posted by {t.clientName} · Deadline {t.policy.deadlineDays} days</span>
              {t.skills.map((s) => (
                <span key={s} className="rounded-full border border-mint/20 bg-mint/10 px-2 py-0.5 text-mint">
                  {s}
                </span>
              ))}
            </div>
          </Link>
        ))}
        {listings.length === 0 && (
          <div className="rounded-xl border border-dashed border-line bg-ink-900/50 p-6 text-center text-sm text-mist">
            No open tasks right now.
          </div>
        )}
      </div>
    </div>
  )
}