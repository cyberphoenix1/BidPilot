import { describe, it, expect } from 'vitest'
import { computeSettlement, assertWithinBudget, toCents } from './money'

describe('computeSettlement', () => {
  it('matches the spec: $200 budget, $160 paid, 20% of savings', () => {
    const s = computeSettlement(toCents(200), toCents(160), 2000)
    expect(s.savings).toBe(4000)
    expect(s.agentCommission).toBe(800)   // $8
    expect(s.clientRefund).toBe(3200)     // $32
  })

  it('pays no commission when there are no savings', () => {
    const s = computeSettlement(20000, 20000, 2000)
    expect(s.agentCommission).toBe(0)
    expect(s.clientRefund).toBe(0)
  })

  it('always conserves money, even with awkward rounding', () => {
    const s = computeSettlement(10001, 7777, 1999)
    expect(s.freelancerPayment + s.agentCommission + s.clientRefund).toBe(10001)
  })

  it('rejects payment above budget', () => {
    expect(() => computeSettlement(20000, 20001, 2000)).toThrow()
  })

  it('rejects floats', () => {
    expect(() => computeSettlement(200.5, 100, 2000)).toThrow()
  })
})

describe('assertWithinBudget', () => {
  it('blocks the agent from exceeding the budget', () => {
    expect(() => assertWithinBudget(20100, 20000)).toThrow(/Blocked/)
  })
  it('allows an offer equal to the budget', () => {
    expect(() => assertWithinBudget(20000, 20000)).not.toThrow()
  })
})