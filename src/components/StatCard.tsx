export function StatCard({
  label, value, hint, tone,
}: { label: string; value: string; hint?: string; tone?: 'mint' | 'amber' | 'indigo' }) {
  const color = tone === 'mint' ? 'text-mint' : tone === 'amber' ? 'text-amber' : tone === 'indigo' ? 'text-electric-soft' : 'text-snow'
  return (
    <div className="rounded-xl border border-line bg-ink-900 p-5">
      <p className="text-xs text-mist">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${color}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-mist">{hint}</p>}
    </div>
  )
}