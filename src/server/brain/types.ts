import type { AgentDecision, NegotiationContext } from '@/domain/agentDecision'
import type { Task, Negotiation } from '@/domain/types'
import type { ReputationView } from '@/domain/reputation'

export interface BrainInput {
  task: Task                       // includes private fields: server-side only
  negotiation: Negotiation
  reputation: ReputationView
  marketBenchmark: number          // cents
  ctx: NegotiationContext
}

export interface NegotiationBrain {
  readonly name: 'rules' | 'llm'
  decide(input: BrainInput): Promise<AgentDecision>
}