import { notFound } from 'next/navigation'
import { requireUser } from '@/server/authz'
import { getFreelancerProfile } from '@/server/queries/freelancerProfile'
import { buildReputationView } from '@/domain/reputation'
import { summarizeHistory } from '@/domain/pricingHistory'
import { formatUSD } from '@/domain/money'
import { CATEGORY_LABELS } from '@/domain/taskInput'
import type { TaskCategory } from '@/domain/types'
import { formatDateTime } from '@/lib/format'
import { ScoreBar } from '@/components/ScoreBar'
import { ProfileEditor } from '@/components/ProfileEditor'

const OUTCOME: Record<string, string> = {
  accepted: 'Accepted',
  revision: 'Needed a revision',
  'disputed-upheld': "Client's dispute upheld",
  'disputed-rejected': 'Dispute rejected',
  abandoned: 'Abandoned the work',
}
const label = (c: string) => CATEGORY_LABELS[c as TaskCategory] ?? c
const signed = (n: number | null) => (n === null ? 'None' : (n > 0 ? '+' : '') + n + '%')

export default async function FreelancerProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser()
  const { id } = await params
  const p = await getFreelancerProfile(id)
  if (!p) notFound()

  const isMe = p.userId === user.id
  const summary = summarizeHistory(p.history)
  const totalEarned = p.contracts.reduce((sum, c) => sum + (c.agreedPrice ?? 0), 0)

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="grid h-14 w-14 place-items-center rounded-full text-xl font-semibold text-ink-950" style={{ background: p.avatarColor }}>
            {p.user.name.charAt(0)}
          </div>
          <div>
            <h1 className="text-2xl font-semibold">{p.user.name}</h1>
            <p className="text-sm text-mist">{p.headline}</p>
          </div>
        </div>
        {isMe && <ProfileEditor headline={p.headline} skills={p.skills} />}
      </div>

      <div className="flex flex-wrap gap-2">
        {p.skills.length === 0 && <span className="text-sm text-mist">No skills listed yet.</span>}
        {p.skills.map((s) => <span key={s} className="rounded bg-ink-700 px-2 py-0.5 text-xs">{s}</span>)}
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Reputation by category</h2>
        <p className="text-xs text-mist">Scores are kept per category, because being excellent at design says little about copywriting.</p>
        {p.reputations.length === 0 && (
          <p className="rounded-xl border border-line bg-ink-900 p-5 text-sm text-mist">
            No history yet. A new freelancer is unknown, not poor: the agent treats missing data as neutral.
          </p>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          {p.reputations.map((r) => {
            const v = buildReputationView(r.category as TaskCategory, r)
            return (
              <div key={r.category} className="space-y-4 rounded-xl border border-line bg-ink-900 p-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-medium">{label(r.category)}</h3>
                  <span className="text-xs text-mist">{v.jobs} completed job{v.jobs === 1 ? '' : 's'} · {v.confidence} confidence</span>
                </div>
                <ScoreBar label="Quality" value={v.quality} />
                <ScoreBar label="Reliability" value={v.reliability} />
                <ScoreBar label="Price competitiveness" value={v.priceCompetitiveness} />
                {v.confidence === 'low' && (
                  <p className="rounded-md bg-amber/10 p-2 text-xs text-amber">
                    Low confidence: only {v.jobs} completed job{v.jobs === 1 ? '' : 's'} in this category. That is limited data, not a poor record.
                  </p>
                )}
                <p className="text-xs text-mist">
                  Typical first quote {formatUSD(r.avgFirstQuote)} · typical accepted price {formatUSD(r.avgAcceptedPrice)}
                </p>
              </div>
            )
          })}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Pricing and delivery history</h2>
        {summary.jobs === 0 ? (
          <p className="text-sm text-mist">No recorded jobs yet.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="rounded-xl border border-line bg-ink-900 p-4">
                <p className="text-xs text-mist">Comes down from first quote</p>
                <p className="text-xl font-semibold">{summary.avgQuoteDiscountPct}%</p>
                <p className="text-xs text-mist">on average</p>
              </div>
              <div className="rounded-xl border border-line bg-ink-900 p-4">
                <p className="text-xs text-mist">Final price vs market</p>
                <p className="text-xl font-semibold">{signed(summary.avgVsMarketPct)}</p>
                <p className="text-xs text-mist">+ means above market</p>
              </div>
              <div className="rounded-xl border border-line bg-ink-900 p-4">
                <p className="text-xs text-mist">Delivered on time</p>
                <p className="text-xl font-semibold">{summary.onTimeRate}%</p>
              </div>
              <div className="rounded-xl border border-line bg-ink-900 p-4">
                <p className="text-xs text-mist">Average client rating</p>
                <p className="text-xl font-semibold">
                  {summary.avgRating !== null ? summary.avgRating + ' / 5' : 'Not rated yet'}
                </p>
              </div>
            </div>
            <p className="text-xs text-mist">
              A price above market is not a mark against quality or reliability. High-quality freelancers can charge more.
            </p>

            <div className="overflow-x-auto rounded-xl border border-line bg-ink-900">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-mist">
                  <tr>
                    <th className="p-3">Job</th><th className="p-3">Category</th><th className="p-3 text-right">Quoted</th>
                    <th className="p-3 text-right">Final</th><th className="p-3 text-right">Market</th>
                    <th className="p-3">Outcome</th><th className="p-3">On time</th><th className="p-3">Rating</th>
                  </tr>
                </thead>
                <tbody>
                  {p.history.map((j) => {
                    const vs = j.marketBenchmark > 0 ? Math.round(((j.finalPrice - j.marketBenchmark) / j.marketBenchmark) * 100) : null
                    return (
                      <tr key={j.id} className="border-t border-line">
                        <td className="p-3">{j.title}<div className="text-xs text-mist">{formatDateTime(j.completedAt)}</div></td>
                        <td className="p-3 text-mist">{label(j.category)}</td>
                        <td className="p-3 text-right">{formatUSD(j.quotedPrice)}</td>
                        <td className="p-3 text-right">{formatUSD(j.finalPrice)} <span className="text-xs text-mist">({signed(vs)})</span></td>
                        <td className="p-3 text-right text-mist">{formatUSD(j.marketBenchmark)}</td>
                        <td className="p-3">{OUTCOME[j.outcome] ?? j.outcome}</td>
                        <td className={'p-3 ' + (j.onTime ? 'text-mint' : 'text-amber')}>{j.onTime ? 'Yes' : 'Late'}</td>
                        <td className="p-3">{j.clientRating ?? '–'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Completed through BidPilot</h2>
        {p.contracts.length === 0 ? (
          <p className="text-sm text-mist">No contracts settled on the platform yet.</p>
        ) : (
          <>
            <p className="text-sm text-mist">{p.contracts.length} settled contract{p.contracts.length === 1 ? '' : 's'} · {formatUSD(totalEarned)} agreed in total</p>
            <div className="space-y-2">
              {p.contracts.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded-xl border border-line bg-ink-900 px-4 py-3 text-sm">
                  <span>{label(c.task.category)} project <span className="text-xs text-mist">· {formatDateTime(c.updatedAt)}</span></span>
                  <span className="font-medium">{c.agreedPrice != null ? formatUSD(c.agreedPrice) : 'None'}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  )
}