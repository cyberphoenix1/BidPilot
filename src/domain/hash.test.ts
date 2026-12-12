import { describe, it, expect } from 'vitest'
import { hashPolicy } from './hash'

describe('hashPolicy', () => {
  it('ignores key order', () => {
    expect(hashPolicy({ a: 1, b: [1, 2] })).toBe(hashPolicy({ b: [1, 2], a: 1 }))
  })
  it('changes when any requirement changes', () => {
    expect(hashPolicy({ a: 1 })).not.toBe(hashPolicy({ a: 2 }))
  })
})