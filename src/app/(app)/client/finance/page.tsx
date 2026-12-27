import Link from 'next/link'
import { requireRole } from '@/server/authz'
import { getClientFinance } from '@/server/queries/clientStats'
import { formatUSD } from '@/domain/money'
import { StatCard } from '@/components/StatCard'
import { SpendBar } from '@/components/SpendBar'
import { StatusBadge } from '@/components/StatusBadge'
import { TransactionTable } from '@/components/TransactionTable'

export default async function FinancePage() {
  const user = await requireRole('client')
  const f = await getClientFinance(user.id)
  const s = f.escrow

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Finance</h1>
        <p className="text-sm text-mist">All amounts are simulated. No real money moves.</p>
      </div>

      <section className="space-y-4 rounded-xl border border-line bg-ink-900 p-5">
        <h2 className="font-medium">Where your deposits are</h2>
        <SpendBar
          segments={[
            { label: 'Paid to freelancers', value: s.paidToFreelancer, className: 'bg-electric' },
            { label: 'Agent commission', value: s.paidToAgent, className: 'bg-electric-soft' },
            { label: 'Refunded to you', value: s.refunded, className: 'bg-mint' },
            { label: 'Reserved for work', value: s.reserved, className: 'bg-amber' },
            { label: 'Available in escrow', value: s.free, className: 'bg-mist/40' },
          ]}
        />
      </section>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Deposited" value={formatUSD(s.deposited)} />
        <StatCard label="Reserved" value={formatUSD(s.reserved)} hint="Locked until the work settles" tone="amber" />
        <StatCard label="Refundable balance" value={formatUSD(s.free)} hint="Not tied to any agreement" tone="mint" />
        <StatCard label="Blocked attempts" value={String(f.blockedAttempts)} hint="Spends the governed account refused" />
        <StatCard label="Paid to freelancers" value={formatUSD(s.paidToFreelancer)} />
        <StatCard label="Agent commission" value={formatUSD(s.paidToAgent)} tone="indigo" />
        <StatCard label="Refunded to you" value={formatUSD(s.refunded)} tone="mint" />
      </div>

      <section className="space-y-2 rounded-xl border border-line bg-ink-900 p-5 text-sm text-mist">
        <h2 className="font-medium text-snow">How the agent is paid</h2>
        <p>
          The agent keeps a percentage of what it saves you: <span className="text-snow">Savings = your budget − the freelancer&apos;s payment</span>,
          and <span className="text-snow">Commission = savings × the disclosed rate</span> (20% by default). You get the rest of the savings back.
        </p>
        <p>It earns nothing on failed, abandoned, rejected or partly paid work. The rate is shown before you fund each task.</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">By task</h2>
        <div className="overflow-x-auto rounded-xl border border-line bg-ink-900">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-mist">
              <tr>
                <th className="p-3">Task</th><th className="p-3">Status</th><th className="p-3 text-right">Budget</th>
                <th className="p-3 text-right">Agreed</th><th className="p-3 text-right">Freelancer</th>
                <th className="p-3 text-right">Commission</th><th className="p-3 text-right">Refunded</th><th className="p-3 text-right">Reserved</th>
              </tr>
            </thead>
            <tbody>
              {f.perTask.map((t) => (
                <tr key={t.taskId} className="border-t border-line">
                  <td className="p-3"><Link href={`/client/tasks/${t.taskId}`} className="text-electric-soft hover:underline">{t.title}</Link></td>
                  <td className="p-3"><StatusBadge status={t.state} /></td>
                  <td className="p-3 text-right">{formatUSD(t.budget)}</td>
                  <td className="p-3 text-right">{t.agreedPrice != null ? formatUSD(t.agreedPrice) : 'None'}</td>
                  <td className="p-3 text-right">{formatUSD(t.paidToFreelancer)}</td>
                  <td className="p-3 text-right text-electric-soft">{formatUSD(t.paidToAgent)}</td>
                  <td className="p-3 text-right text-mint">{formatUSD(t.refunded)}</td>
                  <td className="p-3 text-right text-amber">{formatUSD(t.reserved)}</td>
                </tr>
              ))}
              {f.perTask.length === 0 && <tr><td colSpan={8} className="p-3 text-mist">No tasks yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Transaction history</h2>
        <TransactionTable rows={f.transactions} />
        <p className="text-xs text-mist">Showing the latest 100 entries. The ledger is append-only: entries are never edited or deleted.</p>
      </section>
    </div>
  )
}