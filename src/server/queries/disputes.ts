import 'server-only'
import { db } from '@/server/db'
import { REPORT_SELECT, SUBMISSION_SELECT, toReport } from '@/server/queries/delivery'
import { classifyProvisional, suggestRuling, clientClaimFromEvidence } from '@/domain/dispute'
import type { ContractualPolicy } from '@/domain/types'

/**
 * The dispute as one of its three audiences may see it: the client, the freelancer, or a reviewer.
 * Anyone else gets null. No budget, ceiling or private evaluation config is ever selected here.
 */
export async function getDisputeView(contractId: string, viewer: { id: string; role: string }) {
  const c = await db.contract.findUnique({
    where: { id: contractId },
    select: {
      id: true, state: true, agreedPrice: true, policyHash: true, policyLockedAt: true, lockedPolicy: true,
      task: { select: { id: true, title: true, clientId: true } },
      freelancer: { select: { id: true, userId: true, user: { select: { name: true } } } },
      submissions: { orderBy: { submittedAt: 'desc' }, take: 1, select: SUBMISSION_SELECT },
      evaluations: { orderBy: { generatedAt: 'desc' }, take: 1, select: REPORT_SELECT },
      dispute: {
        select: {
          id: true, status: true, reason: true, classification: true, ruling: true,
          freelancerShareBps: true, reasoning: true, decidedAt: true, createdAt: true,
          evidence: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: { id: true, by: true, text: true, requirementId: true, createdAt: true } },
        },
      },
    },
  })
  if (!c || !c.dispute || !c.lockedPolicy || !c.freelancer) return null

  const role =
    viewer.role === 'reviewer' ? 'reviewer'
    : c.task.clientId === viewer.id ? 'client'
    : c.freelancer.userId === viewer.id ? 'freelancer'
    : null
  if (!role) return null

  const policy = c.lockedPolicy as unknown as ContractualPolicy
  const report = toReport(c.evaluations[0])
  const results = (report?.results ?? []).map((r) => ({ requirementId: r.requirementId, passed: r.passed }))
  const claim = clientClaimFromEvidence(c.dispute.evidence)
  const provisional = classifyProvisional(claim, results)
  const failed = new Set(results.filter((r) => !r.passed).map((r) => r.requirementId))

  return {
    role,
    contractId: c.id,
    taskId: c.task.id,
    state: c.state,
    title: c.task.title,
    freelancerId: c.freelancer.id,
    freelancerName: c.freelancer.user.name,
    price: c.agreedPrice,
    hash: c.policyHash,
    lockedAt: c.policyLockedAt,
    requirements: policy.requirements,
    submission: c.submissions[0] ?? null,
    report,
    dispute: c.dispute,
    claim,
    // Starting points for the reviewer. Never decisions.
    provisional,
    suggestion: suggestRuling(provisional.classification, results, policy),
    suggestedConfirmed: claim.citedRequirementIds.filter((id) => failed.has(id)),
  }
}

export async function listReviewerQueue() {
  const select = {
    id: true, contractId: true, createdAt: true, decidedAt: true, reason: true, ruling: true, classification: true,
    _count: { select: { evidence: true } },
    contract: {
      select: {
        agreedPrice: true,
        task: { select: { title: true, client: { select: { name: true } } } },
        freelancer: { select: { user: { select: { name: true } } } },
      },
    },
  } as const

  const [open, decided] = await Promise.all([
    db.dispute.findMany({ where: { status: 'open' }, orderBy: { createdAt: 'asc' }, take: 50, select }),
    db.dispute.findMany({ where: { status: 'decided' }, orderBy: { decidedAt: 'desc' }, take: 10, select }),
  ])
  return { open, decided }
}