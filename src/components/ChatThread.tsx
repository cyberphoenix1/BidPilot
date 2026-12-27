import { formatUSD } from '@/domain/money'
import { formatDateTime } from '@/lib/format'
import type { ChatMessage } from '@/server/queries/negotiations'

const KIND_LABEL: Record<string, string> = {
  'opening-offer': 'Opening offer',
  proposal: 'Proposal',
  counter: 'Counteroffer',
  accept: 'Accepted',
  reject: 'Declined',
  'walk-away': 'Ended the negotiation',
  'justify-request': 'Asked for justification',
  justification: 'Justification',
}

export function ChatThread({
  messages, viewer, freelancerName,
}: { messages: ChatMessage[]; viewer: 'freelancer' | 'client'; freelancerName?: string }) {
  return (
    <div className="space-y-3 rounded-xl border border-line bg-ink-900 p-4">
      {messages.map((m) => {
        if (m.from === 'system') {
          return <p key={m.id} className="text-center text-xs text-mist">{m.text}</p>
        }
        const mine = viewer === 'freelancer' ? m.from === 'freelancer' : m.from === 'agent'
        const who = m.from === 'agent' ? 'BidPilot agent' : viewer === 'freelancer' ? 'You' : (freelancerName ?? 'Freelancer')
        return (
          <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] space-y-1 rounded-xl px-4 py-3 text-sm ${mine ? 'bg-electric/20' : 'bg-ink-800'}`}>
              <div className="flex flex-wrap items-center gap-x-2 text-xs text-mist">
                <span className="font-medium text-snow">{who}</span>
                <span>{KIND_LABEL[m.kind] ?? m.kind}</span>
                <span>{formatDateTime(m.createdAt)}</span>
              </div>
              <p className="whitespace-pre-wrap">{m.text}</p>
              {m.price != null && <p className="text-base font-semibold text-mint">{formatUSD(m.price)}</p>}
            </div>
          </div>
        )
      })}
    </div>
  )
}