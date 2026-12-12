import NextAuth from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { db } from '@/server/db'
import { isDemoMode } from '@/server/env'
import type { Role } from '@/domain/types'

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: 'jwt', maxAge: 60 * 60 * 24 * 7 },
  pages: { signIn: '/login' },
  providers: [
    // Real accounts: email + password.
    Credentials({
      id: 'credentials',
      name: 'Email and password',
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const parsed = LoginSchema.safeParse(raw)
        if (!parsed.success) return null

        const user = await db.user.findUnique({
          where: { email: parsed.data.email.toLowerCase() },
        })
        // Seeded demo users have no password hash, so they can never pass this check.
        if (!user?.passwordHash) return null

        const ok = await bcrypt.compare(parsed.data.password, user.passwordHash)
        if (!ok) return null

        return { id: user.id, name: user.name, email: user.email, role: user.role as Role }
      },
    }),

    // Demo accounts: one click, no password. Only works when DEMO_MODE=true,
    // and only for the seeded @bidpilot.demo users.
    Credentials({
      id: 'demo',
      name: 'Demo account',
      credentials: { userId: {} },
      async authorize(raw) {
        if (!isDemoMode) return null
        const userId = String(raw?.userId ?? '')
        const user = await db.user.findUnique({ where: { id: userId } })
        if (!user || !user.email.endsWith('@bidpilot.demo')) return null
        return { id: user.id, name: user.name, email: user.email, role: user.role as Role }
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id
        token.role = user.role
      }
      return token
    },
    session({ session, token }) {
      session.user.id = token.id as string
      session.user.role = token.role as Role
      return session
    },
  },
})