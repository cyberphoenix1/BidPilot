export const LEDGER_LABEL: Record<string, string> = {
  deposit: 'Escrow deposit',
  reserve: 'Funds reserved',
  unreserve: 'Reservation released',
  'release-freelancer': 'Paid to freelancer',
  'release-agent': 'Agent commission',
  'refund-client': 'Refunded to you',
  blocked: 'Blocked by governed account',
}

export const LEDGER_TONE: Record<string, string> = {
  deposit: 'text-snow',
  reserve: 'text-mist',
  unreserve: 'text-mist',
  'release-freelancer': 'text-snow',
  'release-agent': 'text-electric-soft',
  'refund-client': 'text-mint',
  blocked: 'text-amber',
}