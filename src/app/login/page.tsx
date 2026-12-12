import { LoginForm } from '@/components/AuthForms'
import { DemoSwitcher } from '@/components/DemoSwitcher'

export default function LoginPage() {
  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-sm space-y-6 rounded-xl border border-line bg-ink-900 p-6">
        <h1 className="text-xl font-semibold">
          Sign in to Bid<span className="text-mint">Pilot</span>
        </h1>
        <LoginForm />
        <DemoSwitcher />
      </div>
    </main>
  )
}