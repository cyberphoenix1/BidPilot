const STEPS = ['Published', 'Negotiating', 'Agreed', 'In progress', 'Submitted', 'In review', 'Settled']

const STATE_TO_STEP: Record<string, number> = {
  draft: 0, funded: 0, published: 0,
  negotiating: 1,
  agreed: 2,
  'in-progress': 3, 'revision-requested': 3,
  submitted: 4, evaluating: 4,
  'in-review': 5, disputed: 5,
  settled: 6, refunded: 6,
}

export function StatusTimeline({ state }: { state: string }) {
  if (state === 'cancelled') {
    return <p className="rounded-md bg-ink-800 px-3 py-2 text-sm text-mist">This task was cancelled and its deposit refunded.</p>
  }
  const current = STATE_TO_STEP[state] ?? 0

  return (
    <ol className="flex flex-wrap gap-2">
      {STEPS.map((label, i) => {
        const done = i < current || (state === 'settled' && i === current)
        return (
          <li
            key={label}
            className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${
              done ? 'border-mint/40 bg-mint/10 text-mint'
              : i === current ? 'border-electric-soft bg-electric/10 text-electric-soft'
              : 'border-line text-mist'
            }`}
          >
            <span>{done ? '✓' : i + 1}</span>
            {label}
          </li>
        )
      })}
    </ol>
  )
}