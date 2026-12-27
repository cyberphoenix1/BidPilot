import Link from 'next/link'
import { requireUser } from '@/server/authz'
import { db } from '@/server/db'
import { logoutAction } from '@/server/actions/auth'
import { NavLinks } from '@/components/NavLinks'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser()

  let links: { href: string; label: string }[] = []
  if (user.role === 'client') {
    links = [{ href: '/client', label: 'Dashboard' }, { href: '/client/finance', label: 'Finance' }]
  } else if (user.role === 'freelancer') {
    const profile = await db.freelancerProfile.findUnique({ where: { userId: user.id }, select: { id: true } })
    links = [{ href: '/freelancer', label: 'Marketplace' }]
    if (profile) links.push({ href: `/freelancers/${profile.id}`, label: 'My profile' })
  } else {
    links = [{ href: '/reviewer', label: 'Disputes' }]
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-ink-900">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-5">
            <Link href={`/${user.role}`} className="text-lg font-semibold">
              Bid<span className="text-electric-soft">Pilot</span>
            </Link>
            <NavLinks links={links} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-mist">
              {user.name}{' '}
              <span className="rounded bg-ink-700 px-1.5 py-0.5 text-xs">{user.role}</span>
            </span>
            <form action={logoutAction}>
              <button className="rounded-md border border-line px-3 py-1.5 text-xs hover:bg-ink-800">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  )
}