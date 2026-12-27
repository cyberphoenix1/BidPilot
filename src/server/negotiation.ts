import 'server-only'
import type { Prisma } from '../../generated/prisma/client'
import { db } from '@/server/db'
import { runEvent, ConcurrencyError, TX_OPTIONS } from '@/server/contracts'
import type { Tx } from '@/server/escrow/ledger'
import { agreeContract } from '@/server/lifecycle'
import { runAgentTurn } from '@/server/brain'
import type { BrainInput } from '@/server/brain/types'
import { getReputationView } from '@/server/queries/reputation'
import { planPricing } from '@/domain/negotiation'
import { CATEGORY_BENCHMARK } from '@/domain/pricing'
import { formatUSD, toCents } from '@/domain/money'
import { InvalidTransition } from '@/domain/stateMachine'
import {
  MAX_ROUNDS, awaiting, lastFreelancerAsk, lastAgentPrice, acceptableAgentOffer, justificationPending,
  type FlowMessage,
} from '@/domain/negotiationFlow'
import { ProposalSchema, RespondSchema } from '@/domain/negotiationInput'
import type {
  ContractualPolicy, Milestone, MessageKind, Negotiation, Party, PrivateEvalConfig, Task, TaskCategory,
} from '@/domain/types'
import { previousFreelancerAsk } from '@/domain/negotiationFlow'

/** Messages of this type are safe to show to the person who triggered the action. */
export class NegotiationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'NegotiationError'
  }
}

type Row = { sender: string; kind: string; price: number | null }
const flow = (rows: Row[]): FlowMessage[] => rows.map((m) => ({ from: m.sender as FlowMessage['from'], kind: m.kind, price: m.price }))
const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === 'P2002'

// ───────── helpers inside transactions ─────────

/**
 * Serialises writers on one negotiation and refuses to write if anything changed since we read it.
 * This is what stops a double click from posting two messages or two agent turns.
 */
async function assertFresh(tx: Tx, id: string, seenMessages: number) {
  await tx.$queryRaw`SELECT "id" FROM "Negotiation" WHERE "id" = ${id} FOR UPDATE`
  const cur = await tx.negotiation.findUnique({ where: { id }, select: { status: true } })
  const count = await tx.negotiationMessage.count({ where: { negotiationId: id } })
  if (cur?.status !== 'open' || count !== seenMessages) {
    throw new NegotiationError('This negotiation just changed. Please refresh the page.')
  }
}

/** If every negotiation on the task has ended without a deal, reopen the task to new proposals. */
async function closeIfExhausted(tx: Tx, taskId: string, contractId: string) {
  const open = await tx.negotiation.count({ where: { taskId, status: 'open' } })
  if (open > 0) return
  const c = await tx.contract.findUnique({ where: { id: contractId }, select: { state: true } })
  if (c?.state === 'negotiating') await runEvent(tx, contractId, 'NEGOTIATIONS_EXHAUSTED')
}

async function ensureNegotiating(tx: Tx, contractId: string) {
  const c = await tx.contract.findUnique({ where: { id: contractId }, select: { state: true } })
  if (c?.state !== 'published') return
  try {
    await runEvent(tx, contractId, 'OPEN_NEGOTIATION')
  } catch (e) {
    if (!(e instanceof ConcurrencyError)) throw e // someone else opened it first: fine
  }
}

/** Runs inside agreeContract's transaction, so "agreed" and "funds reserved" commit together. */
async function finalizeAgreement(
  tx: Tx,
  a: {
    negotiationId: string
    taskId: string
    seenMessages: number
    by: 'agent' | 'freelancer'
    price: number
    text: string
    round?: number
    log: string
    brain?: string
    guardRejection?: string
  },
) {
  await assertFresh(tx, a.negotiationId, a.seenMessages)
  await tx.negotiation.update({
    where: { id: a.negotiationId },
    data: { status: 'agreed', currentOfferBy: a.by, currentOfferPrice: a.price, ...(a.round ? { round: a.round } : {}) },
  })
  await tx.negotiationMessage.create({
    data: { negotiationId: a.negotiationId, sender: a.by, kind: 'accept', text: a.text, price: a.price },
  })

  // The task is taken: close every other open negotiation.
  const others = await tx.negotiation.findMany({
    where: { taskId: a.taskId, id: { not: a.negotiationId }, status: 'open' },
    select: { id: true },
  })
  if (others.length > 0) {
    await tx.negotiation.updateMany({ where: { id: { in: others.map((o) => o.id) } }, data: { status: 'expired' } })
    await tx.negotiationMessage.createMany({
      data: others.map((o) => ({ negotiationId: o.id, sender: 'system', kind: 'text', text: 'This task was awarded to another freelancer.' })),
    })
  }

  await tx.agentLog.create({
    data: { taskId: a.taskId, type: 'negotiation', text: a.log, brain: a.brain ?? 'rules', guardRejection: a.guardRejection },
  })
}

