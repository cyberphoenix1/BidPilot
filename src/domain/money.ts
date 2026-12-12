import type { USD } from './types'

export const BPS_DENOMINATOR = 10_000

export interface Settlement {
  budget: USD
  freelancerPayment: USD
  savings: USD
  agentCommission: USD
  clientRefund: USD
}

export class MoneyError extends Error {}

export function assertCents(n: number, label = 'amount'): void {
  if (!Number.isInteger(n) || n < 0) {
    throw new MoneyError(`${label} must be a non-negative integer (cents), got ${n}`)
  }
}

/**
 * Savings         = Budget - FreelancerPayment
 * AgentCommission = floor(Savings * bps / 10000)   (rounds DOWN: client-favourable)
 * ClientRefund    = Savings - AgentCommission
 */
export function computeSettlement(
  budget: USD,
  freelancerPayment: USD,
  commissionBps: number,
): Settlement {
  assertCents(budget, 'budget')
  assertCents(freelancerPayment, 'freelancerPayment')
  if (!Number.isInteger(commissionBps) || commissionBps < 0 || commissionBps > BPS_DENOMINATOR) {
    throw new MoneyError(`commissionBps out of range: ${commissionBps}`)
  }
  if (freelancerPayment > budget) {
    throw new MoneyError('Freelancer payment exceeds authorized budget')
  }

  const savings = budget - freelancerPayment
  const agentCommission = Math.floor((savings * commissionBps) / BPS_DENOMINATOR)
  const clientRefund = savings - agentCommission

  // Conservation of money: nothing created, nothing destroyed.
  if (freelancerPayment + agentCommission + clientRefund !== budget) {
    throw new MoneyError('Settlement invariant violated')
  }

  return { budget, freelancerPayment, savings, agentCommission, clientRefund }
}

/** Governed-account guard: the agent can never commit above the client's budget. */
export function assertWithinBudget(offer: USD, budget: USD): void {
  assertCents(offer, 'offer')
  if (offer > budget) {
    throw new MoneyError(`Blocked: offer ${offer} exceeds authorized budget ${budget}`)
  }
}

export const toCents = (dollars: number): USD => Math.round(dollars * 100)

export const formatUSD = (cents: USD): string =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100)