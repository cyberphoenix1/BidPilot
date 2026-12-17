import 'server-only'
import { db } from '@/server/db'
import { LlmQuotaError } from './llmBrain'

const today = () => new Date().toISOString().slice(0, 10) // UTC day

/** Counts one call and throws if the daily cap is already used up. */
export async function reserveLlmCall(provider: string, cap: number): Promise<void> {
  const rows = await db.$queryRaw<{ calls: number }[]>`
    INSERT INTO "LlmUsage" ("day", "provider", "calls")
    VALUES (${today()}, ${provider}, 1)
    ON CONFLICT ("day", "provider")
    DO UPDATE SET "calls" = "LlmUsage"."calls" + 1
    WHERE "LlmUsage"."calls" < ${cap}
    RETURNING "calls"`
  if (rows.length === 0) throw new LlmQuotaError(`daily call cap of ${cap} reached for ${provider}`)
}

export async function recordLlmUsage(
  provider: string,
  usage: { promptTokens: number; completionTokens: number },
): Promise<void> {
  await db.llmUsage
    .update({
      where: { day_provider: { day: today(), provider } },
      data: {
        promptTokens: { increment: usage.promptTokens },
        completionTokens: { increment: usage.completionTokens },
      },
    })
    .catch(() => {}) // bookkeeping must never break a negotiation
}