async function expireAsAwarded(negotiationId: string, taskId: string, contractId: string) {
  await db.$transaction(async (tx) => {
    await tx.negotiation.updateMany({ where: { id: negotiationId, status: 'open' }, data: { status: 'expired' } })
    await tx.negotiationMessage.create({
      data: { negotiationId, sender: 'system', kind: 'text', text: 'This task was awarded to another freelancer.' },
    })
    await closeIfExhausted(tx, taskId, contractId)
  }, TX_OPTIONS)
}

// ───────── 1. A freelancer sends a proposal ─────────

export async function createProposal(userId: string, taskId: string, input: unknown): Promise<{ negotiationId: string }> {
  const v = ProposalSchema.parse(input)

  const fl = await db.freelancerProfile.findUnique({
    where: { userId },
    select: { id: true, user: { select: { name: true } } },
  })
  if (!fl) throw new NegotiationError('Only freelancers can send proposals.')

  const task = await db.task.findFirst({
    where: { id: taskId, hiddenAt: null },
    select: {
      id: true, category: true, maxBudget: true, openingOffer: true, policy: true,
      contract: { select: { id: true, state: true, freelancerId: true } },
    },
  })
  const contract = task?.contract
  if (!task || !contract || contract.freelancerId || !['published', 'negotiating'].includes(contract.state)) {
    throw new NegotiationError('This task is no longer open for proposals.')
  }

  const already = await db.negotiation.findUnique({
    where: { taskId_freelancerId: { taskId, freelancerId: fl.id } },
    select: { id: true },
  })
  if (already) throw new NegotiationError('You have already sent a proposal for this task. Open it from your negotiations list.')

  const category = task.category as TaskCategory
  const policy = task.policy as unknown as ContractualPolicy
  const reputation = await getReputationView(fl.id, category)
  const plan = planPricing({
    maxBudget: task.maxBudget, openingOffer: task.openingOffer, benchmark: CATEGORY_BENCHMARK[category],
    requirementCount: policy.requirements.length, deadlineDays: policy.deadlineDays, reputation,
  })
  const price = toCents(v.priceUsd)
  const now = Date.now()

  let negotiationId: string
  try {
    negotiationId = await db.$transaction(async (tx) => {
      const neg = await tx.negotiation.create({
        data: {
          taskId, freelancerId: fl.id, status: 'open',
          agentCeiling: plan.ceiling, // private: never selected in freelancer queries
          round: 0, currentOfferBy: 'freelancer', currentOfferPrice: price,
        },
      })
      await tx.negotiationMessage.createMany({
        data: [
          { negotiationId: neg.id, sender: 'agent', kind: 'opening-offer', price: task.openingOffer,
            text: `The client's opening offer is ${formatUSD(task.openingOffer)} for the full scope as listed.`, createdAt: new Date(now) },
          { negotiationId: neg.id, sender: 'freelancer', kind: 'proposal', price,
            text: v.message || `I can do this for ${formatUSD(price)}.`, createdAt: new Date(now + 1) },
        ],
      })
      await ensureNegotiating(tx, contract.id)

      const track = reputation.hasData
        ? `quality ${reputation.quality}, reliability ${reputation.reliability}, price competitiveness ${reputation.priceCompetitiveness} (${reputation.confidence} confidence, ${reputation.jobs} completed jobs)`
        : 'no history in this category (unknown, not poor)'
      await tx.agentLog.createMany({
        data: [
          { taskId, type: 'discovery', brain: 'rules', text: `${fl.user.name} sent a proposal of ${formatUSD(price)}.` },
          { taskId, type: 'reputation', brain: 'rules',
            text: `Reviewed ${fl.user.name}'s record in this category: ${track}. I will not pay this freelancer more than ${formatUSD(plan.ceiling)}.` },
        ],
      })
      return neg.id
    }, TX_OPTIONS)
  } catch (e) {
    if (isUniqueViolation(e)) throw new NegotiationError('You have already sent a proposal for this task.')
    throw e
  }

  await runTurnSafely(negotiationId)
  return { negotiationId }
}

// ───────── 2. The agent takes a turn ─────────

