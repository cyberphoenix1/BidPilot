import { describe, it, expect } from 'vitest'
import { simulatedFindings, forcedFailures } from './simulatedEvaluator'
import { buildReport } from './evaluation'
import { hashPolicy } from './hash'
import { policy } from './evaluation.test'

const sub = (note = '', revision = 0) => ({ url: 'https://work.example.dev', note, revision })

describe('simulatedFindings', () => {
  it('passes everything by default, with evidence for each requirement', () => {
    const f = simulatedFindings(policy, sub())
    expect(f.every((x) => x.passed)).toBe(true)
    expect(f.every((x) => x.evidence.length > 0 && x.explanation.length > 0)).toBe(true)
  })

  it('fails exactly the requirements named in the tag, ignoring unknown ids and case', () => {
    expect([...forcedFailures('[SIM:fail=R2, r9]', policy)]).toEqual(['r2'])
    const f = simulatedFindings(policy, sub('please review [sim:fail=r2]'))
    expect(f.filter((x) => !x.passed).map((x) => x.requirementId)).toEqual(['r2'])
  })

  it('shows a failing performance score below the threshold', () => {
    const f = simulatedFindings(policy, sub('[sim:fail=r2]')).find((x) => x.requirementId === 'r2')!
    const score = Number(/(\d+) \/ 100/.exec(f.evidence[0].detail)![1])
    expect(score).toBeLessThan(80)
  })

  it('is deterministic', () => {
    expect(simulatedFindings(policy, sub())).toEqual(simulatedFindings(policy, sub()))
  })

  it('always produces findings the engine accepts', () => {
    const findings = simulatedFindings(policy, sub('[sim:fail=r1,r3]'))
    const report = buildReport({ policy, lockedHash: hashPolicy(policy), findings, source: 'simulated' })
    expect(report.recommendation).toBe('revise')
    expect(report.failed).toBe(2)
  })
})