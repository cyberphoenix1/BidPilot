import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireRole } from '@/server/authz'
import { getFreelancerContractView } from '@/server/queries/delivery'
import { isDemoMode } from '@/server/env'
import { formatUSD } from '@/domain/money'
import { formatDateTime } from '@/lib/format'
import { StatusBadge } from '@/components/StatusBadge'
import { EvaluationReportView } from '@/components/EvaluationReportView'
import { DeliveryActions } from '@/components/DeliveryActions'

export default async function FreelancerContractPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole('freelancer')
  const { id } = await params
  const v = await getFreelancerContractView(id, user.id)
  if (!v) notFound()

  const STATUS: Record<string, string> = {
    agreed: 'The payment is reserved and the terms are locked. You can start work.',
    'in-progress': `Work in progress.${v.dueAt ? ` Due ${formatDateTime(v.dueAt)}.` : ''}`,
    'revision-requested': `The client asked for a revision (${v.revisionsUsed} of ${v.allowedRevisions} used). Submit an updated deliverable.`,
    submitted: isDemoMode ? 'Delivered. The evaluation is being prepared.' : 'Delivered. Waiting for an evaluator.',
    evaluating: 'The evaluation is being prepared.',
    'in-review': `The client has until ${v.reviewDeadline ? formatDateTime(v.reviewDeadline) : 'the end of the window'} (${v.hoursLeft ?? 0} hours left) to respond. If they do not, you are paid automatically.`,
    disputed: 'A dispute is open. The payment stays locked until an independent reviewer decides.',
    settled: 'Settled. Your reputation has been updated.',
    refunded: 'This contract ended with a refund to the client.',
  }
  const showActions = ['agreed', 'in-progress', 'revision-requested'].includes(v.state)

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/freelancer" className="text-sm text-mist hover:text-snow">← Back to marketplace</Link>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{v.taskTitle}</h1>
          <p className="text-sm text-mist">Contract</p>
        </div>
        <StatusBadge status={v.state} />
      </div>

      <p className="rounded-xl border border-line bg-ink-900 p-4 text-sm">{STATUS[v.state] ?? v.state}</p>
      {v.disputeStatus && (
        <Link href={`/disputes/${v.id}`} className="inline-block text-sm text-electric-soft hover:underline">
          {v.disputeStatus === 'open' ? 'Open the dispute and add your evidence' : 'View the dispute and decision'}
        </Link>
      )}      

      <div className="grid grid-cols-2 gap-4">
        <div className="rounded-xl border border-line bg-ink-900 p-4">
          <p className="text-xs text-mist">Agreed price</p>
          <p className="text-2xl font-semibold text-mint">{v.price != null ? formatUSD(v.price) : 'None'}</p>
        </div>
        <div className="rounded-xl border border-line bg-ink-900 p-4">
          <p className="text-xs text-mist">Payment status</p>
          <p className="text-2xl font-semibold">
            {v.payment.paid > 0 ? `Paid ${formatUSD(v.payment.paid)}` : v.payment.reserved > 0 ? `${formatUSD(v.payment.reserved)} reserved` : 'Not paid'}
          </p>
          <p className="text-xs text-mist">{v.payment.reserved > 0 ? 'Held in escrow until the work settles' : 'Simulated funds'}</p>
        </div>
      </div>

      {showActions && <DeliveryActions contractId={v.id} state={v.state} demo={isDemoMode} />}

      {v.submission && (
        <div className="rounded-xl border border-line bg-ink-900 p-4 text-sm">
          <p className="text-xs text-mist">Your latest submission ({formatDateTime(v.submission.submittedAt)})</p>
          <a href={v.submission.url} target="_blank" rel="noopener noreferrer" className="break-all text-electric-soft hover:underline">{v.submission.url}</a>
          {v.submission.note && <p className="mt-1 whitespace-pre-wrap text-mist">{v.submission.note}</p>}
        </div>
      )}

      {v.report && <EvaluationReportView report={v.report} lockedHash={v.hash} />}

      <section className="space-y-3 rounded-xl border border-line bg-ink-900 p-5">
        <h2 className="font-medium">Agreed requirements (locked)</h2>
        <ul className="space-y-2 text-sm">
          {v.requirements.map((r) => (
            <li key={r.id}>
              <span className="font-medium">{r.title}</span>{r.mandatory && <span className="ml-2 text-xs text-rose">mandatory</span>}
              <p className="text-mist">{r.expected}</p>
            </li>
          ))}
        </ul>
        <dl className="space-y-1 text-xs text-mist">
          <div><dt className="inline">Locked at: </dt><dd className="inline text-snow">{v.lockedAt ? formatDateTime(v.lockedAt) : '—'}</dd></div>
          <div><dt className="inline">Terms hash (SHA-256): </dt><dd className="inline break-all font-mono text-snow">{v.hash}</dd></div>
        </dl>
      </section>
    </div>
  )
}