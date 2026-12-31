'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireUser, requireRole } from '@/server/authz'
import { rateLimit, limitMessage } from '@/server/rateLimit'
import { toActionError } from '@/server/actionError'
import { ForbiddenError, loadParties } from '@/server/access'
import { addDisputeEvidence, resolveDispute } from '@/server/lifecycle'
import { DecisionSchema } from '@/domain/dispute'

type Result = { ok: true } | { error: string }

const EvidenceSchema = z.object({
  text: z.string().trim().min(1, 'Write something first').max(2000, 'Evidence is limited to 2000 characters'),
  requirementId: z.string().optional(),
})

/** The client or the freelancer on this contract. Anyone else gets "Not found". */
export async function addEvidenceAction(contractId: string, input: unknown): Promise<Result> {
  const user = await requireUser()
  const rl = await rateLimit('dispute', user.id, 40, 600)
  if (!rl.ok) return { error: limitMessage(rl) }
  try {
    const p = await loadParties(contractId)
    const by = p.clientId === user.id ? 'client' : p.freelancerUserId === user.id ? 'freelancer' : null
    if (!by) throw new ForbiddenError()

    const v = EvidenceSchema.parse(input)
    await addDisputeEvidence(contractId, by, v.text, v.requirementId || undefined)
    revalidatePath(`/disputes/${contractId}`)
    return { ok: true }
  } catch (e) {
    return { error: toActionError(e) }
  }
}

/** Reviewers only, and never a party to the contract. The rules are checked again on the server. */
export async function resolveDisputeAction(contractId: string, input: unknown): Promise<Result> {
  const user = await requireRole('reviewer')
  const rl = await rateLimit('dispute', user.id, 40, 600)
  if (!rl.ok) return { error: limitMessage(rl) }
  try {
    const p = await loadParties(contractId)
    if (p.clientId === user.id || p.freelancerUserId === user.id) throw new ForbiddenError()

    const v = DecisionSchema.parse(input)
    await resolveDispute(contractId, { ...v, reviewerId: user.id })

    revalidatePath(`/disputes/${contractId}`)
    revalidatePath('/reviewer')
    revalidatePath(`/client/tasks/${p.taskId}`)
    revalidatePath(`/freelancer/contracts/${contractId}`)
    return { ok: true }
  } catch (e) {
    return { error: toActionError(e) }
  }
}