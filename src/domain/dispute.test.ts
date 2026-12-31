import { describe, it, expect } from 'vitest'
import {
  classifyProvisional, assertCitedInPolicy, validateDecision, suggestRuling, DisputeError, clientClaimFromEvidence, CHANGE_REQUEST_NOTE, DecisionSchema,
  type DecisionInput,
} from './dispute'
import { policy } from './evaluation.test'

const results = [
  { requirementId: 'r1', passed: true },
  { requirementId: 'r2', passed: false },
  { requirementId: 'r3', passed: true },
]

describe('provisional classification', () => {
  it('calls it a contractual failure when the cited requirement also failed evaluation', () => {
    expect(classifyProvisional({ citedRequirementIds: ['r2'], wantsSomethingNew: false }, results).classification).toBe('contractual-failure')
  })
  it('calls it a change request when the client wants something new', () => {
    expect(classifyProvisional({ citedRequirementIds: [], wantsSomethingNew: true }, results).classification).toBe('change-request')
  })
  it('calls it unsubstantiated when the cited requirement passed or nothing is cited', () => {
    expect(classifyProvisional({ citedRequirementIds: ['r1'], wantsSomethingNew: false }, results).classification).toBe('unsubstantiated-rejection')
    expect(classifyProvisional({ citedRequirementIds: [], wantsSomethingNew: false }, results).classification).toBe('unsubstantiated-rejection')
  })
  it('is never binding', () => {
    expect(classifyProvisional({ citedRequirementIds: ['r2'], wantsSomethingNew: false }, results).binding).toBe(false)
  })
})

describe('citing requirements', () => {
  it('rejects a requirement that is not in the agreement', () => {
    expect(() => assertCitedInPolicy(['r2', 'r42'], policy)).toThrow(DisputeError)
    expect(() => assertCitedInPolicy(['r1', 'r2'], policy)).not.toThrow()
  })
})

const decision = (over: Partial<DecisionInput>): DecisionInput => ({
  classification: 'contractual-failure',
  ruling: 'split',
  shareBps: 4000,
  confirmedFailedRequirementIds: ['r2'],
  reasoning: 'The performance requirement was clearly missed in the evidence.',
  ...over,
})

describe('validateDecision', () => {
  it('accepts a consistent split for a confirmed failure', () => {
    expect(validateDecision(decision({}), policy)).toEqual([])
  })
  it('forces full payment when the agreement was met', () => {
    const base = { confirmedFailedRequirementIds: [], reasoning: 'Everything in the agreement was delivered.' }
    expect(validateDecision(decision({ ...base, classification: 'change-request', ruling: 'release' }), policy)).toEqual([])
    expect(validateDecision(decision({ ...base, classification: 'change-request', ruling: 'refund' }), policy)[0]).toMatch(/paid in full/)
    expect(validateDecision(decision({ ...base, classification: 'unsubstantiated-rejection', ruling: 'split' }), policy)[0]).toMatch(/paid in full/)
  })
  it('does not allow full payment after a confirmed failure', () => {
    expect(validateDecision(decision({ ruling: 'release' }), policy).join(' ')).toMatch(/cannot end in full payment/)
  })
  it('needs at least one named failed requirement', () => {
    expect(validateDecision(decision({ confirmedFailedRequirementIds: [] }), policy).join(' ')).toMatch(/Name at least one/)
  })
  it('allows a refund only for a failed mandatory requirement', () => {
    expect(validateDecision(decision({ ruling: 'refund', confirmedFailedRequirementIds: ['r3'] }), policy).join(' ')).toMatch(/mandatory/)
    expect(validateDecision(decision({ ruling: 'refund', confirmedFailedRequirementIds: ['r2'] }), policy)).toEqual([])
  })
  it('keeps a split share strictly between 0% and 100%', () => {
    for (const shareBps of [0, 10000, undefined]) {
      expect(validateDecision(decision({ shareBps }), policy).join(' ')).toMatch(/share/)
    }
  })
  it('makes the reviewer explain', () => {
    expect(validateDecision(decision({ reasoning: 'no' }), policy).join(' ')).toMatch(/Explain/)
  })
  it('does not accept unknown requirements', () => {
    expect(validateDecision(decision({ confirmedFailedRequirementIds: ['r99'] }), policy).join(' ')).toMatch(/not part of the agreed/)
  })
})

describe('suggestRuling', () => {
  it('suggests full payment when the agreement was met', () => {
    expect(suggestRuling('change-request', results, policy)).toMatchObject({ ruling: 'release', shareBps: 10000, binding: false })
  })
  it('suggests a proportional split after a partial failure', () => {
    const s = suggestRuling('contractual-failure', results, policy)
    expect(s.ruling).toBe('split')
    expect(s.shareBps).toBe(6667)
  })
  it('suggests a refund when nothing was met and a mandatory item failed', () => {
    const none = results.map((r) => ({ ...r, passed: false }))
    expect(suggestRuling('contractual-failure', none, policy).ruling).toBe('refund')
  })
})

describe('clientClaimFromEvidence', () => {
  it('collects what the client cited and whether it was a change request', () => {
    const evidence = [
      { by: 'client', text: 'It is slow', requirementId: null },
      { by: 'client', text: 'Client says requirement r2 was not met.', requirementId: 'r2' },
      { by: 'client', text: CHANGE_REQUEST_NOTE, requirementId: null },
      { by: 'freelancer', text: 'r1 is fine', requirementId: 'r1' },
    ]
    expect(clientClaimFromEvidence(evidence)).toEqual({ citedRequirementIds: ['r2'], wantsSomethingNew: true })
  })
  it('handles no evidence', () => {
    expect(clientClaimFromEvidence([])).toEqual({ citedRequirementIds: [], wantsSomethingNew: false })
  })
})

describe('DecisionSchema', () => {
  const ok = { classification: 'contractual-failure', ruling: 'split', shareBps: 4000, confirmedFailedRequirementIds: ['r2'], reasoning: 'x' }
  it('accepts a well-formed decision', () => {
    expect(DecisionSchema.safeParse(ok).success).toBe(true)
  })
  it('rejects unknown classifications and rulings', () => {
    expect(DecisionSchema.safeParse({ ...ok, classification: 'whatever' }).success).toBe(false)
    expect(DecisionSchema.safeParse({ ...ok, ruling: 'keep-everything' }).success).toBe(false)
  })
})