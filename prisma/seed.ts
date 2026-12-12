import { config } from 'dotenv'
config({ path: '.env.local' })

import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client'

// The seed runs outside Next.js, so it builds its own client (db.ts is server-only).
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
})

const usd = (dollars: number) => Math.round(dollars * 100)
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000)

interface Job {
  title: string
  category: string
  quoted: number   // dollars (converted below)
  final: number
  bench: number
  outcome: 'accepted' | 'revision' | 'disputed-upheld' | 'disputed-rejected'
  onTime: boolean
  rating: number
  ago: number      // days ago
}

interface Rep {
  category: string
  q: number
  r: number
  p: number
  jobs: number
  avgAccepted: number // dollars
  avgFirst: number    // dollars
}

interface SeedFreelancer {
  key: string
  name: string
  headline: string
  color: string
  skills: string[]
  stubbornness: number // 0-1: how reluctant to drop price (bot only)
  floorRatio: number   // lowest price / first quote (bot only)
  reps: Rep[]
  history: Job[]
}

// NOTE: 'disputed-upheld' = the client's dispute was upheld (client was right).
//       'disputed-rejected' = the dispute was rejected (freelancer was right).
const FREELANCERS: SeedFreelancer[] = [
  {
    key: 'alex',
    name: 'Alex Morgan',
    headline: 'Front-end engineer. Fast, polished landing pages and marketing sites.',
    color: '#3b82f6',
    skills: ['React', 'Next.js', 'Tailwind', 'Responsive design', 'Accessibility'],
    stubbornness: 0.4,
    floorRatio: 0.84,
    reps: [
      { category: 'web-development', q: 92, r: 88, p: 72, jobs: 31, avgAccepted: 168, avgFirst: 195 },
      { category: 'copywriting', q: 70, r: 75, p: 68, jobs: 2, avgAccepted: 60, avgFirst: 70 },
    ],
    history: [
      { title: 'SaaS pricing page redesign', category: 'web-development', quoted: 220, final: 185, bench: 190, outcome: 'accepted', onTime: true, rating: 5, ago: 22 },
      { title: 'Portfolio site (Next.js)', category: 'web-development', quoted: 170, final: 150, bench: 150, outcome: 'accepted', onTime: true, rating: 5, ago: 45 },
      { title: 'Fintech marketing site', category: 'web-development', quoted: 260, final: 230, bench: 240, outcome: 'accepted', onTime: true, rating: 4.5, ago: 70 },
      { title: 'Shopify theme tweaks', category: 'web-development', quoted: 120, final: 110, bench: 105, outcome: 'revision', onTime: false, rating: 4, ago: 120 },
      { title: 'Event landing page', category: 'web-development', quoted: 190, final: 165, bench: 170, outcome: 'accepted', onTime: true, rating: 5, ago: 150 },
      { title: 'Product launch email copy', category: 'copywriting', quoted: 70, final: 60, bench: 65, outcome: 'accepted', onTime: true, rating: 4, ago: 90 },
    ],
  },
  {
    key: 'sam',
    name: 'Sam Okafor',
    headline: 'Senior web engineer. Premium rates, near-flawless delivery.',
    color: '#34d399',
    skills: ['TypeScript', 'React', 'Performance', 'Design systems', 'Accessibility'],
    stubbornness: 0.85,
    floorRatio: 0.93,
    reps: [{ category: 'web-development', q: 96, r: 94, p: 60, jobs: 52, avgAccepted: 245, avgFirst: 260 }],
    history: [
      { title: 'E-commerce storefront', category: 'web-development', quoted: 420, final: 400, bench: 380, outcome: 'accepted', onTime: true, rating: 5, ago: 18 },
      { title: 'Design system rollout', category: 'web-development', quoted: 600, final: 575, bench: 520, outcome: 'accepted', onTime: true, rating: 5, ago: 60 },
      { title: 'Landing page, A/B variants', category: 'web-development', quoted: 260, final: 250, bench: 200, outcome: 'accepted', onTime: true, rating: 5, ago: 95 },
      { title: 'Marketing site rebuild', category: 'web-development', quoted: 340, final: 320, bench: 300, outcome: 'accepted', onTime: true, rating: 4.5, ago: 140 },
    ],
  },
  {
    key: 'priya',
    name: 'Priya Nair',
    headline: 'Full-stack developer. Websites and web apps.',
    color: '#f59e0b',
    skills: ['JavaScript', 'WordPress', 'Node.js', 'CSS'],
    stubbornness: 0.9,
    floorRatio: 0.95,
    reps: [{ category: 'web-development', q: 78, r: 70, p: 35, jobs: 19, avgAccepted: 210, avgFirst: 280 }],
    history: [
      { title: 'Restaurant website', category: 'web-development', quoted: 300, final: 170, bench: 160, outcome: 'accepted', onTime: true, rating: 4, ago: 30 },
      { title: 'Landing page for app', category: 'web-development', quoted: 280, final: 190, bench: 175, outcome: 'accepted', onTime: false, rating: 3.5, ago: 66 },
      { title: 'Agency homepage', category: 'web-development', quoted: 350, final: 240, bench: 210, outcome: 'revision', onTime: true, rating: 4, ago: 100 },
      { title: 'Small business site', category: 'web-development', quoted: 260, final: 180, bench: 170, outcome: 'accepted', onTime: true, rating: 4, ago: 140 },
    ],
  },
  {
    key: 'diego',
    name: 'Diego Ramos',
    headline: 'Budget-friendly web developer. Quick turnaround.',
    color: '#f43f5e',
    skills: ['HTML', 'CSS', 'JavaScript', 'Bootstrap'],
    stubbornness: 0.2,
    floorRatio: 0.75,
    reps: [{ category: 'web-development', q: 64, r: 52, p: 88, jobs: 24, avgAccepted: 90, avgFirst: 95 }],
    history: [
      { title: 'Landing page', category: 'web-development', quoted: 100, final: 90, bench: 150, outcome: 'accepted', onTime: false, rating: 3.5, ago: 12 },
      { title: 'Business card site', category: 'web-development', quoted: 80, final: 70, bench: 110, outcome: 'revision', onTime: false, rating: 3, ago: 40 },
      { title: 'Promo microsite', category: 'web-development', quoted: 120, final: 100, bench: 160, outcome: 'disputed-upheld', onTime: false, rating: 2, ago: 85 },
      { title: 'Portfolio page', category: 'web-development', quoted: 90, final: 85, bench: 120, outcome: 'accepted', onTime: true, rating: 4, ago: 130 },
    ],
  },
  {
    key: 'mei',
    name: 'Mei Tanaka',
    headline: 'Designer-developer. Clean, brand-led landing pages.',
    color: '#a78bfa',
    skills: ['Figma', 'Tailwind', 'Branding', 'React'],
    stubbornness: 0.3,
    floorRatio: 0.8,
    reps: [
      { category: 'design', q: 85, r: 80, p: 75, jobs: 2, avgAccepted: 150, avgFirst: 170 },
      { category: 'web-development', q: 82, r: 78, p: 74, jobs: 2, avgAccepted: 155, avgFirst: 175 },
    ],
    history: [
      { title: 'Brand landing page', category: 'web-development', quoted: 180, final: 155, bench: 165, outcome: 'accepted', onTime: true, rating: 5, ago: 25 },
      { title: 'Startup site mockups', category: 'design', quoted: 170, final: 150, bench: 150, outcome: 'accepted', onTime: true, rating: 5, ago: 55 },
    ],
  },
]

