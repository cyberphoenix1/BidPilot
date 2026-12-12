import 'server-only'
import type { Prisma } from '../../generated/prisma/client'
import { db } from '@/server/db'
import { nextState, type ContractEvent, type TransitionContext } from '@/domain/stateMachine'
import type { ContractState } from '@/domain/types'
import type { Tx } from '@/server/escrow/ledger'

export class ConcurrencyError extends Error {
  constructor() {
    super('The contract changed while this action was running. Please retry.')
    this.name = 'ConcurrencyError'
  }
}

export interface LoadedContract {
  id: string
  state: ContractState
  freelancerId: string | null
  task: { id: string; clientId: string; maxBudget: number; commissionBps: number }
}

export interface EventOptions {
  /** Extra guard inputs, e.g. the agreed price for AGREE. */
  ctx?: TransitionContext
  /** Extra columns to write together with the state change. */
  data?: Prisma.ContractUncheckedUpdateManyInput
  /** Side effects (money, logs) that run inside the same transaction. */
  effect?: (tx: Tx, contract: LoadedContract) => Promise<void>
}

/** Interactive transactions default to 5s, which is tight on a cold serverless database. */
export const TX_OPTIONS = { maxWait: 10_000, timeout: 20_000 } as const

/**
 * Applies one event. Must be called inside a transaction.
 * 1. validates the move with the state machine
 * 2. claims the transition with a conditional update (loser of a race fails cleanly)
 * 3. runs the effect (escrow movements, logs). Any failure rolls back everything.
 */
export async function runEvent(
  tx: Tx,
  contractId: string,
  event: ContractEvent,
  opts: EventOptions = {},
): Promise<{ from: ContractState; to: ContractState }> {
  const c = await tx.contract.findUnique({
    where: { id: contractId },
    select: {
      id: true,
      state: true,
      freelancerId: true,
      revisionsUsed: true,
      reviewDeadline: true,
      lockedPolicy: true,
      task: { select: { id: true, clientId: true, maxBudget: true, commissionBps: true, policy: true } },
    },
  })
  if (!c) throw new Error(`Contract ${contractId} not found`)

  const from = c.state as ContractState
  // Once a policy is locked, only the locked copy counts.
  const policy = (c.lockedPolicy ?? c.task.policy) as { allowedRevisions?: number }

  const ctx: TransitionContext = {
    now: new Date(),
    reviewDeadline: c.reviewDeadline,
    revisionsUsed: c.revisionsUsed,
    allowedRevisions: policy.allowedRevisions ?? 0,
    maxBudget: c.task.maxBudget,
    freelancerAssigned: c.freelancerId !== null,
    ...opts.ctx,
  }

  const to = nextState(from, event, ctx)

  const claimed = await tx.contract.updateMany({
    where: { id: contractId, state: from },
    data: { ...opts.data, state: to },
  })
  if (claimed.count !== 1) throw new ConcurrencyError()

  if (opts.effect) {
    await opts.effect(tx, {
      id: c.id,
      state: from,
      freelancerId: c.freelancerId,
      task: { id: c.task.id, clientId: c.task.clientId, maxBudget: c.task.maxBudget, commissionBps: c.task.commissionBps },
    })
  }

  return { from, to }
}

/** Convenience wrapper when you are not already inside a transaction. */
export function applyEvent(contractId: string, event: ContractEvent, opts: EventOptions = {}) {
  return db.$transaction((tx) => runEvent(tx, contractId, event, opts), TX_OPTIONS)
}