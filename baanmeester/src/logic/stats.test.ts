import { describe, expect, it } from 'vitest'
import { makeSeedData } from './seed'
import { computePlayerStats, newArrivals, runningRound, seasonStart } from './stats'
import type { Evening, Round } from './types'

describe('voorbeelddata en statistieken', () => {
  const today = new Date(2026, 11, 16, 19, 0)
  const data = makeSeedData(today)

  it('18 spelers en 2 avonden met 6 rondes', () => {
    expect(data.players).toHaveLength(18)
    expect(data.evenings).toHaveLength(2)
    expect(data.rounds).toHaveLength(12)
    expect(new Date(data.evenings[1].date).getDay()).toBe(3) // woensdag
  })

  it('telt gespeeld, bank en winst/verlies consistent', () => {
    const s = computePlayerStats(data.evenings, data.rounds, today)
    const totalPlayed = Object.values(s).reduce((a, x) => a + x.played, 0)
    expect(totalPlayed).toBe(12 * 16)
    const totalWins = Object.values(s).reduce((a, x) => a + x.wins, 0)
    const totalLosses = Object.values(s).reduce((a, x) => a + x.losses, 0)
    expect(totalWins).toBe(totalLosses)
    expect(s.p01.lastEvening?.rounds).toBeGreaterThan(0)
  })

  it('seizoen begint op 1 augustus', () => {
    expect(seasonStart(new Date(2026, 11, 16)).getFullYear()).toBe(2026)
    expect(seasonStart(new Date(2027, 2, 1)).getFullYear()).toBe(2026)
  })

  it('herkent lopende ronde en laatkomers', () => {
    const ev: Evening = { id: 'x', date: '2026-12-16T19:00:00.000Z', status: 'open', presentIds: ['a', 'b', 'c', 'd', 'e'], arrivals: { e: '2026-12-16T19:20:00.000Z' } }
    const r: Round = {
      id: 'r', eveningId: 'x', number: 1, startedAt: '2026-12-16T19:05:00.000Z', manuallyEdited: false,
      courts: [{ court: 1, teamA: ['a', 'b'], teamB: ['c', 'd'] }], bench: [],
    }
    expect(runningRound(ev, [r])?.id).toBe('r')
    expect(newArrivals(ev, [r])).toEqual(['e'])
    expect(runningRound(ev, [{ ...r, endedAt: '2026-12-16T19:20:00.000Z' }])).toBeUndefined()
  })
})
