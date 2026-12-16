import { describe, expect, it } from 'vitest'
import {
  balanceLabel,
  computeRatings,
  expectedScore,
  hasResult,
  isFinished,
  marginFactor,
  START_RATING,
  type MatchRecord,
} from './rating'

const m = (i: number, a: [string, string], b: [string, string], sa?: number, sb?: number): MatchRecord => ({
  time: new Date(Date.UTC(2026, 0, 1, 20, i)).toISOString(),
  teamA: a,
  teamB: b,
  scoreA: sa,
  scoreB: sb,
})

describe('rating', () => {
  it('iedereen start op 1500', () => {
    const r = computeRatings([])
    expect(r.ratings.x ?? START_RATING).toBe(1500)
  })

  it('verwachte score volgt de Elo-formule', () => {
    expect(expectedScore(1500, 1500)).toBeCloseTo(0.5)
    expect(expectedScore(1600, 1500)).toBeCloseTo(1 / (1 + Math.pow(10, -100 / 400)))
  })

  it('marge-factor loopt van 1 tot 1.5', () => {
    expect(marginFactor(0)).toBe(1)
    expect(marginFactor(21)).toBe(1.5)
    expect(marginFactor(30)).toBe(1.5)
    expect(marginFactor(-21)).toBe(1.5)
    expect(marginFactor(10.5)).toBeCloseTo(1.25)
  })

  it('winst met 21-19 tussen nieuwe spelers: K=32, E=0.5', () => {
    const r = computeRatings([m(0, ['a', 'b'], ['c', 'd'], 21, 19)])
    const delta = 32 * marginFactor(2) * 0.5
    expect(r.ratings.a).toBeCloseTo(1500 + delta)
    expect(r.ratings.b).toBeCloseTo(1500 + delta)
    expect(r.ratings.c).toBeCloseTo(1500 - delta)
    expect(r.ratings.d).toBeCloseTo(1500 - delta)
  })

  it('grotere marge geeft grotere verandering', () => {
    const close = computeRatings([m(0, ['a', 'b'], ['c', 'd'], 21, 19)]).ratings.a
    const big = computeRatings([m(0, ['a', 'b'], ['c', 'd'], 21, 5)]).ratings.a
    expect(big).toBeGreaterThan(close)
  })

  it('wedstrijden zonder uitslag worden overgeslagen', () => {
    const r = computeRatings([m(0, ['a', 'b'], ['c', 'd']), m(1, ['a', 'c'], ['b', 'd'], 0, 0)])
    expect(r.ratings.a).toBeUndefined()
    expect(r.rated.a).toBeUndefined()
  })

  it('na 10 wedstrijden daalt K naar 16', () => {
    const games = Array.from({ length: 10 }, (_, i) => m(i, ['a', 'b'], ['c', 'd'], i % 2 ? 21 : 15, i % 2 ? 15 : 21))
    const r0 = computeRatings(games)
    const before = r0.ratings.a
    const r1 = computeRatings([...games, m(20, ['a', 'b'], ['c', 'd'], 21, 19)])
    const ea = expectedScore((before + r0.ratings.b) / 2, (r0.ratings.c + r0.ratings.d) / 2)
    expect(r1.ratings.a - before).toBeCloseTo(16 * marginFactor(2) * (1 - ea))
  })

  it('volgorde gaat op tijd, niet op invoervolgorde', () => {
    const g1 = m(1, ['a', 'b'], ['c', 'd'], 21, 10)
    const g2 = m(2, ['a', 'c'], ['b', 'd'], 10, 21)
    expect(computeRatings([g2, g1]).ratings).toEqual(computeRatings([g1, g2]).ratings)
  })

  it('beide spelers van een team krijgen dezelfde verandering', () => {
    const r = computeRatings([
      m(0, ['a', 'b'], ['c', 'd'], 21, 12),
      m(1, ['a', 'c'], ['b', 'd'], 21, 18),
      m(2, ['a', 'd'], ['b', 'c'], 12, 21),
    ])
    const h = r.history
    const deltaA = h.a[2].rating - h.a[1].rating
    const deltaD = h.d[2].rating - h.d[1].rating
    expect(deltaA).toBeCloseTo(deltaD)
  })

  it('herkent klare games', () => {
    expect(isFinished({ scoreA: 21, scoreB: 19 })).toBe(true)
    expect(isFinished({ scoreA: 21, scoreB: 20 })).toBe(false)
    expect(isFinished({ scoreA: 29, scoreB: 28 })).toBe(false)
    expect(isFinished({ scoreA: 30, scoreB: 29 })).toBe(true)
    expect(isFinished({ scoreA: 15, scoreB: 3 })).toBe(false)
    expect(hasResult({ scoreA: 15, scoreB: 3 })).toBe(true)
    expect(hasResult({})).toBe(false)
  })

  it('balanslabels op ratingverschil', () => {
    const r = { a: 1500, b: 1500, c: 1500, d: 1600, e: 1800, f: 1800 }
    expect(balanceLabel(r, ['a', 'b'], ['c', 'd'])).toBe('gelijk') // 50
    expect(balanceLabel(r, ['a', 'b'], ['c', 'e'])).toBe('licht') // 150
    expect(balanceLabel(r, ['a', 'b'], ['e', 'f'])).toBe('duidelijk') // 300
  })
})
