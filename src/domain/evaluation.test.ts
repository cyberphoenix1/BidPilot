import { describe, it, expect } from 'vitest'
import { buildReport, EvaluationError, SIMULATED_PREFIX, type Finding } from './evaluation'
import { hashPolicy } from './hash'
import type { ContractualPolicy } from './types'

export const policy: ContractualPolicy = {
  version: 1,
  deliverables: ['Landing page'],
  references: [],
  allowedRevisions: 2,
  deadlineDays: 7,
  reviewWindowHours: 48,
  requirements: [
    { id: 'r1', title: 'Responsive layout', category: 'functional', expected: 'No horizontal scroll at 360px', mandatory: true },
    { id: 'r2', title: 'Mobile performance', category: 'performance', expected: 'Lighthouse mobile score of at least 85', mandatory: true },
    { id: 'r3', title: 'Brand palette', category: 'visual', expected: 'Uses the supplied palette', mandatory: false },
  ],
}
const lockedHash = hashPolicy(policy)

const finding = (id: string, passed = true, over: Partial<Finding> = {}): Finding => ({
  requirementId: id,
  passed,
  actual: passed ? 'Meets it' : 'Does not meet it',
  evidence: [{ label: 'Check', detail: 'measured' }],
  explanation: passed ? 'Satisfied.' : 'Not satisfied.',
  ...over,
})
const all = (failing: string[] = []) => ['r1', 'r2', 'r3'].map((id) => finding(id, !failing.includes(id)))
const build = (findings: Finding[], source: 'simulated' | 'manual' = 'manual', p = policy, hash = lockedHash) =>
  buildReport({ policy: p, lockedHash: hash, findings, source })

describe('recommendation', () => {
  it('approves when everything passes', () => {
    const r = build(all())
    expect(r).toMatchObject({ recommendation: 'approve', passed: 3, failed: 0 })
  })
  it('recommends a revision when a mandatory requirement fails', () => {
    const r = build(all(['r2']))
    expect(r.recommendation).toBe('revise')
    expect(r.failedMandatoryIds).toEqual(['r2'])
    expect(r.summary).toContain('Mobile performance')
  })
  it('only asks for review when just an optional requirement fails', () => {
    expect(build(all(['r3'])).recommendation).toBe('review')
  })
})

describe('report content', () => {
  it('takes order and expected text from the locked policy, not the evaluator', () => {
    const shuffled = [finding('r3'), finding('r1'), finding('r2')]
    const r = build(shuffled)
    expect(r.results.map((x) => x.requirementId)).toEqual(['r1', 'r2', 'r3'])
    expect(r.results[1].expected).toBe('Lighthouse mobile score of at least 85')
  })
  it('labels simulated reports', () => {
    expect(build(all(), 'simulated').summary.startsWith(SIMULATED_PREFIX)).toBe(true)
    expect(build(all(), 'manual').summary.startsWith(SIMULATED_PREFIX)).toBe(false)
  })
})

describe('the evaluator cannot change the agreement', () => {
  it('refuses to evaluate a policy that differs from the locked hash', () => {
    const edited = { ...policy, requirements: policy.requirements.map((r) => (r.id === 'r2' ? { ...r, expected: 'Lighthouse mobile score of at least 95' } : r)) }
    expect(() => build(all(), 'manual', edited)).toThrow(/locked at acceptance/)
  })
  it('refuses a wrong hash', () => {
    expect(() => build(all(), 'manual', policy, 'deadbeef')).toThrow(EvaluationError)
  })
  it('rejects a finding for a requirement that is not in the agreement', () => {
    const e = (() => { try { build([...all(), finding('r99')]) } catch (x) { return x as EvaluationError } })()
    expect(e?.code).toBe('UNKNOWN_REQUIREMENT')
  })
})

describe('completeness', () => {
  it('rejects a missing requirement', () => {
    expect(() => build([finding('r1'), finding('r2')])).toThrow(/Not evaluated: Brand palette/)
  })
  it('rejects duplicates', () => {
    expect(() => build([...all(), finding('r1')])).toThrow(/More than one/)
  })
  it('rejects a finding with no evidence or no explanation', () => {
    expect(() => build([finding('r1', true, { evidence: [] }), finding('r2'), finding('r3')])).toThrow(/evidence/)
    expect(() => build([finding('r1', true, { explanation: '  ' }), finding('r2'), finding('r3')])).toThrow(/explanation/)
  })
})