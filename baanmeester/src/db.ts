import Dexie, { type DexieOptions, type EntityTable } from 'dexie'
import type { Evening, Player, Round, Settings } from './logic/types'

type DB = Dexie & {
  players: EntityTable<Player, 'id'>
  evenings: EntityTable<Evening, 'id'>
  rounds: EntityTable<Round, 'id'>
  settings: EntityTable<Settings, 'id'>
}

function create(options?: DexieOptions): DB {
  const d = new Dexie('baanmeester', options) as DB
  d.version(1).stores({
    players: 'id, name, archived',
    evenings: 'id, date, status',
    rounds: 'id, eveningId, startedAt',
    settings: 'id',
  })
  return d
}

// Wordt in initDb() aangemaakt, vóórdat de app rendert.
export let db: DB = undefined as unknown as DB

/** Gegevens worden alleen in het geheugen bewaard (opslag niet beschikbaar). */
export let memoryOnly = false

/** Opent de database; valt terug op geheugenopslag als IndexedDB geblokkeerd is. */
export async function initDb(): Promise<void> {
  try {
    // gooit een fout als de browser opslag blokkeert
    const idb = window.indexedDB
    if (!idb) throw new Error('geen IndexedDB')
    db = create({ indexedDB: idb, IDBKeyRange: window.IDBKeyRange })
    await db.open()
  } catch {
    const { indexedDB, IDBKeyRange } = await import('fake-indexeddb')
    db = create({ indexedDB, IDBKeyRange })
    memoryOnly = true
    await db.open()
  }
}

export function uid(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36)
}
