import type { LedgerKind, USD } from './types'
import { assertCents, computeSettlement, BPS_DENOMINATOR, type Settlement } from './money'

export type EscrowErrorCode = 'OVER_BUDGET' | 'INSUFFICIENT_FUNDS' | 'INVALID_STATE' | 'INVARIANT'

export class EscrowError extends Error {
  code: EscrowErrorCode
  constructor(code: EscrowErrorCode, message: string) {
    super(message)
    this.name = 'EscrowError'
    this.code = code
  }
}

export interface LedgerLine { kind: LedgerKind; amount: USD }
export interface LedgerDraft { kind: LedgerKind; amount: USD; note: string }

export interface EscrowSummary {
  deposited: USD
  paidToFreelancer: USD
  paidToAgent: USD
  refunded: USD
  held: USD      // deposited minus everything paid out or refunded
  reserved: USD  // part of `held` earmarked for the freelancer
  free: USD      // part of `held` not yet earmarked (savings pool / refundable)
  blockedAttempts: number
}

// ─────────── Ledger replay ───────────

interface Totals {
  deposited: number
  reservedGross: number
  unreserved: number
  paidToFreelancer: number
  paidToAgent: number
  refunded: number
  blocked: number
}

const emptyTotals = (): Totals => ({
  deposited: 0, reservedGross: 0, unreserved: 0,
  paidToFreelancer: 0, paidToAgent: 0, refunded: 0, blocked: 0,
})

function apply(t: Totals, l: LedgerLine): void {
  switch (l.kind) {
    case 'deposit': t.deposited += l.amount; break
    case 'reserve': t.reservedGross += l.amount; break
    case 'unreserve': t.unreserved += l.amount; break
    case 'release-freelancer': t.paidToFreelancer += l.amount; break
    case 'release-agent': t.paidToAgent += l.amount; break
    case 'refund-client': t.refunded += l.amount; break
    case 'blocked': t.blocked += 1; break // rejected attempts never move money
  }
}

function derive(t: Totals): EscrowSummary {
  const out = t.paidToFreelancer + t.paidToAgent + t.refunded
  const held = t.deposited - out
  // A release to the freelancer consumes the reservation.
  const reserved = t.reservedGross - t.unreserved - t.paidToFreelancer
  return {
    deposited: t.deposited,
    paidToFreelancer: t.paidToFreelancer,
    paidToAgent: t.paidToAgent,
    refunded: t.refunded,
    held,
    reserved,
    free: held - reserved,
    blockedAttempts: t.blocked,
  }
}

export function summarizeLedger(lines: LedgerLine[]): EscrowSummary {
  const t = emptyTotals()
  for (const l of lines) apply(t, l)
  return derive(t)
}

/** Replays the ledger in order. Money may never go negative at any point. */
export function assertLedgerValid(lines: LedgerLine[]): void {
  const t = emptyTotals()
  lines.forEach((l, i) => {
    if (!Number.isInteger(l.amount) || l.amount <= 0) {
      throw new EscrowError('INVARIANT', `Entry ${i + 1} (${l.kind}) has an invalid amount: ${l.amount}`)
    }
    apply(t, l)
    const s = derive(t)
    if (s.held < 0 || s.reserved < 0 || s.free < 0) {
      throw new EscrowError(
        'INVARIANT',
        `Ledger broken at entry ${i + 1} (${l.kind}): held ${s.held}, reserved ${s.reserved}, free ${s.free}`,
      )
    }
  })
}

// ─────────── Planning (pure: returns entries, writes nothing) ───────────

export function planDeposit(amount: USD, note: string): LedgerDraft[] {
  assertCents(amount, 'deposit')
  if (amount <= 0) throw new EscrowError('INVALID_STATE', 'Deposit must be positive')
  return [{ kind: 'deposit', amount, note }]
}

/** Governed-account rule: never reserve above the authorized budget or the funds on hand. */
export function planReserve(s: EscrowSummary, price: USD, maxBudget: USD, note: string): LedgerDraft[] {
  assertCents(price, 'price')
  if (price <= 0) throw new EscrowError('INVALID_STATE', 'Price must be positive')
  if (price > maxBudget) {
    throw new EscrowError('OVER_BUDGET', `Price ${price} exceeds the authorized budget ${maxBudget}`)
  }
  if (s.reserved > 0) throw new EscrowError('INVALID_STATE', 'Funds are already reserved')
  if (price > s.free) {
    throw new EscrowError('INSUFFICIENT_FUNDS', `Price ${price} exceeds the available deposit ${s.free}`)
  }
  return [{ kind: 'reserve', amount: price, note }]
}

export interface SettlementPlan { drafts: LedgerDraft[]; settlement: Settlement }

/** Successful settlement: the only plan that ever pays the agent. */
export function planSettlement(s: EscrowSummary, commissionBps: number): SettlementPlan {
  if (s.reserved <= 0) throw new EscrowError('INVALID_STATE', 'No reserved funds to settle')
  const settlement = computeSettlement(s.held, s.reserved, commissionBps)

  // Order matters: pay from the reservation first, then from the free pool.
  const drafts: LedgerDraft[] = [
    { kind: 'release-freelancer', amount: settlement.freelancerPayment, note: 'Payment released to freelancer (simulated)' },
  ]
  if (settlement.agentCommission > 0) {
    drafts.push({ kind: 'release-agent', amount: settlement.agentCommission, note: 'Agent commission on savings (simulated)' })
  }
  if (settlement.clientRefund > 0) {
    drafts.push({ kind: 'refund-client', amount: settlement.clientRefund, note: 'Remaining savings returned to client (simulated)' })
  }
  return { drafts, settlement }
}

/** Dispute split: freelancer gets a share of the reservation. No commission is ever paid. */
export function planPartialRelease(s: EscrowSummary, freelancerShareBps: number): LedgerDraft[] {
  if (!Number.isInteger(freelancerShareBps) || freelancerShareBps < 0 || freelancerShareBps > BPS_DENOMINATOR) {
    throw new EscrowError('INVALID_STATE', `Invalid share: ${freelancerShareBps}`)
  }
  if (s.reserved <= 0) throw new EscrowError('INVALID_STATE', 'No reserved funds to split')

  const payment = Math.floor((s.reserved * freelancerShareBps) / BPS_DENOMINATOR)
  const drafts: LedgerDraft[] = []

  // 1. Pay the freelancer's share out of the reservation.
  if (payment > 0) {
    drafts.push({ kind: 'release-freelancer', amount: payment, note: 'Partial payment to freelancer after dispute (simulated)' })
  }
  // 2. Release the part of the reservation that is not being paid out.
  const unpaidReservation = s.reserved - payment
  if (unpaidReservation > 0) {
    drafts.push({ kind: 'unreserve', amount: unpaidReservation, note: 'Unpaid part of the reservation released (simulated)' })
  }
  // 3. Now everything left is free money, and it all goes back to the client.
  const refund = s.held - payment
  if (refund > 0) {
    drafts.push({ kind: 'refund-client', amount: refund, note: 'Remainder refunded to client after dispute (simulated)' })
  }
  return drafts
}

/** Cancel, abandon or refund ruling: everything goes back to the client. No commission. */
export function planRefundAll(s: EscrowSummary, note: string): LedgerDraft[] {
  const drafts: LedgerDraft[] = []
  if (s.reserved > 0) {
    drafts.push({ kind: 'unreserve', amount: s.reserved, note: 'Reservation released (simulated)' })
  }
  if (s.held > 0) drafts.push({ kind: 'refund-client', amount: s.held, note })
  return drafts
}