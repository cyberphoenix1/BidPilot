import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireRole } from '@/server/authz'
import { getPublicTask } from '@/server/queries/marketplace'
import { getMyNegotiation } from '@/server/queries/negotiations'
import { formatUSD } from '@/domain/money'
import { CATEGORY_LABELS } from '@/domain/taskInput'
import type { TaskCategory } from '@/domain/types'
import { StatusBadge } from '@/components/StatusBadge'
import { TaskTerms } from '@/components/TaskTerms'
import { ProposalForm } from '@/components/ProposalForm'

export const maxDuration = 60 // the agent answers inside the request

export default async function FreelancerTaskPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole('freelancer')
  const { id } = await params

  const listing = await getPublicTask(id) // open tasks only, no private fields
  if (!listing) notFound()
  const mine = await getMyNegotiation(listing.id, user.id)

  return (
    <div className="space-y-6">
      <Link href="/freelancer" className="text-sm text-mist hover:text-snow">← Back to marketplace</Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{listing.title}</h1>
          <p className="text-sm text-mist">
            {CATEGORY_LABELS[listing.category as TaskCategory] ?? listing.category} · Posted by {listing.clientName}
          </p>
        </div>
        <StatusBadge status={listing.status} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <TaskTerms listing={listing} />

        <aside className="h-fit space-y-4 rounded-xl border border-line bg-ink-900 p-5 lg:sticky lg:top-6">
          <div>
            <p className="text-xs text-mist">Opening offer</p>
            <p className="text-3xl font-semibold text-mint">{formatUSD(listing.openingOffer)}</p>
          </div>
          {mine ? (
            <div className="space-y-3">
              <p className="text-sm text-mist">You have already sent a proposal for this task.</p>
              <div className="flex items-center gap-2"><span className="text-sm">Status</span><StatusBadge status={mine.status} /></div>
              <Link href={`/freelancer/negotiations/${mine.id}`}
                className="block rounded-md bg-electric px-4 py-2 text-center text-sm font-medium text-white hover:opacity-90">
                Open your negotiation
              </Link>
            </div>
          ) : (
            <ProposalForm taskId={listing.id} openingOfferLabel={formatUSD(listing.openingOffer)} />
          )}
        </aside>
      </div>
    </div>
  )
}