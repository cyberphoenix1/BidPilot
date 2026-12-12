import 'server-only'
import { db } from '@/server/db'
import { summarizeLedger } from '@/domain/escrow'
import type { LedgerKind } from '@/domain/types'

function toEscrowView(entries: { kind: string; amount: number }[]) {
  const s = summarizeLedger(entries.map((e) => ({ kind: e.kind as LedgerKind, amount: e.amount })))
  return {
    deposited: s.deposited,
    reserved: s.reserved,
    refundable: s.free,
    paidToFreelancer: s.paidToFreelancer,
    paidToAgent: s.paidToAgent,
    refunded: s.refunded,
  }
}

export async function getClientTask(id: string, clientId: string) {
  const task = await db.task.findFirst({
    where: { id, clientId, hiddenAt: null },
    select: {
      id: true,
      title: true,
      category: true,
      maxBudget: true,
      openingOffer: true,
      commissionBps: true,
      contract: {
        select: { state: true, freelancerId: true, ledger: { select: { kind: true, amount: true } } },
      },
      agentLogs: {
        orderBy: { createdAt: 'asc' },
        select: { id: true, type: true, text: true, brain: true, guardRejection: true, createdAt: true },
      },
      negotiations: {
        orderBy: { updatedAt: 'desc' },
        // agentCeiling is deliberately not selected.
        select: {
          id: true,
          status: true,
          round: true,
          currentOfferBy: true,
          currentOfferPrice: true,
          freelancer: { select: { user: { select: { name: true } } } },
        },
      },
    },
  })
  if (!task || !task.contract) return null

  return {
    ...task,
    contract: { state: task.contract.state, freelancerId: task.contract.freelancerId },
    escrow: toEscrowView(task.contract.ledger),
  }
}