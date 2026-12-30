import { describe, it, expect } from 'vitest'
import { summarizeHistory } from './pricingHistory'

const job = (over = {}) => ({
  quotedPrice: 20000, finalPrice: 16000, marketBenchmark: 16000,
  outcome: 'accepted', onTime: true, clientRating: 5, ...over,
})

describe('summarizeHistory', () => {
  it('handles an empty history', () => {
    expect(summarizeHistory([])).toEqual({
      jobs: 0, avgQuoteDiscountPct: null, avgVsMarketPct: null, onTimeRate: null, avgRating: null, clientDisputesUpheld: 0,
    })
  })
  it('measures how far quotes come down and where final prices sit versus the market', () => {
    const s = summarizeHistory([job(), job({ quotedPrice: 30000, finalPrice: 15000, marketBenchmark: 12000 })])
    expect(s.avgQuoteDiscountPct).toBe(35)   // (20% + 50%) / 2
    expect(s.avgVsMarketPct).toBe(12.5)      // (0% + 25%) / 2
  })
  it('computes on-time rate, rating and upheld disputes', () => {
    const s = summarizeHistory([job(), job({ onTime: false, clientRating: 3, outcome: 'disputed-upheld' })])
    expect(s).toMatchObject({ onTimeRate: 50, avgRating: 4, clientDisputesUpheld: 1 })
  })
  it('ignores jobs the client did not rate', () => {
    const s = summarizeHistory([job({ clientRating: null }), job({ clientRating: 4 })])
    expect(s.avgRating).toBe(4)
    expect(summarizeHistory([job({ clientRating: null })]).avgRating).toBeNull()
  })  
})