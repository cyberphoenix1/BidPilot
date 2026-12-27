import Link from 'next/link'
import { requireRole } from '@/server/authz'
import { db } from '@/server/db'
import { getClientOverview } from '@/server/queries/clientStats'
import { formatUSD } from '@/domain/money'
import { StatusBadge } from '@/components/StatusBadge'
import { StatCard } from '@/components/StatCard'
import { TransactionTable } from '@/components/TransactionTable'
import { DeleteCancelledButton } from '@/components/DeleteCancelledButton'

export default async function ClientHome() {
  const user = await requireRole('client')

  const [overview, tasks] = await Promise.all([
    getClientOverview(user.id),
    db.task.findMany({
      where: { clientId: user.id, hiddenAt: null },
      orderBy: { createdAt: 'desc' },
      select: { id: true, title: true, maxBudget: true, openingOffer: true, contract: { select: { state: true } } },
    }),
  ])
  const { stats } = overview

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Client dashboard</h1>
        <Link href="/client/tasks/new" className="rounded-md bg-electric px-4 py-2 text-sm font-medium text-white transition hover:opacity-90">
          + Create task
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total authorized budget" value={formatUSD(stats.authorizedBudget)} hint="Across open and completed tasks" />
        <StatCard label="Held in escrow" value={formatUSD(overview.held)} />
        <StatCard label="Active tasks" value={String(stats.activeTasks)} />
        <StatCard label="Completed tasks" value={String(stats.completedTasks)} />
        <StatCard label="Total savings" value={formatUSD(stats.totalSavings)} hint="Budget minus freelancer payment, on successful deals" tone="mint" />
        <StatCard label="Agent earnings" value={formatUSD(overview.agentEarnings)} hint="Its fee, taken from savings only" tone="indigo" />
        <StatCard label="Pending reviews" value={String(stats.pendingReviews)} hint={stats.pendingReviews > 0 ? 'Waiting for your decision' : 'Nothing waiting'} tone={stats.pendingReviews > 0 ? 'amber' : undefined} />
        <Link href="/client/finance" className="flex items-center justify-center rounded-xl border border-line bg-ink-900 p-5 text-sm text-electric-soft transition hover:border-electric-soft">
          Open finance details →
        </Link>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Your tasks</h2>
        {tasks.map((t) => {
          const state = t.contract?.state ?? 'draft'
          return (
            <div key={t.id} className="rounded-xl border border-line bg-ink-900 transition hover:border-electric-soft">
              <Link href={`/client/tasks/${t.id}`} className="block p-5">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-medium">{t.title}</h3>
                  <StatusBadge status={state} />
                </div>
                <p className="mt-2 text-sm text-mist">
                  Max budget {formatUSD(t.maxBudget)} · Opening offer {formatUSD(t.openingOffer)}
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
        {tasks.length === 0 && <p className="text-mist">No tasks yet. Create your first one.</p>}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium">Recent transactions</h2>
          <Link href="/client/finance" className="text-sm text-electric-soft hover:underline">All transactions</Link>
        </div>
        <TransactionTable rows={overview.recent} />
      </section>
    </div>
  )
}