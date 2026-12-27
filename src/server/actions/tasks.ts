'use server'

import { redirect } from 'next/navigation'
import { requireRole } from '@/server/authz'
import { db } from '@/server/db'
import { TaskInputSchema, CATEGORY_LABELS } from '@/domain/taskInput'
import { resolveOpeningOffer, CATEGORY_BENCHMARK, DEFAULT_COMMISSION_BPS } from '@/domain/pricing'
import { formatUSD, toCents } from '@/domain/money'
import { planDeposit, planRefundAll } from '@/domain/escrow'
import { InvalidTransition } from '@/domain/stateMachine'
import { runEvent, ConcurrencyError, TX_OPTIONS } from '@/server/contracts'
import { ledgerEscrow } from '@/server/escrow/ledger'
import type { ContractualPolicy, Milestone, PrivateEvalConfig } from '@/domain/types'
import { rateLimit, limitMessage } from '@/server/rateLimit'

const DEFAULT_EVALUATOR_PROMPT =
  'Verify each requirement against the submission using the supplied checks. Report evidence for every item. Do not introduce requirements that are not in the locked policy.'

export async function createTaskAction(input: unknown): Promise<{ error: string } | undefined> {
  const user = await requireRole('client')
  const rl = await rateLimit('task-create', user.id, 20, 3600)
  if (!rl.ok) return { error: limitMessage(rl) }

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
    const contract = await tx.contract.create({ data: { taskId: task.id, state: 'draft' } })

    // draft -> funded: the deposit and the state change happen together or not at all.
    await runEvent(tx, contract.id, 'FUND', {
      effect: (t, c) =>
        ledgerEscrow.append(
          t,
          { clientId: user.id, contractId: c.id },
          planDeposit(maxBudget, 'Escrow deposit: maximum authorized budget (simulated)'),
        ),
    })
    // funded -> published
    await runEvent(tx, contract.id, 'PUBLISH')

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
  }, TX_OPTIONS)

  redirect(`/client/tasks/${taskId}`)
}

/** "Remove task" = cancel: allowed only before any agreement; refunds the deposit. History is kept. */
export async function deleteTaskAction(taskId: string): Promise<{ error: string } | undefined> {
  const user = await requireRole('client')

  const task = await db.task.findFirst({
    where: { id: taskId, clientId: user.id, hiddenAt: null }, // ownership check
    select: { id: true, contract: { select: { id: true } } },
  })
  if (!task?.contract) return { error: 'Task not found.' }
  const contractId = task.contract.id

  try {
    await db.$transaction(async (tx) => {
      await runEvent(tx, contractId, 'CANCEL', {
        effect: async (t, c) => {
          const summary = await ledgerEscrow.summary(t, c.id)
          await ledgerEscrow.append(
            t,
            { clientId: user.id, contractId: c.id },
            planRefundAll(summary, 'Task cancelled by client: full deposit refunded (simulated)'),
          )
          await t.negotiation.updateMany({
            where: { taskId: c.task.id, status: 'open' },
            data: { status: 'expired' },
          })
          await t.agentLog.create({
            data: {
              taskId: c.task.id, type: 'monitoring', brain: 'rules',
              text: 'Task cancelled by the client before any freelancer was engaged. Deposit refunded and open negotiations closed.',
            },
          })
        },
      })
    }, TX_OPTIONS)
  } catch (e) {
    if (e instanceof InvalidTransition || e instanceof ConcurrencyError) {
      return { error: 'This task already has a freelancer or is no longer open, so it cannot be removed.' }
    }
    throw e
  }

  redirect('/client')
}

/** Deletes a CANCELLED task from the client's view. Rows stay for the money audit trail. */
export async function deleteCancelledTaskAction(taskId: string): Promise<{ error: string } | undefined> {
  const user = await requireRole('client')

  const res = await db.task.updateMany({
    where: { id: taskId, clientId: user.id, hiddenAt: null, contract: { state: 'cancelled' } },
    data: { hiddenAt: new Date() },
  })
  if (res.count !== 1) return { error: 'Only cancelled tasks can be deleted.' }

  redirect('/client')
}