# BidPilot

An autonomous freelance procurement, negotiation, and governed escrow platform. Give BidPilot a task specification and a private maximum budget — it sets an opening offer, negotiates with freelancers within strict budget guardrails, locks contractual acceptance criteria with a cryptographic hash, holds funds in an append-only escrow ledger, and settles payment (taking commission only on verified savings).

## Key Features & Architecture

- **Private Budget & Runtime Redaction**: Clients authorize a private `maxBudget`, optional `privateEval` guidance, and `commissionBps`. Freelancer queries and public types (`src/domain/types.public.ts`, `src/server/queries/marketplace.ts`) strip sensitive fields so freelancers never see the client's ceiling.
- **4-Step Task Wizard**: Clients define task basics, deliverables, mandatory/optional acceptance requirements, milestones, and budget/opening offer (`src/components/TaskWizard.tsx`). Publishing atomically deposits the full `maxBudget` into simulated escrow.
- **Pluggable Negotiation Engine + Safety Guard**:
  - Supports a deterministic `rules` brain (`src/server/brain/rulesBrain.ts`, `src/domain/negotiation.ts`) or an OpenAI-compatible `llm` brain (`NEGOTIATION_BRAIN=llm`) with daily call caps tracked in `LlmUsage`.
  - Every decision passes through `enforceDecision` (`src/domain/guard.ts`) to guarantee integer-cent offers stay within valid bounds and never exceed `agentCeiling` or `maxBudget`.
- **Contract State Machine & Policy Locking**: Explicit state transitions (`src/domain/stateMachine.ts`, `src/server/contracts.ts`) from `draft` → `funded` → `published` → `negotiating` → `agreed` → `in-progress` → `submitted` → `evaluating` → `in-review` → `settled` (plus `revision-requested`, `disputed`, `refunded`, and `cancelled`). On `AGREE`, `lockedPolicy` is frozen with a SHA-256 `policyHash` (`src/domain/hash.ts`).
- **Governed Escrow Ledger**: Append-only `LedgerEntry` records (`src/domain/escrow.ts`, `src/server/escrow/ledger.ts`, `src/server/governed.ts`) where balances are derived from ledger events (`deposit`, `reserve`, `unreserve`, `release-freelancer`, `release-agent`, `refund-client`, `blocked`). Agent commission (default 20% of negotiated savings) is paid only upon successful settlement.
- **Role-Based App Views**: Separate dashboards for **Clients** (`/client`), **Freelancers** (`/freelancer`), and **Reviewers** (`/reviewer`), plus one-click demo account switching when `DEMO_MODE=true`.

## Tech Stack

- **Framework**: Next.js 16 (App Router, Turbopack), React 19, TypeScript
- **Styling**: Tailwind CSS v4 (Onyx Black surfaces, Electric Indigo primary actions, Tropical Mint `#88F9C0` accents)
- **Database & ORM**: PostgreSQL with Prisma 7 (`@prisma/adapter-pg`)
- **Auth**: NextAuth v5 (`next-auth`) with email/password (`bcryptjs`) and optional demo mode
- **Validation & Testing**: Zod v4, Vitest, ESLint

## Getting Started

### 1. Prerequisites

- Node.js 20+
- A PostgreSQL database (local Postgres or Neon)

### 2. Install dependencies

```bash
npm install
```

This runs `prisma generate` via `postinstall` to generate the Prisma client into `generated/prisma`.

### 3. Configure environment variables

Copy `.env.example` to `.env.local` and fill in your values:

```bash
cp .env.example .env.local
```

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | — | PostgreSQL connection string |
| `AUTH_SECRET` | Yes | — | NextAuth secret (minimum 32 characters) |
| `CRON_SECRET` | Yes | — | Secret for scheduled/background endpoints (minimum 16 characters) |
| `NEGOTIATION_BRAIN` | No | `rules` | `'rules'` (deterministic, offline) or `'llm'` |
| `LLM_BASE_URL` | If `llm` | — | OpenAI-compatible base URL (e.g. Gemini OpenAI endpoint) |
| `LLM_API_KEY` | If `llm` | — | API key for the LLM provider |
| `LLM_MODEL` | If `llm` | — | Model identifier |
| `LLM_DAILY_CALL_CAP` | No | `120` | Max daily LLM calls tracked in `LlmUsage` |
| `ESCROW_PROVIDER` | No | `ledger` | `'ledger'` or `'onchain'` |
| `DEMO_MODE` | No | `false` | Set `'true'` to enable one-click demo account switching |

