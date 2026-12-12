'use server'

import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { AuthError } from 'next-auth'
import { signIn, signOut } from '@/auth'
import { db } from '@/server/db'
import { isDemoMode } from '@/server/env'

export async function loginAction(_prev: string | undefined, formData: FormData) {
  try {
    await signIn('credentials', {
      email: String(formData.get('email') ?? ''),
      password: String(formData.get('password') ?? ''),
      redirectTo: '/dashboard',
    })
  } catch (e) {
    if (e instanceof AuthError) return 'Invalid email or password.'
    throw e // a successful sign-in throws a redirect, which must pass through
  }
}

const RegisterSchema = z.object({
  name: z.string().trim().min(2, 'Name is too short').max(80),
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
  role: z.enum(['client', 'freelancer']), // reviewers are never self-serve
})

const AVATAR_COLORS = ['#3b82f6', '#34d399', '#f59e0b', '#a78bfa', '#f43f5e']

export async function registerAction(_prev: string | undefined, formData: FormData) {
  const parsed = RegisterSchema.safeParse({
    name: formData.get('name'),
    email: formData.get('email'),
    password: formData.get('password'),
    role: formData.get('role'),
  })
  if (!parsed.success) return parsed.error.issues[0].message

  const { name, email, password, role } = parsed.data

  const existing = await db.user.findUnique({ where: { email } })
  if (existing) return 'An account with this email already exists.'

  const passwordHash = await bcrypt.hash(password, 12)

  await db.user.create({
    data: {
      name,
      email,
      role,
      passwordHash,
      // New freelancers start with an empty record: low confidence, not a bad score.
      ...(role === 'freelancer' && {
        freelancer: {
          create: {
            headline: 'New freelancer',
            avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
            skills: [],
            isSimulated: false,
          },
        },
      }),
    },
  })

  await signIn('credentials', { email, password, redirectTo: '/dashboard' })
}

export async function demoLoginAction(formData: FormData) {
  if (!isDemoMode) throw new Error('Demo mode is disabled')
  await signIn('demo', { userId: String(formData.get('userId')), redirectTo: '/dashboard' })
}

export async function logoutAction() {
  await signOut({ redirectTo: '/' })
}