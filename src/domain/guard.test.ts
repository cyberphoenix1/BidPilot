import { describe, it, expect } from 'vitest'
import { enforceDecision, GuardRejection } from './guard'
import type { NegotiationContext } from './agentDecision'

const ctx: NegotiationContext = {
  maxBudget: 20000,
  agentCeiling: 17000,
  openingOffer: 13000,
  lastAgentOffer: 15000,
  lastFreelancerPrice: 17000,
  round: 2,
  maxRounds: 5,
}

describe('enforceDecision', () => {
  it('allows a sensible counter', () => {
    const d = { action: 'counter', price: 16000, message: 'How about $160?', reasoning: 'x' } as const
    expect(enforceDecision(d, ctx)).toEqual(d)
  })

  it('blocks a counter above the ceiling', () => {
    const d = { action: 'counter', price: 18000, message: 'ok', reasoning: 'x' } as const
    expect(() => enforceDecision(d, ctx)).toThrow(GuardRejection)
  })

  it('blocks a counter above the client budget', () => {
    const d = { action: 'counter', price: 21000, message: 'ok', reasoning: 'x' } as const
    expect(() => enforceDecision(d, ctx)).toThrow()
  })

  it('blocks accepting an ask above the ceiling', () => {
    const d = { action: 'accept', message: 'deal', reasoning: 'x' } as const
    expect(() => enforceDecision(d, { ...ctx, lastFreelancerPrice: 19000 })).toThrow()
  })

  it('blocks messages that leak the max budget', () => {
    const d = { action: 'counter', price: 16000, message: 'I can go up to $200 total.', reasoning: 'x' } as const
    expect(() => enforceDecision(d, ctx)).toThrow(/private limit/)
  })

  it('blocks lowering its own earlier offer', () => {
    const d = { action: 'counter', price: 14000, message: 'ok', reasoning: 'x' } as const
    expect(() => enforceDecision(d, ctx)).toThrow()
  })
})

describe('first-round walk-away', () => {
  const walk = { action: 'walk_away', message: 'Thanks anyway.', reasoning: 'x' } as const
  const r1 = { ...ctx, round: 1, lastAgentOffer: 13000, lastFreelancerPrice: 19000 }

  it('is blocked while the agent can still counter', () => {
    expect(() => enforceDecision(walk, r1)).toThrow(/first round/)
  })
  it('is allowed when the ask is more than double the ceiling', () => {
    expect(enforceDecision(walk, { ...r1, lastFreelancerPrice: 35000 })).toEqual(walk)
  })
  it('is allowed when the agent has no room left to move', () => {
    expect(enforceDecision(walk, { ...r1, lastAgentOffer: 17000 })).toEqual(walk)
  })
  it('is allowed after round one', () => {
    expect(enforceDecision(walk, { ...r1, round: 2 })).toEqual(walk)
  })
})