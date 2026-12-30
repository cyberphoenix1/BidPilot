import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireRole } from '@/server/authz'
import { getClientTask } from '@/server/queries/clientTask'
import { getPublicTask } from '@/server/queries/marketplace'
import { formatUSD } from '@/domain/money'
import { CATEGORY_LABELS } from '@/domain/taskInput'
import type { TaskCategory } from '@/domain/types'
import { formatDateTime } from '@/lib/format'
import { StatusBadge } from '@/components/StatusBadge'
import { StatusTimeline } from '@/components/StatusTimeline'
import { TaskTerms } from '@/components/TaskTerms'
import { DeleteTaskButton } from '@/components/DeleteTaskButton'
import { DeleteCancelledButton } from '@/components/DeleteCancelledButton'
import { ClientDelivery } from '@/components/ClientDelivery'

const card = 'rounded-xl border border-line bg-ink-900 p-5'

export default async function ClientTaskPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole('client')
  const { id } = await params

  const data = await getClientTask(id, user.id) // owner-only
  if (!data) notFound()
  const listing = await getPublicTask(id, { anyState: true })
  if (!listing) notFound()

  const { escrow } = data
  const canRemove = !data.contract.freelancerId && ['published', 'negotiating'].includes(data.contract.state)

  return (
    <div className="space-y-6">
      <Link href="/client" className="text-sm text-mist transition hover:text-mint">← Back to dashboard</Link>     

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{data.title}</h1>
          <p className="text-sm text-mist">{CATEGORY_LABELS[data.category as TaskCategory] ?? data.category}</p>
        </div>
        <StatusBadge status={data.contract.state} />
      </div>

      <StatusTimeline state={data.contract.state} />

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Terms freelancers see</h2>
        <TaskTerms listing={listing} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Agent activity</h2>
        <div className={`${card} space-y-4`}>
          {data.agentLogs.map((l) => (
            <div key={l.id} className="border-l-2 border-mint/40 pl-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-mist">
                <span className="rounded border border-mint/25 bg-mint/10 px-2 py-0.5 font-medium text-mint">{l.type}</span>
                <span>{formatDateTime(l.createdAt)}</span>
                <span>via {l.brain}</span>
              </div>
              <p className="mt-1 text-sm">{l.text}</p>
              {l.guardRejection && <p className="mt-1 text-xs text-amber">Guard blocked an AI proposal: {l.guardRejection}</p>}
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Proposals and negotiations</h2>
        <div className={card}>
          {data.negotiations.length === 0 ? (
            <p className="text-sm text-mist">No proposals yet. Freelancer matching and negotiation arrive in the next build steps.</p>
          ) : (
            <div className="space-y-2">
              {data.negotiations.map((n) => (
                <div key={n.id} className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-sm">
                  <Link href={`/client/negotiations/${n.id}`} className="font-medium text-electric-soft hover:underline">
                    {n.freelancer.user.name}
                  </Link>                  
                  <span className="flex items-center gap-3 text-mist">
                    {n.currentOfferPrice != null && <span>{n.currentOfferBy}: {formatUSD(n.currentOfferPrice)}</span>}
                    <span>round {n.round}</span>
                    <StatusBadge status={n.status} />
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <ClientDelivery taskId={data.id} clientId={user.id} />
      
      <section className="space-y-3">
        <h2 className="text-lg font-medium">Private budget and escrow</h2>
        <div className={`${card} border-amber/30`}>
          <p className="mb-3 text-xs text-mist">Only you can see this. Freelancers never receive these figures.</p>
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
            <div><dt className="text-xs text-mist">Maximum budget</dt><dd className="text-lg font-semibold">{formatUSD(data.maxBudget)}</dd></div>
            <div><dt className="text-xs text-mist">Opening offer</dt><dd className="text-lg font-semibold text-mint">{formatUSD(data.openingOffer)}</dd></div>
            <div><dt className="text-xs text-mist">Commission</dt><dd className="text-lg font-semibold">{data.commissionBps / 100}% of savings</dd></div>
            <div><dt className="text-xs text-mist">Deposited</dt><dd>{formatUSD(escrow.deposited)}</dd></div>
            <div><dt className="text-xs text-mist">Reserved</dt><dd>{formatUSD(escrow.reserved)}</dd></div>
            <div><dt className="text-xs text-mist">Refundable balance</dt><dd className="font-semibold text-mint">{formatUSD(escrow.refundable)}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-mist">Commission is paid only after successful settlement. Simulated funds.</p>
        </div>
      </section>

      {canRemove && <DeleteTaskButton taskId={data.id} />}
      {data.contract.state === 'cancelled' && <DeleteCancelledButton taskId={data.id} />}
    </div>
  )
}