const COLORS: Record<string, string> = {
  published: 'bg-electric/15 text-electric-soft',
  negotiating: 'bg-amber/15 text-amber',
  agreed: 'bg-mint/15 text-mint',
  'in-progress': 'bg-mint/15 text-mint',
  submitted: 'bg-electric/15 text-electric-soft',
  evaluating: 'bg-electric/15 text-electric-soft',
  'in-review': 'bg-amber/15 text-amber',
  disputed: 'bg-rose/15 text-rose',
  settled: 'bg-mint/15 text-mint',
  cancelled: 'bg-ink-700 text-mist',
  refunded: 'bg-ink-700 text-mist',
}

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`rounded px-2 py-0.5 text-xs font-medium ${COLORS[status] ?? 'bg-ink-700 text-mist'}`}>
      {status.replace('-', ' ')}
    </span>
  )
}