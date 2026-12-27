import 'server-only'
import { db } from '@/server/db'
import { computeClientStats, type ContractFacts } from '@/domain/stats'
import { summarizeLedger } from '@/domain/escrow'
import type { LedgerKind } from '@/domain/types'

const LEDGER_ROW = {
  id: true, kind: true, amount: true, note: true, createdAt: true,
  contract: { select: { task: { select: { title: true } } } },
} as const

type LedgerRow = {
  id: string; kind: string; amount: number; note: string; createdAt: Date
  contract: { task: { title: string } } | null
}

export interface TransactionRow {
  id: string; kind: string; amount: number; note: string; createdAt: Date; taskTitle: string | null
}

const toRow = (r: LedgerRow): TransactionRow => ({
  id: r.id, kind: r.kind, amount: r.amount, note: r.note, createdAt: r.createdAt,
  taskTitle: r.contract?.task.title ?? null,
})

/** Escrow totals from per-kind sums. Blocked attempts never move money, so they are left out. */
function escrowFromGroups(groups: { kind: string; _sum: { amount: number | null } }[]) {
  return summarizeLedger(
    groups.filter((g) => g.kind !== 'blocked').map((g) => ({ kind: g.kind as LedgerKind, amount: g._sum.amount ?? 0 })),
  )
}

export async function getClientOverview(clientId: string) {
  const [contracts, groups, recent] = await Promise.all([
    db.contract.findMany({
      where: { task: { clientId, hiddenAt: null } },
      select: { state: true, agreedPrice: true, task: { select: { maxBudget: true } }, dispute: { select: { ruling: true } } },
    }),
    db.ledgerEntry.groupBy({ by: ['kind'], where: { clientId }, _sum: { amount: true } }),
    db.ledgerEntry.findMany({ where: { clientId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 8, select: LEDGER_ROW }),
  ])

  const facts: ContractFacts[] = contracts.map((c) => ({
    state: c.state, maxBudget: c.task.maxBudget, agreedPrice: c.agreedPrice, disputeRuling: c.dispute?.ruling ?? null,
  }))
  const escrow = escrowFromGroups(groups)

  return {
    stats: computeClientStats(facts),
    agentEarnings: escrow.paidToAgent,
    held: escrow.held,
    recent: recent.map(toRow),
  }
}

export async function getClientFinance(clientId: string) {
  const [contracts, groups, entries] = await Promise.all([
    db.contract.findMany({
      where: { task: { clientId, hiddenAt: null } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, state: true, agreedPrice: true,
        task: { select: { id: true, title: true, maxBudget: true } },
        ledger: { select: { kind: true, amount: true } },
      },
    }),
    db.ledgerEntry.groupBy({ by: ['kind'], where: { clientId }, _sum: { amount: true }, _count: { _all: true } }),
    db.ledgerEntry.findMany({ where: { clientId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 100, select: LEDGER_ROW }),
  ])

  const perTask = contracts.map((c) => {
    const s = summarizeLedger(c.ledger.map((l) => ({ kind: l.kind as LedgerKind, amount: l.amount })))
    return {
      taskId: c.task.id, title: c.task.title, state: c.state, budget: c.task.maxBudget, agreedPrice: c.agreedPrice,
      paidToFreelancer: s.paidToFreelancer, paidToAgent: s.paidToAgent, refunded: s.refunded, reserved: s.reserved,
    }
  })

  return {
    escrow: escrowFromGroups(groups),
    blockedAttempts: groups.find((g) => g.kind === 'blocked')?._count._all ?? 0,
    perTask,
    transactions: entries.map(toRow),
  }
}