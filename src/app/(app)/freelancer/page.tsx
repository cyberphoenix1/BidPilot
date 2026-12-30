import Link from 'next/link'
import { requireRole } from '@/server/authz'
import { listPublicTasks } from '@/server/queries/marketplace'
import { listMyNegotiations } from '@/server/queries/negotiations'
import { listMyContracts } from '@/server/queries/delivery'
import { formatUSD } from '@/domain/money'
import { formatDateTime } from '@/lib/format'
import { StatusBadge } from '@/components/StatusBadge'

export default async function FreelancerHome() {
  const user = await requireRole('freelancer')
  const [listings, mine, contracts] = await Promise.all([
    listPublicTasks(),
    listMyNegotiations(user.id),
    listMyContracts(user.id),
  ])

  return (
    <div className="space-y-8">
      {contracts.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-medium">My contracts</h2>
          {contracts.map((c) => (
            <Link key={c.id} href={`/freelancer/contracts/${c.id}`}
              className="flex items-center justify-between gap-3 rounded-xl border border-line bg-ink-900 p-4 transition hover:border-electric-soft">
              <div>
                <p className="font-medium">{c.task.title}</p>
                <p className="text-xs text-mist">Agreed at {c.agreedPrice != null ? formatUSD(c.agreedPrice) : 'None'}</p>
              </div>
              <StatusBadge status={c.state} />
            </Link>
          ))}
        </section>
      )}

      {mine.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-medium">My negotiations</h2>
          {mine.map((n) => (
            <Link key={n.id} href={`/freelancer/negotiations/${n.id}`}
              className="flex items-center justify-between gap-3 rounded-xl border border-line bg-ink-900 p-4 transition hover:border-electric-soft">
              <div>
                <p className="font-medium">{n.task.title}</p>
                <p className="text-xs text-mist">
                  Updated {formatDateTime(n.updatedAt)}
                  {n.currentOfferPrice != null && ` · last offer ${formatUSD(n.currentOfferPrice)} from ${n.currentOfferBy === 'agent' ? 'the agent' : 'you'}`}
                </p>
              </div>
              <StatusBadge status={n.status} />
            </Link>
          ))}
        </section>
      )}

      <section className="space-y-3">
        <h1 className="text-2xl font-semibold">Marketplace</h1>
        {listings.map((t) => (
          <Link key={t.id} href={`/freelancer/tasks/${t.id}`}
            className="block rounded-xl border border-line bg-ink-900 p-5 transition hover:border-electric-soft">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-medium">{t.title}</h2>
              <span className="text-lg font-semibold text-mint">{formatUSD(t.openingOffer)}</span>
            </div>
            <p className="mt-2 line-clamp-2 text-sm text-mist">{t.description}</p>
            <p className="mt-3 text-xs text-mist">
              Posted by {t.clientName} · Deadline {t.policy.deadlineDays} days · {t.skills.join(', ')}
            </p>
          </Link>
        ))}
        {listings.length === 0 && <p className="text-mist">No open tasks right now.</p>}
      </section>
    </div>
  )
}