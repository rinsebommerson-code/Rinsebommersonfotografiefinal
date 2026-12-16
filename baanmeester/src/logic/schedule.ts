import { makeRng, shuffle } from './random'
import { START_RATING } from './rating'
import type { Court, ID, Weights } from './types'

/** Minimale vorm van een gespeelde ronde die de indeling nodig heeft. */
export interface PastRound {
  courts: { teamA: [ID, ID]; teamB: [ID, ID] }[]
  bench: ID[]
}

export interface ScheduleInput {
  /** Aanwezige spelers. */
  present: ID[]
  /** Rondes die vanavond al gespeeld zijn (of lopen), in volgorde. */
  tonight: PastRound[]
  /** Eerdere avonden, meest recente eerst. Alleen de laatste 8 tellen mee. */
  history: PastRound[][]
  ratings: Record<ID, number>
  weights: Weights
  seed: number
  maxCourts?: number
  /**
   * Spelers die net binnen zijn. Standaard: aanwezigen die in de vorige ronde
   * nog niet meededen (niet op de baan en niet op de bank).
   */
  newArrivals?: ID[]
  /** Houd deze bank aan (voor "Opnieuw"), als die nog geldig is. */
  keepBench?: ID[]
  /** Vorige voorstel: de nieuwe indeling moet daar zichtbaar van afwijken. */
  avoid?: { courts: { teamA: [ID, ID]; teamB: [ID, ID] }[] }
  /** Aantal willekeurige startindelingen (standaard 3000). */
  iterations?: number
  /** Maximale rekentijd in ms (standaard 250). */
  timeBudgetMs?: number
}

export interface ScheduleResult {
  courts: Court[]
  bench: ID[]
  benchReasons: Record<ID, string>
  cost: number
}

export const HISTORY_EVENINGS = 8
export const HISTORY_DECAY = 0.75

export function courtCount(n: number, maxCourts = 4): number {
  return Math.max(0, Math.min(maxCourts, Math.floor(n / 4)))
}

export function benchCount(n: number, maxCourts = 4): number {
  return n - 4 * courtCount(n, maxCourts)
}

const pairKey = (a: ID, b: ID) => (a < b ? `${a}|${b}` : `${b}|${a}`)

export interface PairCounts {
  partners: Map<string, number>
  opponents: Map<string, number>
}

export function countPairs(rounds: PastRound[], weight = 1, into?: PairCounts): PairCounts {
  const res = into ?? { partners: new Map(), opponents: new Map() }
  const add = (m: Map<string, number>, a: ID, b: ID) =>
    m.set(pairKey(a, b), (m.get(pairKey(a, b)) ?? 0) + weight)
  for (const r of rounds) {
    for (const c of r.courts) {
      add(res.partners, c.teamA[0], c.teamA[1])
      add(res.partners, c.teamB[0], c.teamB[1])
      for (const a of c.teamA) for (const b of c.teamB) add(res.opponents, a, b)
    }
  }
  return res
}

export interface TonightCounts {
  played: Record<ID, number>
  benched: Record<ID, number>
  playedRounds: Record<ID, number[]>
  benchedRounds: Record<ID, number[]>
}

export function tonightCounts(tonight: PastRound[]): TonightCounts {
  const played: Record<ID, number> = {}
  const benched: Record<ID, number> = {}
  const playedRounds: Record<ID, number[]> = {}
  const benchedRounds: Record<ID, number[]> = {}
  tonight.forEach((r, i) => {
    for (const c of r.courts)
      for (const id of [...c.teamA, ...c.teamB]) {
        played[id] = (played[id] ?? 0) + 1
        ;(playedRounds[id] ??= []).push(i + 1)
      }
    for (const id of r.bench) {
      benched[id] = (benched[id] ?? 0) + 1
      ;(benchedRounds[id] ??= []).push(i + 1)
    }
  })
  return { played, benched, playedRounds, benchedRounds }
}

