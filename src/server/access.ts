import 'server-only'
import { db } from '@/server/db'

/** Deliberately says only "Not found", so nobody can probe which contracts exist. */
export class ForbiddenError extends Error {
  constructor() {
    super('Not found.')
    this.name = 'ForbiddenError'
  }
}

export interface Parties {
  id: string
  state: string
  taskId: string
  clientId: string
  freelancerUserId: string | null
}

export async function loadParties(contractId: string): Promise<Parties> {
  const c = await db.contract.findUnique({
    where: { id: contractId },
    select: {
      id: true, state: true,
      task: { select: { id: true, clientId: true } },
      freelancer: { select: { userId: true } },
    },
  })
  if (!c) throw new ForbiddenError()
  return { id: c.id, state: c.state, taskId: c.task.id, clientId: c.task.clientId, freelancerUserId: c.freelancer?.userId ?? null }
}

export async function requireClientOf(contractId: string, userId: string): Promise<Parties> {
  const p = await loadParties(contractId)
  if (p.clientId !== userId) throw new ForbiddenError()
  return p
}

export async function requireFreelancerOf(contractId: string, userId: string): Promise<Parties> {
  const p = await loadParties(contractId)
  if (p.freelancerUserId !== userId) throw new ForbiddenError()
  return p
}