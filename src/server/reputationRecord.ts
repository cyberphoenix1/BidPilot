import 'server-only'
import type { Tx } from '@/server/escrow/ledger'
import { applyJob, type JobObservation, type JobOutcome } from '@/domain/reputationUpdate'
import { CATEGORY_BENCHMARK } from '@/domain/pricing'
import { CATEGORY_LABELS } from '@/domain/taskInput'
import type { ContractualPolicy, TaskCategory } from '@/domain/types'

export type JobResult =
  | { type: 'success'; rating?: number }
  | { type: 'dispute-release' }                  // reviewer paid the freelancer in full
  | { type: 'dispute-split'; shareBps: number }
  | { type: 'dispute-refund' }
  | { type: 'abandoned' }

/** Updates the freelancer's category reputation and writes a history row. Call once per contract. */
export async function recordJobOutcome(tx: Tx, contractId: string, result: JobResult): Promise<void> {
  const c = await tx.contract.findUnique({
    where: { id: contractId },
    select: {
      freelancerId: true, agreedPrice: true, revisionsUsed: true, policyLockedAt: true, lockedPolicy: true,
      task: { select: { id: true, category: true } },
      submissions: { orderBy: { submittedAt: 'asc' }, take: 1, select: { submittedAt: true } },
    },
  })
  if (!c?.freelancerId || c.agreedPrice === null) return

  const freelancerId = c.freelancerId
  const category = c.task.category as TaskCategory
  const policy = c.lockedPolicy as unknown as ContractualPolicy | null

  // The freelancer's first quote: their first priced message in this negotiation.
  const first = await tx.negotiationMessage.findFirst({
    where: { sender: 'freelancer', price: { not: null }, negotiation: { taskId: c.task.id, freelancerId } },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { price: true },
  })
  const firstQuote = first?.price ?? c.agreedPrice

  // On time = first delivery arrived within the agreed number of days after the terms locked.
  const firstSubmit = c.submissions[0]?.submittedAt
  const onTime =
    !firstSubmit || !c.policyLockedAt || !policy
      ? true
      : firstSubmit.getTime() <= c.policyLockedAt.getTime() + policy.deadlineDays * 86_400_000

  let outcome: JobOutcome
  let paidShare = 1
  let rating: number | null = null
  switch (result.type) {
    case 'success':
      outcome = c.revisionsUsed > 0 ? 'revision' : 'accepted'
      rating = result.rating ?? null
      break
    case 'dispute-release': outcome = 'disputed-rejected'; break
    case 'dispute-split': outcome = 'disputed-upheld'; paidShare = result.shareBps / 10_000; break
    case 'dispute-refund': outcome = 'disputed-upheld'; paidShare = 0; break
    case 'abandoned': outcome = 'abandoned'; paidShare = 0; break
  }

  const obs: JobObservation = {
    outcome, onTime, paidShare, finalPrice: c.agreedPrice, firstQuote, benchmark: CATEGORY_BENCHMARK[category],
  }
  const key = { freelancerId_category: { freelancerId, category } }
  const prev = await tx.categoryReputation.findUnique({ where: key })
  const next = applyJob(prev, obs)

  await tx.categoryReputation.upsert({
    where: key,
    create: { freelancerId, category, ...next },
    update: next,
  })
  await tx.historicalJob.create({
    data: {
      freelancerId,
      title: `${CATEGORY_LABELS[category]} project (BidPilot)`, // never the client's task title
      category,
      quotedPrice: firstQuote,
      finalPrice: c.agreedPrice,
      marketBenchmark: CATEGORY_BENCHMARK[category],
      outcome,
      onTime,
      clientRating: rating,
      completedAt: new Date(),
    },
  })
}