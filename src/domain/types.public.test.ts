import { describe, it, expect } from 'vitest'
import { toPublicTask, toPublicNegotiation } from './types.public'
import type { Task, Negotiation } from './types'

const task: Task = {
  id: 't1',
  clientName: 'Acme',
  title: 'Landing page',
  description: 'x',
  category: 'web-development',
  skills: [],
  maxBudget: 20000,
  openingOffer: 13000,
  commissionBps: 2000,
  milestones: [],
  policy: {
    version: 1, deliverables: [], requirements: [], references: [],
    allowedRevisions: 2, deadlineDays: 7, reviewWindowHours: 48,
  },
  privateEval: { evaluatorPrompt: 'secret prompt', weights: { r1: 1 } },
}

describe('redaction', () => {
  it('strips private fields from a task', () => {
    const pub = toPublicTask(task) as Record<string, unknown>
    expect(pub).not.toHaveProperty('maxBudget')
    expect(pub).not.toHaveProperty('privateEval')
    expect(pub).not.toHaveProperty('commissionBps')
    expect(pub.openingOffer).toBe(13000)
    expect(JSON.stringify(pub)).not.toContain('20000')
  })

  it('strips the agent ceiling from a negotiation', () => {
    const n: Negotiation = {
      id: 'n1', taskId: 't1', freelancerId: 'f1', status: 'open',
      messages: [], agentCeiling: 17000, round: 0,
    }
    const pub = toPublicNegotiation(n) as Record<string, unknown>
    expect(pub).not.toHaveProperty('agentCeiling')
  })
})