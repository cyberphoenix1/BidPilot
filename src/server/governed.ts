import 'server-only'
import { db } from '@/server/db'
import { EscrowError } from '@/domain/escrow'
import { formatUSD } from '@/domain/money'

interface Attempt {
  clientId: string
  contractId: string
  taskId: string
  attempted: number // cents
  maxBudget: number // cents
}

/** Writes the rejection OUTSIDE any transaction, so it survives the rollback of the blocked action. */
export async function recordBlockedSpend(a: Attempt, reason: string): Promise<void> {
  await db.$transaction([
    db.ledgerEntry.create({
      data: {
        clientId: a.clientId,
        contractId: a.contractId,
        kind: 'blocked',
        amount: a.attempted,
        note: `Governed account rejected the spend: ${reason}`,
        provider: 'ledger',
      },
    }),
    db.agentLog.create({
      data: {
        taskId: a.taskId,
        type: 'guard',
        brain: 'rules',
        text: `Governed account blocked an attempt to commit ${formatUSD(a.attempted)}. It exceeds the client's authorized budget. No funds moved.`,
        guardRejection: reason,
      },
    }),
  ])
}

/** Call BEFORE running AGREE. Throws OVER_BUDGET and records the blocked attempt. */
export async function authorizeSpend(a: Attempt): Promise<void> {
  if (a.attempted > a.maxBudget) {
    const reason = `attempted ${a.attempted} cents against an authorized budget of ${a.maxBudget} cents`
    await recordBlockedSpend(a, reason)
    throw new EscrowError('OVER_BUDGET', reason)
  }
}