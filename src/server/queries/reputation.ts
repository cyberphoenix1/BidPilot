import 'server-only'
import { db } from '@/server/db'
import { buildReputationView } from '@/domain/reputation'
import type { TaskCategory } from '@/domain/types'

/** Reputation is per category. No record means "unknown", not "bad". */
export async function getReputationView(freelancerId: string, category: TaskCategory) {
  const row = await db.categoryReputation.findUnique({
    where: { freelancerId_category: { freelancerId, category } },
  })
  return buildReputationView(category, row)
}