function participants(r: PastRound): Set<ID> {
  const s = new Set<ID>(r.bench)
  for (const c of r.courts) for (const id of [...c.teamA, ...c.teamB]) s.add(id)
  return s
}

export function defaultNewArrivals(present: ID[], tonight: PastRound[]): ID[] {
  if (tonight.length === 0) return []
  const last = participants(tonight[tonight.length - 1])
  return present.filter((id) => !last.has(id))
}

function formatRounds(nums: number[]): string {
  if (nums.length === 1) return `ronde ${nums[0]}`
  const consecutive = nums.every((n, i) => i === 0 || n === nums[i - 1] + 1)
  if (nums.length >= 3 && consecutive) return `ronde ${nums[0]} t/m ${nums[nums.length - 1]}`
  return `ronde ${nums.slice(0, -1).join(', ')} en ${nums[nums.length - 1]}`
}

/** Stap 1: wie gaat er op de bank, en waarom. */
export function chooseBench(
  input: Pick<ScheduleInput, 'present' | 'tonight' | 'newArrivals' | 'keepBench' | 'maxCourts'>,
  rng: () => number,
): { bench: ID[]; reasons: Record<ID, string> } {
  const { present, tonight } = input
  const n = present.length
  const slots = benchCount(n, input.maxCourts ?? 4)
  const reasons: Record<ID, string> = {}
  if (slots === 0) return { bench: [], reasons }

  if (courtCount(n, input.maxCourts ?? 4) === 0) {
    for (const id of present) reasons[id] = 'Te weinig spelers voor een baan'
    return { bench: present.slice(), reasons }
  }

  const counts = tonightCounts(tonight)
  const newArr = new Set(input.newArrivals ?? defaultNewArrivals(present, tonight))
  const lastBench = new Set(tonight.length ? tonight[tonight.length - 1].bench : [])
  const avg = present.reduce((s, id) => s + (counts.played[id] ?? 0), 0) / n

  const prio: Record<ID, number> = {}
  for (const id of present) {
    prio[id] =
      10 * ((counts.played[id] ?? 0) - avg) -
      15 * (counts.benched[id] ?? 0) -
      (lastBench.has(id) ? 100 : 0) -
      (newArr.has(id) ? 50 : 0) +
      rng()
  }

  let bench: ID[]
  const keep = input.keepBench
  if (keep && keep.length === slots && keep.every((id) => present.includes(id))) {
    bench = keep.slice()
  } else {
    bench = present
      .slice()
      .sort((a, b) => prio[b] - prio[a])
      .slice(0, slots)
  }

  // Wie het langst niet op de bank zat (onder de niet-bankers die al eens zaten)
  const sinceBench = (id: ID) => {
    const b = counts.benchedRounds[id]
    return b ? tonight.length - b[b.length - 1] : Infinity
  }

  for (const id of bench) {
    if (tonight.length === 0) {
      reasons[id] = 'Loting eerste ronde'
    } else if (newArr.has(id)) {
      reasons[id] = 'Net binnen'
    } else if (lastBench.has(id)) {
      reasons[id] = 'Kon niet anders: ook vorige ronde'
    } else if (!counts.benchedRounds[id]) {
      const pr = counts.playedRounds[id] ?? []
      reasons[id] = pr.length ? `Speelde ${formatRounds(pr)}` : 'Nog niet op de bank geweest'
    } else {
      const mine = sinceBench(id)
      const others = present.filter((p) => !bench.includes(p)).map(sinceBench)
      const longest = others.every((o) => o <= mine)
      const b = counts.benchedRounds[id]
      const after = (counts.playedRounds[id] ?? []).filter((r) => r > b[b.length - 1])
      reasons[id] = longest
        ? 'Langst niet op de bank geweest'
        : after.length
          ? `Speelde ${formatRounds(after)}`
          : 'Eerlijke verdeling bankbeurten'
    }
  }
  return { bench, reasons }
}

