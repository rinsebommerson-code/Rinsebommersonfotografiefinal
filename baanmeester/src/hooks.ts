import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { db } from './db'
import { ratingsFromHistory } from './logic/rating'
import type { Evening, Player, Round, Settings } from './logic/types'
import { DEFAULT_SETTINGS } from './logic/types'

export interface AppData {
  players: Player[]
  evenings: Evening[]
  rounds: Round[]
  settings: Settings
  open?: Evening
  names: Record<string, string>
}

export function useAppData(): AppData | undefined {
  const raw = useLiveQuery(async () => {
    const [players, evenings, rounds, settings] = await Promise.all([
      db.players.toArray(),
      db.evenings.toArray(),
      db.rounds.toArray(),
      db.settings.get('settings'),
    ])
    return { players, evenings, rounds, settings: settings ?? DEFAULT_SETTINGS }
  }, [])
  return useMemo(() => {
    if (!raw) return undefined
    const rounds = raw.rounds.slice().sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1))
    const open = raw.evenings
      .filter((e) => e.status === 'open')
      .sort((a, b) => (a.date < b.date ? 1 : -1))[0]
    const names: Record<string, string> = {}
    for (const p of raw.players) names[p.id] = p.name
    return { ...raw, rounds, open, names }
  }, [raw])
}

export function useRatings(data: AppData | undefined) {
  return useMemo(
    () => (data ? ratingsFromHistory(data.rounds, data.settings) : undefined),
    [data],
  )
}

/** Huidige tijd, ververst elke `ms` milliseconden. */
export function useNow(ms = 30000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

// ---------- Hash-router ----------

export type Route = 'vanavond' | 'indeling' | 'uitslagen' | 'spelers' | 'historie'

function readRoute(): Route {
  const h = window.location.hash.replace(/^#\/?/, '')
  return (['indeling', 'uitslagen', 'spelers', 'historie'] as Route[]).includes(h as Route) ? (h as Route) : 'vanavond'
}

function subscribe(cb: () => void) {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, readRoute, () => 'vanavond')
}

export function navigate(r: Route, replace = false) {
  const hash = r === 'vanavond' ? '#/' : `#/${r}`
  if (replace) window.history.replaceState(null, '', hash)
  else window.location.hash = hash
  if (replace) window.dispatchEvent(new HashChangeEvent('hashchange'))
  window.scrollTo(0, 0)
}

// ---------- Lang indrukken ----------

export function useLongPress(onLongPress: () => void, onClick: () => void, ms = 500) {
  const timer = useRef<number | undefined>(undefined)
  const fired = useRef(false)
  const start = useRef<{ x: number; y: number } | null>(null)
  const clear = () => {
    window.clearTimeout(timer.current)
    timer.current = undefined
  }
  return {
    onPointerDown: (e: React.PointerEvent) => {
      fired.current = false
      start.current = { x: e.clientX, y: e.clientY }
      clear()
      timer.current = window.setTimeout(() => {
        fired.current = true
        if (navigator.vibrate) navigator.vibrate(15)
        onLongPress()
      }, ms)
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) clear()
    },
    onPointerUp: clear,
    onPointerLeave: clear,
    onPointerCancel: clear,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClick: () => {
      if (fired.current) {
        fired.current = false
        return
      }
      onClick()
    },
  }
}

/**
 * Stuurt door naar `route` als `cond` waar blijft. De korte vertraging geeft
 * de database-query tijd om bij te werken na een navigatie.
 */
export function useRedirectIf(cond: boolean, route: Route, delay = 600) {
  useEffect(() => {
    if (!cond) return
    const t = window.setTimeout(() => navigate(route, true), delay)
    return () => window.clearTimeout(t)
  }, [cond, route, delay])
}
