import { db, uid } from './db'
import { ratingsFromHistory } from './logic/rating'
import { newSeed } from './logic/random'
import { schedule } from './logic/schedule'
import { makeSeedData } from './logic/seed'
import { buildScheduleInput, nextRoundNumber, presentKey, roundsOf, runningRound } from './logic/stats'
import type { Court, Draft, Evening, ID, Player, Round, Settings } from './logic/types'
import { DEFAULT_SETTINGS } from './logic/types'

export async function getSettings(): Promise<Settings> {
  return (await db.settings.get('settings')) ?? DEFAULT_SETTINGS
}

export async function openEvening(): Promise<Evening | undefined> {
  const open = await db.evenings.where('status').equals('open').toArray()
  return open.sort((a, b) => (a.date < b.date ? 1 : -1))[0]
}

async function ensureEvening(): Promise<Evening> {
  const ev = await openEvening()
  if (ev) return ev
  const fresh: Evening = {
    id: uid(),
    date: new Date().toISOString(),
    status: 'open',
    presentIds: [],
    arrivals: {},
  }
  await db.evenings.add(fresh)
  return fresh
}

export async function togglePresent(playerId: ID): Promise<void> {
  await db.transaction('rw', db.evenings, async () => {
    const ev = await ensureEvening()
    const present = ev.presentIds.includes(playerId)
    const presentIds = present ? ev.presentIds.filter((id) => id !== playerId) : [...ev.presentIds, playerId]
    const arrivals = { ...ev.arrivals }
    if (!present) arrivals[playerId] = new Date().toISOString()
    await db.evenings.update(ev.id, { presentIds, arrivals })
  })
}

/** Vinkt iedereen aan die de vorige avond aanwezig was. */
export async function checkRegularGroup(): Promise<number> {
  return db.transaction('rw', db.evenings, db.players, async () => {
    const ev = await ensureEvening()
    const prev = (await db.evenings.toArray())
      .filter((e) => e.id !== ev.id && e.date < ev.date)
      .sort((a, b) => (a.date < b.date ? 1 : -1))[0]
    if (!prev) return 0
    const active = new Set((await db.players.toArray()).filter((p) => !p.archived).map((p) => p.id))
    const now = new Date().toISOString()
    const add = prev.presentIds.filter((id) => active.has(id) && !ev.presentIds.includes(id))
    const arrivals = { ...ev.arrivals }
    for (const id of add) arrivals[id] = now
    await db.evenings.update(ev.id, { presentIds: [...ev.presentIds, ...add], arrivals })
    return add.length
  })
}

export async function addPlayer(name: string, markPresent = true): Promise<Player> {
  const p: Player = { id: uid(), name: name.trim(), createdAt: new Date().toISOString(), archived: false }
  await db.players.add(p)
  if (markPresent) await togglePresent(p.id)
  return p
}

export async function renamePlayer(id: ID, name: string): Promise<void> {
  await db.players.update(id, { name: name.trim() })
}

export async function setArchived(id: ID, archived: boolean): Promise<void> {
  await db.transaction('rw', db.players, db.evenings, async () => {
    await db.players.update(id, { archived })
    const ev = await openEvening()
    if (archived && ev?.presentIds.includes(id))
      await db.evenings.update(ev.id, { presentIds: ev.presentIds.filter((x) => x !== id) })
  })
}

/** Maakt (of vernieuwt) de voorgestelde indeling voor de volgende ronde. */
export async function makeDraft(opts: { again?: boolean } = {}): Promise<Draft | undefined> {
  const ev = await openEvening()
  if (!ev) return undefined
  const [evenings, rounds, settings] = await Promise.all([db.evenings.toArray(), db.rounds.toArray(), getSettings()])
  if (runningRound(ev, rounds)) return undefined
  const ratings = ratingsFromHistory(
    rounds.slice().sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1)),
    settings,
  ).ratings
  const seed = newSeed()
  const input = buildScheduleInput({
    evening: ev,
    evenings,
    rounds,
    ratings,
    weights: settings.weights,
    maxCourts: settings.courts,
    seed,
  })
  const prev = ev.draft
  if (opts.again && prev) {
    input.keepBench = prev.bench
    input.avoid = prev
  }
  const res = schedule(input)
  const draft: Draft = {
    number: nextRoundNumber(ev, rounds),
    courts: res.courts,
    bench: res.bench,
    benchReasons: res.benchReasons,
    manuallyEdited: false,
    presentKey: presentKey(ev.presentIds),
    seed,
  }
  if (opts.again && prev) {
    for (const id of draft.bench) if (prev.benchReasons[id]) draft.benchReasons[id] = prev.benchReasons[id]
  }
  await db.evenings.update(ev.id, { draft })
  return draft
}

/** Geeft een geldige indeling: maakt een nieuwe als de aanwezigheid veranderde. */
export async function ensureDraft(): Promise<void> {
  const ev = await openEvening()
  if (!ev) return
  const rounds = await db.rounds.toArray()
  if (runningRound(ev, rounds)) return
  const d = ev.draft
  if (!d || d.presentKey !== presentKey(ev.presentIds) || d.number !== nextRoundNumber(ev, rounds)) {
    await makeDraft()
  }
}

