import { Lock } from 'lucide-react'
import { useMemo, useState } from 'react'
import { renamePlayer, setArchived } from '../actions'
import { cx, Page, Sheet } from '../components/ui'
import { useNow, useRatings, type AppData } from '../hooks'
import { SETTLED_AFTER, START_RATING, type RatingPoint } from '../logic/rating'
import { computePlayerStats, emptyStats, topEntry, type PlayerStats } from '../logic/stats'
import type { Player } from '../logic/types'

type Tab = 'niveau' | 'beurten'

export function Spelers({ data, toast }: { data: AppData; toast: (m: string) => void }) {
  const now = useNow(60000)
  const ratings = useRatings(data)
  const [tab, setTab] = useState<Tab>('niveau')
  const [detail, setDetail] = useState<Player | null>(null)
  const stats = useMemo(() => computePlayerStats(data.evenings, data.rounds, now), [data.evenings, data.rounds, now])
  if (!ratings) return null

  const active = data.players.filter((p) => !p.archived)
  const archived = data.players.filter((p) => p.archived)
  const r = (id: string) => ratings.ratings[id] ?? START_RATING
  const games = (id: string) => ratings.rated[id] ?? 0
  const st = (id: string) => stats[id] ?? emptyStats()
  const byLevel = active.slice().sort((a, b) => r(b.id) - r(a.id) || a.name.localeCompare(b.name, 'nl'))
  const byTurns = active
    .slice()
    .sort((a, b) => st(a.id).playedSeason - st(b.id).playedSeason || a.name.localeCompare(b.name, 'nl'))

  return (
    <>
      <Page>
        <div className="pt-2" />
        <h1 className="page-title mt-2">Spelers</h1>
        <div className="mt-3 flex items-center gap-2 rounded-[12px] bg-subtle px-3.5 py-2.5 text-[14px] text-muted">
          <Lock size={16} strokeWidth={2} aria-hidden />
          Alleen zichtbaar voor de wedstrijdleider
        </div>

        <div role="tablist" aria-label="Weergave" className="mt-4 grid grid-cols-2 gap-1 rounded-[14px] bg-subtle p-1">
          {(
            [
              ['niveau', 'Niveau'],
              ['beurten', 'Speelbeurten'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cx(
                'h-11 rounded-[11px] text-[15px] font-semibold',
                tab === id ? 'bg-surface text-ink shadow-sm' : 'text-muted',
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'niveau' ? (
          <ol className="mt-4 flex flex-col overflow-hidden rounded-[18px] border border-line bg-surface">
            {byLevel.map((p, i) => {
              const g = games(p.id)
              const unsure = g < SETTLED_AFTER
              const pct = Math.max(0, Math.min(1, (r(p.id) - 1200) / 600))
              return (
                <li key={p.id} className={cx(i > 0 && 'border-t border-line')}>
                  <button
                    type="button"
                    onClick={() => setDetail(p)}
                    className="flex min-h-[64px] w-full items-center gap-3 px-4 py-3 text-left active:bg-ground"
                  >
                    <span className="w-6 shrink-0 text-[14px] font-semibold text-muted tabular-nums">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[16px] font-semibold">{p.name}</span>
                        <span className="shrink-0 text-[12.5px] text-muted">
                          {unsure ? `nog onzeker · ${g} wedstr.` : `${g} wedstr.`}
                        </span>
                      </span>
                      <span className="mt-2 block h-1 overflow-hidden rounded-full bg-subtle" aria-hidden>
                        <span
                          className={cx('block h-full rounded-full', unsure ? 'bg-[#B9B5A8]' : 'bg-green')}
                          style={{ width: `${pct * 100}%` }}
                        />
                      </span>
                    </span>
                    <span className="font-display w-[58px] shrink-0 text-right text-[24px] leading-none font-bold tabular-nums">
                      {Math.round(r(p.id))}
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        ) : (
          <div className="mt-4 overflow-hidden rounded-[18px] border border-line bg-surface">
            <div className="grid grid-cols-[1fr_52px_64px_40px] items-end gap-1 border-b border-line px-4 py-2.5">
              <span className="eyebrow">Speler</span>
              <span className="eyebrow text-right">Dit seizoen</span>
              <span className="eyebrow text-right">Gespeeld</span>
              <span className="eyebrow text-right">Bank</span>
            </div>
            <ul>
              {byTurns.map((p, i) => {
                const s = st(p.id)
                const [mate] = topEntry(s.partners)
                return (
                  <li key={p.id} className={cx(i > 0 && 'border-t border-line')}>
                    <button
                      type="button"
                      onClick={() => setDetail(p)}
                      className="grid min-h-[60px] w-full grid-cols-[1fr_52px_64px_40px] items-center gap-1 px-4 py-2.5 text-left active:bg-ground"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[16px] font-semibold">{p.name}</span>
                        <span className="block text-[12.5px] leading-snug text-muted">
                          {mate ? `Vaakst samen met ${data.names[mate[0]] ?? '?'}` : 'Nog niet gespeeld'}
                        </span>
                      </span>
                      <span className="text-right text-[15px] tabular-nums">
                        {s.eveningsSeason}
                      </span>
                      <span className="text-right text-[17px] font-semibold tabular-nums">{s.playedSeason}</span>
                      <span className="text-right text-[17px] font-semibold text-yellow-ink tabular-nums">
                        {s.benchSeason}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            <p className="border-t border-line px-4 py-2.5 text-[12.5px] text-muted">
              Alles telt vanaf 1 augustus. Dit seizoen = aantal avonden aanwezig, gespeeld = wedstrijden, bank = bankbeurten.
            </p>
          </div>
        )}

        {active.length === 0 && (
          <p className="mt-6 text-center text-[15px] text-muted">Nog geen spelers. Voeg ze toe bij Vanavond.</p>
        )}

        {archived.length > 0 && (
          <section className="mt-6">
            <h2 className="eyebrow">Gearchiveerd</h2>
            <ul className="mt-2 flex flex-col gap-1.5">
              {archived.map((p) => (
                <li key={p.id} className="flex min-h-12 items-center justify-between gap-3 px-1">
                  <span className="text-[15px] text-muted">{p.name}</span>
                  <button
                    type="button"
                    className="h-11 rounded-[10px] px-3 text-[14px] font-semibold text-green"
                    onClick={async () => {
                      await setArchived(p.id, false)
                      toast(`${p.name} teruggezet`)
                    }}
                  >
                    Terugzetten
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </Page>

      <Sheet open={!!detail} onClose={() => setDetail(null)} title={detail?.name ?? ''}>
        {detail && (
          <PlayerDetail
            player={detail}
            rating={r(detail.id)}
            games={games(detail.id)}
            history={ratings.history[detail.id] ?? []}
            stats={st(detail.id)}
            names={data.names}
            onRename={async (n) => {
              await renamePlayer(detail.id, n)
              setDetail({ ...detail, name: n })
              toast('Naam gewijzigd')
            }}
            onArchive={async () => {
              await setArchived(detail.id, true)
              toast(`${detail.name} gearchiveerd`)
              setDetail(null)
            }}
          />
        )}
      </Sheet>
    </>
  )
}

function PlayerDetail({
  player,
  rating,
  games,
  history,
  stats,
  names,
  onRename,
  onArchive,
}: {
  player: Player
  rating: number
  games: number
  history: RatingPoint[]
  stats: PlayerStats
  names: Record<string, string>
  onRename: (n: string) => void
  onArchive: () => void
}) {
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(player.name)
  const partners = topEntry(stats.partners, 3)
  const opponents = topEntry(stats.opponents, 3)
  const tiles: [string, number, string?][] = [
    ['Gespeeld', stats.played],
    ['Bank', stats.bench, 'text-yellow-ink'],
    ['Gewonnen', stats.wins, 'text-green'],
    ['Verloren', stats.losses],
  ]
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end justify-between">
        <div>
          <span className="eyebrow">Niveau</span>
          <div className="font-display text-[40px] leading-none font-bold tabular-nums">{Math.round(rating)}</div>
        </div>
        <span className="pb-1 text-[13px] text-muted">
          {games < SETTLED_AFTER ? `nog onzeker · ${games} wedstr.` : `${games} wedstr. met uitslag`}
        </span>
      </div>

      <RatingChart points={history} />

      <div className="grid grid-cols-4 gap-2">
        {tiles.map(([label, v, cls]) => (
          <div key={label} className="rounded-[14px] border border-line bg-surface px-2 py-2.5 text-center">
            <div className={cx('font-display text-[22px] leading-none font-bold tabular-nums', cls)}>{v}</div>
            <div className="mt-1 text-[11.5px] text-muted">{label}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <PeopleList title="Vaakste partners" list={partners} names={names} />
        <PeopleList title="Vaakste tegenstanders" list={opponents} names={names} />
      </div>

      {renaming ? (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (name.trim()) {
              onRename(name.trim())
              setRenaming(false)
            }
          }}
        >
          <label className="sr-only" htmlFor="detail-name">
            Nieuwe naam
          </label>
          <input
            id="detail-name"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-12 min-w-0 flex-1 rounded-[14px] border border-line bg-surface px-4 text-[16px] focus:border-green focus:outline-none"
          />
          <button type="submit" className="h-12 rounded-[14px] bg-yellow px-4 text-[15px] font-semibold text-ink">
            Bewaar
          </button>
        </form>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setRenaming(true)}
            className="h-12 rounded-[14px] border border-line bg-surface text-[15px] font-semibold active:bg-subtle"
          >
            Naam wijzigen
          </button>
          <button
            type="button"
            onClick={onArchive}
            className="h-12 rounded-[14px] border border-line bg-surface text-[15px] font-semibold active:bg-subtle"
          >
            Archiveren
          </button>
        </div>
      )}
    </div>
  )
}

function PeopleList({ title, list, names }: { title: string; list: [string, number][]; names: Record<string, string> }) {
  return (
    <div>
      <h3 className="eyebrow">{title}</h3>
      {list.length === 0 ? (
        <p className="mt-1.5 text-[14px] text-muted">Nog niemand</p>
      ) : (
        <ul className="mt-1.5 flex flex-col gap-1">
          {list.map(([id, n]) => (
            <li key={id} className="flex justify-between gap-2 text-[14px]">
              <span className="truncate font-medium">{names[id] ?? '?'}</span>
              <span className="shrink-0 text-muted tabular-nums">{n}×</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function RatingChart({ points }: { points: RatingPoint[] }) {
  const W = 340
  const H = 120
  const pad = 8
  const values = [START_RATING, ...points.map((p) => p.rating)]
  if (values.length < 2)
    return (
      <div className="grid h-[120px] place-items-center rounded-[14px] border border-line bg-surface text-[14px] text-muted">
        Nog geen wedstrijden met uitslag
      </div>
    )
  const min = Math.min(...values) - 10
  const max = Math.max(...values) + 10
  const x = (i: number) => pad + (i / (values.length - 1)) * (W - 2 * pad)
  const y = (v: number) => pad + (1 - (v - min) / (max - min)) * (H - 2 * pad)
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const baseY = y(START_RATING)
  return (
    <figure className="rounded-[14px] border border-line bg-surface p-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-[120px] w-full" role="img" aria-label="Verloop van het niveau">
        <line x1={pad} x2={W - pad} y1={baseY} y2={baseY} stroke="#E3E0D6" strokeDasharray="4 4" />
        <path d={d} fill="none" stroke="#1E6B47" strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r={4} fill="#1E6B47" />
      </svg>
      <figcaption className="flex justify-between px-1 text-[11.5px] text-muted">
        <span>Start 1500</span>
        <span>{points.length} wedstrijden</span>
      </figcaption>
    </figure>
  )
}
