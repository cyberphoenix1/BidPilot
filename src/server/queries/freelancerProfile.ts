import 'server-only'
import { db } from '@/server/db'

export async function getFreelancerProfile(id: string) {
  return db.freelancerProfile.findUnique({
    where: { id },
    select: {
      id: true,
      userId: true,
      headline: true,
      avatarColor: true,
      skills: true,
      user: { select: { name: true } },
      reputations: {
        orderBy: { completedJobs: 'desc' },
        select: {
          category: true, quality: true, reliability: true, priceCompetitiveness: true,
          completedJobs: true, avgAcceptedPrice: true, avgFirstQuote: true,
        },
      },
      history: {
        orderBy: { completedAt: 'desc' },
        take: 50,
        select: {
          id: true, title: true, category: true, quotedPrice: true, finalPrice: true,
          marketBenchmark: true, outcome: true, onTime: true, clientRating: true, completedAt: true,
        },
      },
      // Platform contracts: category and price only, never the client's task title.
      contracts: {
        where: { state: 'settled' },
        orderBy: { updatedAt: 'desc' },
        take: 20,
        select: { id: true, agreedPrice: true, updatedAt: true, task: { select: { category: true } } },
      },
    },
  })
}