import { z } from 'zod'
import type { TaskCategory } from './types'

export const CATEGORIES = [
  'web-development', 'design', 'copywriting', 'data', 'mobile',
] as const satisfies readonly TaskCategory[]

export const CATEGORY_LABELS: Record<TaskCategory, string> = {
  'web-development': 'Web development',
  design: 'Design',
  copywriting: 'Copywriting',
  data: 'Data',
  mobile: 'Mobile',
}

export const REQUIREMENT_CATEGORIES = ['functional', 'visual', 'technical', 'performance'] as const

const RequirementInput = z.object({
  title: z.string().trim().min(3, 'Each requirement needs a title (3+ characters)').max(100, 'Requirement titles are limited to 100 characters'),
  category: z.enum(REQUIREMENT_CATEGORIES),
  expected: z.string().trim().min(5, 'Describe what a pass looks like for each requirement').max(400, 'Expected results are limited to 400 characters'),
  mandatory: z.boolean(),
})

const MilestoneInput = z.object({
  title: z.string().trim().min(2, 'Each milestone needs a title').max(80, 'Milestone titles are limited to 80 characters'),
  percentOfPayment: z.number().int('Milestone percentages must be whole numbers').min(1, 'Each milestone must be at least 1%').max(100, 'A milestone cannot exceed 100%'),
  dueInDays: z.number().int('Due days must be a whole number').min(1, 'Each milestone must be due in at least 1 day').max(365, 'Milestones must be due within a year'),
})

export const TaskInputSchema = z
  .object({
    title: z.string().trim().min(5, 'Title must be at least 5 characters').max(120, 'Title is limited to 120 characters'),
    description: z.string().trim().min(20, 'Description must be at least 20 characters').max(4000, 'Description is limited to 4000 characters'),
    category: z.enum(CATEGORIES),
    skills: z.array(z.string().trim().min(1).max(40, 'Each skill is limited to 40 characters')).min(1, 'Add at least one required skill').max(12, 'Up to 12 skills'),
    deadlineDays: z.number().int('Deadline must be a whole number of days').min(1, 'Deadline must be at least 1 day').max(180, 'Deadline is limited to 180 days'),

    deliverables: z.array(z.string().trim().min(3).max(200, 'Each deliverable is limited to 200 characters')).min(1, 'List at least one deliverable').max(15, 'Up to 15 deliverables'),
    requirements: z.array(RequirementInput).min(1, 'Add at least one acceptance requirement').max(20, 'Up to 20 requirements'),
    references: z.array(z.string().trim().min(1).max(300, 'Each reference is limited to 300 characters')).max(10, 'Up to 10 references'),
    allowedRevisions: z.number().int('Revisions must be a whole number').min(0, 'Revisions cannot be negative').max(5, 'Up to 5 revisions'),
    evaluatorNotes: z.string().trim().max(2000, 'Evaluator notes are limited to 2000 characters'),

    maxBudgetUsd: z.number().min(10, 'Maximum budget must be at least $10').max(100000, 'Maximum budget is limited to $100,000'),
    openingOfferUsd: z.number().min(5, 'Starting price must be at least $5').optional(),
    milestones: z.array(MilestoneInput).min(1, 'Add at least one milestone').max(6, 'Up to 6 milestones'),
  })
  .superRefine((v, ctx) => {
    const total = v.milestones.reduce((sum, m) => sum + m.percentOfPayment, 0)
    if (total !== 100) {
      ctx.addIssue({
        code: 'custom',
        path: ['milestones'],
        message: `Milestone percentages add up to ${total}%. They must total 100%.`,
      })
    }
    if (v.milestones.some((m) => m.dueInDays > v.deadlineDays)) {
      ctx.addIssue({
        code: 'custom',
        path: ['milestones'],
        message: 'A milestone is due after the overall deadline.',
      })
    }
    if (v.openingOfferUsd !== undefined && v.openingOfferUsd > v.maxBudgetUsd * 0.9) {
      ctx.addIssue({
        code: 'custom',
        path: ['openingOfferUsd'],
        message: 'The starting price can be at most 90% of your maximum budget. Otherwise there is nothing left to negotiate.',
      })
    }    
  })

export type TaskInput = z.infer<typeof TaskInputSchema>