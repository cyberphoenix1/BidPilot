import { z } from 'zod'

export const SubmissionInputSchema = z.object({
  url: z
    .string()
    .trim()
    .max(500, 'The link is too long')
    .url('Enter a valid link')
    .refine((u) => u.startsWith('https://'), 'The link must start with https://'),
  note: z.string().trim().max(1000, 'Notes are limited to 1000 characters'),
})

export type SubmissionInput = z.infer<typeof SubmissionInputSchema>