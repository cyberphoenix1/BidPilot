import 'server-only'
import { db } from '@/server/db'
import { releaseIfDue } from '@/server/lifecycle'
import type { ContractualPolicy, RequirementResult } from '@/domain/types'

export interface ReportView {
  id: string
  summary: string
  recommendation: string
  results: RequirementResult[]
  policyHash: string
  generatedAt: Date
  revision: number
}

type ReportRow = {
  id: string; summary: string; recommendation: string; results: unknown
  policyHash: string; generatedAt: Date; submission: { revision: number }
}
export const REPORT_SELECT = {
  id: true, summary: true, recommendation: true, results: true, policyHash: true, generatedAt: true,
  submission: { select: { revision: true } },
} as const
export const SUBMISSION_SELECT = { url: true, note: true, revision: true, submittedAt: true } as const

export const toReport = (r: ReportRow | undefined): ReportView | null =>
  r ? { id: r.id, summary: r.summary, recommendation: r.recommendation, results: r.results as unknown as RequirementResult[],
        policyHash: r.policyHash, generatedAt: r.generatedAt, revision: r.submission.revision } : null

const hoursUntil = (d: Date | null) => (d ? Math.max(0, Math.ceil((d.getTime() - Date.now()) / 3_600_000)) : null)
const dueDate = (lockedAt: Date | null, p: ContractualPolicy | null) =>
  lockedAt && p ? new Date(lockedAt.getTime() + p.deadlineDays * 86_400_000) : null

export async function listMyContracts(userId: string) {
  return db.contract.findMany({
    where: { freelancer: { userId } },
    orderBy: { updatedAt: 'desc' },
    select: { id: true, state: true, agreedPrice: true, task: { select: { title: true } } },
  })
}

/**
 * What the freelancer sees. The ledger is filtered to the three entry kinds about THEIR money.
 * Deposits, commissions and refunds are never read, because together they would reveal the client's budget.
 */
export async function getFreelancerContractView(contractId: string, userId: string) {
  const own = await db.contract.findFirst({ where: { id: contractId, freelancer: { userId } }, select: { id: true } })
  if (!own) return null
  await releaseIfDue(contractId) // safety net when no cron is running

  const c = await db.contract.findUnique({
    where: { id: contractId },
    select: {
      id: true, state: true, agreedPrice: true, policyHash: true, policyLockedAt: true, reviewDeadline: true,
      revisionsUsed: true, lockedPolicy: true,
      task: { select: { title: true } },
      submissions: { orderBy: { submittedAt: 'desc' }, take: 1, select: SUBMISSION_SELECT },
      evaluations: { orderBy: { generatedAt: 'desc' }, take: 1, select: REPORT_SELECT },
      dispute: { select: { status: true } },
      ledger: { where: { kind: { in: ['reserve', 'unreserve', 'release-freelancer'] } }, select: { kind: true, amount: true } },
    },
  })
  if (!c || !c.lockedPolicy) return null

  const policy = c.lockedPolicy as unknown as ContractualPolicy
  const sum = (k: string) => c.ledger.filter((l) => l.kind === k).reduce((s, l) => s + l.amount, 0)
  const paid = sum('release-freelancer')

  return {
    id: c.id,
    state: c.state,
    taskTitle: c.task.title,
    price: c.agreedPrice,
    hash: c.policyHash,
    lockedAt: c.policyLockedAt,
    dueAt: dueDate(c.policyLockedAt, policy),
    reviewDeadline: c.reviewDeadline,
    hoursLeft: hoursUntil(c.reviewDeadline),
    revisionsUsed: c.revisionsUsed,
    allowedRevisions: policy.allowedRevisions,
    requirements: policy.requirements,
    submission: c.submissions[0] ?? null,
    report: toReport(c.evaluations[0]),
    disputeStatus: c.dispute?.status ?? null,
    payment: { paid, reserved: Math.max(0, sum('reserve') - sum('unreserve') - paid) },
  }
}

export async function getClientDeliveryView(taskId: string, clientId: string) {
  const own = await db.contract.findFirst({
    where: { task: { id: taskId, clientId, hiddenAt: null } },
    select: { id: true },
  })
  if (!own) return null
  await releaseIfDue(own.id)

  const c = await db.contract.findUnique({
    where: { id: own.id },
    select: {
      id: true, state: true, agreedPrice: true, policyHash: true, policyLockedAt: true, reviewDeadline: true,
      revisionsUsed: true, lockedPolicy: true,
      freelancer: { select: { id: true, user: { select: { name: true } } } },
      submissions: { orderBy: { submittedAt: 'desc' }, take: 1, select: SUBMISSION_SELECT },
      evaluations: { orderBy: { generatedAt: 'desc' }, take: 1, select: REPORT_SELECT },
      dispute: { select: { status: true, ruling: true } },
    },
  })
  if (!c || !c.freelancer || !c.lockedPolicy) return null // nothing agreed yet

  const policy = c.lockedPolicy as unknown as ContractualPolicy
  return {
    contractId: c.id,
    state: c.state,
    freelancerId: c.freelancer.id,
    freelancerName: c.freelancer.user.name,
    price: c.agreedPrice,
    hash: c.policyHash,
    dueAt: dueDate(c.policyLockedAt, policy),
    reviewDeadline: c.reviewDeadline,
    hoursLeft: hoursUntil(c.reviewDeadline),
    revisionsUsed: c.revisionsUsed,
    allowedRevisions: policy.allowedRevisions,
    requirements: policy.requirements.map((r) => ({ id: r.id, title: r.title })),
    submission: c.submissions[0] ?? null,
    report: toReport(c.evaluations[0]),
    dispute: c.dispute,
  }
}