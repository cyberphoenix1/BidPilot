import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireRole } from '@/server/authz'
import { getClientNegotiationView } from '@/server/queries/negotiations'
import { formatUSD } from '@/domain/money'
import { StatusBadge } from '@/components/StatusBadge'
import { ChatThread } from '@/components/ChatThread'

export default async function ClientNegotiationPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole('client')
  const { id } = await params
  const v = await getClientNegotiationView(id, user.id)
  if (!v) notFound()

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href={`/client/tasks/${v.taskId}`} className="text-sm text-mist hover:text-snow">← Back to task</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">
            <Link href={`/freelancers/${v.freelancerId}`} className="hover:underline">{v.freelancerName}</Link>
          </h1>          
          <p className="text-sm text-mist">{v.taskTitle} · round {v.round}</p>
        </div>
        <StatusBadge status={v.status} />
      </div>

      <div className="rounded-xl border border-amber/30 bg-ink-900 p-4 text-sm">
        <p className="text-xs text-mist">Only you can see this</p>
        <p>The agent will not pay this freelancer more than <span className="font-semibold">{formatUSD(v.agentCeiling)}</span>.</p>
        <p className="mt-1 text-xs text-mist">Its reasoning for each round is in the task&apos;s agent activity log.</p>
      </div>

      <ChatThread messages={v.messages} viewer="client" freelancerName={v.freelancerName} />
    </div>
  )
}