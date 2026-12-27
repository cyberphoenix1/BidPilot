import type { USD } from './types'

export const MAX_ROUNDS = 5

export interface FlowMessage {
  from: 'agent' | 'freelancer' | 'system'
  kind: string
  price?: USD | null
}

const real = (msgs: FlowMessage[]) => msgs.filter((m) => m.from !== 'system')
const last = (msgs: FlowMessage[]) => real(msgs).at(-1)

/** Whose move it is. System notices do not count. */
export function awaiting(msgs: FlowMessage[], status: string): 'freelancer' | 'agent' | 'none' {
  if (status !== 'open') return 'none'
  const l = last(msgs)
  if (!l) return 'agent'
  return l.from === 'agent' ? 'freelancer' : 'agent'
}

export function lastFreelancerAsk(msgs: FlowMessage[]): USD | undefined {
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i]
    if (m.from === 'freelancer' && m.price != null) return m.price
  }
  return undefined
}

/** The agent's latest offer on the table: its last counter, else the opening offer. */
export function lastAgentPrice(msgs: FlowMessage[], openingOffer: USD): USD {
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i]
    if (m.from === 'agent' && m.price != null && (m.kind === 'counter' || m.kind === 'opening-offer')) return m.price
  }
  return openingOffer
}

/** An offer the freelancer may accept: only the agent's counter, and only while it is the latest message. */
export function acceptableAgentOffer(msgs: FlowMessage[]): USD | undefined {
  const l = last(msgs)
  return l && l.from === 'agent' && l.kind === 'counter' && l.price != null ? l.price : undefined
}

export const justificationPending = (msgs: FlowMessage[]): boolean => {
  const l = last(msgs)
  return !!l && l.from === 'agent' && l.kind === 'justify-request'
}

export const justificationAsked = (msgs: FlowMessage[]): boolean =>
  msgs.some((m) => m.from === 'agent' && m.kind === 'justify-request')

/** The freelancer's ask before their current one, or undefined if there is only one. */
export function previousFreelancerAsk(msgs: FlowMessage[]): USD | undefined {
  let seen = 0
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i]
    if (m.from === 'freelancer' && m.price != null) {
      seen++
      if (seen === 2) return m.price
    }
  }
  return undefined
}