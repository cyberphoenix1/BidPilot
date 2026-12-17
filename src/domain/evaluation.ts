import { hashPolicy } from './hash'
import type { ContractualPolicy, EvidenceItem, RequirementResult } from './types'

export type EvaluationErrorCode =
  | 'POLICY_TAMPERED'
  | 'UNKNOWN_REQUIREMENT'
  | 'DUPLICATE_FINDING'
  | 'INCOMPLETE'
  | 'NO_EVIDENCE'

export class EvaluationError extends Error {
  code: EvaluationErrorCode
  constructor(code: EvaluationErrorCode, message: string) {
    super(message)
    this.name = 'EvaluationError'
    this.code = code
  }
}

/** What a provider (simulated, manual, or automated) reports for one requirement. */
export interface Finding {
  requirementId: string
  passed: boolean
  actual: string
  evidence: EvidenceItem[]
  explanation: string
}

export type EvaluationSource = 'simulated' | 'manual'
export const SIMULATED_PREFIX = '[Simulated evaluation] '

export interface ReportDraft {
  policyHash: string
  results: RequirementResult[]
  summary: string
  recommendation: 'approve' | 'revise' | 'review'
  passed: number
  failed: number
  failedMandatoryIds: string[]
}

/**
 * Turns findings into a report, enforcing the rules of the agreement.
 * `policy` must be the LOCKED copy and `lockedHash` the hash recorded at acceptance.
 */
export function buildReport(args: {
  policy: ContractualPolicy
  lockedHash: string
  findings: Finding[]
  source: EvaluationSource
}): ReportDraft {
  const { policy, lockedHash, findings, source } = args

  if (hashPolicy(policy) !== lockedHash) {
    throw new EvaluationError('POLICY_TAMPERED', 'The terms being evaluated do not match the hash locked at acceptance.')
  }

  const reqs = new Map(policy.requirements.map((r) => [r.id, r]))
  const seen = new Set<string>()

  for (const f of findings) {
    if (!reqs.has(f.requirementId)) {
      throw new EvaluationError(
        'UNKNOWN_REQUIREMENT',
        `A finding refers to "${f.requirementId}", which is not in the agreed terms. Requirements cannot be added after acceptance.`,
      )
    }
    if (seen.has(f.requirementId)) {
      throw new EvaluationError('DUPLICATE_FINDING', `More than one finding for "${f.requirementId}".`)
    }
    seen.add(f.requirementId)

    if (f.evidence.length === 0 || f.explanation.trim() === '' || f.actual.trim() === '') {
      throw new EvaluationError('NO_EVIDENCE', `The finding for "${f.requirementId}" needs the actual result, evidence and an explanation.`)
    }
  }

  const missing = policy.requirements.filter((r) => !seen.has(r.id))
  if (missing.length > 0) {
    throw new EvaluationError('INCOMPLETE', `Not evaluated: ${missing.map((r) => r.title).join(', ')}.`)
  }

  const byId = new Map(findings.map((f) => [f.requirementId, f]))
  // Order and wording of requirements come from the locked policy, never from the evaluator.
  const results: RequirementResult[] = policy.requirements.map((r) => {
    const f = byId.get(r.id)!
    return {
      requirementId: r.id,
      requirement: r.title,
      expected: r.expected,
      actual: f.actual,
      evidence: f.evidence,
      passed: f.passed,
      explanation: f.explanation,
    }
  })

  const failedResults = results.filter((r) => !r.passed)
  const failedMandatoryIds = failedResults.filter((r) => reqs.get(r.requirementId)!.mandatory).map((r) => r.requirementId)
  const passed = results.length - failedResults.length
  const recommendation = failedResults.length === 0 ? 'approve' : failedMandatoryIds.length > 0 ? 'revise' : 'review'

  const parts = [`${passed} of ${results.length} requirements passed.`]
  if (failedResults.length > 0) parts.push(`Not met: ${failedResults.map((r) => r.requirement).join('; ')}.`)
  parts.push(
    recommendation === 'approve'
      ? 'Every agreed requirement is met.'
      : recommendation === 'revise'
        ? 'At least one mandatory requirement is not met, so a revision is recommended.'
        : 'Only optional requirements are not met. The client decides whether that matters.',
  )

  return {
    policyHash: lockedHash,
    results,
    summary: (source === 'simulated' ? SIMULATED_PREFIX : '') + parts.join(' '),
    recommendation,
    passed,
    failed: failedResults.length,
    failedMandatoryIds,
  }
}