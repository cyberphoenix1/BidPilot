import type { AgentDecision, NegotiationContext } from './agentDecision'
import type { USD } from './types'
import { formatUSD } from './money'
import type { ReputationView } from './reputation'

const STEP = 500 // all prices are $5 steps
const floorStep = (n: number) => Math.floor(n / STEP) * STEP
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/** Share of the remaining gap the agent closes on each of its turns (round 1, 2, ...). */
export const CONCESSION_SCHEDULE = [0.45, 0.5, 0.6, 0.7, 0.85]
/** An ask this far above the ceiling is "unreasonable": justify it or the agent walks. */
export const OVERREACH = 1.15
/** An ask this many times the ceiling is not a negotiation: the agent may end it in round one. */
export const ABSURD = 2

export interface PlanInput {
  maxBudget: USD
  openingOffer: USD
  benchmark: USD // typical market price for the category
  requirementCount: number
  deadlineDays: number
  reputation: ReputationView
}

export interface PricingPlan {
  fairValue: USD
  qualityFactor: number // 0..1, drives eligibility for a premium
  premium: number       // fraction, 0..0.12
  target: USD           // accept outright at or below this
  ceiling: USD          // never pay more than this
}

export function complexityFactor(requirementCount: number, deadlineDays: number): number {
  return clamp(1 + 0.02 * (requirementCount - 4) + (deadlineDays < 4 ? 0.1 : 0), 0.9, 1.25)
}

/**
 * Premium comes from quality and reliability ONLY. Price competitiveness never
 * enters here: an expensive quote must not reduce how good or reliable someone is.
 */
export function planPricing(i: PlanInput): PricingPlan {
  const fairValue = Math.round(i.benchmark * complexityFactor(i.requirementCount, i.deadlineDays))
  const { quality, reliability } = i.reputation.effective

  const qualityFactor = clamp((quality - 70) / 30, 0, 1)
  const reliabilityFactor = reliability >= 75 ? 1 : reliability >= 60 ? 0.6 : 0.3
  const premium = 0.12 * qualityFactor * reliabilityFactor

  const ceilingRaw = floorStep(fairValue * (0.96 + premium * 0.5))
  // Never above the client's budget, never below the price the agent already published.
  const ceiling = Math.min(i.maxBudget, Math.max(ceilingRaw, i.openingOffer))
  const target = Math.min(floorStep(fairValue * (0.85 + premium)), ceiling)

  return { fairValue, qualityFactor, premium, target, ceiling }
}

export interface TurnInput {
  plan: PricingPlan
  ctx: NegotiationContext
  reputation: ReputationView
  justificationAsked: boolean // has the agent already asked this freelancer to justify a premium?
}

function explain(t: TurnInput, ask: number, ceiling: number, target: number, outcome: string): string {
  const r = t.reputation
  const rep = r.hasData
    ? `quality ${r.quality}, reliability ${r.reliability}, price competitiveness ${r.priceCompetitiveness} (${r.confidence} confidence, ${r.jobs} jobs)`
    : 'no history in this category (low confidence, scored neutral)'
  return (
    `Freelancer asked ${formatUSD(ask)}. Fair value for this scope is about ${formatUSD(t.plan.fairValue)}. ` +
    `Reputation: ${rep}, which allows a premium of ${(t.plan.premium * 100).toFixed(1)}%. ` +
    `I accept outright up to ${formatUSD(target)} and will not pay more than ${formatUSD(ceiling)}. ${outcome}`
  ).slice(0, 790)
}

