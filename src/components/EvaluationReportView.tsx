import { SIMULATED_PREFIX } from '@/domain/evaluation'
import { formatDateTime } from '@/lib/format'
import type { ReportView } from '@/server/queries/delivery'

const REC: Record<string, { label: string; cls: string }> = {
  approve: { label: 'Recommendation: approve', cls: 'bg-mint/15 text-mint' },
  revise: { label: 'Recommendation: request a revision', cls: 'bg-amber/15 text-amber' },
  review: { label: 'Recommendation: your call', cls: 'bg-electric/15 text-electric-soft' },
}

export function EvaluationReportView({ report, lockedHash }: { report: ReportView; lockedHash: string | null }) {
  const simulated = report.summary.startsWith(SIMULATED_PREFIX)
  const summary = simulated ? report.summary.slice(SIMULATED_PREFIX.length) : report.summary
  const rec = REC[report.recommendation]
  const intact = !!lockedHash && report.policyHash === lockedHash

  return (
    <div className="space-y-4 rounded-xl border border-line bg-ink-900 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-medium">Evaluation report</h3>
        <span className="text-xs text-mist">submission {report.revision + 1}</span>
        {simulated && <span className="rounded bg-amber/15 px-2 py-0.5 text-xs text-amber">Simulated demo data</span>}
        {rec && <span className={`rounded px-2 py-0.5 text-xs ${rec.cls}`}>{rec.label}</span>}
      </div>
      <p className="text-sm text-mist">{summary}</p>

      <div className="space-y-3">
        {report.results.map((r) => (
          <div key={r.requirementId} className={`rounded-lg border p-3 ${r.passed ? 'border-mint/30' : 'border-rose/40'}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">{r.requirement}</span>
              <span className={`text-xs font-semibold ${r.passed ? 'text-mint' : 'text-rose'}`}>{r.passed ? 'PASS' : 'FAIL'}</span>
            </div>
            <dl className="mt-2 space-y-1 text-xs text-mist">
              <div><dt className="inline text-snow">Expected: </dt><dd className="inline">{r.expected}</dd></div>
              <div><dt className="inline text-snow">Actual: </dt><dd className="inline">{r.actual}</dd></div>
              <div>
                <dt className="text-snow">Evidence</dt>
                <dd><ul className="list-disc pl-5">{r.evidence.map((e, i) => <li key={i}>{e.label}: {e.detail}</li>)}</ul></dd>
              </div>
              <div><dt className="inline text-snow">Why: </dt><dd className="inline">{r.explanation}</dd></div>
            </dl>
          </div>
        ))}
      </div>

      <p className="break-all text-xs text-mist">
        Checked against the terms locked at acceptance ({intact ? 'hash verified' : 'HASH MISMATCH'}):{' '}
        <span className="font-mono">{report.policyHash}</span> · {formatDateTime(report.generatedAt)}
      </p>
    </div>
  )
}