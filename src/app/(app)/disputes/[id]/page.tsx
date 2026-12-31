import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireUser } from '@/server/authz'
import { getDisputeView } from '@/server/queries/disputes'
import { CHANGE_REQUEST_NOTE } from '@/domain/dispute'
import { formatUSD } from '@/domain/money'
import { formatDateTime } from '@/lib/format'
import { StatusBadge } from '@/components/StatusBadge'
import { EvaluationReportView } from '@/components/EvaluationReportView'
import { EvidenceForm } from '@/components/EvidenceForm'
import { ResolveForm } from '@/components/ResolveForm'

const CLASS_LABEL: Record<string, string> = {
  'contractual-failure': 'Contractual failure',
  'change-request': 'Change request',
  'unsubstantiated-rejection': 'Unsubstantiated rejection',
}
const RULING_LABEL: Record<string, string> = {
  'release-to-freelancer': 'The freelancer was paid in full',
  'partial-split': 'The payment was split',
  'refund-client': 'The client was refunded in full',
}

export default async function DisputePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser()
  const { id } = await params
  const v = await getDisputeView(id, user)
  if (!v) notFound()

  const d = v.dispute
  const open = d.status === 'open'
  const isParty = v.role === 'client' || v.role === 'freelancer'
  const back = v.role === 'client' ? `/client/tasks/${v.taskId}` : v.role === 'freelancer' ? `/freelancer/contracts/${v.contractId}` : '/reviewer'
  const title = (rid: string | null) => (rid ? v.requirements.find((r) => r.id === rid)?.title ?? rid : null)
  const resultOf = (rid: string) => v.report?.results.find((r) => r.requirementId === rid)

  // The first rows are written automatically when the dispute is raised. The complaint card covers them.
  const added = d.evidence.filter(
    (e) => !(e.by === 'client' && (e.text === d.reason || e.text === CHANGE_REQUEST_NOTE || e.text.startsWith('Client says requirement '))),
  )

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href={back} className="text-sm text-mist hover:text-snow">← Back</Link>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Dispute: {v.title}</h1>
          <p className="text-sm text-mist">
            With {v.freelancerName}{v.price != null && ` · agreed at ${formatUSD(v.price)}`} · raised {formatDateTime(d.createdAt)}
          </p>
        </div>
        <StatusBadge status={open ? 'disputed' : 'settled'} />
      </div>

      {!open && (
        <div className="space-y-1 rounded-xl border border-mint/40 bg-mint/5 p-5">
          <h2 className="font-medium text-mint">Decision</h2>
          <p className="text-sm">
            {d.classification && <span className="font-medium">{CLASS_LABEL[d.classification] ?? d.classification}. </span>}
            {d.ruling && (RULING_LABEL[d.ruling] ?? d.ruling)}
            {d.ruling === 'partial-split' && d.freelancerShareBps != null && ` (${(d.freelancerShareBps / 100).toFixed(2)}% to the freelancer)`}.
          </p>
          {d.reasoning && <p className="whitespace-pre-wrap text-sm text-mist">{d.reasoning}</p>}
          {d.decidedAt && <p className="text-xs text-mist">Decided {formatDateTime(d.decidedAt)} by an independent reviewer</p>}
        </div>
      )}
      {open && isParty && (
        <p className="rounded-xl border border-line bg-ink-900 p-4 text-sm text-mist">
          An independent reviewer will decide. The payment stays locked until then. You can add evidence below.
        </p>
      )}

      <section className="space-y-2 rounded-xl border border-line bg-ink-900 p-5">
        <h2 className="font-medium">The client&apos;s complaint</h2>
        <p className="whitespace-pre-wrap text-sm">{d.reason}</p>
        <div className="flex flex-wrap gap-2 pt-1 text-xs">
          {v.claim.citedRequirementIds.map((rid) => (
            <span key={rid} className="rounded bg-rose/15 px-2 py-0.5 text-rose">Cites: {title(rid)}</span>
          ))}
          {v.claim.wantsSomethingNew && <span className="rounded bg-amber/15 px-2 py-0.5 text-amber">Asks for something not in the agreement</span>}
        </div>
      </section>

      <section className="space-y-3 rounded-xl border border-line bg-ink-900 p-5">
        <h2 className="font-medium">The agreement (locked)</h2>
        <ul className="space-y-3 text-sm">
          {v.requirements.map((r) => {
            const res = resultOf(r.id)
            return (
              <li key={r.id} className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{r.title}</span>
                  {r.mandatory && <span className="text-xs text-rose">mandatory</span>}
                  {res && <span className={`text-xs font-semibold ${res.passed ? 'text-mint' : 'text-rose'}`}>evaluation: {res.passed ? 'PASS' : 'FAIL'}</span>}
                  {v.claim.citedRequirementIds.includes(r.id) && <span className="text-xs text-amber">cited by the client</span>}
                </div>
                <p className="text-mist">{r.expected}</p>
              </li>
            )
          })}
        </ul>
        <dl className="space-y-1 text-xs text-mist">
          <div><dt className="inline">Locked at: </dt><dd className="inline text-snow">{v.lockedAt ? formatDateTime(v.lockedAt) : '—'}</dd></div>
          <div><dt className="inline">Terms hash (SHA-256): </dt><dd className="inline break-all font-mono text-snow">{v.hash}</dd></div>
        </dl>
      </section>

      {v.submission && (
        <div className="rounded-xl border border-line bg-ink-900 p-4 text-sm">
          <p className="text-xs text-mist">Latest deliverable ({formatDateTime(v.submission.submittedAt)})</p>
          <a href={v.submission.url} target="_blank" rel="noopener noreferrer" className="break-all text-electric-soft hover:underline">{v.submission.url}</a>
          {v.submission.note && <p className="mt-1 whitespace-pre-wrap text-mist">{v.submission.note}</p>}
        </div>
      )}

      {v.report && <EvaluationReportView report={v.report} lockedHash={v.hash} />}

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Evidence added by the parties</h2>
        {added.length === 0 && <p className="text-sm text-mist">Nothing added yet.</p>}
        {added.map((e) => (
          <div key={e.id} className="rounded-xl border border-line bg-ink-900 p-4 text-sm">
            <div className="flex flex-wrap items-center gap-2 text-xs text-mist">
              <span className="font-medium text-snow">{e.by === 'client' ? 'Client' : v.freelancerName}</span>
              <span>{formatDateTime(e.createdAt)}</span>
              {e.requirementId && <span className="rounded bg-ink-700 px-2 py-0.5">{title(e.requirementId)}</span>}
            </div>
            <p className="mt-1 whitespace-pre-wrap">{e.text}</p>
          </div>
        ))}
        {open && isParty && <EvidenceForm contractId={v.contractId} requirements={v.requirements.map((r) => ({ id: r.id, title: r.title }))} />}
      </section>

      {open && v.role === 'reviewer' && (
        <ResolveForm
          contractId={v.contractId}
          priceCents={v.price}
          requirements={v.requirements.map((r) => ({ id: r.id, title: r.title, mandatory: r.mandatory }))}
          suggestedConfirmed={v.suggestedConfirmed}
          provisional={{ classification: v.provisional.classification, basis: v.provisional.basis }}
          suggestion={{ ruling: v.suggestion.ruling, shareBps: v.suggestion.shareBps, note: v.suggestion.note }}
        />
      )}
    </div>
  )
}