import Dexie, { type EntityTable } from 'dexie'
import type { Evening, Player, Round, Settings } from './logic/types'

export const db = new Dexie('baanmeester') as Dexie & {
  players: EntityTable<Player, 'id'>
  evenings: EntityTable<Evening, 'id'>
  rounds: EntityTable<Round, 'id'>
  settings: EntityTable<Settings, 'id'>
}

db.version(1).stores({
  players: 'id, name, archived',
  evenings: 'id, date, status',
  rounds: 'id, eveningId, startedAt',
  settings: 'id',
})

export function uid(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36)
}
