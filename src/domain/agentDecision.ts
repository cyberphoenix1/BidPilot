import { z } from 'zod'

// What the AI is allowed to output. Anything else is rejected.
export const AgentDecisionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('counter'),
    price: z.number().int().positive(),   // cents
    message: z.string().min(1).max(600),  // shown to the freelancer
    reasoning: z.string().min(1).max(800) // shown to the client in the agent log
  }),
  z.object({
    action: z.literal('accept'),
    message: z.string().min(1).max(600),
    reasoning: z.string().min(1).max(800),
  }),
  z.object({
    action: z.literal('ask_justification'),
    message: z.string().min(1).max(600),
    reasoning: z.string().min(1).max(800),
  }),
  z.object({
    action: z.literal('walk_away'),
    message: z.string().min(1).max(600),
    reasoning: z.string().min(1).max(800),
  }),
])

export type AgentDecision = z.infer<typeof AgentDecisionSchema>

// Everything the agent is told. Contains PRIVATE fields. Never sent to freelancers.
export interface NegotiationContext {
  maxBudget: number            // cents, client's hard limit
  agentCeiling: number         // cents, max for THIS freelancer (<= maxBudget)
  openingOffer: number
  lastAgentOffer?: number
  lastFreelancerPrice?: number // the freelancer's current ask
  /** The freelancer's ask before the current one. */
  previousFreelancerPrice?: number
  round: number
  maxRounds: number
}