import { buildReputationView } from '../../domain/reputation'
import type { Negotiation, Task } from '../../domain/types'
import type { BrainInput } from './types'

export function makeInput(
  over: { ask?: number; last?: number; round?: number; messages?: Negotiation['messages'] } = {},
): BrainInput {
  const task: Task = {
    id: 't1',
    clientName: 'Acme',
    title: 'Build a responsive landing page',
    description: 'A conversion-focused landing page with a signup form.',
    category: 'web-development',
    skills: ['React', 'Tailwind'],
    maxBudget: 20000,
    openingOffer: 13000,
    commissionBps: 2000,
    milestones: [],
    policy: {
      version: 1, deliverables: ['Landing page'], references: [], allowedRevisions: 2, deadlineDays: 7, reviewWindowHours: 48,
      requirements: [
        { id: 'r1', title: 'Responsive', category: 'functional', expected: 'No horizontal scroll', mandatory: true },
        { id: 'r2', title: 'Hero CTA', category: 'visual', expected: 'CTA above the fold', mandatory: true },
      ],
    },
    privateEval: { evaluatorPrompt: 'secret evaluator prompt', weights: {} },
  }
  const round = over.round ?? 1
  const negotiation: Negotiation = {
    id: 'n1', taskId: 't1', freelancerId: 'f1', status: 'open',
    messages: over.messages ?? [], agentCeiling: 18000, round,
  }
  return {
    task,
    negotiation,
    reputation: buildReputationView('web-development', { quality: 92, reliability: 88, priceCompetitiveness: 72, completedJobs: 31 }),
    marketBenchmark: 17500,
    ctx: {
      maxBudget: 20000, agentCeiling: 18000, openingOffer: 13000,
      lastAgentOffer: over.last ?? 13000, lastFreelancerPrice: over.ask ?? 19000, round, maxRounds: 5,
    },
  }
}