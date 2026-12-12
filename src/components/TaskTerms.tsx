import type { PublicListing } from '@/server/queries/marketplace'
import { formatUSD } from '@/domain/money'

const card = 'rounded-xl border border-line bg-ink-900 p-5'

export function TaskTerms({ listing }: { listing: PublicListing }) {
  const { policy, milestones, openingOffer } = listing

  return (
    <div className="space-y-4">
      <section className={card}>
        <h3 className="mb-2 font-medium">Description</h3>
        <p className="whitespace-pre-wrap text-sm text-mist">{listing.description}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {listing.skills.map((s) => (
            <span key={s} className="rounded-full border border-mint/25 bg-mint/10 px-2.5 py-0.5 text-xs text-mint">{s}</span>
          ))}
        </div>
      </section>

      <section className={card}>
        <h3 className="mb-2 font-medium">Deliverables</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm text-mist marker:text-mint">
          {policy.deliverables.map((d) => <li key={d}>{d}</li>)}
        </ul>
        {policy.references.length > 0 && (
          <>
            <h4 className="mb-1 mt-4 text-sm font-medium">References</h4>
            <ul className="list-disc space-y-1 pl-5 text-sm text-mist marker:text-mint">
              {policy.references.map((r) => <li key={r}>{r}</li>)}
            </ul>
          </>
        )}
      </section>

      <section className={card}>
        <h3 className="mb-1 font-medium">Acceptance requirements</h3>
        <p className="mb-3 text-xs text-mist">
          These terms are contractual. They lock, with a hash and timestamp, when a freelancer accepts.
          Nothing can be added after that.
        </p>
        <div className="space-y-3">
          {policy.requirements.map((r) => (
            <div key={r.id} className="rounded-lg border border-line p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">{r.title}</span>
                <span className="flex gap-1.5 text-xs">
                  <span className="rounded bg-ink-700 px-2 py-0.5">{r.category}</span>
                  {r.mandatory && <span className="rounded bg-rose/15 px-2 py-0.5 text-rose">mandatory</span>}
                </span>
              </div>
              <p className="mt-1 text-sm text-mist">{r.expected}</p>
            </div>
          ))}
        </div>
      </section>

      <section className={card}>
        <h3 className="mb-2 font-medium">Payment and schedule</h3>
        <p className="mb-3 text-sm text-mist">
          Opening offer <span className="font-medium text-mint">{formatUSD(openingOffer)}</span>. Milestone
          amounts below are shown at the opening offer and scale with the agreed price.
        </p>
        <div className="space-y-2">
          {milestones.map((m) => (
            <div key={m.id} className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-sm">
              <span>{m.title} <span className="text-mist">· day {m.dueInDays}</span></span>
              <span>{m.percentOfPayment}% · <span className="font-medium text-mint">{formatUSD(Math.floor((openingOffer * m.percentOfPayment) / 100))}</span></span>
            </div>
          ))}
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
          <div><dt className="text-xs text-mist">Deadline</dt><dd>{policy.deadlineDays} days</dd></div>
          <div><dt className="text-xs text-mist">Revisions allowed</dt><dd>{policy.allowedRevisions}</dd></div>
          <div><dt className="text-xs text-mist">Client review window</dt><dd>{policy.reviewWindowHours} hours</dd></div>
        </dl>
      </section>
    </div>
  )
}