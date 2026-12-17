import { planPricing, decideTurn } from '../../domain/negotiation'
import type { NegotiationBrain, BrainInput } from './types'

export const rulesBrain: NegotiationBrain = {
  name: 'rules',

  async decide({ task, negotiation, reputation, marketBenchmark, ctx }: BrainInput) {
    const plan = planPricing({
      maxBudget: ctx.maxBudget,
      openingOffer: ctx.openingOffer,
      benchmark: marketBenchmark,
      requirementCount: task.policy.requirements.length,
      deadlineDays: task.policy.deadlineDays,
      reputation,
    })
    const justificationAsked = negotiation.messages.some(
      (m) => m.from === 'agent' && m.kind === 'justify-request',
    )
    return decideTurn({ plan, ctx, reputation, justificationAsked })
  },
}