import 'server-only'
import { db } from '@/server/db'
import { isDemoMode } from '@/server/env'
import { runEvent, ConcurrencyError, TX_OPTIONS, type LoadedContract } from '@/server/contracts'
import { ledgerEscrow, type Tx } from '@/server/escrow/ledger'
import { authorizeSpend } from '@/server/governed'
import { planReserve, planSettlement, planPartialRelease, planRefundAll } from '@/domain/escrow'
import { hashPolicy } from '@/domain/hash'
import { nextState, InvalidTransition } from '@/domain/stateMachine'
import { buildReport, EvaluationError, type Finding } from '@/domain/evaluation'
import { simulatedFindings } from '@/domain/simulatedEvaluator'
import { SubmissionInputSchema } from '@/domain/submission'
import {
  RaiseDisputeSchema, DisputeError, assertCitedInPolicy, validateDecision, type DecisionInput,
} from '@/domain/dispute'
import { formatUSD } from '@/domain/money'
import type { ContractualPolicy, ContractState } from '@/domain/types'
import { recordJobOutcome } from '@/server/reputationRecord'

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

// ───────── Agreement ─────────

export async function agreeContract(contractId: string, freelancerId: string, price: number, after?: (tx: Tx) => Promise<void>) {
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
    await after?.(tx)
  }, TX_OPTIONS)
}

// ───────── Delivery ─────────

export const startWork = (id: string) =>
  db.$transaction((tx) => runEvent(tx, id, 'START_WORK'), TX_OPTIONS)

/** `input` is validated here. Throws a ZodError for a bad link or note. */
export async function submitWork(contractId: string, input: unknown) {
  const v = SubmissionInputSchema.parse(input)
  const cur = await db.contract.findUnique({ where: { id: contractId }, select: { revisionsUsed: true } })
  const revision = cur?.revisionsUsed ?? 0

  await db.$transaction(
    (tx) =>
      runEvent(tx, contractId, 'SUBMIT', {
        effect: async (t, k) => {
          await t.submission.create({ data: { contractId, note: v.note, url: v.url, revision } })
          await log(t, k.task.id, 'monitoring', `Deliverable submitted by the freelancer (revision ${revision}).`)
        },
      }),
    TX_OPTIONS,
  )
}

// ───────── Evaluation ─────────

/**
 * Builds and stores the evidence-based report, then opens the client's review window.
 * Pass `manualFindings` for a human-entered evaluation. Without them, the simulated
 * evaluator runs, and only in demo mode.
 */
export async function evaluateSubmission(contractId: string, opts: { manualFindings?: Finding[] } = {}) {
  const c = await db.contract.findUnique({
    where: { id: contractId },
    select: {
      state: true,
      lockedPolicy: true,
      policyHash: true,
      submissions: { orderBy: { submittedAt: 'desc' }, take: 1, select: { id: true, url: true, note: true, revision: true } },
    },
  })
  if (!c) throw new Error('Contract not found')

  nextState(c.state as ContractState, 'BEGIN_EVALUATION') // fail early with a clear error

  const policy = c.lockedPolicy as unknown as ContractualPolicy | null
  if (!policy || !c.policyHash) throw new EvaluationError('POLICY_TAMPERED', 'This contract has no locked agreement to evaluate against.')
  const sub = c.submissions[0]
  if (!sub) throw new EvaluationError('INCOMPLETE', 'There is no submission to evaluate.')

  const source = opts.manualFindings ? 'manual' : 'simulated'
  if (source === 'simulated' && !isDemoMode) {
    throw new EvaluationError('INCOMPLETE', 'Automated evaluation is not available outside demo mode. An evaluator must enter the findings.')
  }
  const findings = opts.manualFindings ?? simulatedFindings(policy, sub)

  // Throws if the policy was altered, a requirement was added, or evidence is missing.
  const draft = buildReport({ policy, lockedHash: c.policyHash, findings, source })
  const reviewHours = policy.reviewWindowHours

  await db.$transaction(async (tx) => {
    await runEvent(tx, contractId, 'BEGIN_EVALUATION')
    await tx.evaluationReport.create({
      data: {
        contractId,
        submissionId: sub.id,
        policyHash: draft.policyHash,
        summary: draft.summary,
        recommendation: draft.recommendation,
        results: draft.results as never,
      },
    })
    await runEvent(tx, contractId, 'EVALUATION_COMPLETE', {
      data: { reviewDeadline: new Date(Date.now() + reviewHours * 3_600_000) },
      effect: async (t, k) => {
        await log(t, k.task.id, 'evaluation', `${draft.summary} The client's ${reviewHours}-hour review window is now open.`)
      },
    })
  }, TX_OPTIONS)

  return draft
}

// ───────── Client review ─────────

export const approve = (id: string, rating?: number) =>
  db.$transaction(
    (tx) =>
      runEvent(tx, id, 'APPROVE', {
        effect: async (t, k) => {
          await settle(t, k)
          await recordJobOutcome(t, id, { type: 'success', rating })
        },
      }),
    TX_OPTIONS,
  )

export const autoRelease = (id: string) =>
  db.$transaction(
    (tx) =>
      runEvent(tx, id, 'AUTO_RELEASE', {
        effect: async (t, k) => {
          await settle(t, k)
          await recordJobOutcome(t, id, { type: 'success' })
        },
      }),
    TX_OPTIONS,
  )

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
          await recordJobOutcome(t, id, { type: 'abandoned' })
        },
      }),
    TX_OPTIONS,
  )

