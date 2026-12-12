import type { TaskCategory, USD } from './types'

/** BidPilot's fee: 20% of savings, charged only on successful settlement. */
export const DEFAULT_COMMISSION_BPS = 2000

/** Typical market price per category, in cents. Replaced by real data later. */
export const CATEGORY_BENCHMARK: Record<TaskCategory, USD> = {
  'web-development': 17500,
  design: 15000,
  copywriting: 6000,
  data: 20000,
  mobile: 30000,
}

const STEP = 500 // round to the nearest $5

/**
 * The agent's opening offer. Driven mainly by the market benchmark so that it
 * does not reveal the client's budget. The budget only caps it.
 */
export function computeOpeningOffer(category: TaskCategory, maxBudget: USD): USD {
  const target = Math.min(CATEGORY_BENCHMARK[category] * 0.75, maxBudget * 0.7)
  const rounded = Math.max(STEP, Math.round(target / STEP) * STEP)
  return Math.min(rounded, maxBudget)
}

export const MAX_OPENING_SHARE_BPS = 9000 // starting price may be at most 90% of the budget
const MIN_OPENING: USD = 500              // $5

export function openingOfferBounds(maxBudget: USD): { min: USD; max: USD } {
  const max = Math.floor((maxBudget * MAX_OPENING_SHARE_BPS) / 10_000)
  return { min: Math.min(MIN_OPENING, max), max }
}

/** The agent's recommendation, unless the client supplied a starting price (clamped to the bounds). */
export function resolveOpeningOffer(
  category: TaskCategory,
  maxBudget: USD,
  clientOffer?: USD,
): { offer: USD; source: 'agent' | 'client'; recommended: USD } {
  const recommended = computeOpeningOffer(category, maxBudget)
  if (clientOffer === undefined) return { offer: recommended, source: 'agent', recommended }

  const { min, max } = openingOfferBounds(maxBudget)
  return { offer: Math.min(Math.max(clientOffer, min), max), source: 'client', recommended }
}