import { RegisterForm } from '@/components/AuthForms'

export default function RegisterPage() {
  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-sm space-y-6 rounded-xl border border-line bg-ink-900 p-6">
        <div className="space-y-1">
          <p className="text-xs font-medium text-mist">
            Bid<span className="text-mint">Pilot</span>
          </p>
          <h1 className="text-xl font-semibold">Create your account</h1>
        </div>
        <RegisterForm />
      </div>
    </main>
  )
}