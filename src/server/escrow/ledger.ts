import 'server-only'
import type { Prisma } from '../../../generated/prisma/client'
import {
  summarizeLedger, assertLedgerValid,
  type EscrowSummary, type LedgerDraft, type LedgerLine,
} from '@/domain/escrow'
import type { LedgerKind } from '@/domain/types'
import { env } from '@/server/env'

export type Tx = Prisma.TransactionClient

/** The seam for a future on-chain escrow: same interface, different backend. */
export interface EscrowProvider {
  readonly name: 'ledger' | 'onchain'
  summary(tx: Tx, contractId: string): Promise<EscrowSummary>
  append(tx: Tx, scope: { clientId: string; contractId: string }, drafts: LedgerDraft[]): Promise<void>
}

async function loadLines(tx: Tx, contractId: string): Promise<LedgerLine[]> {
  const rows = await tx.ledgerEntry.findMany({
    where: { contractId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { kind: true, amount: true },
  })
  return rows.map((r) => ({ kind: r.kind as LedgerKind, amount: r.amount }))
}

export const ledgerEscrow: EscrowProvider = {
  name: 'ledger',

  async summary(tx, contractId) {
    return summarizeLedger(await loadLines(tx, contractId))
  },

  async append(tx, { clientId, contractId }, drafts) {
    if (drafts.length === 0) return

    // Distinct timestamps keep the replay order deterministic inside one transaction.
    const base = Date.now()
    await tx.ledgerEntry.createMany({
      data: drafts.map((d, i) => ({
        clientId,
        contractId,
        kind: d.kind,
        amount: d.amount,
        note: d.note,
        provider: 'ledger',
        createdAt: new Date(base + i),
      })),
    })

    // Belt and braces: if the full ledger is now invalid, throw and the transaction rolls back.
    assertLedgerValid(await loadLines(tx, contractId))
  },
}

export function getEscrow(): EscrowProvider {
  if (env.ESCROW_PROVIDER === 'ledger') return ledgerEscrow
  throw new Error('On-chain escrow is not implemented yet. Set ESCROW_PROVIDER="ledger".')
}