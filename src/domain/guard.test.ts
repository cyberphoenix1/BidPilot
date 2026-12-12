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