import 'server-only'
import { db } from '@/server/db'
import {
  awaiting, lastFreelancerAsk, acceptableAgentOffer, justificationPending, type FlowMessage,
} from '@/domain/negotiationFlow'

export interface ChatMessage {
  id: string
  from: 'agent' | 'freelancer' | 'system'
  kind: string
  text: string
  price: number | null
  createdAt: Date
}

const MESSAGE_SELECT = { id: true, sender: true, kind: true, text: true, price: true, createdAt: true } as const
type MessageRow = { id: string; sender: string; kind: string; text: string; price: number | null; createdAt: Date }

const toChat = (rows: MessageRow[]): ChatMessage[] =>
  rows.map((m) => ({ id: m.id, from: m.sender as ChatMessage['from'], kind: m.kind, text: m.text, price: m.price, createdAt: m.createdAt }))

function derive(rows: MessageRow[], status: string) {
  const f: FlowMessage[] = rows.map((m) => ({ from: m.sender as FlowMessage['from'], kind: m.kind, price: m.price }))
  return {
    awaiting: awaiting(f, status),
    acceptablePrice: acceptableAgentOffer(f) ?? null,
    justifyPending: justificationPending(f),
    lastAsk: lastFreelancerAsk(f) ?? null,
  }
}

export async function getMyNegotiation(taskId: string, userId: string) {
  return db.negotiation.findFirst({
    where: { taskId, freelancer: { userId } },
    select: { id: true, status: true },
  })
}

export async function listMyNegotiations(userId: string) {
  return db.negotiation.findMany({
    where: { freelancer: { userId } },
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true, status: true, currentOfferBy: true, currentOfferPrice: true, updatedAt: true,
      task: { select: { title: true } },
    },
  })
}

/** What a freelancer sees. agentCeiling is deliberately NOT selected. */
export async function getFreelancerNegotiationView(id: string, userId: string) {
  const n = await db.negotiation.findFirst({
    where: { id, freelancer: { userId } },
    select: {
      id: true, status: true, round: true, freelancerId: true,
      task: {
        select: {
          id: true, title: true,
          contract: { select: { id: true, state: true, freelancerId: true, agreedPrice: true, policyHash: true, policyLockedAt: true } },
        },
      },
      messages: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: MESSAGE_SELECT },
    },
  })
  if (!n) return null

  const c = n.task.contract
  const won = !!c && c.freelancerId === n.freelancerId
  return {
    id: n.id,
    status: n.status,
    taskId: n.task.id,
    taskTitle: n.task.title,
    messages: toChat(n.messages),
    ...derive(n.messages, n.status),
    agreement: won && c ? { contractId: c.id, state: c.state, price: c.agreedPrice, hash: c.policyHash, lockedAt: c.policyLockedAt } : null,
  }
}

/** The client's read-only view. It may see the agent's private limit for this freelancer. */
export async function getClientNegotiationView(id: string, clientId: string) {
  const n = await db.negotiation.findFirst({
    where: { id, task: { clientId, hiddenAt: null } },
    select: {
      id: true, status: true, round: true, agentCeiling: true, freelancerId: true,
      task: { select: { id: true, title: true } },
      freelancer: { select: { user: { select: { name: true } } } },
      messages: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: MESSAGE_SELECT },
    },
  })
  if (!n) return null
  return {
    id: n.id, status: n.status, round: n.round, agentCeiling: n.agentCeiling, freelancerId: n.freelancerId,
    taskId: n.task.id, taskTitle: n.task.title, freelancerName: n.freelancer.user.name,
    messages: toChat(n.messages),
  }
}