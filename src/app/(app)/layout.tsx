import Link from 'next/link'
import { requireUser } from '@/server/authz'
import { logoutAction } from '@/server/actions/auth'
import { DemoSwitcher } from '@/components/DemoSwitcher'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser()

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-ink-900">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link href="/dashboard" className="text-lg font-semibold">
            Bid<span className="text-mint">Pilot</span>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <DemoSwitcher compact />
            <span className="text-sm text-mist">
              {user.name}{' '}
              <span className="rounded-full border border-mint/30 bg-mint/10 px-2 py-0.5 text-xs font-medium text-mint">
                {user.role}
              </span>
            </span>
            <form action={logoutAction}>
              <button className="rounded-md border border-line px-3 py-1.5 text-xs transition hover:border-mint/50 hover:bg-ink-800 hover:text-mint">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  )
}