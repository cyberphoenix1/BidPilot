import type { USD } from './types'

export interface ContractFacts {
  state: string
  maxBudget: USD
  agreedPrice: USD | null
  /** Ruling of a dispute on this contract, if there was one. */
  disputeRuling: string | null
}

export interface ClientStats {
  authorizedBudget: USD
  activeTasks: number
  completedTasks: number
  totalSavings: USD
  pendingReviews: number
}

const ACTIVE = new Set([
  'published', 'negotiating', 'agreed', 'in-progress', 'submitted',
  'evaluating', 'in-review', 'revision-requested', 'disputed',
])
const NOT_AUTHORIZED = new Set(['draft', 'cancelled', 'refunded'])

/**
 * A settlement counts as a success (and its savings count) unless a dispute ended in a
 * split or refund. Savings from a half-paid job are not savings.
 */
export const isSuccessfulSettlement = (c: ContractFacts): boolean =>
  c.state === 'settled' &&
  c.agreedPrice !== null &&
  (c.disputeRuling === null || c.disputeRuling === 'release-to-freelancer')

export function computeClientStats(rows: ContractFacts[]): ClientStats {
  let authorizedBudget = 0
  let activeTasks = 0
  let completedTasks = 0
  let totalSavings = 0
  let pendingReviews = 0

  for (const c of rows) {
    if (!NOT_AUTHORIZED.has(c.state)) authorizedBudget += c.maxBudget
    if (ACTIVE.has(c.state)) activeTasks++
    if (c.state === 'settled') completedTasks++
    if (c.state === 'in-review') pendingReviews++
    if (isSuccessfulSettlement(c)) totalSavings += Math.max(0, c.maxBudget - (c.agreedPrice as number))
  }
  return { authorizedBudget, activeTasks, completedTasks, totalSavings, pendingReviews }
}