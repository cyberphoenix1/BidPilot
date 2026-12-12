import 'server-only'
import { db } from '@/server/db'
import { runEvent, TX_OPTIONS, type LoadedContract } from '@/server/contracts'
import { ledgerEscrow, type Tx } from '@/server/escrow/ledger'
import { authorizeSpend } from '@/server/governed'
import { planReserve, planSettlement, planPartialRelease, planRefundAll } from '@/domain/escrow'
import { hashPolicy } from '@/domain/hash'
import { formatUSD } from '@/domain/money'
import type { ContractualPolicy } from '@/domain/types'

const log = (tx: Tx, taskId: string, type: string, text: string) =>
  tx.agentLog.create({ data: { taskId, type, text, brain: 'rules' } })

const scope = (c: LoadedContract) => ({ clientId: c.task.clientId, contractId: c.id })

/** Successful settlement: the only place the agent's commission is paid. */
async function settle(tx: Tx, c: LoadedContract) {
  const summary = await ledgerEscrow.summary(tx, c.id)
  const { drafts, settlement: s } = planSettlement(summary, c.task.commissionBps)
  await ledgerEscrow.append(tx, scope(c), drafts)
  await log(
    tx, c.task.id, 'settlement',
    `Settled successfully. Freelancer ${formatUSD(s.freelancerPayment)}, agent commission ${formatUSD(s.agentCommission)} (${c.task.commissionBps / 100}% of ${formatUSD(s.savings)} savings), returned to client ${formatUSD(s.clientRefund)}. Simulated funds.`,
  )
}

export async function agreeContract(contractId: string, freelancerId: string, price: number) {
  const c = await db.contract.findUnique({
    where: { id: contractId },
    select: { state: true, task: { select: { id: true, clientId: true, maxBudget: true, policy: true } } },
  })
  if (!c) throw new Error('Contract not found')

  // Governed account: above the budget it records the attempt and throws OVER_BUDGET.
  await authorizeSpend({
    clientId: c.task.clientId, contractId, taskId: c.task.id,
    attempted: price, maxBudget: c.task.maxBudget,
  })

  const policy = c.task.policy as unknown as ContractualPolicy
  const hash = hashPolicy(policy)

  await db.$transaction(async (tx) => {
    if (c.state === 'published') await runEvent(tx, contractId, 'OPEN_NEGOTIATION')
    await runEvent(tx, contractId, 'AGREE', {
      ctx: { agreedPrice: price },
      data: {
        freelancerId,
        agreedPrice: price,
        lockedPolicy: policy as never,
        policyHash: hash,
        policyLockedAt: new Date(),
      },
      effect: async (t, k) => {
        const summary = await ledgerEscrow.summary(t, k.id)
        await ledgerEscrow.append(
          t, scope(k),
          planReserve(summary, price, k.task.maxBudget, 'Reserved for the freelancer at the agreed price (simulated)'),
        )
        await log(t, k.task.id, 'selection', `Agreed at ${formatUSD(price)}. Funds reserved and acceptance terms locked (hash ${hash.slice(0, 12)}…).`)
      },
    })
  }, TX_OPTIONS)
}

export const startWork = (id: string) =>
  db.$transaction((tx) => runEvent(tx, id, 'START_WORK'), TX_OPTIONS)

export const submitWork = (id: string) =>
  db.$transaction(async (tx) => {
    const cur = await tx.contract.findUnique({ where: { id }, select: { revisionsUsed: true } })
    await runEvent(tx, id, 'SUBMIT', {
      effect: async (t, k) => {
        await t.submission.create({
          data: { contractId: id, note: 'Sandbox submission', url: 'https://example.com/preview', revision: cur?.revisionsUsed ?? 0 },
        })
        await log(t, k.task.id, 'monitoring', 'Deliverable submitted by the freelancer.')
      },
    })
  }, TX_OPTIONS)

