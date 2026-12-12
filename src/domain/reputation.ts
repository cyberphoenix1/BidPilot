import type { CategoryReputation, Confidence, ReputationSummary, TaskCategory } from './types'

export const PRIOR_SCORE = 60
export const PRIOR_STRENGTH = 5 // the prior weighs like five jobs

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

export function confidenceFor(jobs: number): Confidence {
  if (jobs < 5) return 'low'
  if (jobs < 15) return 'medium'
  return 'high'
}

/** Pulls a score toward the prior when there are few jobs. A newcomer is "unknown", not "bad". */
export function shrinkScore(score: number, jobs: number): number {
  const s = clamp(score, 0, 100)
  const n = Math.max(0, jobs)
  return (n * s + PRIOR_STRENGTH * PRIOR_SCORE) / (n + PRIOR_STRENGTH)
}

export interface ReputationView extends ReputationSummary {
  /** False when there is no history in this category. The UI should say "no history", not show 60. */
  hasData: boolean
  /** What the agent actually uses for decisions. */
  effective: { quality: number; reliability: number; priceCompetitiveness: number }
}

type RepRow = Pick<CategoryReputation, 'quality' | 'reliability' | 'priceCompetitiveness' | 'completedJobs'>

export function buildReputationView(category: TaskCategory, row?: RepRow | null): ReputationView {
  if (!row || row.completedJobs <= 0) {
    return {
      category,
      quality: PRIOR_SCORE,
      reliability: PRIOR_SCORE,
      priceCompetitiveness: PRIOR_SCORE,
      overall: PRIOR_SCORE,
      confidence: 'low',
      jobs: 0,
      hasData: false,
      effective: { quality: PRIOR_SCORE, reliability: PRIOR_SCORE, priceCompetitiveness: PRIOR_SCORE },
    }
  }

  const quality = clamp(row.quality, 0, 100)
  const reliability = clamp(row.reliability, 0, 100)
  const priceCompetitiveness = clamp(row.priceCompetitiveness, 0, 100)

  return {
    category,
    quality,
    reliability,
    priceCompetitiveness,
    // Weights: quality and reliability matter most; price competitiveness is a smaller factor.
    overall: Math.round(0.45 * quality + 0.35 * reliability + 0.2 * priceCompetitiveness),
    confidence: confidenceFor(row.completedJobs),
    jobs: row.completedJobs,
    hasData: true,
    effective: {
      quality: shrinkScore(quality, row.completedJobs),
      reliability: shrinkScore(reliability, row.completedJobs),
      priceCompetitiveness: shrinkScore(priceCompetitiveness, row.completedJobs),
    },
  }
}