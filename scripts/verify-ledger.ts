import { config } from 'dotenv'
config({ path: '.env.local' })
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client'
import { assertLedgerValid, summarizeLedger, type LedgerLine } from '../src/domain/escrow'

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) })

async function main() {
  const contracts = await db.contract.findMany({
    select: { id: true, state: true, task: { select: { title: true } } },
  })
  let bad = 0
  for (const c of contracts) {
    const rows = await db.ledgerEntry.findMany({
      where: { contractId: c.id },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { kind: true, amount: true },
    })
    const lines = rows as LedgerLine[]
    try {
      assertLedgerValid(lines)
      const s = summarizeLedger(lines)
      console.log(`OK   ${c.state.padEnd(12)} ${c.task.title}  held=${s.held} reserved=${s.reserved} free=${s.free}`)
    } catch (e) {
      bad++
      console.log(`BAD  ${c.id} ${(e as Error).message}`)
    }
  }
  console.log(bad ? `\n${bad} invalid ledger(s).` : '\nAll ledgers valid.')
}

main().finally(() => db.$disconnect())