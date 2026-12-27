import { formatUSD } from '@/domain/money'

export interface Segment { label: string; value: number; className: string }

export function SpendBar({ segments }: { segments: Segment[] }) {
  const total = segments.reduce((s, x) => s + x.value, 0)
  if (total === 0) return <p className="text-sm text-mist">Nothing deposited yet.</p>
  return (
    <div className="space-y-3">
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-ink-800">
        {segments.filter((s) => s.value > 0).map((s) => (
          <div key={s.label} className={s.className} style={{ width: `${(s.value / total) * 100}%` }} title={`${s.label}: ${formatUSD(s.value)}`} />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-mist">
        {segments.map((s) => (
          <li key={s.label} className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-sm ${s.className}`} />
            {s.label} <span className="text-snow">{formatUSD(s.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}