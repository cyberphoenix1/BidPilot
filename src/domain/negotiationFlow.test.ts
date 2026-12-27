import { describe, it, expect } from 'vitest'
import {
  awaiting, lastFreelancerAsk, lastAgentPrice, acceptableAgentOffer, justificationPending, justificationAsked,
  type FlowMessage,
} from './negotiationFlow'
import { previousFreelancerAsk } from './negotiationFlow'

const m = (from: FlowMessage['from'], kind: string, price?: number): FlowMessage => ({ from, kind, price })
const opening = m('agent', 'opening-offer', 13000)
const proposal = m('freelancer', 'proposal', 19000)
const counter = m('agent', 'counter', 15000)

describe('awaiting', () => {
  it('alternates between the parties', () => {
    expect(awaiting([opening, proposal], 'open')).toBe('agent')
    expect(awaiting([opening, proposal, counter], 'open')).toBe('freelancer')
  })
  it('ignores system notices', () => {
    expect(awaiting([opening, proposal, counter, m('system', 'text')], 'open')).toBe('freelancer')
  })
  it('is nobody once the negotiation has ended', () => {
    for (const s of ['agreed', 'rejected', 'walked-away', 'expired']) {
      expect(awaiting([opening, proposal], s)).toBe('none')
    }
  })
})

describe('prices', () => {
  it('finds the freelancer ask', () => {
    expect(lastFreelancerAsk([opening, proposal])).toBe(19000)
    expect(lastFreelancerAsk([opening, proposal, counter, m('freelancer', 'counter', 17000)])).toBe(17000)
    expect(lastFreelancerAsk([opening])).toBeUndefined()
  })
  it('finds the agent offer on the table', () => {
    expect(lastAgentPrice([opening, proposal], 13000)).toBe(13000)
    expect(lastAgentPrice([opening, proposal, counter], 13000)).toBe(15000)
  })
  it('does not treat an accept message as an offer', () => {
    expect(lastAgentPrice([opening, proposal, counter, m('agent', 'accept', 17000)], 13000)).toBe(15000)
  })
})

describe('accepting', () => {
  it('can accept only a counter that is the latest message', () => {
    expect(acceptableAgentOffer([opening, proposal, counter])).toBe(15000)
    expect(acceptableAgentOffer([opening, proposal, counter, m('freelancer', 'counter', 17000)])).toBeUndefined()
    expect(acceptableAgentOffer([opening, proposal])).toBeUndefined()
  })
  it('cannot accept while a justification is requested', () => {
    expect(acceptableAgentOffer([opening, proposal, m('agent', 'justify-request')])).toBeUndefined()
  })
})

describe('justification', () => {
  const asked = [opening, proposal, m('agent', 'justify-request')]
  it('is pending until the freelancer answers', () => {
    expect(justificationPending(asked)).toBe(true)
    expect(justificationPending([...asked, m('freelancer', 'justification', 19000)])).toBe(false)
  })
  it('remembers that it was asked, so the agent asks only once', () => {
    expect(justificationAsked([...asked, m('freelancer', 'justification', 19000)])).toBe(true)
    expect(justificationAsked([opening, proposal])).toBe(false)
  })
})

describe('previousFreelancerAsk', () => {
  it('is the ask before the current one', () => {
    expect(previousFreelancerAsk([opening, proposal])).toBeUndefined()
    expect(previousFreelancerAsk([opening, proposal, counter, m('freelancer', 'counter', 17000)])).toBe(19000)
  })
  it('counts a justification that repeats the price', () => {
    const msgs = [opening, proposal, m('agent', 'justify-request'), m('freelancer', 'justification', 19000)]
    expect(previousFreelancerAsk(msgs)).toBe(19000)
  })
})