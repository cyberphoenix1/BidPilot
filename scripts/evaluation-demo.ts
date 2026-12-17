import { config } from 'dotenv'
config({ path: '.env.local' })
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client'
import { hashPolicy } from '../src/domain/hash'
import { buildReport, EvaluationError, type Finding } from '../src/domain/evaluation'
import { simulatedFindings } from '../src/domain/simulatedEvaluator'
import { classifyProvisional, suggestRuling, validateDecision } from '../src/domain/dispute'
import type { ContractualPolicy } from '../src/domain/types'

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) })

async function main() {
  const row = await db.task.findUniqueOrThrow({ where: { id: 'task_acme_landing' }, select: { policy: true } })
  const policy = row.policy as unknown as ContractualPolicy
  const lockedHash = hashPolicy(policy)
  console.log(`Policy lock (SHA-256): ${lockedHash}\n`)

  const show = (title: string, note: string) => {
    const findings = simulatedFindings(policy, { url: 'https://acme-landing.example.dev', note, revision: 0 })
    const report = buildReport({ policy, lockedHash, findings, source: 'simulated' })
    console.log(`=== ${title} ===`)
    console.log(report.summary)
    console.log(`recommendation: ${report.recommendation}\n`)
    for (const r of report.results) {
      console.log(`  ${r.passed ? 'PASS' : 'FAIL'}  ${r.requirement}`)
      console.log(`        expected: ${r.expected}`)
      console.log(`        actual:   ${r.actual}`)
      r.evidence.forEach((e) => console.log(`        evidence: ${e.label}: ${e.detail}`))
      console.log(`        why:      ${r.explanation}`)
    }
    console.log()
    return report
  }

  show('Clean submission', '')
  const failing = show('Submission with failures (note contains [sim:fail=r3,r4])', 'Done! [sim:fail=r3,r4]')

  console.log('=== Tamper checks ===')
  const attempt = (label: string, fn: () => unknown) => {
    try { fn(); console.log(`  ${label}: NOT BLOCKED (bug)`) }
    catch (e) { console.log(`  ${label}: blocked (${e instanceof EvaluationError ? e.code : 'error'}): ${(e as Error).message}`) }
  }
  const clean = simulatedFindings(policy, { url: 'https://x.dev', note: '', revision: 0 })
  const edited = { ...policy, requirements: policy.requirements.map((r) => (r.id === 'r4' ? { ...r, expected: 'Lighthouse mobile performance score of at least 99' } : r)) }
  attempt('client edits a requirement after acceptance', () => buildReport({ policy: edited, lockedHash, findings: clean, source: 'manual' }))
  const extra: Finding = { ...clean[0], requirementId: 'r99' }
  attempt('evaluator adds a new requirement', () => buildReport({ policy, lockedHash, findings: [...clean, extra], source: 'manual' }))
  attempt('evaluator skips a requirement', () => buildReport({ policy, lockedHash, findings: clean.slice(1), source: 'manual' }))

  console.log('\n=== Dispute classification (provisional) ===')
  const results = failing.results
  const cases = [
    { label: 'cites r3 (failed in the report)', input: { citedRequirementIds: ['r3'], wantsSomethingNew: false } },
    { label: 'wants a new feature', input: { citedRequirementIds: [], wantsSomethingNew: true } },
    { label: 'cites r1 (passed in the report)', input: { citedRequirementIds: ['r1'], wantsSomethingNew: false } },
  ]
  for (const c of cases) {
    const p = classifyProvisional(c.input, results)
    console.log(`  ${c.label}\n    -> ${p.classification} (not binding): ${p.basis}`)
  }

  console.log('\n=== Reviewer rules ===')
  const s = suggestRuling('contractual-failure', results, policy)
  console.log(`  suggested (not binding): ${s.ruling}${s.ruling === 'split' ? ` ${s.shareBps / 100}%` : ''}. ${s.note}`)
  const bad = validateDecision({ classification: 'change-request', ruling: 'refund', confirmedFailedRequirementIds: [], reasoning: 'Client wants a different design.' }, policy)
  console.log(`  refund on a change request -> ${bad.length ? 'refused: ' + bad.join(' ') : 'ALLOWED (bug)'}`)
  const good = validateDecision({ classification: 'contractual-failure', ruling: 'split', shareBps: s.shareBps, confirmedFailedRequirementIds: ['r3', 'r4'], reasoning: 'Two mandatory requirements failed; four of six were delivered.' }, policy)
  console.log(`  split after a confirmed failure -> ${good.length ? 'refused: ' + good.join(' ') : 'accepted'}`)
}

main().finally(() => db.$disconnect())