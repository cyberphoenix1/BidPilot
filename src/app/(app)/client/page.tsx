import Link from 'next/link'
import { requireRole } from '@/server/authz'
import { db } from '@/server/db'
import { formatUSD } from '@/domain/money'
import { StatusBadge } from '@/components/StatusBadge'
import { DeleteCancelledButton } from '@/components/DeleteCancelledButton'

export default async function ClientHome() {
  const user = await requireRole('client')

  const [ledger, tasks] = await Promise.all([
    db.ledgerEntry.groupBy({ by: ['kind'], where: { clientId: user.id }, _sum: { amount: true } }),
    db.task.findMany({
      where: { clientId: user.id, hiddenAt: null },
      orderBy: { createdAt: 'desc' },
      select: { id: true, title: true, maxBudget: true, openingOffer: true, contract: { select: { state: true } } },
    }),
  ])
  const total = (k: string) => ledger.find((l) => l.kind === k)?._sum.amount ?? 0
  const held =
    total('deposit') - total('release-freelancer') - total('release-agent') - total('refund-client')

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Client dashboard</h1>
        <Link href="/client/tasks/new" className="rounded-md bg-electric px-4 py-2 text-sm font-medium text-white transition hover:opacity-90">
          + Create task
        </Link>
      </div>

      <div className="rounded-xl border border-mint/25 bg-ink-900 p-5">
        <p className="text-sm text-mist">Held in escrow</p>
        <p className="mt-1 text-3xl font-semibold text-mint">{formatUSD(held)}</p>
      </div>

      <div className="space-y-3">
        {tasks.map((t) => {
          const state = t.contract?.state ?? 'draft'
          return (
            <div key={t.id} className="rounded-xl border border-line bg-ink-900 transition hover:border-electric-soft">
              <Link href={`/client/tasks/${t.id}`} className="block p-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-medium">{t.title}</h2>
                  <StatusBadge status={state} />
                </div>
                <p className="mt-2 text-sm text-mist">
                  Max budget {formatUSD(t.maxBudget)} · Opening offer <span className="font-medium text-mint">{formatUSD(t.openingOffer)}</span>
                </p>
              </Link>
              {state === 'cancelled' && (
                <div className="border-t border-line px-5 py-3">
                  <DeleteCancelledButton taskId={t.id} compact />
                </div>
              )}
            </div>
          )
        })}
        {tasks.length === 0 && (
          <div className="rounded-xl border border-dashed border-line bg-ink-900/50 p-6 text-center text-sm text-mist">
            No tasks yet.{' '}
            <Link href="/client/tasks/new" className="text-mint hover:underline">
              Create your first one
            </Link>
            .
          </div>
        )}
      </div>
    </div>
  )
}