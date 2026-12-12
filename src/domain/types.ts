// ───────── Roles ─────────
export type Role = 'client' | 'freelancer' | 'reviewer'

// ───────── Money ─────────
export type USD = number // INTEGER CENTS ($160 = 16000), never floats

// ───────── Freelancer & reputation ─────────
export type TaskCategory =
  | 'web-development'
  | 'design'
  | 'copywriting'
  | 'data'
  | 'mobile'

export interface CategoryReputation {
  category: TaskCategory
  quality: number              // 0-100
  reliability: number          // 0-100
  priceCompetitiveness: number // 0-100
  completedJobs: number        // drives the confidence level
  avgAcceptedPrice: USD
  avgFirstQuote: USD
}

export interface HistoricalJob {
  id: string
  title: string
  category: TaskCategory
  quotedPrice: USD
  finalPrice: USD
  marketBenchmark: USD
  outcome: 'accepted' | 'revision' | 'disputed-upheld' | 'disputed-rejected'
  onTime: boolean
  clientRating: number         // 1-5
  date: string                 // ISO
}

export interface Freelancer {
  id: string
  name: string
  headline: string
  avatarColor: string
  skills: string[]
  stubbornness: number         // 0-1: how reluctant to drop price (bot only)
  floorRatio: number           // lowest price as fraction of first quote (bot only)
  reputations: CategoryReputation[]
  history: HistoricalJob[]
}

export type Confidence = 'low' | 'medium' | 'high'

export interface ReputationSummary {
  category: TaskCategory
  quality: number
  reliability: number
  priceCompetitiveness: number
  overall: number
  confidence: Confidence
  jobs: number
}

// ───────── Task & acceptance policy ─────────
export interface Milestone {
  id: string
  title: string
  percentOfPayment: number     // all milestones sum to 100
  dueInDays: number
}

export interface Requirement {
  id: string
  title: string
  category: 'functional' | 'visual' | 'technical' | 'performance'
  expected: string
  mandatory: boolean
}

// Visible to the freelancer BEFORE they accept. Gets hashed and locked.
export interface ContractualPolicy {
  version: number
  deliverables: string[]
  requirements: Requirement[]
  references: string[]
  allowedRevisions: number
  deadlineDays: number
  reviewWindowHours: number    // 48 in the demo
}

// Never shown to the freelancer. Cannot add contractual requirements.
export interface PrivateEvalConfig {
  evaluatorPrompt: string
  weights: Record<string, number>
}

export interface Task {
  id: string
  clientName: string
  title: string
  description: string
  category: TaskCategory
  skills: string[]
  maxBudget: USD               // PRIVATE: never rendered in freelancer views
  openingOffer: USD            // public
  commissionBps: number        // basis points: 2000 = 20% of savings
  milestones: Milestone[]
  policy: ContractualPolicy
  privateEval: PrivateEvalConfig
}

// ───────── Negotiation ─────────
export type NegotiationStatus =
  | 'open'
  | 'agreed'
  | 'rejected'        // freelancer rejected
  | 'walked-away'     // agent walked away
  | 'expired'

export type Party = 'agent' | 'freelancer' | 'system'

export type MessageKind =
  | 'opening-offer'
  | 'proposal'
  | 'counter'
  | 'accept'
  | 'reject'
  | 'walk-away'
  | 'justify-request'
  | 'justification'
  | 'text'

export interface NegotiationMessage {
  id: string
  from: Party
  kind: MessageKind
  text: string
  price?: USD
  at: string                   // ISO
}

export interface Negotiation {
  id: string
  taskId: string
  freelancerId: string
  status: NegotiationStatus
  messages: NegotiationMessage[]
  currentOffer?: { by: Party; price: USD }
  agentCeiling: USD            // PRIVATE: max the agent will pay this freelancer
  round: number
}

// ───────── Agent log ─────────
export type AgentActivityType =
  | 'discovery' | 'reputation' | 'pricing' | 'offer'
  | 'negotiation' | 'selection' | 'monitoring' | 'evaluation'
  | 'settlement' | 'guard'

export interface AgentLogEntry {
  id: string
  type: AgentActivityType
  taskId: string
  text: string                 // human-readable reasoning
  at: string
}

// ───────── Contract & state machine ─────────
export type ContractState =
  | 'draft'
  | 'funded'
  | 'published'
  | 'negotiating'
  | 'agreed'              // price + policy locked, funds reserved
  | 'in-progress'
  | 'submitted'
  | 'evaluating'
  | 'in-review'           // 48h client window
  | 'revision-requested'
  | 'disputed'
  | 'settled'
  | 'refunded'
  | 'cancelled'

export interface PolicyLock {
  policyVersion: number
  hash: string                 // SHA-256 of the canonical policy JSON
  lockedAt: string
}

export interface Contract {
  id: string
  taskId: string
  freelancerId?: string
  negotiationIds: string[]
  state: ContractState
  agreedPrice?: USD
  policyLock?: PolicyLock
  revisionsUsed: number
  submission?: Submission
  evaluation?: EvaluationReport
  reviewDeadline?: string      // ISO: auto-release after this
  dispute?: Dispute
}

// ───────── Delivery & evaluation ─────────
export interface Submission {
  id: string
  note: string
  url: string
  submittedAt: string
  revision: number
}

export interface EvidenceItem {
  label: string
  detail: string
}

export interface RequirementResult {
  requirementId: string
  requirement: string
  expected: string
  actual: string
  evidence: EvidenceItem[]
  passed: boolean
  explanation: string
}

export interface EvaluationReport {
  id: string
  policyHash: string           // must match PolicyLock.hash
  generatedAt: string
  results: RequirementResult[]
  summary: string
  recommendation: 'approve' | 'revise' | 'review'
}

// ───────── Disputes ─────────
export type DisputeClassification =
  | 'contractual-failure'
  | 'change-request'
  | 'unsubstantiated-rejection'

export interface DisputeEvidence {
  by: 'client' | 'freelancer'
  text: string
  requirementId?: string
  at: string
}

export interface ReviewerDecision {
  classification: DisputeClassification
  ruling: 'release-to-freelancer' | 'refund-client' | 'partial-split'
  freelancerShareBps: number   // 0-10000 (basis points, integer math only)
  reasoning: string
  at: string
}

export interface Dispute {
  id: string
  raisedBy: 'client'
  reason: string
  evidence: DisputeEvidence[]
  decision?: ReviewerDecision
}

// ───────── Escrow ─────────
export type LedgerKind =
  | 'deposit' | 'reserve' | 'release-freelancer'
  | 'release-agent' | 'refund-client' | 'unreserve' | 'blocked'

export interface LedgerEntry {
  id: string
  kind: LedgerKind
  amount: USD
  contractId: string
  note: string
  at: string
  provider: 'ledger' | 'onchain'
  txHash?: string
}

export interface EscrowAccount {
  deposited: USD
  reserved: USD
  paidToFreelancers: USD
  paidToAgent: USD
  refunded: USD
  ledger: LedgerEntry[]
}

// ───────── Governed account (spending guard) ─────────
export interface SpendPolicy {
  perTaskCap: USD              // can never exceed the client's task budget
  requiresClientSig: boolean
}