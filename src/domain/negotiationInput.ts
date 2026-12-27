import { z } from 'zod'

const dollars = z
  .number()
  .int('Use whole dollars')
  .min(5, 'The minimum price is $5')
  .max(100000, 'The maximum price is $100,000')

const text = z.string().trim().max(1000, 'Messages are limited to 1000 characters')

export const ProposalSchema = z.object({ priceUsd: dollars, message: text })

export const RespondSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('accept') }),
  z.object({ kind: z.literal('reject'), message: text.optional() }),
  // priceUsd may be omitted only when answering a justification request (the price then stays the same).
  z.object({ kind: z.literal('counter'), priceUsd: dollars.optional(), message: text.optional() }),
])