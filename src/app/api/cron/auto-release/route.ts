import { timingSafeEqual } from 'node:crypto'
import { env } from '@/server/env'
import { releaseDueContracts } from '@/server/lifecycle'

function authorized(header: string | null): boolean {
  if (!header) return false
  const a = Buffer.from(header)
  const b = Buffer.from(`Bearer ${env.CRON_SECRET}`)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** Releases payment for every contract whose 48-hour review window has passed. */
export async function GET(req: Request) {
  if (!authorized(req.headers.get('authorization'))) return new Response('Unauthorized', { status: 401 })
  return Response.json({ released: await releaseDueContracts() })
}