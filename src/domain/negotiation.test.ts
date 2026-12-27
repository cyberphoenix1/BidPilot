import { describe, it, expect } from 'vitest'
import { planPricing, decideTurn, type PricingPlan } from './negotiation'
import { buildReputationView, type ReputationView } from './reputation'
import { enforceDecision } from './guard'
import { AgentDecisionSchema, type NegotiationContext } from './agentDecision'
import { computeOpeningOffer } from './pricing'

const rep = (quality: number, reliability: number, price: number, jobs: number) =>
  buildReputationView('web-development', { quality, reliability, priceCompetitiveness: price, completedJobs: jobs })

const ALEX = () => rep(92, 88, 72, 31)
const PRIYA = () => rep(78, 70, 35, 19)
const SAM = () => rep(96, 94, 60, 52)
const DIEGO = () => rep(64, 52, 88, 24)

const base = { maxBudget: 20000, openingOffer: 13000, benchmark: 17500, requirementCount: 6, deadlineDays: 7 }
const planFor = (reputation: ReputationView, over: Partial<typeof base> = {}) =>
  planPricing({ ...base, ...over, reputation })

const ctxFor = (plan: PricingPlan, over: Partial<NegotiationContext>): NegotiationContext => ({
  maxBudget: base.maxBudget,
  agentCeiling: plan.ceiling,
  openingOffer: base.openingOffer,
  lastAgentOffer: base.openingOffer,
  round: 1,
  maxRounds: 5,
  ...over,
})

const turn = (reputation: ReputationView, over: Partial<NegotiationContext>, justificationAsked = false) => {
  const plan = planFor(reputation)
  return decideTurn({ plan, reputation, justificationAsked, ctx: ctxFor(plan, over) })
}

describe('planPricing', () => {
  it('prices the demo task for Alex', () => {
    const p = planFor(ALEX())
    expect(p.fairValue).toBe(18200)
    expect(p.target).toBe(16500)
    expect(p.ceiling).toBe(18000)
  })

  it('gives a weaker, pricier freelancer a lower ceiling', () => {
    const p = planFor(PRIYA())
    expect(p.target).toBe(15500)
    expect(p.ceiling).toBe(17500)
  })

  it('never lets price competitiveness change the premium', () => {
    expect(planFor(rep(92, 88, 30, 31))).toEqual(planFor(rep(92, 88, 90, 31)))
  })

  it('never exceeds the client budget', () => {
    expect(planFor(ALEX(), { maxBudget: 12000, openingOffer: 8000 }).ceiling).toBeLessThanOrEqual(12000)
  })
})

describe('the spec scenario', () => {
  it('opens at $130, counters $150, then $160', () => {
    expect(turn(ALEX(), { round: 1, lastAgentOffer: 13000, lastFreelancerPrice: 19000 })).toMatchObject({ action: 'counter', price: 15000 })
    expect(turn(ALEX(), { round: 2, lastAgentOffer: 15000, lastFreelancerPrice: 17000 })).toMatchObject({ action: 'counter', price: 16000 })
  })
})

describe('accepting', () => {
  it('accepts at or below the target', () => {
    expect(turn(ALEX(), { lastFreelancerPrice: 16500 }).action).toBe('accept')
  })
  it('accepts a price below its own opening offer', () => {
    expect(turn(ALEX(), { lastFreelancerPrice: 12000 }).action).toBe('accept')
  })
})

describe('walking away', () => {
  it('asks a strong-record freelancer to justify an unreasonable price, then walks if they do not move', () => {
    expect(turn(PRIYA(), { lastFreelancerPrice: 28000 }).action).toBe('ask_justification')
    expect(
      turn(PRIYA(), { round: 2, lastFreelancerPrice: 28000, previousFreelancerPrice: 28000 }, true).action,
    ).toBe('walk_away')
  })
  it('ends a premium freelancer negotiation without a deal when they will not move', () => {
    expect(turn(SAM(), { lastFreelancerPrice: 26000 }).action).toBe('ask_justification')
    expect(
      turn(SAM(), { round: 2, lastFreelancerPrice: 26000, previousFreelancerPrice: 26000 }, true).action,
    ).toBe('walk_away')
  })
  it('keeps talking to a freelancer who comes down after being asked to justify', () => {
    expect(
      turn(PRIYA(), { round: 2, lastFreelancerPrice: 24000, previousFreelancerPrice: 28000 }, true).action,
    ).toBe('counter')
  })
})

