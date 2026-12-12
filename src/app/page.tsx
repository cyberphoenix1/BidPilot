import Link from 'next/link'

export default function Home() {
  return (
    <main className="grid min-h-screen place-items-center px-4 text-center">
      <div className="space-y-6">
        <span className="inline-flex items-center gap-2 rounded-full border border-mint/30 bg-mint/10 px-3 py-1 text-xs font-medium text-mint">
          <span className="h-1.5 w-1.5 rounded-full bg-mint" />
          Autonomous negotiation &amp; escrow
        </span>
        <h1 className="text-4xl font-semibold">
          Bid<span className="text-mint">Pilot</span>
        </h1>
        <p className="mx-auto max-w-md text-mist">
          Give BidPilot a task and a budget. It finds the right freelancer, negotiates the best
          deal, verifies delivery, and handles settlement.
        </p>
        <div className="flex justify-center gap-3">
          <Link href="/login" className="rounded-md bg-electric px-4 py-2 text-sm font-medium text-white transition hover:opacity-90">Sign in</Link>
          <Link href="/register" className="rounded-md border border-line px-4 py-2 text-sm transition hover:border-mint/50 hover:text-mint">Register</Link>
        </div>
      </div>
    </main>
  )
}