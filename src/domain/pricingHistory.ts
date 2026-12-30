export interface JobFacts {
  quotedPrice: number
  finalPrice: number
  marketBenchmark: number
  outcome: string
  onTime: boolean
  /** Null when the client did not rate the job. */
  clientRating: number | null
}

export interface HistorySummary {
  jobs: number
  /** How far the freelancer typically comes down from their first quote. Higher means more flexible. */
  avgQuoteDiscountPct: number | null
  /** Final price versus the market benchmark. Positive means above market. */
  avgVsMarketPct: number | null
  onTimeRate: number | null
  avgRating: number | null
  clientDisputesUpheld: number
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
const round1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10)

export function summarizeHistory(jobs: JobFacts[]): HistorySummary {
  const ratings = jobs.map((j) => j.clientRating).filter((r): r is number => r !== null)

  return {
    jobs: jobs.length,
    avgQuoteDiscountPct: round1(mean(jobs.filter((j) => j.quotedPrice > 0).map((j) => ((j.quotedPrice - j.finalPrice) / j.quotedPrice) * 100))),
    avgVsMarketPct: round1(mean(jobs.filter((j) => j.marketBenchmark > 0).map((j) => ((j.finalPrice - j.marketBenchmark) / j.marketBenchmark) * 100))),
    onTimeRate: round1(mean(jobs.map((j) => (j.onTime ? 100 : 0)))),
    avgRating: round1(mean(ratings)),
    clientDisputesUpheld: jobs.filter((j) => j.outcome === 'disputed-upheld').length,
  }
}