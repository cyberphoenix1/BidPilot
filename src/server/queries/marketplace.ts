import 'server-only'
import { db } from '@/server/db'
import type { ContractualPolicy, Milestone } from '@/domain/types'

export interface PublicListing {
  id: string
  title: string
  description: string
  category: string
  skills: string[]
  openingOffer: number
  milestones: Milestone[]
  policy: ContractualPolicy
  clientName: string
  status: string
}

// NEVER add maxBudget, privateEval or commissionBps here.
const PUBLIC_SELECT = {
  id: true,
  title: true,
  description: true,
  category: true,
  skills: true,
  openingOffer: true,
  milestones: true,
  policy: true,
  client: { select: { name: true } },
  contract: { select: { state: true } },
} as const

type Row = Awaited<ReturnType<typeof findRow>>
const findRow = (id: string, where: object) =>
  db.task.findFirst({ where: { id, hiddenAt: null, ...where }, select: PUBLIC_SELECT })

function toListing(r: NonNullable<Row>): PublicListing {
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    category: r.category,
    skills: r.skills,
    openingOffer: r.openingOffer,
    milestones: r.milestones as unknown as Milestone[],
    policy: r.policy as unknown as ContractualPolicy,
    clientName: r.client.name,
    status: r.contract?.state ?? 'draft',
  }
}

/** Tasks a freelancer may see in the marketplace. */
export async function listPublicTasks(): Promise<PublicListing[]> {
  const rows = await db.task.findMany({
    where: { contract: { state: 'published' } },
    orderBy: { createdAt: 'desc' },
    select: PUBLIC_SELECT,
  })
  return rows.map(toListing)
}

/**
 * One task, exactly as a freelancer sees it.
 * Freelancers only get open tasks. The owning client passes anyState to see it in any state.
 */
export async function getPublicTask(
  id: string,
  opts: { anyState?: boolean } = {},
): Promise<PublicListing | null> {
  const row = await findRow(
    id,
    opts.anyState ? {} : { contract: { state: { in: ['published', 'negotiating'] } } },
  )
  return row ? toListing(row) : null
}