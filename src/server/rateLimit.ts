import 'server-only'
import { headers } from 'next/headers'
import { db } from '@/server/db'

export interface LimitResult {
  ok: boolean
  retryAfterSec: number
}

/** Fixed-window counter in Postgres. `name:id` is the key, e.g. "login-ip:1.2.3.4". */
export async function rateLimit(name: string, id: string, limit: number, windowSec: number): Promise<LimitResult> {
  const nowSec = Math.floor(Date.now() / 1000)
  const bucket = Math.floor(nowSec / windowSec)
  const key = `${name}:${id}`.slice(0, 200)

  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "bucket", "count") VALUES (${key}, ${bucket}, 1)
    ON CONFLICT ("key", "bucket") DO UPDATE SET "count" = "RateLimit"."count" + 1
    RETURNING "count"`

  // Housekeeping: about 1 call in 100 clears old rows.
  if (Math.random() < 0.01) {
    void db.$executeRaw`DELETE FROM "RateLimit" WHERE "createdAt" < now() - interval '2 days'`.catch(() => {})
  }

  return { ok: Number(rows[0].count) <= limit, retryAfterSec: (bucket + 1) * windowSec - nowSec }
}

export function limitMessage(r: LimitResult): string {
  const mins = Math.ceil(r.retryAfterSec / 60)
  return `Too many attempts. Please try again in ${mins <= 1 ? 'a minute' : `${mins} minutes`}.`
}

/** Behind a trusted proxy (like Vercel) x-forwarded-for is reliable. Elsewhere it can be spoofed. */
export async function clientIp(): Promise<string> {
  const h = await headers()
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'local'
}