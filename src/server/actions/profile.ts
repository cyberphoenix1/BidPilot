'use server'

import { revalidatePath } from 'next/cache'
import { requireRole } from '@/server/authz'
import { db } from '@/server/db'
import { rateLimit, limitMessage } from '@/server/rateLimit'
import { ProfileSchema } from '@/domain/profileInput'

export async function updateProfileAction(input: unknown): Promise<{ ok: true } | { error: string }> {
  const user = await requireRole('freelancer')
  const rl = await rateLimit('profile-edit', user.id, 20, 3600)
  if (!rl.ok) return { error: limitMessage(rl) }

  const parsed = ProfileSchema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0].message }

  const profile = await db.freelancerProfile.update({
    where: { userId: user.id }, // only your own profile
    data: { headline: parsed.data.headline, skills: [...new Set(parsed.data.skills)] },
    select: { id: true },
  })
  revalidatePath(`/freelancers/${profile.id}`)
  return { ok: true }
}