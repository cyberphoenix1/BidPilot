'use server'

import { revalidatePath } from 'next/cache'
import { requireRole } from '@/server/authz'
import { rateLimit, limitMessage } from '@/server/rateLimit'
import { createProposal, freelancerRespond, retryAgentTurn } from '@/server/negotiation'
import { toActionError } from '@/server/actionError'

type Result = { ok: true } | { error: string }

export async function submitProposalAction(
  taskId: string,
  input: unknown,
): Promise<{ ok: true; negotiationId: string } | { error: string }> {
  const user = await requireRole('freelancer')
  const rl = await rateLimit('negotiate', user.id, 30, 600)
  if (!rl.ok) return { error: limitMessage(rl) }
  try {
    const { negotiationId } = await createProposal(user.id, taskId, input)
    revalidatePath(`/freelancer/tasks/${taskId}`)
    return { ok: true, negotiationId }
  } catch (e) {
    return { error: toActionError(e) }
  }
}

export async function respondAction(negotiationId: string, input: unknown): Promise<Result> {
  const user = await requireRole('freelancer')
  const rl = await rateLimit('negotiate', user.id, 30, 600)
  if (!rl.ok) return { error: limitMessage(rl) }
  try {
    await freelancerRespond(user.id, negotiationId, input)
    revalidatePath(`/freelancer/negotiations/${negotiationId}`)
    return { ok: true }
  } catch (e) {
    return { error: toActionError(e) }
  }
}

export async function retryAgentTurnAction(negotiationId: string): Promise<Result> {
  const user = await requireRole('freelancer')
  const rl = await rateLimit('negotiate', user.id, 30, 600)
  if (!rl.ok) return { error: limitMessage(rl) }
  try {
    await retryAgentTurn(user.id, negotiationId)
    revalidatePath(`/freelancer/negotiations/${negotiationId}`)
    return { ok: true }
  } catch (e) {
    return { error: toActionError(e) }
  }
}