import { z } from 'zod'
import type { ContractualPolicy, DisputeClassification } from './types'

export class DisputeError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DisputeError'
  }
}

export type Ruling = 'release' | 'split' | 'refund'
type PolicyRequirements = { requirements: { id: string; mandatory: boolean }[] }

export const RaiseDisputeSchema = z.object({
  reason: z.string().trim().min(20, 'Please explain the problem in at least 20 characters').max(2000),
  /** Agreed requirements the client says were not met. */
  citedRequirementIds: z.array(z.string()).max(20),
  /** The client wants something that is not in the agreed terms. */
  wantsSomethingNew: z.boolean(),
})
export type RaiseDisputeInput = z.infer<typeof RaiseDisputeSchema>

export function assertCitedInPolicy(cited: string[], policy: ContractualPolicy): void {
  const ids = new Set(policy.requirements.map((r) => r.id))
  const unknown = cited.filter((id) => !ids.has(id))
  if (unknown.length > 0) {
    throw new DisputeError(
      `Not part of the agreed terms: ${unknown.join(', ')}. A dispute can only cite agreed requirements. If you want something new, mark it as a change request.`,
    )
  }
}

export interface ProvisionalClassification {
  classification: DisputeClassification
  basis: string
  /** Always false. A human reviewer decides. */
  binding: false
}

/** A first guess to help the reviewer. It never decides anything. */
export function classifyProvisional(
  input: { citedRequirementIds: string[]; wantsSomethingNew: boolean },
  results: { requirementId: string; passed: boolean }[],
): ProvisionalClassification {
  const failed = new Set(results.filter((r) => !r.passed).map((r) => r.requirementId))
  const confirmed = input.citedRequirementIds.filter((id) => failed.has(id))

  if (confirmed.length > 0) {
    return { classification: 'contractual-failure', basis: `The evaluation report also shows ${confirmed.join(', ')} as not met.`, binding: false }
  }
  if (input.wantsSomethingNew) {
    return { classification: 'change-request', basis: 'The client is asking for something that is not part of the agreed terms.', binding: false }
  }
  const cited = input.citedRequirementIds
  return {
    classification: 'unsubstantiated-rejection',
    basis: cited.length > 0
      ? `The cited requirement(s) ${cited.join(', ')} passed evaluation. The reviewer should check the evidence, since evaluations can be wrong.`
      : 'No agreed requirement is cited as failed.',
    binding: false,
  }
}

export interface DecisionInput {
  classification: DisputeClassification
  ruling: Ruling
  /** Freelancer's share in basis points. Required for a split. */
  shareBps?: number
  /** Agreed requirements the reviewer confirmed as failed (contractual failure only). */
  confirmedFailedRequirementIds: string[]
  reasoning: string
}

const LABEL: Record<DisputeClassification, string> = {
  'contractual-failure': 'contractual failure',
  'change-request': 'change request',
  'unsubstantiated-rejection': 'unsubstantiated rejection',
}

/** Returns a list of problems. Empty means the decision is internally consistent. */
export function validateDecision(d: DecisionInput, policy: PolicyRequirements): string[] {
  const errors: string[] = [] 
  const reqs = new Map(policy.requirements.map((r) => [r.id, r]))

  if (d.reasoning.trim().length < 20) errors.push('Explain the decision in at least 20 characters.')

  if (d.classification === 'contractual-failure') {
    if (d.confirmedFailedRequirementIds.length === 0) errors.push('Name at least one agreed requirement that failed.')
    for (const id of d.confirmedFailedRequirementIds) {
      if (!reqs.has(id)) errors.push(`"${id}" is not part of the agreed terms.`)
    }
    if (d.ruling === 'release') {
      errors.push('A confirmed contractual failure cannot end in full payment. Reclassify, or choose a split or refund.')
    }
    const hasMandatory = d.confirmedFailedRequirementIds.some((id) => reqs.get(id)?.mandatory)
    if (d.ruling === 'refund' && !hasMandatory) {
      errors.push('A full refund needs a failed mandatory requirement. Use a split instead.')
    }
  } else {
    if (d.ruling !== 'release') {
      errors.push(`A ${LABEL[d.classification]} means the agreement was met, so the freelancer must be paid in full.`)
    }
    if (d.confirmedFailedRequirementIds.length > 0) {
      errors.push('Requirements can only be confirmed as failed under a contractual failure.')
    }
  }

  if (d.ruling === 'split') {
    if (!Number.isInteger(d.shareBps) || (d.shareBps as number) < 1 || (d.shareBps as number) > 9999) {
      errors.push('A split needs a freelancer share between 0.01% and 99.99%.')
    }
  }
  return errors
}

export interface SuggestedRuling {
  ruling: Ruling
  shareBps: number
  binding: false
  note: string
}

/** A starting point for the reviewer, never a verdict. */
export function suggestRuling(
  classification: DisputeClassification,
  results: { requirementId: string; passed: boolean }[],
  policy: PolicyRequirements,
): SuggestedRuling {
  if (classification !== 'contractual-failure') {
    return { ruling: 'release', shareBps: 10000, binding: false, note: 'The agreement appears to have been met, so full payment is the consistent outcome.' }
  }
  const total = results.length || 1
  const passed = results.filter((r) => r.passed).length
  const failedMandatory = results.some((r) => !r.passed && policy.requirements.find((q) => q.id === r.requirementId)?.mandatory)

  if (passed === 0 && failedMandatory) {
    return { ruling: 'refund', shareBps: 0, binding: false, note: 'No requirement was met and a mandatory one failed.' }
  }
  const share = Math.min(9900, Math.max(100, Math.round((passed / total) * 10000)))
  return { ruling: 'split', shareBps: share, binding: false, note: `${passed} of ${total} requirements were met, which suggests a split in proportion. Adjust it if the failed items matter more or less.` }
}

/** Recorded as client evidence when a dispute is raised as a change request. */
export const CHANGE_REQUEST_NOTE = 'Client states this is a request for something that is not in the agreed terms.'

/** Rebuilds what the client claimed from the stored evidence. Used to prefill the reviewer's tools. */
export function clientClaimFromEvidence(
  evidence: { by: string; text: string; requirementId: string | null }[],
): { citedRequirementIds: string[]; wantsSomethingNew: boolean } {
  const client = evidence.filter((e) => e.by === 'client')
  return {
    citedRequirementIds: [...new Set(client.flatMap((e) => (e.requirementId ? [e.requirementId] : [])))],
    wantsSomethingNew: client.some((e) => e.text === CHANGE_REQUEST_NOTE),
  }
}

/** The reviewer's form, as the server receives it. Consistency rules live in validateDecision. */
export const DecisionSchema = z.object({
  classification: z.enum(['contractual-failure', 'change-request', 'unsubstantiated-rejection']),
  ruling: z.enum(['release', 'split', 'refund']),
  shareBps: z.number().int().optional(),
  confirmedFailedRequirementIds: z.array(z.string()).max(20),
  reasoning: z.string().trim().max(2000, 'The explanation is limited to 2000 characters'),
})