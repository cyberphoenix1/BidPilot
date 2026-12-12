import type { ContractState } from './types'

export type ContractEvent =
  | 'FUND'
  | 'PUBLISH'
  | 'OPEN_NEGOTIATION'        // first proposal arrives
  | 'NEGOTIATIONS_EXHAUSTED'  // every open negotiation ended without a deal
  | 'AGREE'                   // price agreed, policy locked, funds reserved
  | 'START_WORK'
  | 'SUBMIT'
  | 'BEGIN_EVALUATION'
  | 'EVALUATION_COMPLETE'     // review window opens
  | 'APPROVE'
  | 'AUTO_RELEASE'            // review window passed with no response
  | 'REQUEST_REVISION'
  | 'RAISE_DISPUTE'
  | 'RESOLVE_RELEASE'         // reviewer: pay the freelancer
  | 'RESOLVE_SPLIT'           // reviewer: partial payment
  | 'RESOLVE_REFUND'          // reviewer: refund the client
  | 'CANCEL'                  // client withdraws, only before any agreement
  | 'ABANDON'                 // freelancer walks away after agreeing

/** Every legal move. Anything not listed here is impossible. */
export const TRANSITIONS: Record<ContractState, Partial<Record<ContractEvent, ContractState>>> = {
  draft: { FUND: 'funded', CANCEL: 'cancelled' },
  funded: { PUBLISH: 'published', CANCEL: 'cancelled' },
  published: { OPEN_NEGOTIATION: 'negotiating', CANCEL: 'cancelled' },
  negotiating: { AGREE: 'agreed', NEGOTIATIONS_EXHAUSTED: 'published', CANCEL: 'cancelled' },
  agreed: { START_WORK: 'in-progress', ABANDON: 'refunded' },
  'in-progress': { SUBMIT: 'submitted', ABANDON: 'refunded' },
  submitted: { BEGIN_EVALUATION: 'evaluating' },
  evaluating: { EVALUATION_COMPLETE: 'in-review' },
  'in-review': {
    APPROVE: 'settled',
    AUTO_RELEASE: 'settled',
    REQUEST_REVISION: 'revision-requested',
    RAISE_DISPUTE: 'disputed',
  },
  'revision-requested': { SUBMIT: 'submitted', ABANDON: 'refunded' },
  disputed: { RESOLVE_RELEASE: 'settled', RESOLVE_SPLIT: 'settled', RESOLVE_REFUND: 'refunded' },
  settled: {},
  refunded: {},
  cancelled: {},
}

export interface TransitionContext {
  now?: Date
  reviewDeadline?: Date | null
  revisionsUsed?: number
  allowedRevisions?: number
  agreedPrice?: number          // cents
  maxBudget?: number            // cents
  freelancerAssigned?: boolean
}

export class InvalidTransition extends Error {
  reason: 'NO_EDGE' | 'GUARD'
  constructor(from: ContractState, event: ContractEvent, reason: 'NO_EDGE' | 'GUARD', detail?: string) {
    super(
      reason === 'NO_EDGE'
        ? `Event ${event} is not allowed while the contract is "${from}"`
        : `Event ${event} was refused: ${detail}`,
    )
    this.name = 'InvalidTransition'
    this.reason = reason
  }
}

const TERMINAL: ContractState[] = ['settled', 'refunded', 'cancelled']
export const isTerminal = (s: ContractState) => TERMINAL.includes(s)

export function allowedEvents(from: ContractState): ContractEvent[] {
  return Object.keys(TRANSITIONS[from]) as ContractEvent[]
}

function windowOpen(ctx: TransitionContext): boolean {
  const now = ctx.now ?? new Date()
  return !!ctx.reviewDeadline && now.getTime() <= ctx.reviewDeadline.getTime()
}

function checkGuards(from: ContractState, event: ContractEvent, ctx: TransitionContext): void {
  const refuse = (detail: string): never => {
    throw new InvalidTransition(from, event, 'GUARD', detail)
  }

  switch (event) {
    case 'AGREE': {
      const { agreedPrice, maxBudget } = ctx
      if (agreedPrice === undefined || !Number.isInteger(agreedPrice) || agreedPrice <= 0) {
        refuse('an agreed price (whole cents) is required')
      }
      if (maxBudget === undefined) refuse('the authorized budget is required')
      if (agreedPrice! > maxBudget!) refuse('the agreed price exceeds the authorized budget')
      break
    }
    case 'CANCEL':
      if (ctx.freelancerAssigned) refuse('a freelancer is already assigned')
      break
    case 'APPROVE':
    case 'RAISE_DISPUTE':
      if (!windowOpen(ctx)) refuse('the client review window has closed')
      break
    case 'REQUEST_REVISION':
      if (!windowOpen(ctx)) refuse('the client review window has closed')
      if ((ctx.revisionsUsed ?? 0) >= (ctx.allowedRevisions ?? 0)) {
        refuse('no revisions remain under the agreed terms')
      }
      break
    case 'AUTO_RELEASE':
      if (windowOpen(ctx)) refuse('the review window is still open')
      if (!ctx.reviewDeadline) refuse('no review deadline is set')
      break
  }
}

/** Returns the next state, or throws InvalidTransition. */
export function nextState(
  from: ContractState,
  event: ContractEvent,
  ctx: TransitionContext = {},
): ContractState {
  const to = TRANSITIONS[from][event]
  if (!to) throw new InvalidTransition(from, event, 'NO_EDGE')
  checkGuards(from, event, ctx)
  return to
}