import type { Court, ID, Round } from './types'

export const START_RATING = 1500
export const SETTLED_AFTER = 10

export interface MatchRecord {
  /** Tijdstip waarop de wedstrijd gespeeld is (ISO); bepaalt de volgorde. */
  time: string
  teamA: [ID, ID]
  teamB: [ID, ID]
  scoreA?: number
  scoreB?: number
}

export interface RatingPoint {
  time: string
  rating: number
}

export interface RatingResult {
  ratings: Record<ID, number>
  /** Aantal wedstrijden mét uitslag (telt mee voor de rating). */
  rated: Record<ID, number>
  history: Record<ID, RatingPoint[]>
}

export interface RatingOptions {
  kNew: number
  kSettled: number
}

/** Een wedstrijd heeft een bruikbare uitslag als er een winnaar is. */
export function hasResult(c: { scoreA?: number; scoreB?: number }): boolean {
  return (
    typeof c.scoreA === 'number' &&
    typeof c.scoreB === 'number' &&
    c.scoreA !== c.scoreB
  )
}

/** Een game is klaar bij 21+ met 2 punten verschil, of bij 30. */
export function isFinished(c: { scoreA?: number; scoreB?: number }): boolean {
  const a = c.scoreA ?? 0
  const b = c.scoreB ?? 0
  if (a >= 30 || b >= 30) return a !== b
  return (a >= 21 || b >= 21) && Math.abs(a - b) >= 2
}

export function expectedScore(ra: number, rb: number): number {
  return 1 / (1 + Math.pow(10, (rb - ra) / 400))
}

export function marginFactor(diff: number): number {
  return 1 + 0.5 * Math.min(1, Math.abs(diff) / 21)
}

/**
 * Speelt alle wedstrijden op tijdsvolgorde af (Elo voor dubbels).
 * Een team is het gemiddelde van zijn twee spelers; beide spelers krijgen
 * dezelfde verandering. K hangt af van de ervaring: de gemiddelde K van de
 * twee teamgenoten (32 onder 10 wedstrijden, daarna 16).
 */
export function computeRatings(
  matches: MatchRecord[],
  opts: RatingOptions = { kNew: 32, kSettled: 16 },
): RatingResult {
  const ratings: Record<ID, number> = {}
  const rated: Record<ID, number> = {}
  const history: Record<ID, RatingPoint[]> = {}
  const r = (id: ID) => ratings[id] ?? START_RATING
  const k = (id: ID) => ((rated[id] ?? 0) < SETTLED_AFTER ? opts.kNew : opts.kSettled)

  const sorted = matches
    .map((m, i) => ({ m, i }))
    .sort((x, y) => (x.m.time < y.m.time ? -1 : x.m.time > y.m.time ? 1 : x.i - y.i))

  for (const { m } of sorted) {
    if (!hasResult(m)) continue
    const ra = (r(m.teamA[0]) + r(m.teamA[1])) / 2
    const rb = (r(m.teamB[0]) + r(m.teamB[1])) / 2
    const ea = expectedScore(ra, rb)
    const sa = m.scoreA! > m.scoreB! ? 1 : 0
    const mf = marginFactor(m.scoreA! - m.scoreB!)
    const kA = (k(m.teamA[0]) + k(m.teamA[1])) / 2
    const kB = (k(m.teamB[0]) + k(m.teamB[1])) / 2
    const dA = kA * mf * (sa - ea)
    const dB = kB * mf * (1 - sa - (1 - ea))
    for (const [team, d] of [
      [m.teamA, dA],
      [m.teamB, dB],
    ] as const) {
      for (const id of team) {
        ratings[id] = r(id) + d
        rated[id] = (rated[id] ?? 0) + 1
        ;(history[id] ??= []).push({ time: m.time, rating: ratings[id] })
      }
    }
  }
  return { ratings, rated, history }
}

/** Zet avonden en rondes om in een lijst wedstrijden. */
export function matchesFromRounds(rounds: Round[]): MatchRecord[] {
  const out: MatchRecord[] = []
  for (const round of rounds) {
    round.courts.forEach((c: Court) => {
      out.push({
        time: round.startedAt,
        teamA: c.teamA,
        teamB: c.teamB,
        scoreA: c.scoreA,
        scoreB: c.scoreB,
      })
    })
  }
  return out
}

let cacheKey = ''
let cacheValue: RatingResult | null = null

/** Gememoiseerde variant: herberekent alleen als de geschiedenis wijzigt. */
export function ratingsFromHistory(
  rounds: Round[],
  opts: RatingOptions,
): RatingResult {
  const key =
    `${opts.kNew}/${opts.kSettled}|` +
    rounds
      .map(
        (r) =>
          r.id +
          r.startedAt +
          r.courts
            .map((c) => `${c.teamA}${c.teamB}${c.scoreA ?? ''}-${c.scoreB ?? ''}`)
            .join(','),
      )
      .join(';')
  if (key === cacheKey && cacheValue) return cacheValue
  cacheValue = computeRatings(matchesFromRounds(rounds), opts)
  cacheKey = key
  return cacheValue
}

export function ratingOf(res: RatingResult, id: ID): number {
  return res.ratings[id] ?? START_RATING
}

export type BalanceLabel = 'gelijk' | 'licht' | 'duidelijk'

export function teamRating(ratings: Record<ID, number>, team: [ID, ID]): number {
  return ((ratings[team[0]] ?? START_RATING) + (ratings[team[1]] ?? START_RATING)) / 2
}

export function balanceLabel(
  ratings: Record<ID, number>,
  teamA: [ID, ID],
  teamB: [ID, ID],
): BalanceLabel {
  const diff = Math.abs(teamRating(ratings, teamA) - teamRating(ratings, teamB))
  if (diff < 80) return 'gelijk'
  if (diff < 180) return 'licht'
  return 'duidelijk'
}
