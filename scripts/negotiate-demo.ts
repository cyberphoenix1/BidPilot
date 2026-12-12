import { config } from 'dotenv'
config({ path: '.env.local' })
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client'
import { buildReputationView } from '../src/domain/reputation'
import { planPricing, decideTurn } from '../src/domain/negotiation'
import { enforceDecision } from '../src/domain/guard'
import { CATEGORY_BENCHMARK } from '../src/domain/pricing'
import { formatUSD } from '../src/domain/money'
import type { ContractualPolicy, TaskCategory } from '../src/domain/types'

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) })

async function run(key: string, asks: number[]) {
  const task = await db.task.findUniqueOrThrow({ where: { id: 'task_acme_landing' } })
  const policy = task.policy as unknown as ContractualPolicy
  const category = task.category as TaskCategory

  const row = await db.categoryReputation.findUnique({
    where: { freelancerId_category: { freelancerId: `fl_${key}`, category } },
  })
  const rep = buildReputationView(category, row)
  const plan = planPricing({
    maxBudget: task.maxBudget, openingOffer: task.openingOffer,
    benchmark: CATEGORY_BENCHMARK[category],
    requirementCount: policy.requirements.length, deadlineDays: policy.deadlineDays,
    reputation: rep,
  })

  console.log(`\n=== ${key} === quality ${rep.quality}, reliability ${rep.reliability}, price ${rep.priceCompetitiveness} (${rep.confidence} confidence, ${rep.jobs} jobs)`)
  console.log(`private plan: fair ${formatUSD(plan.fairValue)}, accept up to ${formatUSD(plan.target)}, ceiling ${formatUSD(plan.ceiling)}`)

  let last = task.openingOffer
  let asked = false
  for (let i = 0; i < asks.length; i++) {
    const ctx = {
      maxBudget: task.maxBudget, agentCeiling: plan.ceiling, openingOffer: task.openingOffer,
      lastAgentOffer: last, lastFreelancerPrice: asks[i], round: i + 1, maxRounds: 5,
    }
    const d = enforceDecision(decideTurn({ plan, ctx, reputation: rep, justificationAsked: asked }), ctx)
    console.log(`\n  freelancer asks ${formatUSD(asks[i])}`)
    console.log(`  agent -> ${d.action}${'price' in d ? ' ' + formatUSD(d.price) : ''}: ${d.message}`)
    console.log(`  (client-only reasoning) ${d.reasoning}`)
    if (d.action === 'counter') last = d.price
    else if (d.action === 'ask_justification') asked = true
    else break
  }
}

async function main() {
  await run('alex', [19000, 17000])
  await run('priya', [28000, 28000])
  await run('sam', [26000, 26000])
  await run('diego', [9500])
  await run('mei', [17500])
}

main().finally(() => db.$disconnect())