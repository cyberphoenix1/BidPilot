import type { USD } from './types'
import { PRIOR_SCORE } from './reputation'

export type JobOutcome = 'accepted' | 'revision' | 'disputed-upheld' | 'disputed-rejected' | 'abandoned'

/** What is stored per freelancer and category. Scores are running means over completedJobs. */
export interface StoredReputation {
  quality: number
  reliability: number
  priceCompetitiveness: number
  completedJobs: number
  avgAcceptedPrice: USD
  avgFirstQuote: USD
}

export interface JobObservation {
  outcome: JobOutcome
  onTime: boolean
  finalPrice: USD
  firstQuote: USD
  benchmark: USD
  /** Share of the agreed price the freelancer ended up receiving, 0..1. */
  paidShare: number
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const runningMean = (prev: number, n: number, obs: number) => (prev * n + obs) / (n + 1)
const score = (n: number) => clamp(Math.round(n), 0, 100)

/** Quality reflects the work itself. It never looks at price. */
export function observedQuality(o: JobObservation): number | null {
  switch (o.outcome) {
    case 'accepted': return 95
    case 'revision': return 82
    case 'disputed-rejected': return 95 // the client's complaint did not hold up
    case 'disputed-upheld': return Math.round(20 + 60 * clamp(o.paidShare, 0, 1))
    case 'abandoned': return null // no work to judge
  }
}

/** Reliability reflects deadlines, revisions and follow-through. It never looks at price. */
export function observedReliability(o: JobObservation): number {
  switch (o.outcome) {
    case 'accepted': return o.onTime ? 95 : 70
    case 'revision': return o.onTime ? 85 : 60
    case 'disputed-rejected': return o.onTime ? 92 : 68
    case 'disputed-upheld': return o.onTime ? 60 : 40
    case 'abandoned': return 10
  }
}

/**
 * The only score that looks at price. A price above market and a first quote far above the final
 * price both lower it. Below market is not rewarded beyond 100.
 */
export function observedPriceScore(o: JobObservation): number | null {
  if (o.outcome === 'abandoned' || o.benchmark <= 0 || o.finalPrice <= 0) return null
  const aboveMarket = clamp((o.finalPrice / o.benchmark - 1) * 200, 0, 70)
  const inflatedQuote = clamp((o.firstQuote / o.finalPrice - 1.3) * 80, 0, 25)
  return Math.round(clamp(100 - aboveMarket - inflatedQuote, 5, 100))
}

/** A freelancer with no record starts from neutral, and their first job becomes their score. */
export function applyJob(prev: StoredReputation | null, o: JobObservation): StoredReputation {
  const n = prev?.completedJobs ?? 0
  const base: StoredReputation = prev ?? {
    quality: PRIOR_SCORE, reliability: PRIOR_SCORE, priceCompetitiveness: PRIOR_SCORE,
    completedJobs: 0, avgAcceptedPrice: 0, avgFirstQuote: 0,
  }
  const q = observedQuality(o)
  const p = observedPriceScore(o)
  const priced = o.outcome !== 'abandoned'

  return {
    quality: q === null ? base.quality : score(runningMean(base.quality, n, q)),
    reliability: score(runningMean(base.reliability, n, observedReliability(o))),
    priceCompetitiveness: p === null ? base.priceCompetitiveness : score(runningMean(base.priceCompetitiveness, n, p)),
    completedJobs: n + 1,
    avgAcceptedPrice: priced ? Math.round(runningMean(base.avgAcceptedPrice, n, o.finalPrice)) : base.avgAcceptedPrice,
    avgFirstQuote: priced ? Math.round(runningMean(base.avgFirstQuote, n, o.firstQuote)) : base.avgFirstQuote,
  }
}