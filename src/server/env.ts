import 'server-only'
import { z } from 'zod'

const emptyToUndefined = (v: unknown) => (v === '' ? undefined : v)

const schema = z
  .object({
    DATABASE_URL: z.string().url(),
    AUTH_SECRET: z.string().min(32),
    CRON_SECRET: z.string().min(16),

    // 'rules' = free, deterministic. 'llm' = any OpenAI-compatible endpoint (Gemini for now).
    NEGOTIATION_BRAIN: z.enum(['rules', 'llm']).default('rules'),
    LLM_BASE_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
    LLM_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
    LLM_MODEL: z.preprocess(emptyToUndefined, z.string().optional()),
    LLM_DAILY_CALL_CAP: z.coerce.number().int().positive().default(120),

    ESCROW_PROVIDER: z.enum(['ledger', 'onchain']).default('ledger'),
    DEMO_MODE: z.enum(['true', 'false']).default('false'),
  })
  .refine((e) => e.NEGOTIATION_BRAIN !== 'llm' || (!!e.LLM_BASE_URL && !!e.LLM_MODEL), {
    message: 'LLM_BASE_URL and LLM_MODEL are required when NEGOTIATION_BRAIN=llm',
  })

export const env = schema.parse(process.env)
export const isDemoMode = env.DEMO_MODE === 'true'