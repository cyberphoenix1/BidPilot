'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { loginAction, registerAction } from '@/server/actions/auth'

const input =
  'w-full rounded-md border border-line bg-ink-800 px-3 py-2 text-sm text-snow outline-none focus:border-electric-soft'
const button =
  'w-full rounded-md bg-electric px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50'

export function LoginForm() {
  const [error, action, pending] = useActionState(loginAction, undefined)
  return (
    <form action={action} className="space-y-3">
      <input name="email" type="email" placeholder="Email" required className={input} />
      <input name="password" type="password" placeholder="Password" required className={input} />
      {error && <p className="text-sm text-rose">{error}</p>}
      <button disabled={pending} className={button}>
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
      <p className="text-center text-sm text-mist">
        No account? <Link href="/register" className="text-electric-soft hover:underline">Register</Link>
      </p>
    </form>
  )
}

export function RegisterForm() {
  const [error, action, pending] = useActionState(registerAction, undefined)
  return (
    <form action={action} className="space-y-3">
      <input name="name" placeholder="Full name" required className={input} />
      <input name="email" type="email" placeholder="Email" required className={input} />
      <input name="password" type="password" placeholder="Password (8+ characters)" required className={input} />
      <select name="role" defaultValue="client" className={input}>
        <option value="client">I want to hire (client)</option>
        <option value="freelancer">I want to work (freelancer)</option>
      </select>
      {error && <p className="text-sm text-rose">{error}</p>}
      <button disabled={pending} className={button}>
        {pending ? 'Creating account…' : 'Create account'}
      </button>
      <p className="text-center text-sm text-mist">
        Have an account? <Link href="/login" className="text-electric-soft hover:underline">Sign in</Link>
      </p>
    </form>
  )
}