/** Kostenmodel voor stap 2, op indexen van de spelende spelers. */
export interface CostModel {
  ids: ID[]
  pc: Float64Array
  oc: Float64Array
  r: Float64Array
  wb: number
}

export function buildCostModel(
  playing: ID[],
  input: Pick<ScheduleInput, 'tonight' | 'history' | 'ratings' | 'weights' | 'avoid'>,
): CostModel {
  const m = playing.length
  const w = input.weights
  const tonightPairs = countPairs(input.tonight)
  const histPairs: PairCounts = { partners: new Map(), opponents: new Map() }
  input.history.slice(0, HISTORY_EVENINGS).forEach((ev, k) => {
    countPairs(ev, Math.pow(HISTORY_DECAY, k), histPairs)
  })
  const avoidPartners = new Set<string>()
  if (input.avoid)
    for (const c of input.avoid.courts) {
      avoidPartners.add(pairKey(c.teamA[0], c.teamA[1]))
      avoidPartners.add(pairKey(c.teamB[0], c.teamB[1]))
    }

  const pc = new Float64Array(m * m)
  const oc = new Float64Array(m * m)
  const r = new Float64Array(m)
  for (let i = 0; i < m; i++) {
    r[i] = input.ratings[playing[i]] ?? START_RATING
    for (let j = 0; j < m; j++) {
      if (i === j) continue
      const key = pairKey(playing[i], playing[j])
      pc[i * m + j] =
        w.partnerTonight * (tonightPairs.partners.get(key) ?? 0) +
        w.partnerHistory * (histPairs.partners.get(key) ?? 0) +
        (avoidPartners.has(key) ? 6 : 0)
      oc[i * m + j] =
        w.opponentTonight * (tonightPairs.opponents.get(key) ?? 0) +
        w.opponentHistory * (histPairs.opponents.get(key) ?? 0)
    }
  }
  return { ids: playing, pc, oc, r, wb: w.balance }
}

function courtCost(cm: CostModel, p: Int32Array, j: number): number {
  const m = cm.ids.length
  const a1 = p[4 * j],
    a2 = p[4 * j + 1],
    b1 = p[4 * j + 2],
    b2 = p[4 * j + 3]
  const { pc, oc, r } = cm
  return (
    pc[a1 * m + a2] +
    pc[b1 * m + b2] +
    oc[a1 * m + b1] +
    oc[a1 * m + b2] +
    oc[a2 * m + b1] +
    oc[a2 * m + b2] +
    (cm.wb * Math.abs(r[a1] + r[a2] - r[b1] - r[b2])) / 200
  )
}

/** Verbetert een indeling met wissels zolang de kosten dalen. */
function localSearch(cm: CostModel, p: Int32Array, cc: Float64Array): void {
  const m = p.length
  let improved = true
  while (improved) {
    improved = false
    for (let s = 0; s < m; s++) {
      for (let t = s + 1; t < m; t++) {
        const cs = s >> 2,
          ct = t >> 2
        // wisselen binnen hetzelfde team verandert niets
        if (cs === ct && (s & 2) === (t & 2)) continue
        const before = cs === ct ? cc[cs] : cc[cs] + cc[ct]
        const tmp = p[s]
        p[s] = p[t]
        p[t] = tmp
        const ns = courtCost(cm, p, cs)
        const nt = cs === ct ? ns : courtCost(cm, p, ct)
        const after = cs === ct ? ns : ns + nt
        if (after < before - 1e-9) {
          cc[cs] = ns
          cc[ct] = nt
          improved = true
        } else {
          p[t] = p[s]
          p[s] = tmp
        }
      }
    }
  }
}

export function arrangementCost(cm: CostModel, p: Int32Array): number {
  let total = 0
  for (let j = 0; j < p.length / 4; j++) total += courtCost(cm, p, j)
  return total
}

