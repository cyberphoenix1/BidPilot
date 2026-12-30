'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireRole } from '@/server/authz'
import { rateLimit, limitMessage } from '@/server/rateLimit'
import { toActionError } from '@/server/actionError'
import { requireClientOf, requireFreelancerOf, type Parties } from '@/server/access'
import { isDemoMode } from '@/server/env'
import {
  startWork, submitWork, evaluateSubmission, abandon, approve, requestRevision, raiseDispute,
} from '@/server/lifecycle'

type Result = { ok: true } | { error: string }

async function run(
  role: 'client' | 'freelancer',
  contractId: string,
  limitName: string,
  fn: (p: Parties) => Promise<unknown>,
): Promise<Result> {
  const user = await requireRole(role)
  const rl = await rateLimit(limitName, user.id, 40, 600)
  if (!rl.ok) return { error: limitMessage(rl) }
  try {
    const p = role === 'client' ? await requireClientOf(contractId, user.id) : await requireFreelancerOf(contractId, user.id)
    await fn(p)
    revalidatePath(`/client/tasks/${p.taskId}`)
    revalidatePath(`/freelancer/contracts/${contractId}`)
    return { ok: true }
  } catch (e) {
    return { error: toActionError(e) }
  }
}

// ───────── Freelancer ─────────

export async function startWorkAction(contractId: string): Promise<Result> {
  return run('freelancer', contractId, 'delivery', () => startWork(contractId))
}

export async function submitWorkAction(contractId: string, input: unknown): Promise<Result> {
  return run('freelancer', contractId, 'delivery', async () => {
    await submitWork(contractId, input)
    // Demo mode evaluates immediately with simulated evidence. Otherwise the contract
    // waits for an evaluator to enter findings.
    if (isDemoMode) {
      try {
        await evaluateSubmission(contractId)
      } catch (e) {
        console.error('Automatic evaluation failed', e)
      }
    }
  })
}

export async function abandonWorkAction(contractId: string): Promise<Result> {
  return run('freelancer', contractId, 'delivery', () => abandon(contractId))
}

// ───────── Client ─────────

const ApproveSchema = z.object({ rating: z.number().int().min(1).max(5).optional() })

export async function approveAction(contractId: string, input: unknown): Promise<Result> {
  return run('client', contractId, 'review', async () => {
    const v = ApproveSchema.parse(input ?? {})
    await approve(contractId, v.rating)
  })
}

export async function requestRevisionAction(contractId: string): Promise<Result> {
  return run('client', contractId, 'review', () => requestRevision(contractId))
}

export async function raiseDisputeAction(contractId: string, input: unknown): Promise<Result> {
  return run('client', contractId, 'review', () => raiseDispute(contractId, input))
}