/** Placeholder evaluation: opens the client's review window. The real evaluator is Step 7. */
export const evaluate = (id: string) =>
  db.$transaction(async (tx) => {
    const c = await tx.contract.findUnique({ where: { id }, select: { lockedPolicy: true } })
    const hours = (c?.lockedPolicy as unknown as ContractualPolicy | null)?.reviewWindowHours ?? 48
    await runEvent(tx, id, 'BEGIN_EVALUATION')
    await runEvent(tx, id, 'EVALUATION_COMPLETE', {
      data: { reviewDeadline: new Date(Date.now() + hours * 3_600_000) },
      effect: async (t, k) => {
        await log(t, k.task.id, 'evaluation', `Evaluation complete (placeholder). The ${hours}-hour client review window is now open.`)
      },
    })
  }, TX_OPTIONS)

export const approve = (id: string) =>
  db.$transaction((tx) => runEvent(tx, id, 'APPROVE', { effect: (t, k) => settle(t, k) }), TX_OPTIONS)

export const autoRelease = (id: string) =>
  db.$transaction((tx) => runEvent(tx, id, 'AUTO_RELEASE', { effect: (t, k) => settle(t, k) }), TX_OPTIONS)

export const requestRevision = (id: string) =>
  db.$transaction(
    (tx) =>
      runEvent(tx, id, 'REQUEST_REVISION', {
        data: { revisionsUsed: { increment: 1 } },
        effect: async (t, k) => { await log(t, k.task.id, 'monitoring', 'Client requested a permitted revision.') },
      }),
    TX_OPTIONS,
  )

export const abandon = (id: string) =>
  db.$transaction(
    (tx) =>
      runEvent(tx, id, 'ABANDON', {
        effect: async (t, k) => {
          const summary = await ledgerEscrow.summary(t, k.id)
          await ledgerEscrow.append(t, scope(k), planRefundAll(summary, 'Freelancer abandoned the work: full refund (simulated)'))
          await log(t, k.task.id, 'monitoring', 'Freelancer abandoned the work. Everything refunded. No commission earned.')
        },
      }),
    TX_OPTIONS,
  )

export const raiseDispute = (id: string, reason: string) =>
  db.$transaction(
    (tx) =>
      runEvent(tx, id, 'RAISE_DISPUTE', {
        effect: async (t, k) => {
          await t.dispute.create({
            data: { contractId: id, reason, status: 'open', evidence: { create: { by: 'client', text: reason } } },
          })
          await log(t, k.task.id, 'monitoring', 'Client raised a dispute. Payment stays locked until a reviewer decides.')
        },
      }),
    TX_OPTIONS,
  )

export type Ruling = 'release' | 'split' | 'refund'

export const resolveDispute = (id: string, ruling: Ruling, shareBps = 5000) =>
  db.$transaction(
    (tx) =>
      runEvent(tx, id, ruling === 'release' ? 'RESOLVE_RELEASE' : ruling === 'split' ? 'RESOLVE_SPLIT' : 'RESOLVE_REFUND', {
        effect: async (t, k) => {
          const summary = await ledgerEscrow.summary(t, k.id)
          if (ruling === 'release') {
            await settle(t, k) // the work was acceptable, so this is a successful settlement
          } else if (ruling === 'split') {
            await ledgerEscrow.append(t, scope(k), planPartialRelease(summary, shareBps))
            await log(t, k.task.id, 'settlement', `Dispute resolved with a split: freelancer receives ${shareBps / 100}% of the reserved amount. No commission on a partial outcome.`)
          } else {
            await ledgerEscrow.append(t, scope(k), planRefundAll(summary, 'Dispute resolved in the client\'s favour: full refund (simulated)'))
            await log(t, k.task.id, 'settlement', 'Dispute resolved with a full refund. No commission on rejected work.')
          }
          await t.dispute.update({
            where: { contractId: id },
            data: {
              status: 'decided',
              ruling: ruling === 'release' ? 'release-to-freelancer' : ruling === 'split' ? 'partial-split' : 'refund-client',
              freelancerShareBps: ruling === 'release' ? 10000 : ruling === 'split' ? shareBps : 0,
              reasoning: 'Sandbox ruling',
              decidedAt: new Date(),
            },
          })
        },
      }),
    TX_OPTIONS,
  )