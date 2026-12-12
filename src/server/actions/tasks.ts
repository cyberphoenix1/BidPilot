'use server'

import { redirect } from 'next/navigation'
import { requireRole } from '@/server/authz'
import { db } from '@/server/db'
import { TaskInputSchema, CATEGORY_LABELS } from '@/domain/taskInput'
import { resolveOpeningOffer, CATEGORY_BENCHMARK, DEFAULT_COMMISSION_BPS } from '@/domain/pricing'
import { formatUSD, toCents } from '@/domain/money'
import type { ContractualPolicy, Milestone, PrivateEvalConfig } from '@/domain/types'

const DEFAULT_EVALUATOR_PROMPT =
  'Verify each requirement against the submission using the supplied checks. Report evidence for every item. Do not introduce requirements that are not in the locked policy.'

export async function createTaskAction(input: unknown): Promise<{ error: string } | undefined> {
  const user = await requireRole('client')

  // Never trust the browser: validate again on the server.
  const parsed = TaskInputSchema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0].message }
  const v = parsed.data

  const maxBudget = toCents(v.maxBudgetUsd)
  const opening = resolveOpeningOffer(
    v.category,
    maxBudget,
    v.openingOfferUsd !== undefined ? toCents(v.openingOfferUsd) : undefined,
    )
    const openingOffer = opening.offer  

  const requirements = v.requirements.map((r, i) => ({ id: `r${i + 1}`, ...r }))
  const policy: ContractualPolicy = {
    version: 1,
    deliverables: v.deliverables,
    requirements,
    references: v.references,
    allowedRevisions: v.allowedRevisions,
    deadlineDays: v.deadlineDays,
    reviewWindowHours: 48,
  }
  const milestones: Milestone[] = v.milestones.map((m, i) => ({ id: `m${i + 1}`, ...m }))
  const privateEval: PrivateEvalConfig = {
    evaluatorPrompt: v.evaluatorNotes
      ? `${DEFAULT_EVALUATOR_PROMPT}\n\nClient notes: ${v.evaluatorNotes}`
      : DEFAULT_EVALUATOR_PROMPT,
    weights: Object.fromEntries(requirements.map((r) => [r.id, Number((1 / requirements.length).toFixed(3))])),
  }

  const taskId = await db.$transaction(async (tx) => {
    const task = await tx.task.create({
      data: {
        clientId: user.id,
        title: v.title,
        description: v.description,
        category: v.category,
        skills: v.skills,
        maxBudget,
        openingOffer,
        commissionBps: DEFAULT_COMMISSION_BPS,
        milestones: milestones as never,
        policy: policy as never,
        privateEval: privateEval as never,
      },
    })
    const contract = await tx.contract.create({ data: { taskId: task.id, state: 'published' } })
    await tx.ledgerEntry.create({
      data: {
        clientId: user.id,
        contractId: contract.id,
        kind: 'deposit',
        amount: maxBudget,
        note: 'Escrow deposit: maximum authorized budget (simulated)',
        provider: 'ledger',
      },
    })
    await tx.agentLog.createMany({
      data: [
        {
          taskId: task.id, type: 'discovery', brain: 'rules',
          text: `Task received. Category: ${CATEGORY_LABELS[v.category]}. Market benchmark for comparable work is about ${formatUSD(CATEGORY_BENCHMARK[v.category])}. Acceptance requirements: ${requirements.length}.`,
        },
        {
          taskId: task.id, type: 'offer', brain: 'rules',
          text:
            opening.source === 'client' 
                ? `Published the task with a starting price of ${formatUSD(openingOffer)}, as requested by the client (my own recommendation was ${formatUSD(opening.recommended)}), together with the full deliverables and acceptance terms.`
                : `Published the task with an opening offer of ${formatUSD(openingOffer)}, set below the market benchmark to leave room to negotiate, together with the full deliverables and acceptance terms.`,
        },
      ],
    })
    return task.id
  })

  redirect(`/client/tasks/${taskId}`)
}

/** "Remove task": cancels an unassigned task and refunds the deposit. History is kept. */
export async function deleteTaskAction(taskId: string): Promise<{ error: string } | undefined> {
  const user = await requireRole('client')

  const task = await db.task.findFirst({
    where: { id: taskId, clientId: user.id }, // ownership check
    select: { id: true, contract: { select: { id: true } } },
  })
  if (!task?.contract) return { error: 'Task not found.' }
  const contractId = task.contract.id

  try {
    await db.$transaction(async (tx) => {
      // Atomic gate: succeeds only if no freelancer is assigned and the task is still open.
      const gate = await tx.contract.updateMany({
        where: { id: contractId, freelancerId: null, state: { in: ['published', 'negotiating'] } },
        data: { state: 'cancelled' },
      })
      if (gate.count !== 1) throw new Error('NOT_REMOVABLE')

      await tx.negotiation.updateMany({
        where: { taskId, status: 'open' },
        data: { status: 'expired' },
      })

      const sums = await tx.ledgerEntry.groupBy({
        by: ['kind'],
        where: { contractId },
        _sum: { amount: true },
      })
      const total = (k: string) => sums.find((s) => s.kind === k)?._sum.amount ?? 0
      const refundable = total('deposit') - total('refund-client')
      if (refundable > 0) {
        await tx.ledgerEntry.create({
          data: {
            clientId: user.id,
            contractId,
            kind: 'refund-client',
            amount: refundable,
            note: 'Task removed by client: full deposit refunded (simulated)',
            provider: 'ledger',
          },
        })
      }

      await tx.agentLog.create({
        data: { taskId, type: 'monitoring', brain: 'rules', text: 'Task removed by the client before any freelancer was engaged. Deposit refunded and open negotiations closed.' },
      })
    })
  } catch (e) {
    if (e instanceof Error && e.message === 'NOT_REMOVABLE') {
      return { error: 'This task already has a freelancer or is no longer open, so it cannot be removed.' }
    }
    throw e
  }

  redirect('/client')
}

/** Deletes a CANCELLED task from the client's view. Rows stay for the money audit trail. */
export async function deleteCancelledTaskAction(taskId: string): Promise<{ error: string } | undefined> {
  const user = await requireRole('client')

  // One conditional update is the gate: owner only, cancelled only, not already hidden.
  const res = await db.task.updateMany({
    where: { id: taskId, clientId: user.id, hiddenAt: null, contract: { state: 'cancelled' } },
    data: { hiddenAt: new Date() },
  })
  if (res.count !== 1) return { error: 'Only cancelled tasks can be deleted.' }

  redirect('/client')
}