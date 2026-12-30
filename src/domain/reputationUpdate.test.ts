import { describe, it, expect } from 'vitest'
import { applyJob, observedPriceScore, type JobObservation, type StoredReputation } from './reputationUpdate'

const obs = (over: Partial<JobObservation> = {}): JobObservation => ({
  outcome: 'accepted', onTime: true, finalPrice: 16000, firstQuote: 19000, benchmark: 17500, paidShare: 1, ...over,
})
const alex: StoredReputation = {
  quality: 92, reliability: 88, priceCompetitiveness: 72, completedJobs: 31, avgAcceptedPrice: 16800, avgFirstQuote: 19500,
}

describe('first job', () => {
  it('becomes a newcomer\'s score, with one job on record', () => {
    expect(applyJob(null, obs())).toEqual({
      quality: 95, reliability: 95, priceCompetitiveness: 100, completedJobs: 1, avgAcceptedPrice: 16000, avgFirstQuote: 19000,
    })
  })
})

describe('running mean', () => {
  it('moves an experienced freelancer only a little', () => {
    expect(applyJob(alex, obs())).toEqual({
      quality: 92, reliability: 88, priceCompetitiveness: 73, completedJobs: 32, avgAcceptedPrice: 16775, avgFirstQuote: 19484,
    })
  })
})

describe('the spec rules on price', () => {
  it('an expensive deal never changes quality or reliability, only price competitiveness', () => {
    const cheap = applyJob(alex, obs({ finalPrice: 16000, firstQuote: 17000 }))
    const dear = applyJob(alex, obs({ finalPrice: 40000, firstQuote: 42000 }))
    expect(dear.quality).toBe(cheap.quality)
    expect(dear.reliability).toBe(cheap.reliability)
    expect(dear.priceCompetitiveness).toBeLessThan(cheap.priceCompetitiveness)
  })

  it('a first quote far above the final price lowers only price competitiveness', () => {
    expect(observedPriceScore(obs({ firstQuote: 19000 }))).toBe(100)
    expect(observedPriceScore(obs({ firstQuote: 30000 }))).toBe(75) // capped inflation penalty
    expect(observedPriceScore(obs({ finalPrice: 40000, firstQuote: 40000 }))).toBe(30)
  })

  it('lateness lowers reliability and nothing else', () => {
    const ok = applyJob(alex, obs())
    const late = applyJob(alex, obs({ onTime: false }))
    expect(late.reliability).toBeLessThan(ok.reliability)
    expect(late.quality).toBe(ok.quality)
    expect(late.priceCompetitiveness).toBe(ok.priceCompetitiveness)
  })
})

describe('outcomes', () => {
  it('a revision scores lower quality than a clean delivery', () => {
    expect(applyJob(null, obs({ outcome: 'revision' })).quality).toBe(82)
  })
  it('a dispute the freelancer won does not hurt quality', () => {
    expect(applyJob(null, obs({ outcome: 'disputed-rejected' })).quality).toBe(95)
  })
  it('a dispute the client won hurts quality in proportion to what was paid', () => {
    expect(applyJob(null, obs({ outcome: 'disputed-upheld', paidShare: 0 })).quality).toBe(20)
    expect(applyJob(null, obs({ outcome: 'disputed-upheld', paidShare: 0.5 })).quality).toBe(50)
    expect(applyJob(null, obs({ outcome: 'disputed-upheld', paidShare: 0 })).reliability).toBe(60)
  })
  it('abandoning only lowers reliability, but still counts as a job', () => {
    const r = applyJob(alex, obs({ outcome: 'abandoned', paidShare: 0 }))
    expect(r).toMatchObject({ quality: 92, priceCompetitiveness: 72, reliability: 86, completedJobs: 32, avgAcceptedPrice: 16800, avgFirstQuote: 19500 })
  })
  it('a newcomer who abandons starts neutral on quality and price', () => {
    expect(applyJob(null, obs({ outcome: 'abandoned', paidShare: 0 }))).toEqual({
      quality: 60, reliability: 10, priceCompetitiveness: 60, completedJobs: 1, avgAcceptedPrice: 0, avgFirstQuote: 0,
    })
  })
  it('keeps every score within 0 to 100', () => {
    const r = applyJob({ ...alex, quality: 100, reliability: 100, priceCompetitiveness: 100, completedJobs: 0 }, obs({ outcome: 'abandoned' }))
    for (const v of [r.quality, r.reliability, r.priceCompetitiveness]) {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(100)
    }
  })
})