describe('high opening asks are negotiated, not rejected on sight', () => {
  // A newcomer on a Design task: $115 opening offer, private ceiling well below a $190 ask.
  const newcomer = () => buildReputationView('design')
  const designPlan = () => planPricing({ ...base, benchmark: 15000, openingOffer: 11500, reputation: newcomer() })
  const designTurn = (over: Partial<NegotiationContext>) => {
    const plan = designPlan()
    const ctx = ctxFor(plan, { openingOffer: 11500, lastAgentOffer: 11500, ...over })
    return enforceDecision(decideTurn({ plan, ctx, reputation: newcomer(), justificationAsked: false }), ctx)
  }

  it('counters a $190 first ask against a $115 opening offer', () => {
    const d = designTurn({ lastFreelancerPrice: 19000 })
    expect(d.action).toBe('counter')
    if (d.action === 'counter') {
      expect(d.price).toBeGreaterThan(11500)
      expect(d.price).toBeLessThanOrEqual(designPlan().ceiling)
    }
  })
  it('keeps negotiating while the freelancer is coming down', () => {
    const d = designTurn({ round: 2, lastAgentOffer: 12000, lastFreelancerPrice: 17000, previousFreelancerPrice: 19000 })
    expect(d.action).toBe('counter')
  })
  it('walks away when the freelancer does not move after a counteroffer', () => {
    const d = designTurn({ round: 2, lastAgentOffer: 12000, lastFreelancerPrice: 19000, previousFreelancerPrice: 19000 })
    expect(d.action).toBe('walk_away')
  })
  it('ends it in round one only when the ask is absurd', () => {
    expect(designTurn({ lastFreelancerPrice: 30000 }).action).toBe('walk_away')
  })
})

describe('final round', () => {
  it('accepts within the ceiling', () => {
    expect(turn(ALEX(), { round: 5, lastAgentOffer: 16000, lastFreelancerPrice: 17000 }).action).toBe('accept')
  })
  it('walks above the ceiling', () => {
    expect(turn(ALEX(), { round: 5, lastAgentOffer: 16000, lastFreelancerPrice: 19000 }).action).toBe('walk_away')
  })
})

describe('invariants across many negotiations', () => {
  const profiles = [ALEX(), PRIYA(), SAM(), DIEGO(), rep(85, 80, 75, 2), buildReputationView('web-development')]
  const budgets = [1000, 5000, 20000, 90000]

  it('never breaks the money rules, the schema or the guard', () => {
    for (const reputation of profiles) {
      for (const maxBudget of budgets) {
        const opening = computeOpeningOffer('web-development', maxBudget)
        const plan = planPricing({ ...base, maxBudget, openingOffer: opening, reputation })

        for (let ask = 500; ask <= maxBudget * 3; ask += 500) {
          let last = opening
          let asked = false
          for (let round = 1; round <= 5; round++) {
            const ctx: NegotiationContext = {
              maxBudget, agentCeiling: plan.ceiling, openingOffer: opening,
              lastAgentOffer: last, lastFreelancerPrice: ask, round, maxRounds: 5,
              previousFreelancerPrice: round > 1 ? ask : undefined,              
            }
            const raw = decideTurn({ plan, ctx, reputation, justificationAsked: asked })
            AgentDecisionSchema.parse(raw)
            const d = enforceDecision(raw, ctx)

            if (d.action === 'counter') {
              expect(d.price).toBeLessThanOrEqual(plan.ceiling)
              expect(d.price).toBeLessThanOrEqual(maxBudget)
              expect(d.price).toBeGreaterThan(last)
              last = d.price
            } else if (d.action === 'ask_justification') {
              asked = true
            } else {
              if (d.action === 'accept') expect(ask).toBeLessThanOrEqual(plan.ceiling)
              break
            }
          }
        }
      }
    }
  })
})