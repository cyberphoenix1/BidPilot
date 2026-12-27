export function ScoreBar({ label, value, hint }: { label: string; value: number; hint?: string }) {
  const color = value >= 80 ? 'bg-mint' : value >= 60 ? 'bg-electric-soft' : 'bg-amber'
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between text-sm">
        <span>{label}</span>
        <span className="font-semibold">{value}<span className="text-xs font-normal text-mist"> / 100</span></span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-ink-800">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
      </div>
      {hint && <p className="text-xs text-mist">{hint}</p>}
    </div>
  )
}