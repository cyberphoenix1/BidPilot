import type { AgentDecision, NegotiationContext } from './agentDecision'

export class GuardRejection extends Error {}

/** Pull every dollar-looking number out of text, as cents. */
function numbersInCents(text: string): number[] {
  const matches = text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []
  return matches.map((m) => Math.round(parseFloat(m.replace(/,/g, '')) * 100))
}

/**
 * Returns the decision if safe, otherwise throws GuardRejection.
 * Caller falls back to the rules brain on rejection.
 */
export function enforceDecision(d: AgentDecision, ctx: NegotiationContext): AgentDecision {
  const hard = Math.min(ctx.agentCeiling, ctx.maxBudget)

  // 1. Hard money limits
  if (d.action === 'counter') {
    if (d.price > ctx.agentCeiling) {
      throw new GuardRejection(`Counter ${d.price} exceeds ceiling ${ctx.agentCeiling}`)
    }
    if (d.price > ctx.maxBudget) {
      throw new GuardRejection('Counter exceeds client budget')
    }
    if (d.price < ctx.openingOffer) {
      throw new GuardRejection('Counter below opening offer')
    }
    if (ctx.lastAgentOffer !== undefined && d.price < ctx.lastAgentOffer) {
      throw new GuardRejection('Agent may not lower its own previous offer')
    }
  }

  if (d.action === 'accept') {
    const ask = ctx.lastFreelancerPrice
    if (ask === undefined) throw new GuardRejection('Nothing to accept')
    if (ask > ctx.agentCeiling) {
      throw new GuardRejection(`Cannot accept ${ask}: above ceiling ${ctx.agentCeiling}`)
    }
  }

  // 2. Don't let the round limit be exceeded by stalling
  if (ctx.round >= ctx.maxRounds && d.action === 'counter') {
    throw new GuardRejection('Round limit reached: must accept or walk away')
  }

  // 2b. No instant walk-aways: a freelancer gets at least one counteroffer, unless the ask is
  //     absurd (more than double the ceiling) or the agent has no room left to move.
  if (d.action === 'walk_away' && ctx.round <= 1 && ctx.lastFreelancerPrice !== undefined) {
    const hasRoom = (ctx.lastAgentOffer ?? ctx.openingOffer) < hard
    if (hasRoom && ctx.lastFreelancerPrice <= hard * 2) {
      throw new GuardRejection('Walking away in the first round is not allowed unless the ask is more than double the ceiling')
    }
  }

  // 3. Leak scan: private numbers must not appear in text the freelancer sees
  const allowed = new Set<number>(
    [
      d.action === 'counter' ? d.price : undefined,
      ctx.lastFreelancerPrice,
      ctx.lastAgentOffer,
      ctx.openingOffer,
    ].filter((n): n is number => n !== undefined),
  )
  const forbidden = new Set<number>([ctx.maxBudget, ctx.agentCeiling])
  for (const n of numbersInCents(d.message)) {
    if (forbidden.has(n) && !allowed.has(n)) {
      throw new GuardRejection('Message appears to reveal a private limit')
    }
  }

  return d
}