export type Slot = { kind: 'court'; court: number; team: 'A' | 'B'; pos: 0 | 1 } | { kind: 'bench'; index: number }

export function slotPlayer(d: { courts: Court[]; bench: ID[] }, s: Slot): ID {
  if (s.kind === 'bench') return d.bench[s.index]
  const c = d.courts.find((x) => x.court === s.court)!
  return (s.team === 'A' ? c.teamA : c.teamB)[s.pos]
}

export async function swapInDraft(a: Slot, b: Slot): Promise<void> {
  const ev = await openEvening()
  if (!ev?.draft) return
  const d: Draft = structuredClone(ev.draft)
  const pa = slotPlayer(d, a)
  const pb = slotPlayer(d, b)
  const put = (s: Slot, id: ID) => {
    if (s.kind === 'bench') d.bench[s.index] = id
    else {
      const c = d.courts.find((x) => x.court === s.court)!
      ;(s.team === 'A' ? c.teamA : c.teamB)[s.pos] = id
    }
  }
  put(a, pb)
  put(b, pa)
  for (const [s, id] of [
    [a, pb],
    [b, pa],
  ] as const) {
    if (s.kind === 'bench') d.benchReasons[id] = 'Handmatig gewisseld'
  }
  d.manuallyEdited = true
  await db.evenings.update(ev.id, { draft: d })
}

export async function startRound(): Promise<Round | undefined> {
  const ev = await openEvening()
  if (!ev?.draft || ev.draft.courts.length === 0) return undefined
  const d = ev.draft
  const round: Round = {
    id: uid(),
    eveningId: ev.id,
    number: d.number,
    startedAt: new Date().toISOString(),
    courts: d.courts.map((c) => ({ court: c.court, teamA: c.teamA, teamB: c.teamB })),
    bench: d.bench,
    benchReasons: d.benchReasons,
    manuallyEdited: d.manuallyEdited,
  }
  await db.transaction('rw', db.rounds, db.evenings, async () => {
    await db.rounds.add(round)
    await db.evenings.update(ev.id, { draft: undefined })
  })
  return round
}

export async function setScore(roundId: ID, court: number, scoreA?: number, scoreB?: number): Promise<void> {
  await db.transaction('rw', db.rounds, async () => {
    const r = await db.rounds.get(roundId)
    if (!r) return
    const clamp = (v?: number) => (v === undefined ? undefined : Math.max(0, Math.min(30, Math.round(v))))
    let a = clamp(scoreA)
    let b = clamp(scoreB)
    if ((a ?? 0) === 0 && (b ?? 0) === 0) {
      a = undefined
      b = undefined
    } else {
      a ??= 0
      b ??= 0
    }
    const courts = r.courts.map((c) => (c.court === court ? { ...c, scoreA: a, scoreB: b } : c))
    await db.rounds.update(roundId, { courts })
  })
}

export async function finishRound(roundId: ID): Promise<void> {
  await db.rounds.update(roundId, { endedAt: new Date().toISOString() })
}

export async function closeEvening(): Promise<void> {
  const ev = await openEvening()
  if (!ev) return
  const rounds = roundsOf(ev.id, await db.rounds.toArray())
  await db.transaction('rw', db.evenings, db.rounds, async () => {
    const now = new Date().toISOString()
    for (const r of rounds) if (!r.endedAt) await db.rounds.update(r.id, { endedAt: now })
    if (rounds.length === 0) await db.evenings.delete(ev.id)
    else await db.evenings.update(ev.id, { status: 'closed', closedAt: now, draft: undefined })
  })
}

// ---------- Back-up ----------

export interface Backup {
  app: 'baanmeester'
  version: 1
  exportedAt: string
  players: Player[]
  evenings: Evening[]
  rounds: Round[]
  settings: Settings[]
}

export async function exportBackup(): Promise<Backup> {
  const [players, evenings, rounds, settings] = await Promise.all([
    db.players.toArray(),
    db.evenings.toArray(),
    db.rounds.toArray(),
    db.settings.toArray(),
  ])
  return { app: 'baanmeester', version: 1, exportedAt: new Date().toISOString(), players, evenings, rounds, settings }
}

export function validateBackup(data: unknown): data is Backup {
  const d = data as Backup
  return (
    !!d &&
    d.app === 'baanmeester' &&
    Array.isArray(d.players) &&
    Array.isArray(d.evenings) &&
    Array.isArray(d.rounds) &&
    d.players.every((p) => typeof p.id === 'string' && typeof p.name === 'string') &&
    d.rounds.every((r) => typeof r.eveningId === 'string' && Array.isArray(r.courts))
  )
}

export async function importBackup(data: Backup): Promise<void> {
  await db.transaction('rw', [db.players, db.evenings, db.rounds, db.settings], async () => {
    await Promise.all([db.players.clear(), db.evenings.clear(), db.rounds.clear(), db.settings.clear()])
    await db.players.bulkAdd(data.players)
    await db.evenings.bulkAdd(data.evenings)
    await db.rounds.bulkAdd(data.rounds)
    if (data.settings?.length) await db.settings.bulkAdd(data.settings)
  })
}

export async function loadSampleData(): Promise<void> {
  const seed = makeSeedData(new Date())
  await importBackup({ app: 'baanmeester', version: 1, exportedAt: '', ...seed, settings: [] })
}
