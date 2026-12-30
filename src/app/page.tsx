import Link from 'next/link'
import { auth } from '@/auth'
import { computeSettlement, formatUSD } from '@/domain/money'
import { isDemoMode } from '@/server/env'
import { SpendBar } from '@/components/SpendBar'

const STEPS = [
  ['You post a task and a maximum budget', 'You write the deliverables and acceptance requirements, set a deadline, and deposit the budget into escrow.'],
  ['The agent opens below market', 'It publishes the task at an opening price and freelancers send proposals.'],
  ['It negotiates with each freelancer', 'It weighs their quality, reliability and pricing record in this category, and negotiates up to a private ceiling that never exceeds your budget.'],
  ['The terms lock when both sides agree', 'The requirements are hashed and timestamped. Neither side can change them afterwards, and the evaluator can only check what was agreed.'],
  ['Delivery is checked against evidence', 'Each requirement gets an expected result, the actual result, the evidence and an explanation. You have 48 hours to approve, request a revision or dispute.'],
  ['Settlement', 'The freelancer is paid, the agent takes its disclosed fee from the savings, and the rest comes back to you.'],
]

const PROTECTIONS = [
  ['Your budget stays private', 'Freelancers see the opening offer and the terms, never your maximum. A guard blocks any message that would reveal it.'],
  ['Escrow you cannot raid', 'Once a price is agreed, the funds are reserved. No one can withdraw them unilaterally.'],
  ['Locked, hashed requirements', 'The acceptance policy is frozen when the freelancer accepts. No new requirements after delivery.'],
  ['A fair review window', 'You have 48 hours to respond. If you do not, and no valid dispute exists, payment is released.'],
  ['Disputes go to a human', 'Contractual failures, change requests and unsubstantiated rejections are treated differently, and an independent reviewer decides.'],
  ['The agent explains itself', 'Every decision is logged with its reasoning, including when the guard overrules the AI.'],
]

export default async function Landing() {
  const session = await auth()
  const ex = computeSettlement(20000, 16000, 2000)

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
        <span className="text-lg font-semibold">Bid<span className="text-electric-soft">Pilot</span></span>
        <nav className="flex items-center gap-2 text-sm">
          {session?.user ? (
            <Link href="/dashboard" className="rounded-md bg-electric px-4 py-2 font-medium text-white hover:opacity-90">Open dashboard</Link>
          ) : (
            <>
              <Link href="/login" className="rounded-md px-3 py-2 text-mist hover:text-snow">Sign in</Link>
              <Link href="/register" className="rounded-md bg-electric px-4 py-2 font-medium text-white hover:opacity-90">Get started</Link>
            </>
          )}
        </nav>
      </header>

      <section className="bg-[radial-gradient(ellipse_at_top,rgba(111,0,255,0.16),transparent_60%)]">
        <div className="mx-auto max-w-4xl px-4 py-20 text-center">
          <p className="text-sm text-mint">Autonomous procurement agent</p>
          <h1 className="mt-3 text-4xl font-semibold leading-tight sm:text-5xl">
            Give it a task and a budget.<br />It hires the freelancer for you.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-mist">
            BidPilot finds the right freelancer, negotiates the best deal, verifies delivery, and handles settlement.
            It earns only when it saves you money.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href={session?.user ? '/dashboard' : '/register'} className="rounded-md bg-electric px-6 py-3 text-sm font-medium text-white hover:opacity-90">
              {session?.user ? 'Open dashboard' : 'Create your first task'}
            </Link>
            {isDemoMode && !session?.user && (
              <Link href="/login" className="rounded-md border border-line px-6 py-3 text-sm hover:bg-ink-800">Try a demo account</Link>
            )}
          </div>
          <p className="mt-4 text-xs text-mist">Payments are simulated in this version. No real money moves.</p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl space-y-8 px-4 py-16">
        <h2 className="text-center text-2xl font-semibold">How it works</h2>
        <ol className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {STEPS.map(([title, body], i) => (
            <li key={title} className="rounded-xl border border-line bg-ink-900 p-5">
              <span className="text-sm text-electric-soft">0{i + 1}</span>
              <h3 className="mt-1 font-medium">{title}</h3>
              <p className="mt-2 text-sm text-mist">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-12">
        <div className="space-y-5 rounded-2xl border border-line bg-ink-900 p-6 sm:p-8">
          <h2 className="text-2xl font-semibold">The agent is paid from what it saves you</h2>
          <p className="text-mist">
            Say you authorize {formatUSD(ex.budget)} and the agent agrees on {formatUSD(ex.freelancerPayment)}.
            The {formatUSD(ex.savings)} you saved is split: 20% to the agent, the rest back to you. The rate is shown before you fund anything.
          </p>
          <SpendBar
            segments={[
              { label: 'Freelancer', value: ex.freelancerPayment, className: 'bg-electric' },
              { label: 'Agent commission', value: ex.agentCommission, className: 'bg-electric-soft' },
              { label: 'Back to you', value: ex.clientRefund, className: 'bg-mint' },
            ]}
          />
          <p className="text-sm text-mist">
            No commission on failed, abandoned, rejected or partly paid work.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl space-y-8 px-4 py-16">
        <h2 className="text-center text-2xl font-semibold">Built so neither side has to trust the other</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {PROTECTIONS.map(([title, body]) => (
            <div key={title} className="rounded-xl border border-line bg-ink-900 p-5">
              <h3 className="font-medium">{title}</h3>
              <p className="mt-2 text-sm text-mist">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-line py-8 text-center text-xs text-mist">
        BidPilot · simulated payments · AI negotiation with rule-based safeguards
      </footer>
    </div>
  )
} 