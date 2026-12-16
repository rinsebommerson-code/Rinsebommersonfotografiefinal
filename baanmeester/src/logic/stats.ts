import { hasResult } from './rating'
import { defaultNewArrivals, type PastRound, type ScheduleInput } from './schedule'
import type { Evening, ID, Round, Weights } from './types'

export function roundsOf(eveningId: ID, rounds: Round[]): Round[] {
  return rounds.filter((r) => r.eveningId === eveningId).sort((a, b) => a.number - b.number)
}

/** Ronde die nu loopt (gestart, nog niet afgerond) op een open avond. */
export function runningRound(evening: Evening | undefined, rounds: Round[]): Round | undefined {
  if (!evening || evening.status !== 'open') return undefined
  const rs = roundsOf(evening.id, rounds)
  const last = rs[rs.length - 1]
  return last && !last.endedAt ? last : undefined
}

export function nextRoundNumber(evening: Evening | undefined, rounds: Round[]): number {
  if (!evening) return 1
  const rs = roundsOf(evening.id, rounds)
  return rs.length ? rs[rs.length - 1].number + 1 : 1
}

export function presentKey(ids: ID[]): string {
  return ids.slice().sort().join(',')
}

/** Eerdere avonden (met rondes), meest recente eerst. */
export function previousEvenings(evening: Evening | undefined, evenings: Evening[]): Evening[] {
  return evenings
    .filter((e) => !evening || (e.id !== evening.id && e.date < evening.date))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
}

export function buildScheduleInput(args: {
  evening: Evening
  evenings: Evening[]
  rounds: Round[]
  ratings: Record<ID, number>
  weights: Weights
  maxCourts: number
  seed: number
}): ScheduleInput {
  const { evening, evenings, rounds } = args
  const tonight = roundsOf(evening.id, rounds)
  const history = previousEvenings(evening, evenings)
    .map((e) => roundsOf(e.id, rounds) as PastRound[])
    .filter((rs) => rs.length > 0)
  const present = evening.presentIds.slice()
  return {
    present,
    tonight,
    history,
    ratings: args.ratings,
    weights: args.weights,
    seed: args.seed,
    maxCourts: args.maxCourts,
    newArrivals: newArrivals(evening, tonight),
  }
}

/** Aanwezigen die na de vorige ronde binnenkwamen (of daar niet bij waren). */
export function newArrivals(evening: Evening, tonight: Round[]): ID[] {
  if (tonight.length === 0) return []
  const last = tonight[tonight.length - 1]
  const byParticipation = new Set(defaultNewArrivals(evening.presentIds, tonight))
  for (const id of evening.presentIds) {
    const t = evening.arrivals[id]
    if (t && t > last.startedAt) byParticipation.add(id)
  }
  return evening.presentIds.filter((id) => byParticipation.has(id))
}

export function seasonStart(d: Date): Date {
  const y = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1
  return new Date(y, 7, 1)
}

export interface PlayerStats {
  evenings: number
  eveningsSeason: number
  played: number
  playedSeason: number
  bench: number
  benchSeason: number
  wins: number
  losses: number
  partners: Record<ID, number>
  opponents: Record<ID, number>
  lastEvening?: { date: string; rounds: number }
}

export function emptyStats(): PlayerStats {
  return {
    evenings: 0,
    eveningsSeason: 0,
    played: 0,
    playedSeason: 0,
    bench: 0,
    benchSeason: 0,
    wins: 0,
    losses: 0,
    partners: {},
    opponents: {},
  }
}

/**
 * Statistieken per speler over de hele geschiedenis.
 * `excludeEveningId` laat een avond weg voor "Laatst" (de huidige avond).
 */
export function computePlayerStats(
  evenings: Evening[],
  rounds: Round[],
  now: Date,
  excludeEveningId?: ID,
): Record<ID, PlayerStats> {
  const stats: Record<ID, PlayerStats> = {}
  const get = (id: ID) => (stats[id] ??= emptyStats())
  const season = seasonStart(now).toISOString()
  const sortedEvenings = evenings.slice().sort((a, b) => (a.date < b.date ? -1 : 1))
  const roundsByEvening = new Map<ID, Round[]>()
  for (const r of rounds) {
    const l = roundsByEvening.get(r.eveningId) ?? []
    l.push(r)
    roundsByEvening.set(r.eveningId, l)
  }

  for (const e of sortedEvenings) {
    const rs = roundsByEvening.get(e.id) ?? []
    const inSeason = e.date >= season
    const attended = new Set<ID>(e.presentIds)
    const perPlayerRounds: Record<ID, number> = {}
    for (const r of rs) {
      for (const id of r.bench) {
        attended.add(id)
        get(id).bench++
        if (inSeason) get(id).benchSeason++
      }
      for (const c of r.courts) {
        const all = [...c.teamA, ...c.teamB]
        for (const id of all) {
          attended.add(id)
          const s = get(id)
          s.played++
          if (inSeason) s.playedSeason++
          perPlayerRounds[id] = (perPlayerRounds[id] ?? 0) + 1
        }
        for (const [team, other] of [
          [c.teamA, c.teamB],
          [c.teamB, c.teamA],
        ] as const) {
          const [x, y] = team
          get(x).partners[y] = (get(x).partners[y] ?? 0) + 1
          get(y).partners[x] = (get(y).partners[x] ?? 0) + 1
          for (const a of team)
            for (const b of other) get(a).opponents[b] = (get(a).opponents[b] ?? 0) + 1
        }
        if (hasResult(c)) {
          const aWon = c.scoreA! > c.scoreB!
          for (const id of c.teamA) aWon ? get(id).wins++ : get(id).losses++
          for (const id of c.teamB) aWon ? get(id).losses++ : get(id).wins++
        }
      }
    }
    if (e.id === excludeEveningId) continue
    // alleen avonden waarop echt gespeeld is tellen als "avond"
    if (rs.length === 0) continue
    for (const id of attended) {
      const s = get(id)
      s.evenings++
      if (inSeason) s.eveningsSeason++
      s.lastEvening = { date: e.date, rounds: perPlayerRounds[id] ?? 0 }
    }
  }
  return stats
}

export function topEntry(rec: Record<ID, number>, n = 1): [ID, number][] {
  return Object.entries(rec)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
}
