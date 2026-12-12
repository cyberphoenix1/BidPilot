import { describe, it, expect } from 'vitest'
import {
  summarizeLedger, assertLedgerValid, planDeposit, planReserve, planSettlement,
  planPartialRelease, planRefundAll, EscrowError, type LedgerLine, type LedgerDraft,
} from './escrow'

const add = (ledger: LedgerLine[], drafts: LedgerDraft[]): LedgerLine[] => [
  ...ledger,
  ...drafts.map((d) => ({ kind: d.kind, amount: d.amount })),
]

// $200 deposited, $160 reserved
const funded = () => add([], planDeposit(20000, 'deposit'))
const reserved = () => {
  const l = funded()
  return add(l, planReserve(summarizeLedger(l), 16000, 20000, 'reserve'))
}

describe('the spec scenario', () => {
  it('settles $160 / $8 / $32 and ends at zero', () => {
    const l = reserved()
    const { drafts, settlement } = planSettlement(summarizeLedger(l), 2000)
    const final = add(l, drafts)

    expect(settlement).toMatchObject({ freelancerPayment: 16000, agentCommission: 800, clientRefund: 3200 })
    assertLedgerValid(final)
    const s = summarizeLedger(final)
    expect(s).toMatchObject({ held: 0, reserved: 0, free: 0, paidToFreelancer: 16000, paidToAgent: 800, refunded: 3200 })
  })
})

describe('governed account', () => {
  it('rejects a reservation above the authorized budget', () => {
    const s = summarizeLedger(funded())
    expect(() => planReserve(s, 20100, 20000, 'x')).toThrow(EscrowError)
    try { planReserve(s, 20100, 20000, 'x') } catch (e) {
      expect((e as EscrowError).code).toBe('OVER_BUDGET')
    }
  })
  it('rejects a reservation larger than the deposit even if within budget', () => {
    const s = summarizeLedger(add([], planDeposit(10000, 'small deposit')))
    expect(() => planReserve(s, 15000, 20000, 'x')).toThrow(/available deposit/)
  })
  it('rejects reserving twice', () => {
    expect(() => planReserve(summarizeLedger(reserved()), 1000, 20000, 'x')).toThrow(/already reserved/)
  })
  it('ignores blocked attempts in balances but counts them', () => {
    const l: LedgerLine[] = [...funded(), { kind: 'blocked', amount: 25000 }]
    expect(summarizeLedger(l)).toMatchObject({ held: 20000, free: 20000, blockedAttempts: 1 })
  })
})

describe('no commission without successful settlement', () => {
  it.each([0, 2500, 5000, 10000])('partial release at %i bps pays no commission', (bps) => {
    const l = reserved()
    const final = add(l, planPartialRelease(summarizeLedger(l), bps))
    assertLedgerValid(final)
    const s = summarizeLedger(final)
    expect(s.paidToAgent).toBe(0)
    expect(s.held).toBe(0)
    expect(s.paidToFreelancer + s.refunded).toBe(20000)
  })

  it('a 50% split pays $80 and refunds $120', () => {
    const l = reserved()
    const s = summarizeLedger(add(l, planPartialRelease(summarizeLedger(l), 5000)))
    expect(s.paidToFreelancer).toBe(8000)
    expect(s.refunded).toBe(12000)
  })

  it('refunding after a reservation returns everything', () => {
    const l = reserved()
    const final = add(l, planRefundAll(summarizeLedger(l), 'abandoned'))
    assertLedgerValid(final)
    expect(summarizeLedger(final)).toMatchObject({ held: 0, reserved: 0, refunded: 20000, paidToAgent: 0, paidToFreelancer: 0 })
  })

  it('cancelling before any reservation refunds the deposit', () => {
    const l = funded()
    const s = summarizeLedger(add(l, planRefundAll(summarizeLedger(l), 'cancelled')))
    expect(s).toMatchObject({ held: 0, refunded: 20000 })
  })

  it('settling at the full budget pays no commission', () => {
    const l = add(funded(), planReserve(summarizeLedger(funded()), 20000, 20000, 'r'))
    const { drafts } = planSettlement(summarizeLedger(l), 2000)
    expect(drafts.map((d) => d.kind)).toEqual(['release-freelancer'])
  })
})

describe('ledger validation', () => {
  it('rejects paying more than was reserved', () => {
    const bad: LedgerLine[] = [...reserved(), { kind: 'release-freelancer', amount: 17000 }]
    // 17000 exceeds the 16000 reservation, so reserved goes negative
    expect(() => assertLedgerValid(bad)).toThrow(EscrowError)
  })
  it('rejects paying out more than was deposited', () => {
    const bad: LedgerLine[] = [...funded(), { kind: 'refund-client', amount: 30000 }]
    expect(() => assertLedgerValid(bad)).toThrow(/Ledger broken/)
  })
  it('rejects zero, negative and fractional amounts', () => {
    expect(() => assertLedgerValid([{ kind: 'deposit', amount: 0 }])).toThrow()
    expect(() => assertLedgerValid([{ kind: 'deposit', amount: 10.5 }])).toThrow()
  })
  it('cannot settle with nothing reserved', () => {
    expect(() => planSettlement(summarizeLedger(funded()), 2000)).toThrow(/No reserved/)
  })
})