import type { AgentDecision, NegotiationContext } from '@/domain/agentDecision'
import type { Task, Negotiation, ReputationSummary } from '@/domain/types'

export interface BrainInput {
  task: Task                       // includes private fields: server-side only
  negotiation: Negotiation
  reputation: ReputationSummary
  marketBenchmark: number          // cents
  ctx: NegotiationContext
}

export interface NegotiationBrain {
  readonly name: 'rules' | 'llm'
  decide(input: BrainInput): Promise<AgentDecision>
}