async function main() {
  // Wipe everything except LlmUsage (so reseeding doesn't reset the quota counters).
  await db.$transaction([
    db.agentLog.deleteMany(),
    db.ledgerEntry.deleteMany(),
    db.disputeEvidence.deleteMany(),
    db.dispute.deleteMany(),
    db.evaluationReport.deleteMany(),
    db.submission.deleteMany(),
    db.negotiationMessage.deleteMany(),
    db.negotiation.deleteMany(),
    db.contract.deleteMany(),
    db.task.deleteMany(),
    db.historicalJob.deleteMany(),
    db.categoryReputation.deleteMany(),
    db.freelancerProfile.deleteMany(),
    db.user.deleteMany(),
  ])

  // Freelancers
  for (const f of FREELANCERS) {
    const user = await db.user.create({
      data: { id: `user_${f.key}`, email: `${f.key}@bidpilot.demo`, name: f.name, role: 'freelancer' },
    })
    await db.freelancerProfile.create({
      data: {
        id: `fl_${f.key}`,
        userId: user.id,
        headline: f.headline,
        avatarColor: f.color,
        skills: f.skills,
        isSimulated: true,
        stubbornness: f.stubbornness,
        floorRatio: f.floorRatio,
        reputations: {
          create: f.reps.map((r) => ({
            category: r.category,
            quality: r.q,
            reliability: r.r,
            priceCompetitiveness: r.p,
            completedJobs: r.jobs,
            avgAcceptedPrice: usd(r.avgAccepted),
            avgFirstQuote: usd(r.avgFirst),
          })),
        },
        history: {
          create: f.history.map((j) => ({
            title: j.title,
            category: j.category,
            quotedPrice: usd(j.quoted),
            finalPrice: usd(j.final),
            marketBenchmark: usd(j.bench),
            outcome: j.outcome,
            onTime: j.onTime,
            clientRating: j.rating,
            completedAt: daysAgo(j.ago),
          })),
        },
      },
    })
  }

  // Client and reviewer
  const acme = await db.user.create({
    data: { id: 'user_acme', email: 'acme@bidpilot.demo', name: 'Acme Startup', role: 'client' },
  })
  await db.user.create({
    data: { id: 'user_reviewer', email: 'reviewer@bidpilot.demo', name: 'Jordan Lee (Reviewer)', role: 'reviewer' },
  })

  // The demo task: Acme's landing page
  const policy = {
    version: 1,
    deliverables: [
      'Responsive landing page (HTML/CSS/JS or React)',
      'Source code in a Git repository',
      'Live preview URL',
      'Short README with setup instructions',
    ],
    requirements: [
      { id: 'r1', title: 'Responsive layout', category: 'functional', mandatory: true,
        expected: 'No horizontal scroll and no overlapping elements at 360px, 768px and 1280px widths' },
      { id: 'r2', title: 'Hero section with primary CTA', category: 'visual', mandatory: true,
        expected: 'Above-the-fold headline, subheading and a CTA button linking to #signup' },
      { id: 'r3', title: 'Signup form validation', category: 'functional', mandatory: true,
        expected: 'Invalid email shows an inline error; valid submit shows a success state' },
      { id: 'r4', title: 'Mobile performance', category: 'performance', mandatory: true,
        expected: 'Lighthouse mobile performance score of at least 85' },
      { id: 'r5', title: 'Accessibility', category: 'technical', mandatory: true,
        expected: 'Lighthouse accessibility of at least 90, alt text on all images, WCAG AA contrast on body text' },
      { id: 'r6', title: 'Brand adherence', category: 'visual', mandatory: true,
        expected: 'Uses the supplied palette (#0B1220 / #3B82F6) and the Inter typeface' },
    ],
    references: ['Acme brand guide (PDF)', 'Figma wireframe: Acme-landing-v1'],
    allowedRevisions: 2,
    deadlineDays: 7,
    reviewWindowHours: 48,
  }

  const task = await db.task.create({
    data: {
      id: 'task_acme_landing',
      clientId: acme.id,
      title: 'Build a responsive landing page',
      description:
        'Acme Startup needs a conversion-focused landing page for its upcoming product launch: hero, features, social proof and an email signup form. A Figma wireframe and brand guide are provided.',
      category: 'web-development',
      skills: ['React', 'Tailwind', 'Responsive design', 'Accessibility'],
      maxBudget: usd(200),
      openingOffer: usd(130),
      commissionBps: 2000,
      milestones: [
        { id: 'm1', title: 'Design preview', percentOfPayment: 30, dueInDays: 3 },
        { id: 'm2', title: 'Final delivery', percentOfPayment: 70, dueInDays: 7 },
      ],
      policy,
      privateEval: {
        evaluatorPrompt:
          'Verify each requirement against the submission using the supplied checks. Report evidence for every item. Do not introduce requirements that are not in the locked policy.',
        weights: { r1: 0.25, r2: 0.15, r3: 0.2, r4: 0.15, r5: 0.15, r6: 0.1 },
      },
    },
  })

  await db.contract.create({
    data: { id: 'contract_acme_landing', taskId: task.id, state: 'published' },
  })

  // Acme has deposited the full authorized budget (kind 'deposit', in cents).
  await db.ledgerEntry.create({
    data: {
      clientId: acme.id,
      contractId: 'contract_acme_landing',
      kind: 'deposit',
      amount: usd(200),
      note: 'Escrow deposit: maximum authorized budget (simulated)',
      provider: 'ledger',
    },
  })

  await db.agentLog.createMany({
    data: [
      { taskId: task.id, type: 'discovery', brain: 'rules',
        text: 'Task received. Category: web-development. Market benchmark for comparable landing pages is about $165-$190. Opening offer of $130 set below benchmark to leave room to negotiate.' },
      { taskId: task.id, type: 'offer', brain: 'rules',
        text: 'Published the task to the marketplace with an opening offer of $130, the full deliverables list and the acceptance requirements.' },
    ],
  })

  console.log('Seeded: 5 freelancers, 1 client, 1 reviewer, 1 demo task.')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())