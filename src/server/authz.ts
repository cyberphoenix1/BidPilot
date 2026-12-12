import 'server-only'
import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { db } from '@/server/db'
import type { Role } from '@/domain/types'

export interface SessionUser {
  id: string
  name: string
  email: string
  role: Role
}

/** Returns the logged-in user, or sends them to /login. Role comes from the DB, not the token. */
export async function requireUser(): Promise<SessionUser> {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const user = await db.user.findUnique({ where: { id: session.user.id } })
  if (!user) redirect('/login')

  return { id: user.id, name: user.name, email: user.email, role: user.role as Role }
}

/** Like requireUser, but also checks the role. Wrong role goes back to their own home. */
export async function requireRole(...allowed: Role[]): Promise<SessionUser> {
  const user = await requireUser()
  if (!allowed.includes(user.role)) redirect(`/${user.role}`)
  return user
}