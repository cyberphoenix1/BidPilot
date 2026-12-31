import Link from 'next/link'
import { getClientDeliveryView } from '@/server/queries/delivery'
import { formatUSD } from '@/domain/money'
import { formatDateTime } from '@/lib/format'
import { EvaluationReportView } from '@/components/EvaluationReportView'
import { ReviewActions } from '@/components/ReviewActions'

export async function ClientDelivery({ taskId, clientId }: { taskId: string; clientId: string }) {
  const v = await getClientDeliveryView(taskId, clientId)
  if (!v) return null

  const revisionsLeft = Math.max(0, v.allowedRevisions - v.revisionsUsed)
  const STATUS: Record<string, string> = {
    agreed: 'Funds are reserved. Waiting for the freelancer to start.',
    'in-progress': `The freelancer is working.${v.dueAt ? ` Due ${formatDateTime(v.dueAt)}.` : ''}`,
    'revision-requested': 'Waiting for the revised deliverable.',
    submitted: 'Delivered. The evaluation is being prepared.',
    evaluating: 'The evaluation is being prepared.',
    'in-review': `Your decision is needed. The review window closes ${v.reviewDeadline ? formatDateTime(v.reviewDeadline) : 'soon'} (${v.hoursLeft ?? 0} hours left). If you do nothing, payment is released automatically.`,
    disputed: 'A dispute is open. Payment stays locked until an independent reviewer decides.',
    settled: 'Settled. The payment has been released.',
    refunded: 'This contract ended with a refund to you.',
  }

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-medium">Delivery and review</h2>

      <div className="space-y-3 rounded-xl border border-line bg-ink-900 p-5 text-sm">
        <p>
          Freelancer:{' '}
          <Link href={`/freelancers/${v.freelancerId}`} className="text-electric-soft hover:underline">{v.freelancerName}</Link>
          {v.price != null && <span className="text-mist"> · agreed at {formatUSD(v.price)}</span>}
        </p>
        <p className="text-mist">{STATUS[v.state] ?? v.state}</p>
        {v.dispute && (
          <p>
            <Link href={`/disputes/${v.contractId}`} className="text-electric-soft hover:underline">
              {v.dispute.status === 'open' ? 'Open the dispute and add evidence' : 'View the dispute and decision'}
            </Link>
          </p>
        )}        
        <p className="text-xs text-mist">Revisions used: {v.revisionsUsed} of {v.allowedRevisions}</p>
        {v.submission && (
          <div className="rounded-lg border border-line p-3">
            <p className="text-xs text-mist">Latest deliverable ({formatDateTime(v.submission.submittedAt)})</p>
            <a href={v.submission.url} target="_blank" rel="noopener noreferrer" className="break-all text-electric-soft hover:underline">
              {v.submission.url}
            </a>
            {v.submission.note && <p className="mt-1 whitespace-pre-wrap text-mist">{v.submission.note}</p>}
          </div>
        )}
      </div>

      {v.report && <EvaluationReportView report={v.report} lockedHash={v.hash} />}

      {v.state === 'in-review' && (
        <ReviewActions contractId={v.contractId} requirements={v.requirements} revisionsLeft={revisionsLeft} />
      )}
    </section>
  )
}