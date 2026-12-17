import 'server-only'
import { env } from '@/server/env'
import { createLlmBrain } from './llmBrain'
import { rulesBrain } from './rulesBrain'
import { decideWithFallback } from './fallback'
import { reserveLlmCall, recordLlmUsage } from './usage'
import type { BrainInput } from './types'

// Usage is counted per provider (by hostname), so switching providers later gets a fresh counter.
const provider = env.LLM_BASE_URL ? new URL(env.LLM_BASE_URL).hostname : 'none'

const llm =
  env.NEGOTIATION_BRAIN === 'llm'
    ? createLlmBrain(
        { baseUrl: env.LLM_BASE_URL!, apiKey: env.LLM_API_KEY, model: env.LLM_MODEL! },
        {
          beforeCall: () => reserveLlmCall(provider, env.LLM_DAILY_CALL_CAP),
          afterCall: (u) => recordLlmUsage(provider, u),
        },
      )
    : null

/** The agent's single entry point. Step 8's negotiation actions call this. */
export const runAgentTurn = (input: BrainInput) => decideWithFallback(llm, rulesBrain, input)