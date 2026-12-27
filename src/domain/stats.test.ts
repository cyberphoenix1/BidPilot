import { describe, it, expect } from 'vitest'
import { computeClientStats, isSuccessfulSettlement, type ContractFacts } from './stats'

const row = (over: Partial<ContractFacts>): ContractFacts => ({
  state: 'published', maxBudget: 20000, agreedPrice: null, disputeRuling: null, ...over,
})

describe('computeClientStats', () => {
  it('counts the spec scenario: $200 budget settled at $160 saves $40', () => {
    const s = computeClientStats([row({ state: 'settled', agreedPrice: 16000 })])
    expect(s).toMatchObject({ completedTasks: 1, totalSavings: 4000, activeTasks: 0, authorizedBudget: 20000 })
  })

  it('separates active, completed, pending review and authorized budget', () => {
    const s = computeClientStats([
      row({ state: 'published' }),
      row({ state: 'in-review', agreedPrice: 15000 }),
      row({ state: 'settled', agreedPrice: 18000, maxBudget: 30000 }),
      row({ state: 'cancelled' }),
      row({ state: 'refunded', agreedPrice: 15000 }),
    ])
    expect(s.activeTasks).toBe(2)
    expect(s.pendingReviews).toBe(1)
    expect(s.completedTasks).toBe(1)
    expect(s.authorizedBudget).toBe(20000 + 20000 + 30000) // cancelled and refunded excluded
    expect(s.totalSavings).toBe(12000)
  })

  it('does not count savings from a dispute that ended in a split', () => {
    const split = row({ state: 'settled', agreedPrice: 10000, disputeRuling: 'partial-split' })
    expect(isSuccessfulSettlement(split)).toBe(false)
    expect(computeClientStats([split]).totalSavings).toBe(0)
  })

  it('does count savings when a dispute ended in full payment', () => {
    expect(isSuccessfulSettlement(row({ state: 'settled', agreedPrice: 16000, disputeRuling: 'release-to-freelancer' }))).toBe(true)
  })

  it('never reports negative savings', () => {
    expect(computeClientStats([row({ state: 'settled', agreedPrice: 25000 })]).totalSavings).toBe(0)
  })
})