/** Stap 2: zoek een goede verdeling van de spelende spelers over de banen. */
export function searchCourts(
  cm: CostModel,
  rng: () => number,
  iterations = 3000,
  timeBudgetMs = 250,
): { perm: Int32Array; cost: number } {
  const m = cm.ids.length
  const nc = m / 4
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now()
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())
  let best: Int32Array | null = null
  let bestCost = Infinity
  const p = new Int32Array(m)
  const cc = new Float64Array(nc)
  for (let it = 0; it < iterations; it++) {
    for (let i = 0; i < m; i++) p[i] = i
    for (let i = m - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      const t = p[i]
      p[i] = p[j]
      p[j] = t
    }
    for (let j = 0; j < nc; j++) cc[j] = courtCost(cm, p, j)
    localSearch(cm, p, cc)
    let total = 0
    for (let j = 0; j < nc; j++) total += cc[j]
    if (total < bestCost - 1e-9) {
      bestCost = total
      best = p.slice()
    }
    if (bestCost < 1e-9) break
    if ((it & 31) === 31 && now() - start > timeBudgetMs) break
  }
  return { perm: best ?? p, cost: bestCost === Infinity ? 0 : bestCost }
}

/** Maakt een volledige indeling: bank, teams en banen. */
export function schedule(input: ScheduleInput): ScheduleResult {
  const rng = makeRng(input.seed)
  const maxCourts = input.maxCourts ?? 4
  const { bench, reasons } = chooseBench(input, rng)
  const benchSet = new Set(bench)
  const playing = input.present.filter((id) => !benchSet.has(id))
  if (playing.length === 0) return { courts: [], bench, benchReasons: reasons, cost: 0 }

  const cm = buildCostModel(playing, input)
  const { perm, cost } = searchCourts(cm, rng, input.iterations ?? 3000, input.timeBudgetMs ?? 250)
  const nc = Math.min(maxCourts, playing.length / 4)
  const numbers = shuffle(
    Array.from({ length: nc }, (_, i) => i + 1),
    rng,
  )
  const courts: Court[] = []
  for (let j = 0; j < nc; j++) {
    const g = (k: number) => playing[perm[4 * j + k]]
    courts.push({ court: numbers[j], teamA: [g(0), g(1)], teamB: [g(2), g(3)] })
  }
  courts.sort((a, b) => a.court - b.court)
  return { courts, bench, benchReasons: reasons, cost }
}

/** Stap 3: hoeveel spelende spelers hebben een partner die ze vanavond nog niet hadden. */
export function newPartnerStats(
  courts: { teamA: [ID, ID]; teamB: [ID, ID] }[],
  tonight: PastRound[],
): { fresh: number; playing: number } {
  const prev = countPairs(tonight).partners
  let fresh = 0
  for (const c of courts)
    for (const t of [c.teamA, c.teamB]) if (!prev.get(pairKey(t[0], t[1]))) fresh += 2
  return { fresh, playing: courts.length * 4 }
}

/**
 * Is de bankverdeling eerlijk? Geen bankspeler heeft minder gespeeld dan een
 * spelende speler (nieuwkomers tellen niet mee), en niemand zit onnodig twee
 * keer achter elkaar.
 */
export function isFairBench(
  present: ID[],
  tonight: PastRound[],
  bench: ID[],
  newArrivals?: ID[],
): boolean {
  if (bench.length === 0 || tonight.length === 0) return true
  const counts = tonightCounts(tonight)
  const newArr = new Set(newArrivals ?? defaultNewArrivals(present, tonight))
  const benchSet = new Set(bench)
  const playing = present.filter((id) => !benchSet.has(id) && !newArr.has(id))
  const minBenchPlayed = Math.min(...bench.map((id) => counts.played[id] ?? 0))
  const maxPlaying = Math.max(-Infinity, ...playing.map((id) => counts.played[id] ?? 0))
  const last = new Set(tonight[tonight.length - 1].bench)
  const repeated = bench.filter((id) => last.has(id)).length
  const avoidable = repeated > 0 && present.filter((id) => !last.has(id)).length >= bench.length
  return minBenchPlayed >= maxPlaying && !avoidable
}
