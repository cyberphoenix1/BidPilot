import type { Task, Negotiation, Contract } from './types'

// What a freelancer is allowed to see about a task.
export type PublicTask = Omit<Task, 'maxBudget' | 'privateEval' | 'commissionBps'>

// What a freelancer is allowed to see about a negotiation.
export type PublicNegotiation = Omit<Negotiation, 'agentCeiling'>

// Freelancers see the lock and the policy, but not the evaluator internals.
export type PublicContract = Omit<Contract, 'evaluation'> & {
  evaluationVisible: boolean
}

// Runtime redaction. Types alone don't stop a stray `as any`.
export function toPublicTask(task: Task): PublicTask {
  const { maxBudget: _m, privateEval: _p, commissionBps: _c, ...pub } = task
  return pub
}

export function toPublicNegotiation(n: Negotiation): PublicNegotiation {
  const { agentCeiling: _a, ...pub } = n
  return pub
}