import Link from 'next/link'
import { requireRole } from '@/server/authz'
import { listReviewerQueue } from '@/server/queries/disputes'
import { formatUSD } from '@/domain/money'
import { formatDateTime } from '@/lib/format'

const RULING: Record<string, string> = {
  'release-to-freelancer': 'Freelancer paid in full',
  'partial-split': 'Split',
  'refund-client': 'Client refunded',
}

export default async function ReviewerHome() {
  await requireRole('reviewer')
  const { open, decided } = await listReviewerQueue()

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h1 className="text-2xl font-semibold">Dispute queue</h1>
        <p className="text-sm text-mist">Oldest first. Payment stays locked until each one is decided.</p>
        {open.map((d) => (
          <Link key={d.id} href={`/disputes/${d.contractId}`}
            className="block rounded-xl border border-line bg-ink-900 p-5 transition hover:border-electric-soft">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-medium">{d.contract.task.title}</h2>
              <span className="text-sm text-mist">{d.contract.agreedPrice != null ? formatUSD(d.contract.agreedPrice) : ''}</span>
            </div>
            <p className="mt-1 text-xs text-mist">
              {d.contract.task.client.name} vs {d.contract.freelancer?.user.name ?? 'freelancer'} · raised {formatDateTime(d.createdAt)} · {d._count.evidence} evidence entries
            </p>
            <p className="mt-2 line-clamp-2 text-sm text-mist">{d.reason}</p>
          </Link>
        ))}
        {open.length === 0 && <p className="rounded-xl border border-line bg-ink-900 p-5 text-sm text-mist">No open disputes.</p>}
      </section>

      {decided.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-medium">Recently decided</h2>
          {decided.map((d) => (
            <Link key={d.id} href={`/disputes/${d.contractId}`}
              className="flex items-center justify-between gap-3 rounded-xl border border-line bg-ink-900 p-4 text-sm transition hover:border-electric-soft">
              <span>{d.contract.task.title}</span>
              <span className="text-mist">{d.ruling ? RULING[d.ruling] ?? d.ruling : ''}{d.decidedAt ? ` · ${formatDateTime(d.decidedAt)}` : ''}</span>
            </Link>
          ))}
        </section>
      )}
    </div>
  )
}