/** The rules brain's decision for one turn. Pure and deterministic. */
/** The rules brain's decision for one turn. Pure and deterministic. */
export function decideTurn(t: TurnInput): AgentDecision {
  const { plan, ctx, reputation } = t
  const ask = ctx.lastFreelancerPrice
  if (ask === undefined) throw new Error("decideTurn needs the freelancer's current price")

  // The ceiling stored when the negotiation began is what this agent may pay. Nothing recomputes it.
  const ceiling = Math.min(ctx.agentCeiling, ctx.maxBudget)
  const target = Math.min(plan.target, ceiling)
  const last = ctx.lastAgentOffer ?? ctx.openingOffer
  const tough = reputation.effective.priceCompetitiveness < 50
  const overreach = ask > ceiling * OVERREACH

  const accept = (why: string): AgentDecision => ({
    action: 'accept',
    message: `That works for me. I'm happy to proceed at ${formatUSD(ask)}.`,
    reasoning: explain(t, ask, ceiling, target, why),
  })
  const walk = (why: string): AgentDecision => ({
    action: 'walk_away',
    message: "Thanks for your time. We're too far apart on price for this scope, so I'll pass on this one and look at other candidates.",
    reasoning: explain(t, ask, ceiling, target, why),
  })

  // 1. A price at or below what we would happily pay, or below our own last offer.
  if (ask <= last || ask <= target) return accept('The ask is within my target, so I am accepting.')

  // 2. Final round: take it if affordable, otherwise stop.
  if (ctx.round >= ctx.maxRounds) {
    return ask <= ceiling
      ? accept('Final round and the ask is within my ceiling, so I am accepting.')
      : walk('Final round and the ask is above my ceiling, so I am walking away.')
  }

  // 3. A very high ask is an opening position, not the end of the conversation.
  if (overreach) {
    // A freelancer with a real quality record gets one chance to justify a premium.
    if (!t.justificationAsked && plan.qualityFactor > 0) {
      return {
        action: 'ask_justification',
        message: `Your quote of ${formatUSD(ask)} is well above what comparable work usually costs. What justifies the premium (relevant past work, speed, tooling)? Please explain, or send a revised price.`,
        reasoning: explain(t, ask, ceiling, target, 'The ask is far above my ceiling, but the track record could justify some premium, so I am asking for justification once.'),
      }
    }
    // Only a wildly out-of-range ask may end the talk in round one.
    if (ask > ceiling * ABSURD) {
      return walk('The ask is more than double the most I can pay, so there is no realistic deal.')
    }
    // Otherwise stop only if they had my counteroffer and did not move at all.
    const stuck = ctx.round >= 2 && ctx.previousFreelancerPrice !== undefined && ask >= ctx.previousFreelancerPrice
    if (stuck) {
      return walk('The freelancer has not moved from a price far above my ceiling after my counteroffer, so I am walking away.')
    }
    // Falls through to a counteroffer below.
  }

  // 4. Counter: move partway toward the ask, never past the ceiling, never down from my last offer.
  const counterTo = Math.min(ask, ceiling)
  if (last >= counterTo) {
    return ask <= ceiling
      ? accept('I cannot move further and the ask is within my ceiling, so I am accepting.')
      : walk('I am already at my ceiling and the ask is still above it, so I am walking away.')
  }

  // Far-off asks get smaller steps so the agent does not burn its room early.
  const pace =
    CONCESSION_SCHEDULE[Math.min(ctx.round - 1, CONCESSION_SCHEDULE.length - 1)] * (tough ? 0.8 : 1) * (overreach ? 0.6 : 1)
  const stepped = Math.max(floorStep(last + pace * (counterTo - last)), last + STEP)
  const price = Math.min(counterTo, stepped)

  if (price >= ask) return accept('My counter would reach the ask, so I am accepting it.')

  const closing = ctx.round >= ctx.maxRounds - 1 ? ' This is close to my final position.' : ''
  let message: string
  if (ask <= ceiling) {
    message = `We're close. I can move to ${formatUSD(price)}. Can you meet me there?${closing}`
  } else if (overreach && plan.qualityFactor < 0.4) {
    message = `Thanks for the proposal. ${formatUSD(ask)} is well above the going rate for this scope, so I'm countering at ${formatUSD(price)}. If you can come closer to the market rate, I'm happy to keep talking.${closing}`
  } else if (plan.qualityFactor >= 0.4) {
    message = `Your track record in this category counts for a lot, and I'm prepared to pay above the typical rate for it. Your ask of ${formatUSD(ask)} is still more than I can approve, so I can offer ${formatUSD(price)}.${closing}`
  } else if (tough) {
    message = `Your ask of ${formatUSD(ask)} looks high compared with similar work I've reviewed. I can offer ${formatUSD(price)} for this scope.${closing}`
  } else {
    message = `Thanks for the proposal. Your ask of ${formatUSD(ask)} is above what I can approve for this scope, so I'm countering at ${formatUSD(price)}.${closing}`
  }

  return {
    action: 'counter',
    price,
    message,
    reasoning: explain(t, ask, ceiling, target, `Countering at ${formatUSD(price)}: moving ${(pace * 100).toFixed(0)}% of the way toward a price I can accept, without reaching my limit.`),
  }
}