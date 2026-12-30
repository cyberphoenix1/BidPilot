import 'server-only'
import { ZodError } from 'zod'
import { NegotiationError } from '@/server/negotiation'
import { DisputeError } from '@/domain/dispute'
import { EvaluationError } from '@/domain/evaluation'
import { EscrowError } from '@/domain/escrow'
import { InvalidTransition } from '@/domain/stateMachine'
import { ConcurrencyError } from '@/server/contracts'
import { ForbiddenError } from '@/server/access'

/** Known failures become user-facing text. Anything unexpected is rethrown (and logged by Next). */
export function toActionError(e: unknown): string {
  if (e instanceof ForbiddenError) return 'Not found.'  
  if (e instanceof NegotiationError || e instanceof DisputeError || e instanceof EvaluationError) return e.message
  if (e instanceof ZodError) return e.issues[0]?.message ?? 'Some of the details are not valid.'
  // These messages can contain private amounts (budget, limits). Never show them.
  if (e instanceof EscrowError) return 'This deal could not be completed. Please try again.'
  if (e instanceof InvalidTransition || e instanceof ConcurrencyError) {
    return 'This is no longer possible. The task may have changed, so please refresh the page.'
  }
  throw e
}