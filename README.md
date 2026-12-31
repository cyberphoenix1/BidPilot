# BidPilot

An autonomous freelance procurement, negotiation, delivery evaluation, and governed escrow platform. Give BidPilot a task specification and a private maximum budget — it sets an opening offer, negotiates with freelancers within strict budget guardrails, locks contractual acceptance criteria with a cryptographic hash, evaluates deliverables, holds funds in an append-only escrow ledger, and settles payment (taking commission only on verified savings).

## Key Features & Architecture

- **Private Budget & Runtime Redaction**: Clients authorize a private `maxBudget`, optional `privateEval` guidance, and `commissionBps`. Public types and freelancer queries (`src/domain/types.public.ts`, `src/server/queries/marketplace.ts`, `src/server/queries/delivery.ts`) strip sensitive fields (`maxBudget`, `agentCeiling`, `commissionBps`, `privateEval`, client deposits/refunds) so freelancers never see the client's ceiling.
- **4-Step Task Creation & Governed Escrow**: Clients define task basics, deliverables, mandatory/optional acceptance requirements, milestones, and budget/opening offer (`src/components/TaskWizard.tsx`). Publishing atomically deposits `maxBudget` into simulated escrow (`src/server/escrow/ledger.ts`), and `authorizeSpend` (`src/server/governed.ts`) blocks and logs any attempt to commit above the authorized budget.
- **Live Negotiation Engine + Safety Guard + Fallback**:
  - Freelancers submit proposals on `/freelancer/tasks/[id]` (`ProposalForm`) and negotiate across rounds on `/freelancer/negotiations/[id]` (`NegotiationPanel`, `ChatThread`). Clients monitor threads, private `agentCeiling`, and reasoning logs on `/client/tasks/[id]` and `/client/negotiations/[id]`.
  - `runAgentTurn` (`src/server/brain/index.ts`, `src/server/brain/fallback.ts`) supports a deterministic `rules` brain (`src/server/brain/rulesBrain.ts`, `src/domain/negotiation.ts`) or an OpenAI-compatible `llm` brain (`src/server/brain/llmBrain.ts`) with daily call caps tracked in `LlmUsage`.
  - Every decision passes through `enforceDecision` (`src/domain/guard.ts`), automatically falling back to `rulesBrain` if the LLM errors, times out, or proposes an out-of-bounds action.
- **Contract State Machine & Policy Locking**: Explicit state transitions (`src/domain/stateMachine.ts`, `src/server/contracts.ts`) from `draft` → `funded` → `published` → `negotiating` → `agreed` → `in-progress` → `submitted` → `evaluating` → `in-review` → `settled` (plus `revision-requested`, `disputed`, `refunded`, and `cancelled`). On `AGREE`, `lockedPolicy` is frozen with a SHA-256 `policyHash` (`src/domain/hash.ts`) backed by a database trigger (`lock_policy_trigger`).
- **Delivery, Evaluation & Auto-Release**:
  - Freelancers manage active work on `/freelancer/contracts/[id]` (`DeliveryActions`: start work, submit deliverable URL/note, or abandon).
  - In `DEMO_MODE=true`, submissions run through `simulatedFindings` (`src/domain/simulatedEvaluator.ts`, supporting `[sim:fail=r1,r2]` in the submission note) to generate an `EvaluationReport` (`EvaluationReportView`).
  - Clients review deliverables on `/client/tasks/[id]` (`ClientDelivery`, `ReviewActions`) to approve (with optional 1–5 rating), request a permitted revision, or raise a dispute.
  - Expired review windows auto-release funds lazily via `releaseIfDue` or on schedule via `GET /api/cron/auto-release` (protected by `CRON_SECRET`).
- **Client Finance & Freelancer Reputation**:
  - `/client/finance` shows deposit allocation (`SpendBar`), escrow totals (`StatCard`), per-task breakdowns, and an append-only `TransactionTable`. Agent commission (20% of savings by default) is paid only on successful settlement.
  - `/freelancers/[id]` displays per-category reputation scores (`quality`, `reliability`, `priceCompetitiveness`), pricing history summaries (`src/domain/pricingHistory.ts`), completed job outcomes, and an inline `ProfileEditor` for the profile owner.
