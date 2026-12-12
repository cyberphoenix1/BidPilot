import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireRole } from '@/server/authz'
import { getPublicTask } from '@/server/queries/marketplace'
import { formatUSD } from '@/domain/money'
import { CATEGORY_LABELS } from '@/domain/taskInput'
import type { TaskCategory } from '@/domain/types'
import { StatusBadge } from '@/components/StatusBadge'
import { TaskTerms } from '@/components/TaskTerms'

export default async function FreelancerTaskPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole('freelancer')
  const { id } = await params

  const listing = await getPublicTask(id) // open tasks only, no private fields
  if (!listing) notFound()

  return (
    <div className="space-y-6">
      <Link href="/freelancer" className="text-sm text-mist transition hover:text-mint">← Back to marketplace</Link>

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

        <aside className="h-fit space-y-4 rounded-xl border border-mint/25 bg-ink-900 p-5 lg:sticky lg:top-6">
          <div>
            <p className="text-xs text-mist">Opening offer</p>
            <p className="text-3xl font-semibold text-mint">{formatUSD(listing.openingOffer)}</p>
          </div>
          <p className="text-sm text-mist">
            You can propose a different price. The agent will counter, and the final terms lock when you both agree.
          </p>
          <button disabled className="w-full cursor-not-allowed rounded-md bg-electric/40 px-4 py-2 text-sm font-medium text-white/70">
            Submit proposal / start negotiation
          </button>
          <p className="text-xs text-mist">Negotiation opens once we build the negotiation engine (Steps 5 and 9).</p>
        </aside>
      </div>
    </div>
  )
}