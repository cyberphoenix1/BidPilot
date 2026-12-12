import { describe, it, expect } from 'vitest'
import { buildReputationView, shrinkScore, confidenceFor, PRIOR_SCORE } from './reputation'

describe('confidenceFor', () => {
  it('uses the job-count bands', () => {
    expect(confidenceFor(0)).toBe('low')
    expect(confidenceFor(4)).toBe('low')
    expect(confidenceFor(5)).toBe('medium')
    expect(confidenceFor(14)).toBe('medium')
    expect(confidenceFor(15)).toBe('high')
  })
})

describe('shrinkScore', () => {
  it('returns the prior with no jobs', () => {
    expect(shrinkScore(95, 0)).toBe(PRIOR_SCORE)
  })
  it('approaches the real score with many jobs', () => {
    expect(shrinkScore(90, 500)).toBeGreaterThan(89)
  })
  it('pulls a thin record only part of the way', () => {
    expect(shrinkScore(90, 2)).toBeCloseTo((2 * 90 + 5 * 60) / 7)
  })
})

describe('buildReputationView', () => {
  it('treats a newcomer as unknown, not poor', () => {
    const v = buildReputationView('web-development')
    expect(v.hasData).toBe(false)
    expect(v.confidence).toBe('low')
    expect(v.effective.quality).toBe(PRIOR_SCORE)
  })

  it('keeps the stored scores for display', () => {
    const v = buildReputationView('web-development', { quality: 92, reliability: 88, priceCompetitiveness: 72, completedJobs: 31 })
    expect(v).toMatchObject({ quality: 92, reliability: 88, priceCompetitiveness: 72, confidence: 'high', jobs: 31 })
  })

  it('gives a two-job freelancer low confidence and a moderated effective score', () => {
    const v = buildReputationView('design', { quality: 85, reliability: 80, priceCompetitiveness: 75, completedJobs: 2 })
    expect(v.confidence).toBe('low')
    expect(v.effective.quality).toBeLessThan(85)
    expect(v.effective.quality).toBeGreaterThan(PRIOR_SCORE)
  })
})