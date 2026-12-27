'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

export function NavLinks({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname()
  // The most specific matching link is the active one.
  const best = links
    .filter((l) => path === l.href || path.startsWith(l.href + '/'))
    .sort((a, b) => b.href.length - a.href.length)[0]

  return (
    <nav className="flex gap-1">
      {links.map((l) => (
        <Link key={l.href} href={l.href}
          className={`rounded-md px-3 py-1.5 text-sm transition ${l.href === best?.href ? 'bg-ink-700 text-snow' : 'text-mist hover:text-snow'}`}>
          {l.label}
        </Link>
      ))}
    </nav>
  )
}