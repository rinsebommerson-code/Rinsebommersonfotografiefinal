import { makeRng } from './random'
import { computeRatings, matchesFromRounds } from './rating'
import { schedule, type PastRound } from './schedule'
import type { Court, Evening, Player, Round } from './types'
import { DEFAULT_WEIGHTS } from './types'

const NAMES = [
  'Daan', 'Esra', 'Hanna', 'Koen', 'Lotte', 'Milan', 'Noor', 'Pieter', 'Sanne',
  'Tim', 'Yara', 'Bram', 'Fleur', 'Jesse', 'Iris', 'Ruben', 'Femke', 'Wouter',
]

/** Laatste woensdag vóór `today`, plus `weeksBack` weken terug, om 20:00. */
function wednesday(today: Date, weeksBack: number): Date {
  const d = new Date(today)
  d.setHours(20, 0, 0, 0)
  const diff = (d.getDay() - 3 + 7) % 7 || 7
  d.setDate(d.getDate() - diff - 7 * weeksBack)
  return d
}

/** Speelt een game na met een verborgen "echte" sterkte per speler. */
function simulateScore(court: Court, strength: Record<string, number>, rng: () => number): Court {
  const sa = (strength[court.teamA[0]] + strength[court.teamA[1]]) / 2
  const sb = (strength[court.teamB[0]] + strength[court.teamB[1]]) / 2
  const pA = 1 / (1 + Math.pow(10, (sb - sa) / 400))
  const aWins = rng() < pA
  const loser = Math.floor(8 + rng() * 12) // 8..19
  const close = rng() < 0.2
  const win = close ? 22 : 21
  const lose = close ? 20 : loser
  return aWins ? { ...court, scoreA: win, scoreB: lose } : { ...court, scoreA: lose, scoreB: win }
}

export interface SeedData {
  players: Player[]
  evenings: Evening[]
  rounds: Round[]
}

/** 18 spelers en 2 gespeelde avonden van 6 rondes. */
export function makeSeedData(today = new Date(), seed = 42): SeedData {
  const rng = makeRng(seed)
  const created = wednesday(today, 6)
  const players: Player[] = NAMES.map((name, i) => ({
    id: `p${String(i + 1).padStart(2, '0')}`,
    name,
    createdAt: new Date(created.getTime() + i * 60000).toISOString(),
    archived: false,
  }))
  const strength: Record<string, number> = {}
  players.forEach((p) => (strength[p.id] = 1250 + rng() * 500))

  const evenings: Evening[] = []
  const rounds: Round[] = []
  const history: PastRound[][] = []
  // Avond 1: 16 spelers (twee nieuwe ontbreken). Avond 2: 17 spelers, iemand komt laat.
  const plans = [
    { date: wednesday(today, 1), present: players.slice(0, 16).map((p) => p.id), late: [] as string[] },
    {
      date: wednesday(today, 0),
      present: players.filter((_, i) => i !== 3).map((p) => p.id),
      late: [players[17].id],
    },
  ]
  plans.forEach((plan, ei) => {
    const ev: Evening = {
      id: `e${ei + 1}`,
      date: plan.date.toISOString(),
      status: 'closed',
      presentIds: plan.present,
      arrivals: {},
    }
    const tonight: Round[] = []
    for (let n = 1; n <= 6; n++) {
      const start = new Date(plan.date.getTime() + (n - 1) * 17 * 60000)
      const present = plan.present.filter((id) => !(plan.late.includes(id) && n < 3))
      for (const id of present)
        ev.arrivals[id] ??= new Date(
          plan.late.includes(id) ? start.getTime() - 3 * 60000 : plan.date.getTime() - 10 * 60000,
        ).toISOString()
      const ratings = computeRatings(matchesFromRounds(rounds)).ratings
      const res = schedule({
        present,
        tonight,
        history: history.slice().reverse(),
        ratings,
        weights: DEFAULT_WEIGHTS,
        seed: Math.floor(rng() * 1e9),
        iterations: 300,
      })
      const courts = res.courts.map((c) => (rng() < 0.85 ? simulateScore(c, strength, rng) : c))
      const round: Round = {
        id: `${ev.id}-r${n}`,
        eveningId: ev.id,
        number: n,
        startedAt: start.toISOString(),
        endedAt: new Date(start.getTime() + 15 * 60000).toISOString(),
        courts,
        bench: res.bench,
        benchReasons: res.benchReasons,
        manuallyEdited: false,
      }
      tonight.push(round)
      rounds.push(round)
    }
    ev.closedAt = new Date(plan.date.getTime() + 6 * 17 * 60000).toISOString()
    history.push(tonight)
    evenings.push(ev)
  })
  return { players, evenings, rounds }
}
