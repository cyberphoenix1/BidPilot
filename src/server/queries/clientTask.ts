import 'server-only'
import { db } from '@/server/db'

interface LedgerRow { kind: string; amount: number }

/** Temporary escrow summary. Step 4 replaces this with the tested escrow module. */
function summarizeEscrow(entries: LedgerRow[]) {
  const sum = (kind: string) =>
    entries.filter((e) => e.kind === kind).reduce((s, e) => s + e.amount, 0)

  const deposited = sum('deposit')
  const refunded = sum('refund-client')
  const reserved = sum('reserve') - sum('unreserve')
  const paidToFreelancer = sum('release-freelancer')
  const paidToAgent = sum('release-agent')
  const refundable = deposited - refunded - reserved - paidToFreelancer - paidToAgent
  return { deposited, refunded, reserved, paidToFreelancer, paidToAgent, refundable }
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
    escrow: summarizeEscrow(task.contract.ledger),
  }
}