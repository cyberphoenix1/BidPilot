import { isDemoMode } from '@/server/env'
import { demoLoginAction } from '@/server/actions/auth'

const DEMO_USERS = [
  { id: 'user_acme', label: 'Acme (client)' },
  { id: 'user_alex', label: 'Alex (freelancer)' },
  { id: 'user_sam', label: 'Sam (freelancer)' },
  { id: 'user_priya', label: 'Priya (freelancer)' },
  { id: 'user_reviewer', label: 'Jordan (reviewer)' },
]

export function DemoSwitcher({ compact = false }: { compact?: boolean }) {
  if (!isDemoMode) return null
  return (
    <div className={compact ? 'flex flex-wrap items-center gap-2' : 'space-y-2'}>
      <p className="text-xs uppercase tracking-wider text-mist">Demo accounts</p>
      <div className="flex flex-wrap gap-2">
        {DEMO_USERS.map((u) => (
          <form key={u.id} action={demoLoginAction}>
            <input type="hidden" name="userId" value={u.id} />
            <button className="rounded-md border border-line bg-ink-800 px-3 py-1.5 text-xs text-snow transition hover:border-mint/50 hover:bg-ink-700 hover:text-mint">
              {u.label}
            </button>
          </form>
        ))}
      </div>
    </div>
  )
}