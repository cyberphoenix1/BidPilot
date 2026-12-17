import { describe, it, expect } from 'vitest'
import { hashPolicy, verifyPolicyLock } from './hash'

describe('hashPolicy', () => {
  it('ignores key order', () => {
    expect(hashPolicy({ a: 1, b: [1, 2] })).toBe(hashPolicy({ b: [1, 2], a: 1 }))
  })
  it('changes when any requirement changes', () => {
    expect(hashPolicy({ a: 1 })).not.toBe(hashPolicy({ a: 2 }))
  })
})

describe('verifyPolicyLock', () => {
  const policy = { a: 1, list: ['x', 'y'] }
  it('accepts the policy that was locked', () => {
    expect(verifyPolicyLock({ list: ['x', 'y'], a: 1 }, hashPolicy(policy))).toBe(true)
  })
  it('rejects any change, and missing hashes', () => {
    expect(verifyPolicyLock({ a: 2, list: ['x', 'y'] }, hashPolicy(policy))).toBe(false)
    expect(verifyPolicyLock(policy, null)).toBe(false)
    expect(verifyPolicyLock(policy, '')).toBe(false)
  })
})