### 4. Run database migrations & seed demo data

```bash
npm run db:migrate
npm run db:seed
```

The seed script (`prisma/seed.ts`) populates:
- **Client**: `Acme Startup` (`acme@bidpilot.demo`) with a seeded landing page task (`$200` max budget, `$130` opening offer, `$200` deposited in simulated escrow)
- **Freelancers**: `Alex Morgan` (`alex@bidpilot.demo`), `Sam Okafor` (`sam@bidpilot.demo`), `Priya Nair` (`priya@bidpilot.demo`), `Diego Ramos` (`diego@bidpilot.demo`), and `Mei Tanaka` (`mei@bidpilot.demo`), each with category reputations and historical jobs
- **Reviewer**: `Jordan Lee (Reviewer)` (`reviewer@bidpilot.demo`)

### 5. Start the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). With `DEMO_MODE="true"`, you can sign in with one click on `/login` or switch accounts from the top bar.

## Scripts

### Application & Quality

- `npm run dev` — Start the Next.js development server
- `npm run build` — Build for production
- `npm run start` — Start the production server
- `npm run lint` — Run ESLint
- `npm test` — Run the Vitest unit test suite (`src/domain/*.test.ts`)
- `npm run test:watch` — Run Vitest in watch mode

### Database (Prisma)

- `npm run db:migrate` — Run `prisma migrate dev`
- `npm run db:seed` — Seed demo users, reputation histories, and sample task
- `npm run db:reset` — Reset and re-migrate the database
- `npm run db:studio` — Open Prisma Studio

### Utility & Verification Scripts

Run with `tsx` (reads `.env.local`):

- `npx tsx scripts/negotiate-demo.ts` — Simulate multi-round agent negotiations against the seeded freelancers using the rules engine and guard
- `npx tsx scripts/verify-ledger.ts` — Validate append-only escrow ledger invariants across all contracts in the database
- `npx tsx scripts/llm-smoke.ts` — Smoke-test the configured `LLM_BASE_URL` / `LLM_MODEL` / `LLM_API_KEY` JSON negotiation response

## Project Structure

```text
prisma/
  schema.prisma        # Data model (Users, Freelancers, Tasks, Contracts, Negotiations, Ledger, AgentLog)
  seed.ts              # Demo dataset seeder
scripts/
  negotiate-demo.ts    # CLI negotiation simulator against seeded freelancers
  verify-ledger.ts     # Ledger invariant checker
  llm-smoke.ts         # LLM endpoint connectivity & JSON smoke test
src/
  app/                 # Next.js App Router pages & layouts (/client, /freelancer, /reviewer, /login, /register)
  components/          # UI components (TaskWizard, TaskTerms, StatusTimeline, StatusBadge, DemoSwitcher, AuthForms)
  domain/              # Pure business logic & unit tests (money, pricing, guard, negotiation, stateMachine, escrow, hash, reputation)
  server/              # Authz, server actions, queries, contract runner, governed escrow ledger, brain adapters
  lib/                 # Formatting helpers
```

## Implementation Status

- **Implemented end-to-end**: Authentication & demo account switching, 4-step task creation wizard with escrow deposit, client dashboard & task detail view (agent activity feed, locked terms preview, task cancellation/deletion), freelancer marketplace & task listing view, reviewer queue overview, and the underlying domain + server engines for negotiation, contract lifecycle transitions, governed escrow ledger, and reputation scoring.
- **In progress**: Interactive UI flows for live freelancer proposal/negotiation threads, deliverable submission, automated evaluation reports, and dispute resolution actions.
