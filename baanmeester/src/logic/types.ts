export type ID = string

export interface Player {
  id: ID
  name: string
  createdAt: string
  archived: boolean
}

export interface Court {
  court: number
  teamA: [ID, ID]
  teamB: [ID, ID]
  scoreA?: number
  scoreB?: number
}

/** Een voorgestelde indeling die nog niet gestart is. */
export interface Draft {
  number: number
  courts: Court[]
  bench: ID[]
  benchReasons: Record<ID, string>
  manuallyEdited: boolean
  /** Sleutel van de aanwezigen waarvoor deze indeling gemaakt is. */
  presentKey: string
  seed: number
}

export interface Evening {
  id: ID
  date: string
  status: 'open' | 'closed'
  presentIds: ID[]
  arrivals: Record<ID, string>
  closedAt?: string
  draft?: Draft
}

export interface Round {
  id: ID
  eveningId: ID
  number: number
  startedAt: string
  endedAt?: string
  courts: Court[]
  bench: ID[]
  benchReasons?: Record<ID, string>
  manuallyEdited: boolean
}

export interface Weights {
  partnerTonight: number
  partnerHistory: number
  opponentTonight: number
  opponentHistory: number
  balance: number
}

export interface Settings {
  id: 'settings'
  courts: number
  weights: Weights
  kNew: number
  kSettled: number
}

export const DEFAULT_WEIGHTS: Weights = {
  partnerTonight: 10,
  partnerHistory: 1,
  opponentTonight: 4,
  opponentHistory: 0.5,
  // Bewust licht: afwisseling gaat voor gelijkwaardigheid.
  balance: 1.5,
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  courts: 4,
  weights: DEFAULT_WEIGHTS,
  kNew: 32,
  kSettled: 16,
}
