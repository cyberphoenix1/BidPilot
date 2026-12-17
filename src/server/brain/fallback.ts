import type { AgentDecision } from '../../domain/agentDecision'
import { enforceDecision, GuardRejection } from '../../domain/guard'
import type { NegotiationBrain, BrainInput } from './types'

export interface TurnResult {
  decision: AgentDecision
  brain: 'llm' | 'rules'
  /** Set when the guard blocked an LLM proposal. Shown to the client in the agent log. */
  guardRejection?: string
  /** Set when the LLM was unavailable (quota, timeout, bad output, 429). */
  fallbackReason?: string
}

const short = (s: string) => s.replace(/\s+/g, ' ').slice(0, 300)

/**
 * The only way the app gets a decision. Every decision, from either brain, passes the guard.
 * If the primary brain fails or is blocked, the rules brain decides instead.
 */
export async function decideWithFallback(
  primary: NegotiationBrain | null,
  fallback: NegotiationBrain,
  input: BrainInput,
): Promise<TurnResult> {
  if (primary) {
    try {
      const decision = enforceDecision(await primary.decide(input), input.ctx)
      return { decision, brain: primary.name }
    } catch (e) {
      const reason = short(e instanceof Error ? e.message : String(e))
      const decision = enforceDecision(await fallback.decide(input), input.ctx)
      return e instanceof GuardRejection
        ? { decision, brain: fallback.name, guardRejection: reason }
        : { decision, brain: fallback.name, fallbackReason: reason }
    }
  }
  return { decision: enforceDecision(await fallback.decide(input), input.ctx), brain: fallback.name }
}