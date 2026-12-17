import { createHash } from 'node:crypto'

/** JSON with sorted keys, so the same content always produces the same hash. */
export function canonicalize(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v)
  if (Array.isArray(v)) return `[${v.map(canonicalize).join(',')}]`
  const o = v as Record<string, unknown>
  return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canonicalize(o[k])}`).join(',')}}`
}

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')

/** Real SHA-256 over the canonical policy. Not a blockchain hash, just a tamper check. */
export const hashPolicy = (policy: unknown) => sha256(canonicalize(policy))

/** True only if the policy still hashes to the value locked at acceptance. */
export function verifyPolicyLock(policy: unknown, lockedHash: string | null | undefined): boolean {
  return !!lockedHash && hashPolicy(policy) === lockedHash
}