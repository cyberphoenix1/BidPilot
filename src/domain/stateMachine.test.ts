import { describe, it, expect } from 'vitest'
import {
  nextState, allowedEvents, isTerminal, TRANSITIONS, InvalidTransition,
  type ContractEvent,
} from './stateMachine'
import type { ContractState } from './types'

const deadline = new Date('2026-12-03T10:00:00Z')
const inWindow = { now: new Date('2026-12-02T10:00:00Z'), reviewDeadline: deadline }
const afterWindow = { now: new Date('2026-12-04T10:00:00Z'), reviewDeadline: deadline }

const ALL = Object.keys(TRANSITIONS) as ContractState[]

describe('happy path', () => {
  it('runs from draft to settled', () => {
    let s: ContractState = 'draft'
    const step = (e: ContractEvent, ctx = {}) => { s = nextState(s, e, ctx) }
    step('FUND')
    step('PUBLISH')
    step('OPEN_NEGOTIATION')
    step('AGREE', { agreedPrice: 16000, maxBudget: 20000 })
    step('START_WORK')
    step('SUBMIT')
    step('BEGIN_EVALUATION')
    step('EVALUATION_COMPLETE')
    step('APPROVE', inWindow)
    expect(s).toBe('settled')
  })
})

describe('impossible transitions', () => {
  const cases: [ContractState, ContractEvent][] = [
    ['settled', 'START_WORK'],
    ['settled', 'APPROVE'],
    ['refunded', 'AUTO_RELEASE'],
    ['cancelled', 'PUBLISH'],
    ['draft', 'AGREE'],
    ['agreed', 'CANCEL'],        // client cannot withdraw reserved funds
    ['in-progress', 'CANCEL'],
    ['in-review', 'CANCEL'],
    ['disputed', 'AUTO_RELEASE'], // a dispute freezes payment
    ['disputed', 'APPROVE'],
    ['submitted', 'APPROVE'],     // cannot approve before evaluation
  ]
  it.each(cases)('%s cannot take %s', (from, event) => {
    expect(() => nextState(from, event, inWindow)).toThrow(InvalidTransition)
  })

  it('reports NO_EDGE for a missing edge', () => {
    try { nextState('settled', 'START_WORK') } catch (e) {
      expect((e as InvalidTransition).reason).toBe('NO_EDGE')
    }
  })
})

describe('AGREE guard (the budget cap)', () => {
  it('refuses a price above the budget', () => {
    expect(() => nextState('negotiating', 'AGREE', { agreedPrice: 20100, maxBudget: 20000 })).toThrow(/exceeds/)
  })
  it('refuses a missing or fractional price', () => {
    expect(() => nextState('negotiating', 'AGREE', { maxBudget: 20000 })).toThrow()
    expect(() => nextState('negotiating', 'AGREE', { agreedPrice: 100.5, maxBudget: 20000 })).toThrow()
  })
  it('accepts a price equal to the budget', () => {
    expect(nextState('negotiating', 'AGREE', { agreedPrice: 20000, maxBudget: 20000 })).toBe('agreed')
  })
})

describe('review window and revisions', () => {
  it('lets the client act inside the window', () => {
    expect(nextState('in-review', 'APPROVE', inWindow)).toBe('settled')
    expect(nextState('in-review', 'RAISE_DISPUTE', inWindow)).toBe('disputed')
  })
  it('blocks client actions after the window closes', () => {
    expect(() => nextState('in-review', 'APPROVE', afterWindow)).toThrow()
    expect(() => nextState('in-review', 'RAISE_DISPUTE', afterWindow)).toThrow()
    expect(() => nextState('in-review', 'REQUEST_REVISION', { ...afterWindow, revisionsUsed: 0, allowedRevisions: 2 })).toThrow()
  })
  it('releases automatically only after the deadline', () => {
    expect(() => nextState('in-review', 'AUTO_RELEASE', inWindow)).toThrow(/still open/)
    expect(nextState('in-review', 'AUTO_RELEASE', afterWindow)).toBe('settled')
  })
  it('enforces the revision limit', () => {
    const ok = { ...inWindow, revisionsUsed: 1, allowedRevisions: 2 }
    expect(nextState('in-review', 'REQUEST_REVISION', ok)).toBe('revision-requested')
    expect(() => nextState('in-review', 'REQUEST_REVISION', { ...ok, revisionsUsed: 2 })).toThrow(/no revisions/)
  })
  it('cannot cancel once a freelancer is assigned', () => {
    expect(() => nextState('published', 'CANCEL', { freelancerAssigned: true })).toThrow()
  })
})

describe('disputes', () => {
  it('resolve to a terminal state', () => {
    expect(nextState('disputed', 'RESOLVE_RELEASE')).toBe('settled')
    expect(nextState('disputed', 'RESOLVE_SPLIT')).toBe('settled')
    expect(nextState('disputed', 'RESOLVE_REFUND')).toBe('refunded')
  })
})

describe('table integrity', () => {
  it('terminal states have no events; others have at least one', () => {
    for (const s of ALL) {
      expect(allowedEvents(s).length === 0).toBe(isTerminal(s))
    }
  })
  it('every destination is a real state', () => {
    for (const s of ALL) {
      for (const to of Object.values(TRANSITIONS[s])) expect(ALL).toContain(to)
    }
  })
})