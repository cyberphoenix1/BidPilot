import { z } from 'zod'

export const ProfileSchema = z.object({
  headline: z.string().trim().min(5, 'Write a short headline (at least 5 characters)').max(120, 'The headline is limited to 120 characters'),
  skills: z
    .array(z.string().trim().min(1).max(40, 'Each skill is limited to 40 characters'))
    .min(1, 'Add at least one skill')
    .max(15, 'Up to 15 skills'),
})