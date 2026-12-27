import { formatUSD } from '@/domain/money'
import { formatDateTime } from '@/lib/format'
import { LEDGER_LABEL, LEDGER_TONE } from '@/lib/ledger'
import type { TransactionRow } from '@/server/queries/clientStats'

export function TransactionTable({ rows }: { rows: TransactionRow[] }) {
  if (rows.length === 0) return <p className="text-sm text-mist">No transactions yet.</p>
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-ink-900">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-mist">
          <tr><th className="p-3">When</th><th className="p-3">Type</th><th className="p-3">Task</th><th className="p-3 text-right">Amount</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-line">
              <td className="whitespace-nowrap p-3 text-mist">{formatDateTime(r.createdAt)}</td>
              <td className={`p-3 ${LEDGER_TONE[r.kind] ?? ''}`} title={r.note}>{LEDGER_LABEL[r.kind] ?? r.kind}</td>
              <td className="p-3 text-mist">{r.taskTitle ?? 'None'}</td>
              <td className={`p-3 text-right font-medium ${LEDGER_TONE[r.kind] ?? ''}`}>{formatUSD(r.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}