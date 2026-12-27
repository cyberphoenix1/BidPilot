import { describe, it, expect } from 'vitest'
import { decideWithFallback } from './fallback'
import { rulesBrain } from './rulesBrain'
import { makeInput } from './fixtures'
import type { NegotiationBrain } from './types'
import type { AgentDecision } from '../../domain/agentDecision'

const fake = (decision: AgentDecision | Error): NegotiationBrain => ({
  name: 'llm',
  decide: async () => { if (decision instanceof Error) throw decision; return decision },
})

describe('decideWithFallback', () => {
  it('uses the LLM decision when it is safe', async () => {
    const r = await decideWithFallback(fake({ action: 'counter', price: 15500, message: 'Close.', reasoning: 'ok' }), rulesBrain, makeInput())
    expect(r).toMatchObject({ brain: 'llm', decision: { price: 15500 } })
    expect(r.guardRejection).toBeUndefined()
  })

  it('falls back and records the guard reason when the LLM exceeds the ceiling', async () => {
    const r = await decideWithFallback(fake({ action: 'counter', price: 19500, message: 'ok', reasoning: 'x' }), rulesBrain, makeInput())
    expect(r.brain).toBe('rules')
    expect(r.guardRejection).toMatch(/ceiling/)
    if (r.decision.action === 'counter') expect(r.decision.price).toBeLessThanOrEqual(18000)
  })

  it('blocks an LLM that accepts a price above the ceiling', async () => {
    const r = await decideWithFallback(fake({ action: 'accept', message: 'Deal', reasoning: 'x' }), rulesBrain, makeInput({ ask: 19000 }))
    expect(r.brain).toBe('rules')
    expect(r.guardRejection).toMatch(/above ceiling/)
  })

  it('blocks a message that leaks the client budget', async () => {
    const r = await decideWithFallback(fake({ action: 'counter', price: 15500, message: 'My client can go up to $200.', reasoning: 'x' }), rulesBrain, makeInput())
    expect(r.brain).toBe('rules')
    expect(r.guardRejection).toMatch(/private limit/)
  })

  it('blocks an LLM that lowers its own earlier offer', async () => {
    const r = await decideWithFallback(fake({ action: 'counter', price: 14000, message: 'ok', reasoning: 'x' }), rulesBrain, makeInput({ last: 15000 }))
    expect(r.guardRejection).toMatch(/lower its own/)
  })

  it('falls back when the LLM is unavailable, with a different reason field', async () => {
    const r = await decideWithFallback(fake(new Error('daily call cap of 120 reached')), rulesBrain, makeInput())
    expect(r.brain).toBe('rules')
    expect(r.fallbackReason).toMatch(/cap/)
    expect(r.guardRejection).toBeUndefined()
  })

  it('uses the rules brain directly when no LLM is configured', async () => {
    const r = await decideWithFallback(null, rulesBrain, makeInput())
    expect(r.brain).toBe('rules')
    expect(r.fallbackReason).toBeUndefined()
  })

  it('stops an LLM that ends the negotiation in round one when the agent can still counter', async () => {
    const r = await decideWithFallback(
      fake({ action: 'walk_away', message: 'No thanks.', reasoning: 'Too high.' }),
      rulesBrain,
      makeInput({ ask: 19000 }),
    )
    expect(r.brain).toBe('rules')
    expect(r.guardRejection).toMatch(/first round/)
    expect(r.decision.action).toBe('counter')
  })  
})