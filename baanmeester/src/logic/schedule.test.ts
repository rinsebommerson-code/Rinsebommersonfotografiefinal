import { describe, expect, it } from 'vitest'
import { makeRng } from './random'
import {
  benchCount,
  chooseBench,
  countPairs,
  courtCount,
  isFairBench,
  newPartnerStats,
  schedule,
  tonightCounts,
  type PastRound,
} from './schedule'
import { DEFAULT_WEIGHTS, type Court } from './types'

type SimRound = { courts: Court[]; bench: string[] }

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`)

function simulate(present: string[], rounds: number, seed = 1, ratings: Record<string, number> = {}) {
  const tonight: SimRound[] = []
  const rng = makeRng(seed)
  for (let i = 0; i < rounds; i++) {
    const res = schedule({
      present,
      tonight,
      history: [],
      ratings,
      weights: DEFAULT_WEIGHTS,
      seed: Math.floor(rng() * 1e9),
      iterations: 600,
    })
    tonight.push({ courts: res.courts, bench: res.bench })
  }
  return tonight
}

function checkRound(r: SimRound, present: string[]) {
  const all = [...r.bench, ...r.courts.flatMap((c) => [...c.teamA, ...c.teamB])]
  expect(all.slice().sort()).toEqual(present.slice().sort())
  expect(new Set(all).size).toBe(all.length)
}

describe('aantallen', () => {
  it('banen en bank', () => {
    expect([3, 4, 7, 8, 16, 18, 19, 20, 25].map((n) => courtCount(n))).toEqual([0, 1, 1, 2, 4, 4, 4, 4, 4])
    expect([3, 4, 7, 18, 25].map((n) => benchCount(n))).toEqual([3, 0, 3, 2, 9])
  })
})

describe('indeling', () => {
  it('iedere aanwezige staat precies één keer op baan of bank', () => {
    const present = ids(18)
    for (const r of simulate(present, 4)) {
      checkRound(r, present)
      expect(r.courts).toHaveLength(4)
      expect(r.bench).toHaveLength(2)
      expect(r.courts.map((c) => c.court).sort()).toEqual([1, 2, 3, 4])
    }
  })

  it('na 6 rondes met 18 spelers verschilt het aantal speelbeurten hooguit 1', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const present = ids(18)
      const { played } = tonightCounts(simulate(present, 6, seed))
      const counts = present.map((id) => played[id] ?? 0)
      expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1)
    }
  })

  it('niemand zit twee keer achter elkaar op de bank als dat te vermijden is', () => {
    for (const n of [5, 6, 7, 9, 10, 11, 13, 14, 15, 17, 18, 19, 21, 23]) {
      const present = ids(n)
      const rounds = simulate(present, 8, n)
      for (let i = 1; i < rounds.length; i++) {
        const prev = new Set(rounds[i - 1].bench)
        expect(rounds[i].bench.filter((id) => prev.has(id))).toEqual([])
      }
    }
  })

  it('als het niet anders kan, zit zo min mogelijk iemand opnieuw op de bank', () => {
    // 36 spelers: 16 spelen, 20 op de bank -> minstens 4 zitten weer
    const present = ids(36)
    const rounds = simulate(present, 3)
    for (let i = 1; i < rounds.length; i++) {
      const prev = new Set(rounds[i - 1].bench)
      expect(rounds[i].bench.filter((id) => prev.has(id))).toHaveLength(4)
    }
  })

  it('herhaalde partners komen zo weinig mogelijk voor', () => {
    for (const seed of [1, 2, 3]) {
      const rounds = simulate(ids(18), 6, seed)
      const partners = countPairs(rounds).partners
      const repeats = [...partners.values()].reduce((s, v) => s + Math.max(0, v - 1), 0)
      expect(repeats).toBe(0)
    }
    // 8 spelers, 7 rondes: precies genoeg partners voor iedereen
    const rounds = simulate(ids(8), 7, 9)
    const repeats = [...countPairs(rounds).partners.values()].filter((v) => v > 1)
    expect(repeats.length).toBeLessThanOrEqual(2)
  })

  it('partners uit de historie worden ook ontweken', () => {
    const present = ids(8)
    const history: PastRound[][] = [simulate(present, 3, 5)]
    const histPartners = countPairs(history[0]).partners
    const res = schedule({ present, tonight: [], history, ratings: {}, weights: DEFAULT_WEIGHTS, seed: 3 })
    const now = countPairs([{ courts: res.courts, bench: [] }]).partners
    for (const k of now.keys()) expect(histPartners.has(k)).toBe(false)
  })

  it('balans telt mee maar weegt licht', () => {
    const present = ids(8)
    const ratings = { p1: 1800, p2: 1780, p3: 1220, p4: 1200, p5: 1500, p6: 1500, p7: 1500, p8: 1500 }
    const res = schedule({ present, tonight: [], history: [], ratings, weights: DEFAULT_WEIGHTS, seed: 1 })
    for (const c of res.courts) {
      const a = (ratings[c.teamA[0] as keyof typeof ratings] + ratings[c.teamA[1] as keyof typeof ratings]) / 2
      const b = (ratings[c.teamB[0] as keyof typeof ratings] + ratings[c.teamB[1] as keyof typeof ratings]) / 2
      expect(Math.abs(a - b)).toBeLessThan(80)
    }
  })

  it('net binnen speelt meteen', () => {
    const present = ids(16)
    const tonight = simulate(present, 2)
    const withLate = [...present, 'laat1', 'laat2']
    const res = schedule({
      present: withLate,
      tonight,
      history: [],
      ratings: {},
      weights: DEFAULT_WEIGHTS,
      seed: 4,
    })
    expect(res.bench).not.toContain('laat1')
    expect(res.bench).not.toContain('laat2')
  })

  it('geeft per bankspeler een reden', () => {
    const present = ids(18)
    const tonight = simulate(present, 2, 7)
    const { bench, reasons } = chooseBench({ present, tonight }, makeRng(1))
    for (const id of bench) expect(reasons[id]).toMatch(/Speelde ronde 1 en 2|Langst niet/)
    expect(isFairBench(present, tonight, bench)).toBe(true)
  })

  it('"Opnieuw" houdt de bank en geeft een andere indeling', () => {
    const present = ids(18)
    const tonight = simulate(present, 2, 3)
    const base = { present, tonight, history: [], ratings: {}, weights: DEFAULT_WEIGHTS }
    const first = schedule({ ...base, seed: 10 })
    const again = schedule({ ...base, seed: 11, keepBench: first.bench, avoid: first })
    expect(again.bench.slice().sort()).toEqual(first.bench.slice().sort())
    const p1 = countPairs([{ courts: first.courts, bench: [] }]).partners
    const p2 = countPairs([{ courts: again.courts, bench: [] }]).partners
    const same = [...p2.keys()].filter((k) => p1.has(k)).length
    expect(same).toBeLessThan(4)
  })

  it('telt spelers met een nieuwe partner', () => {
    const present = ids(16)
    const tonight = simulate(present, 1)
    expect(newPartnerStats(tonight[0].courts, [])).toEqual({ fresh: 16, playing: 16 })
    expect(newPartnerStats(tonight[0].courts, tonight)).toEqual({ fresh: 0, playing: 16 })
  })

  it('is snel genoeg voor een telefoon', () => {
    const present = ids(18)
    const tonight = simulate(present, 4)
    const t0 = performance.now()
    schedule({ present, tonight, history: [tonight], ratings: {}, weights: DEFAULT_WEIGHTS, seed: 1 })
    expect(performance.now() - t0).toBeLessThan(400)
  })

  it('minder dan 4 spelers: iedereen op de bank', () => {
    const res = schedule({ present: ids(3), tonight: [], history: [], ratings: {}, weights: DEFAULT_WEIGHTS, seed: 1 })
    expect(res.courts).toEqual([])
    expect(res.bench).toHaveLength(3)
  })
})
