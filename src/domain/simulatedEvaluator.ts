import { sha256 } from './hash'
import type { Finding } from './evaluation'
import type { ContractualPolicy, EvidenceItem, Requirement } from './types'

/** Demo-only control: a submission note containing [sim:fail=r2,r4] makes those requirements fail. */
const TAG = /\[sim:fail=([^\]]*)\]/i

export function forcedFailures(note: string, policy: ContractualPolicy): Set<string> {
  const m = TAG.exec(note)
  if (!m) return new Set()
  const valid = new Set(policy.requirements.map((r) => r.id))
  return new Set(
    m[1].split(',').map((s) => s.trim().toLowerCase()).filter((id) => valid.has(id)),
  )
}

const unit = (seed: string) => parseInt(sha256(seed).slice(0, 8), 16) / 0xffffffff
const between = (lo: number, hi: number, u: number) => Math.round(lo + (hi - lo) * u)

function evidenceFor(req: Requirement, passed: boolean, u: number): EvidenceItem[] {
  const expected: EvidenceItem = { label: 'Agreed requirement', detail: req.expected }
  switch (req.category) {
    case 'performance':
      return [{ label: 'Lighthouse, mobile (simulated)', detail: `Performance score ${passed ? between(88, 97, u) : between(61, 79, u)} / 100` }, expected]
    case 'technical':
      return [
        { label: 'Lighthouse, accessibility (simulated)', detail: `Accessibility score ${passed ? between(91, 99, u) : between(72, 88, u)} / 100` },
        { label: 'Image alt text (simulated)', detail: passed ? 'All images have alt text' : 'Some images are missing alt text' },
        expected,
      ]
    case 'visual':
      return [{ label: 'Comparison with references (simulated)', detail: `${passed ? between(93, 99, u) : between(70, 85, u)}% visual match` }, expected]
    default: {
      const total = between(6, 12, u)
      return [{ label: 'Scripted interaction checks (simulated)', detail: `${passed ? total : total - 1} of ${total} checks passed` }, expected]
    }
  }
}

/** Deterministic fake evidence for demos. Only the server's demo mode may use this. */
export function simulatedFindings(
  policy: ContractualPolicy,
  submission: { url: string; note: string; revision: number },
): Finding[] {
  const forced = forcedFailures(submission.note, policy)
  return policy.requirements.map((req) => {
    const passed = !forced.has(req.id)
    const u = unit(`${submission.url}|${submission.revision}|${req.id}`)
    return {
      requirementId: req.id,
      passed,
      actual: passed ? 'Meets the requirement (simulated measurement).' : 'Does not meet the requirement (simulated measurement).',
      evidence: evidenceFor(req, passed, u),
      explanation: passed
        ? `The submission satisfies "${req.title}" as written in the agreement.`
        : `The submission does not satisfy "${req.title}". The agreement requires: ${req.expected}`,
    }
  })
}