- **Rate Limiting & Role-Based Auth**: DB-backed sliding-window rate limiting (`src/server/rateLimit.ts`), role checks (`src/server/authz.ts`, `src/server/access.ts`), and one-click demo account switching when `DEMO_MODE=true`.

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
| `CRON_SECRET` | Yes | — | Bearer secret for `GET /api/cron/auto-release` (minimum 16 characters) |
| `NEGOTIATION_BRAIN` | No | `rules` | `'rules'` (deterministic, offline) or `'llm'` |
| `LLM_BASE_URL` | If `llm` | — | OpenAI-compatible base URL (e.g. Gemini OpenAI endpoint) |
| `LLM_API_KEY` | If `llm` | — | API key for the LLM provider |
| `LLM_MODEL` | If `llm` | — | Model identifier |
| `LLM_DAILY_CALL_CAP` | No | `120` | Max daily LLM calls tracked in `LlmUsage` |
| `ESCROW_PROVIDER` | No | `ledger` | `'ledger'` or `'onchain'` |
| `DEMO_MODE` | No | `false` | Set `'true'` to enable one-click demo accounts and simulated evaluation |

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
- `npm test` — Run the Vitest unit test suite (`src/domain/*.test.ts` and `src/server/brain/*.test.ts`)
- `npm run test:watch` — Run Vitest in watch mode

### Database (Prisma)

- `npm run db:migrate` — Run `prisma migrate dev`
- `npm run db:seed` — Seed demo users, reputation histories, and sample task
- `npm run db:reset` — Reset and re-migrate the database
- `npm run db:studio` — Open Prisma Studio

### Utility & Verification Scripts

Run with `tsx` (reads `.env.local`):

- `npx tsx scripts/negotiate-demo.ts` — Simulate multi-round agent negotiations against the seeded freelancers using the rules engine and guard
- `npx tsx scripts/brain-smoke.ts` — Test `decideWithFallback` (LLM brain + guard + rules fallback) on normal and prompt-hijack turns
- `npx tsx scripts/evaluation-demo.ts` — Run simulated evaluations, policy tamper checks, provisional dispute classification, and ruling validation
- `npx tsx scripts/verify-ledger.ts` — Validate append-only escrow ledger invariants across all contracts in the database
- `npx tsx scripts/llm-smoke.ts` — Smoke-test the configured `LLM_BASE_URL` / `LLM_MODEL` / `LLM_API_KEY` JSON negotiation response

## Project Structure

```text
prisma/
  schema.prisma        # Data model (Users, Freelancers, Tasks, Contracts, Negotiations, Submissions, Evaluations, Disputes, Ledger, AgentLog, LlmUsage)
  migrations/          # SQL migrations including policy lock trigger and rate limiting
  seed.ts              # Demo dataset seeder
scripts/
  negotiate-demo.ts    # CLI negotiation simulator against seeded freelancers
  brain-smoke.ts       # LLM brain + guard + fallback smoke test
  evaluation-demo.ts   # Simulated evaluation, tamper checks, and dispute validation demo
  verify-ledger.ts     # Ledger invariant checker
  llm-smoke.ts         # LLM endpoint connectivity & JSON smoke test
src/
  app/
    (app)/             # Authenticated routes: /dashboard, /client/*, /freelancer/*, /freelancers/[id], /reviewer
    api/               # NextAuth handlers and /api/cron/auto-release
    login/, register/  # Auth pages
  components/          # UI components (TaskWizard, NegotiationPanel, ChatThread, DeliveryActions, ClientDelivery, ReviewActions, EvaluationReportView, SpendBar, TransactionTable, ProfileEditor, etc.)
  domain/              # Pure business logic & tests (money, pricing, pricingHistory, guard, negotiation, negotiationFlow, stateMachine, escrow, evaluation, simulatedEvaluator, dispute, hash, reputation, reputationUpdate)
  server/              # Authz, access checks, rate limiting, server actions, queries, contract runner, lifecycle, governed escrow ledger, brain adapters, reputation recording
  lib/                 # Formatting and ledger view helpers
```

## Implementation Status

- **Implemented end-to-end**: Authentication & demo mode, 4-step task creation & cancellation, freelancer marketplace & profile/reputation pages, live multi-round agent negotiations (rules & LLM brains with safety guard and fallback), policy locking with SHA-256 hash & DB trigger, deliverable submission, simulated evaluation reports, revision requests, approval & auto-release cron, client finance & append-only escrow ledger, and domain/server support for raising disputes, adding evidence, and resolving disputes.
- **In progress**: Interactive UI screens for submitting client/freelancer dispute evidence and the reviewer dispute queue/decision form (`/reviewer`).