/** Called by the cron job, and lazily when a contract page is opened. Safe to call repeatedly. */
export async function releaseIfDue(contractId: string) {
  const c = await db.contract.findUnique({ where: { id: contractId }, select: { state: true, reviewDeadline: true } })
  if (c?.state !== 'in-review' || !c.reviewDeadline || c.reviewDeadline.getTime() > Date.now()) return
  try {
    await autoRelease(contractId)
  } catch (e) {
    // Someone else (the client, or a parallel run) got there first. That is fine.
    if (!(e instanceof InvalidTransition || e instanceof ConcurrencyError)) throw e
  }
}

export async function releaseDueContracts(): Promise<number> {
  const due = await db.contract.findMany({
    where: { state: 'in-review', reviewDeadline: { lt: new Date() } },
    select: { id: true },
    take: 50,
  })
  for (const c of due) await releaseIfDue(c.id)
  return due.length
}

// ───────── Disputes ─────────

/** `input` is validated here. Throws a ZodError, or a DisputeError for an unknown requirement. */
export async function raiseDispute(contractId: string, input: unknown) {
  const v = RaiseDisputeSchema.parse(input)

  const c = await db.contract.findUnique({ where: { id: contractId }, select: { lockedPolicy: true } })
  const policy = c?.lockedPolicy as unknown as ContractualPolicy | null
  if (!policy) throw new DisputeError('There is no locked agreement to dispute.')
  assertCitedInPolicy(v.citedRequirementIds, policy)

  const evidence = [
    { by: 'client', text: v.reason },
    ...v.citedRequirementIds.map((rid) => ({ by: 'client', requirementId: rid, text: `Client says requirement ${rid} was not met.` })),
    ...(v.wantsSomethingNew ? [{ by: 'client', text: 'Client states this is a request for something that is not in the agreed terms.' }] : []),
  ]

  await db.$transaction(
    (tx) =>
      runEvent(tx, contractId, 'RAISE_DISPUTE', {
        effect: async (t, k) => {
          await t.dispute.create({ data: { contractId, reason: v.reason, status: 'open', evidence: { create: evidence } } })
          await log(t, k.task.id, 'monitoring', 'Client raised a dispute. Payment stays locked until an independent reviewer decides.')
        },
      }),
    TX_OPTIONS,
  )
}

/** Either party can add evidence while the dispute is open. Role checks belong in the action layer. */
export async function addDisputeEvidence(
  contractId: string,
  by: 'client' | 'freelancer',
  text: string,
  requirementId?: string,
) {
  const t = text.trim()
  if (t.length < 1 || t.length > 2000) throw new DisputeError('Evidence must be between 1 and 2000 characters.')

  const dispute = await db.dispute.findFirst({
    where: { contractId, status: 'open' },
    select: { id: true, contract: { select: { lockedPolicy: true } } },
  })
  if (!dispute) throw new DisputeError('There is no open dispute for this contract.')
  if (requirementId) {
    assertCitedInPolicy([requirementId], dispute.contract.lockedPolicy as unknown as ContractualPolicy)
  }
  await db.disputeEvidence.create({ data: { disputeId: dispute.id, by, text: t, requirementId } })
}

const EVENT = { release: 'RESOLVE_RELEASE', split: 'RESOLVE_SPLIT', refund: 'RESOLVE_REFUND' } as const
const RULING_NAME = { release: 'release-to-freelancer', split: 'partial-split', refund: 'refund-client' } as const

/** Only an independent reviewer may call this (enforced in the action layer). */
export async function resolveDispute(contractId: string, decision: DecisionInput & { reviewerId: string }) {
  const c = await db.contract.findUnique({ where: { id: contractId }, select: { lockedPolicy: true } })
  const policy = c?.lockedPolicy as unknown as ContractualPolicy | null
  if (!policy) throw new DisputeError('There is no locked agreement for this dispute.')

  const problems = validateDecision(decision, policy)
  if (problems.length > 0) throw new DisputeError(problems.join(' '))

  await db.$transaction(
    (tx) =>
      runEvent(tx, contractId, EVENT[decision.ruling], {
        effect: async (t, k) => {
          const summary = await ledgerEscrow.summary(t, k.id)

          if (decision.ruling === 'release') {
            await settle(t, k) // the agreement was met: a successful settlement
            await recordJobOutcome(t, contractId, { type: 'dispute-release' })
          } else if (decision.ruling === 'split') {
            await ledgerEscrow.append(t, scope(k), planPartialRelease(summary, decision.shareBps!))
            await log(t, k.task.id, 'settlement', `Dispute resolved with a split: the freelancer receives ${(decision.shareBps! / 100).toFixed(2)}% of the reserved amount. No commission on a partial outcome.`)
            await recordJobOutcome(t, contractId, { type: 'dispute-split', shareBps: decision.shareBps! })
          } else {
            await ledgerEscrow.append(t, scope(k), planRefundAll(summary, "Dispute resolved in the client's favour: full refund (simulated)"))
            await log(t, k.task.id, 'settlement', 'Dispute resolved with a full refund. No commission on rejected work.')
            await recordJobOutcome(t, contractId, { type: 'dispute-refund' })
          }

          await t.dispute.update({
            where: { contractId },
            data: {
              status: 'decided',
              classification: decision.classification,
              ruling: RULING_NAME[decision.ruling],
              freelancerShareBps: decision.ruling === 'release' ? 10000 : decision.ruling === 'split' ? decision.shareBps! : 0,
              reasoning: decision.reasoning.trim(),
              decidedById: decision.reviewerId,
              decidedAt: new Date(),
            },
          })
        },
      }),
    TX_OPTIONS,
  )
}