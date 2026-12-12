import { describe, it, expect } from 'vitest'
import { computeOpeningOffer, resolveOpeningOffer, openingOfferBounds } from './pricing'

describe('computeOpeningOffer', () => {
  it('matches the demo: web development with a $200 budget opens at $130', () => {
    expect(computeOpeningOffer('web-development', 20000)).toBe(13000)
  })

  it('does not scale with budget when the budget is generous', () => {
    expect(computeOpeningOffer('web-development', 20000)).toBe(
      computeOpeningOffer('web-development', 90000),
    )
  })

  it('is capped by a small budget and never exceeds it', () => {
    expect(computeOpeningOffer('web-development', 10000)).toBe(7000)
    expect(computeOpeningOffer('mobile', 1000)).toBeLessThanOrEqual(1000)
  })
})

describe('resolveOpeningOffer', () => {
  it('uses the agent recommendation when the client sets nothing', () => {
    const r = resolveOpeningOffer('web-development', 20000)
    expect(r).toEqual({ offer: 13000, source: 'agent', recommended: 13000 })
  })

  it('honors a client starting price within bounds', () => {
    expect(resolveOpeningOffer('web-development', 20000, 11000).offer).toBe(11000)
    expect(resolveOpeningOffer('web-development', 20000, 11000).source).toBe('client')
  })

  it('caps the client price at 90% of the budget', () => {
    expect(resolveOpeningOffer('web-development', 20000, 20000).offer).toBe(18000)
    expect(openingOfferBounds(20000).max).toBe(18000)
  })

  it('never goes below the $5 minimum', () => {
    expect(resolveOpeningOffer('web-development', 20000, 100).offer).toBe(500)
  })
})