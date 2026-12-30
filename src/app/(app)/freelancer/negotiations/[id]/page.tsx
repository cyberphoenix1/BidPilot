import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireRole } from '@/server/authz'
import { getFreelancerNegotiationView } from '@/server/queries/negotiations'
import { formatUSD } from '@/domain/money'
import { formatDateTime } from '@/lib/format'
import { StatusBadge } from '@/components/StatusBadge'
import { ChatThread } from '@/components/ChatThread'
import { NegotiationPanel } from '@/components/NegotiationPanel'

export const maxDuration = 60

const ENDED: Record<string, string> = {
  rejected: 'You declined, so this negotiation is closed.',
  'walked-away': 'The agent ended the negotiation. You and the client could not agree on a price.',
  expired: 'This negotiation is closed. The task was awarded to someone else or removed by the client.',
}

export default async function FreelancerNegotiationPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole('freelancer')
  const { id } = await params
  const v = await getFreelancerNegotiationView(id, user.id)
  if (!v) notFound()

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/freelancer" className="text-sm text-mist hover:text-snow">← Back to marketplace</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{v.taskTitle}</h1>
          <p className="text-sm text-mist">Negotiation with the BidPilot agent</p>
        </div>
        <StatusBadge status={v.status} />
      </div>

      {v.agreement && (
        <div className="space-y-2 rounded-xl border border-mint/40 bg-mint/5 p-5">
          <h2 className="font-medium text-mint">Deal agreed at {formatUSD(v.agreement.price ?? 0)}</h2>
          <p className="text-sm text-mist">
            The payment is reserved in escrow, and the acceptance terms are now locked. Neither side can change them.
          </p>
          <dl className="space-y-1 text-xs text-mist">
            <div><dt className="inline">Locked at: </dt><dd className="inline text-snow">{v.agreement.lockedAt ? formatDateTime(v.agreement.lockedAt) : '—'}</dd></div>
            <div><dt className="inline">Terms hash (SHA-256): </dt><dd className="inline break-all font-mono text-snow">{v.agreement.hash}</dd></div>
          </dl>
          <Link href={`/freelancer/contracts/${v.agreement.contractId}`}
            className="inline-block rounded-md bg-electric px-4 py-2 text-sm font-medium text-white hover:opacity-90">
            Open the contract workspace
          </Link>
        </div>
      )}
      {!v.agreement && ENDED[v.status] && (
        <p className="rounded-xl border border-line bg-ink-900 p-4 text-sm text-mist">{ENDED[v.status]}</p>
      )}

      <ChatThread messages={v.messages} viewer="freelancer" />

      <NegotiationPanel
        negotiationId={v.id}
        awaiting={v.awaiting}
        acceptablePrice={v.acceptablePrice}
        justifyPending={v.justifyPending}
        lastAsk={v.lastAsk}
      />
    </div>
  )
}