/** The agent's turn must not lose the freelancer's message if something fails, so errors become "retry". */
async function runTurnSafely(negotiationId: string) {
  try {
    await runAgentTurnFor(negotiationId)
  } catch (e) {
    if (e instanceof NegotiationError) throw e
    console.error('Agent turn failed', e)
  }
}

export async function runAgentTurnFor(negotiationId: string): Promise<void> {
  const n = await db.negotiation.findUnique({
    where: { id: negotiationId },
    include: {
      messages: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
      task: { include: { client: { select: { name: true } }, contract: { select: { id: true } } } },
      freelancer: { include: { user: { select: { name: true } } } },
    },
  })
  if (!n || n.status !== 'open' || !n.task.contract) return

  const msgs = flow(n.messages)
  if (awaiting(msgs, n.status) !== 'agent') return
  const ask = lastFreelancerAsk(msgs)
  if (ask === undefined) return

  const contractId = n.task.contract.id
  const category = n.task.category as TaskCategory
  const seen = n.messages.length
  const round = n.round + 1
  const name = n.freelancer.user.name

  const task: Task = {
    id: n.task.id, clientName: n.task.client.name, title: n.task.title, description: n.task.description,
    category, skills: n.task.skills, maxBudget: n.task.maxBudget, openingOffer: n.task.openingOffer,
    commissionBps: n.task.commissionBps,
    milestones: n.task.milestones as unknown as Milestone[],
    policy: n.task.policy as unknown as ContractualPolicy,
    privateEval: n.task.privateEval as unknown as PrivateEvalConfig,
  }
  const negotiation: Negotiation = {
    id: n.id, taskId: n.taskId, freelancerId: n.freelancerId, status: 'open',
    messages: n.messages.map((m) => ({
      id: m.id, from: m.sender as Party, kind: m.kind as MessageKind, text: m.text,
      price: m.price ?? undefined, at: m.createdAt.toISOString(),
    })),
    agentCeiling: n.agentCeiling, round: n.round,
  }
  const input: BrainInput = {
    task, negotiation,
    reputation: await getReputationView(n.freelancerId, category),
    marketBenchmark: CATEGORY_BENCHMARK[category],
    ctx: {
      maxBudget: n.task.maxBudget, agentCeiling: n.agentCeiling, openingOffer: n.task.openingOffer,
      lastAgentOffer: lastAgentPrice(msgs, n.task.openingOffer), lastFreelancerPrice: ask,
      previousFreelancerPrice: previousFreelancerAsk(msgs),      
      round, maxRounds: MAX_ROUNDS,
    },
  }

  // The brain (LLM or rules) proposes, the guard checks, the fallback covers any failure.
  const result = await runAgentTurn(input)
  const d = result.decision

  const note = result.fallbackReason
    ? ` [The AI was unavailable (${result.fallbackReason}), so the rules brain decided.]`
    : result.guardRejection
      ? ` [The guard blocked the AI's first proposal (${result.guardRejection}), so the rules brain decided.]`
      : ''
  const logText = `Round ${round} with ${name}, who asked ${formatUSD(ask)}. ${d.reasoning}${note}`
  const logRow = (tx: Tx) =>
    tx.agentLog.create({
      data: { taskId: n.task.id, type: 'negotiation', text: logText, brain: result.brain, guardRejection: result.guardRejection },
    })

  if (d.action === 'accept') {
    try {
      await agreeContract(contractId, n.freelancerId, ask, (tx) =>
        finalizeAgreement(tx, {
          negotiationId: n.id, taskId: n.task.id, seenMessages: seen, by: 'agent', price: ask,
          text: d.message, round, log: logText, brain: result.brain, guardRejection: result.guardRejection,
        }),
      )
    } catch (e) {
      if (e instanceof InvalidTransition || e instanceof ConcurrencyError) {
        await expireAsAwarded(n.id, n.task.id, contractId)
        throw new NegotiationError('This task was just awarded to another freelancer.')
      }
      throw e
    }
    return
  }

  await db.$transaction(async (tx) => {
    await assertFresh(tx, n.id, seen)

    if (d.action === 'counter') {
      await tx.negotiation.update({ where: { id: n.id }, data: { round, currentOfferBy: 'agent', currentOfferPrice: d.price } })
      await tx.negotiationMessage.create({ data: { negotiationId: n.id, sender: 'agent', kind: 'counter', text: d.message, price: d.price } })
    } else if (d.action === 'ask_justification') {
      await tx.negotiation.update({ where: { id: n.id }, data: { round } })
      await tx.negotiationMessage.create({ data: { negotiationId: n.id, sender: 'agent', kind: 'justify-request', text: d.message } })
    } else {
      await tx.negotiation.update({ where: { id: n.id }, data: { round, status: 'walked-away' } })
      await tx.negotiationMessage.create({ data: { negotiationId: n.id, sender: 'agent', kind: 'walk-away', text: d.message } })
      await closeIfExhausted(tx, n.task.id, contractId)
    }
    await logRow(tx)
  }, TX_OPTIONS)
}

/** Lets the freelancer re-run the agent if it failed after their message was saved. */
export async function retryAgentTurn(userId: string, negotiationId: string) {
  const n = await db.negotiation.findFirst({ where: { id: negotiationId, freelancer: { userId } }, select: { id: true } })
  if (!n) throw new NegotiationError('Negotiation not found.')
  await runAgentTurnFor(n.id)
}

// ───────── 3. The freelancer responds ─────────

export async function freelancerRespond(userId: string, negotiationId: string, input: unknown): Promise<void> {
  const v = RespondSchema.parse(input)

  const n = await db.negotiation.findFirst({
    where: { id: negotiationId, freelancer: { userId } }, // ownership
    include: {
      messages: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
      freelancer: { select: { user: { select: { name: true } } } },
      task: { select: { id: true, contract: { select: { id: true } } } },
    },
  })
  if (!n || !n.task.contract) throw new NegotiationError('Negotiation not found.')
  if (n.status !== 'open') throw new NegotiationError('This negotiation has ended.')

  const f = flow(n.messages)
  if (awaiting(f, n.status) !== 'freelancer') throw new NegotiationError("It is not your turn. Please wait for the agent's reply.")

  const seen = n.messages.length
  const contractId = n.task.contract.id
  const name = n.freelancer.user.name

  if (v.kind === 'accept') {
    const price = acceptableAgentOffer(f)
    if (price === undefined) throw new NegotiationError('There is no offer to accept right now.')
    if (price > n.agentCeiling) throw new NegotiationError('This offer is no longer valid.') // defensive, cannot normally happen
    try {
      await agreeContract(contractId, n.freelancerId, price, (tx) =>
        finalizeAgreement(tx, {
          negotiationId: n.id, taskId: n.task.id, seenMessages: seen, by: 'freelancer', price,
          text: `I accept ${formatUSD(price)}.`,
          log: `${name} accepted my counteroffer of ${formatUSD(price)}. Deal agreed.`,
        }),
      )
    } catch (e) {
      if (e instanceof InvalidTransition || e instanceof ConcurrencyError) {
        await expireAsAwarded(n.id, n.task.id, contractId)
        throw new NegotiationError('This task was just awarded to another freelancer.')
      }
      throw e
    }
    return
  }

  if (v.kind === 'reject') {
    await db.$transaction(async (tx) => {
      await assertFresh(tx, n.id, seen)
      await tx.negotiation.update({ where: { id: n.id }, data: { status: 'rejected' } })
      await tx.negotiationMessage.create({
        data: { negotiationId: n.id, sender: 'freelancer', kind: 'reject', text: v.message || 'Thank you, but I have to decline this offer.' },
      })
      await tx.agentLog.create({
        data: { taskId: n.task.id, type: 'negotiation', brain: 'rules', text: `${name} declined my offer. The negotiation is closed.` },
      })
      await closeIfExhausted(tx, n.task.id, contractId)
    }, TX_OPTIONS)
    return
  }

  // counter (or the answer to a justification request)
  const asked = justificationPending(f)
  const price = v.priceUsd !== undefined ? toCents(v.priceUsd) : asked ? lastFreelancerAsk(f) : undefined
  if (price === undefined) throw new NegotiationError('Enter the price you are asking for.')
  const message = (v.message ?? '').trim()
  if (asked && message.length < 20) {
    throw new NegotiationError('Please explain what justifies your price (at least 20 characters).')
  }

  await db.$transaction(async (tx) => {
    await assertFresh(tx, n.id, seen)
    await tx.negotiation.update({ where: { id: n.id }, data: { currentOfferBy: 'freelancer', currentOfferPrice: price } })
    await tx.negotiationMessage.create({
      data: {
        negotiationId: n.id, sender: 'freelancer', kind: asked ? 'justification' : 'counter', price,
        text: message || `I can do it for ${formatUSD(price)}.`,
      },
    })
  }, TX_OPTIONS)

  await runTurnSafely(n.id)
}