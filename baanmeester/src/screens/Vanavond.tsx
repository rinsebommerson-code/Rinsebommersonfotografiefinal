import { Check, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  addPlayer,
  checkRegularGroup,
  closeEvening,
  ensureDraft,
  loadSampleData,
  renamePlayer,
  setArchived,
  togglePresent,
} from '../actions'
import { Avatar, BottomActions, cx, Page, Pill, PrimaryButton, Sheet, TopRow } from '../components/ui'
import { memoryOnly } from '../db'
import { IS_DEMO, SHOW_SAMPLE } from '../env'
import { headerDate, sameDay, shortDate, time } from '../format'
import { navigate, useLongPress, useNow, type AppData } from '../hooks'
import { benchCount, courtCount } from '../logic/schedule'
import { computePlayerStats, nextRoundNumber, roundsOf, runningRound } from '../logic/stats'
import type { Player } from '../logic/types'

export function Vanavond({ data, toast }: { data: AppData; toast: (m: string) => void }) {
  const now = useNow()
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState<string | null>(null)
  const [editing, setEditing] = useState<Player | null>(null)

  const ev = data.open
  const present = new Set(ev?.presentIds ?? [])
  const n = present.size
  const maxCourts = data.settings.courts
  const courts = courtCount(n, maxCourts)
  const bench = benchCount(n, maxCourts)
  const tonightRounds = ev ? roundsOf(ev.id, data.rounds) : []
  const running = runningRound(ev, data.rounds)
  const nextNo = nextRoundNumber(ev, data.rounds)
  const firstStart = tonightRounds[0]?.startedAt

  const stats = useMemo(
    () => computePlayerStats(data.evenings, data.rounds, now, ev?.id),
    [data.evenings, data.rounds, ev?.id],
  )

  const players = data.players
    .filter((p) => !p.archived)
    .filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, 'nl'))

  const hasPrevious = data.evenings.some((e) => e.id !== ev?.id)
  const staleEvening = ev && !sameDay(new Date(ev.date), now) && tonightRounds.length > 0

  function subline(p: Player): string {
    const arrived = ev?.arrivals[p.id]
    if (present.has(p.id) && arrived && firstStart && arrived > firstStart) return `Net binnen · ${time(arrived)}`
    const s = stats[p.id]
    const k = s?.evenings ?? 0
    if (k === 0) return 'Nieuw · 1e avond'
    if (k === 1) return 'Nieuw · 2e avond'
    const last = s!.lastEvening!
    return `Laatst: ${shortDate(last.date)} · ${last.rounds} ${last.rounds === 1 ? 'ronde' : 'rondes'}`
  }

  async function onPrimary() {
    if (running) return navigate('uitslagen')
    await ensureDraft()
    navigate('indeling')
  }

  const label = ev ? 'Avond open' : 'Nieuwe avond'

  return (
    <>
      <Page bottom={70}>
        <TopRow
          left={<span className="text-[14px] font-medium text-muted">{headerDate(now)}</span>}
          right={
            <Pill tone={ev ? 'yellow' : 'grey'}>
              {ev && <span className="size-1.5 rounded-full bg-ink" aria-hidden />}
              {label}
            </Pill>
          }
        />
        <h1 className="page-title mt-2">Wie is er?</h1>
        {IS_DEMO && (
          <p className="mt-2 text-[13px] text-muted">
            {memoryOnly
              ? 'Demoversie · deze browser staat geen opslag toe, dus gegevens verdwijnen bij herladen.'
              : 'Demoversie · wat je invult blijft alleen in je eigen browser.'}
          </p>
        )}

        {staleEvening && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-[14px] bg-subtle px-4 py-3 text-[14px]">
            <span>De avond van {shortDate(ev!.date)} staat nog open.</span>
            <button
              type="button"
              className="h-11 shrink-0 rounded-[10px] bg-surface px-3 font-semibold"
              onClick={async () => {
                await closeEvening()
                toast('Vorige avond afgesloten')
              }}
            >
              Afsluiten
            </button>
          </div>
        )}

        {/* Aanwezigheidskaart */}
        <section
          aria-label="Aanwezig"
          className="mt-5 flex items-center justify-between gap-4 rounded-[20px] bg-green px-5 py-4 text-white"
        >
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-[44px] leading-none font-bold tracking-[-0.02em]">{n}</span>
              <span className="text-[15px] font-medium text-white/90">aanwezig</span>
            </div>
            <p className="mt-1.5 text-[14px] text-white/90">
              {courts === 0
                ? 'Nog te weinig voor een baan'
                : `${courts} ${courts === 1 ? 'baan' : 'banen'} · ${bench} per ronde op de bank`}
            </p>
          </div>
          <div className="grid shrink-0 grid-cols-2 gap-1.5" aria-hidden>
            {Array.from({ length: 4 }, (_, i) => (
              <span
                key={i}
                className={cx(
                  'h-[26px] w-[19px] rounded-[4px] border-[1.5px]',
                  i < courts ? 'border-yellow bg-yellow' : 'border-white/45',
                )}
              />
            ))}
          </div>
        </section>

        {/* Zoeken + toevoegen */}
        <div className="mt-4 flex gap-2">
          <label className="relative flex-1">
            <span className="sr-only">Zoek speler</span>
            <Search
              size={18}
              strokeWidth={2}
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Zoek speler"
              className="h-12 w-full rounded-[14px] border border-line bg-surface pr-3 pl-10 text-[16px] placeholder:text-muted focus:border-green focus:outline-none"
            />
          </label>
          <button
            type="button"
            aria-label="Speler of gast toevoegen"
            onClick={() => setAdding(query.trim())}
            className="grid size-12 shrink-0 place-items-center rounded-[14px] bg-ink text-ground active:opacity-85"
          >
            <Plus size={22} strokeWidth={2} aria-hidden />
          </button>
        </div>

        <div className="mt-5 mb-1 flex items-center justify-between">
          <h2 className="eyebrow">Leden · tik om aan te vinken</h2>
          {hasPrevious && (
            <button
              type="button"
              className="-mr-2 h-11 rounded-[10px] px-2 text-[14px] font-semibold text-green underline-offset-2 active:underline"
              onClick={async () => {
                const added = await checkRegularGroup()
                toast(added ? `${added} ${added === 1 ? 'speler' : 'spelers'} aangevinkt` : 'Vaste groep is al aangevinkt')
              }}
            >
              Vaste groep
            </button>
          )}
        </div>

        <ul className="flex flex-col gap-1.5">
          {players.map((p) => (
            <li key={p.id}>
              <PlayerRow
                player={p}
                checked={present.has(p.id)}
                sub={subline(p)}
                onToggle={() => togglePresent(p.id)}
                onLongPress={() => setEditing(p)}
              />
            </li>
          ))}
        </ul>

        {players.length === 0 && (
          <div className="mt-6 rounded-[18px] border border-dashed border-line p-5 text-center text-[15px] text-muted">
            {query ? (
              <>
                Geen speler gevonden.{' '}
                <button type="button" className="font-semibold text-green" onClick={() => setAdding(query.trim())}>
                  Voeg “{query.trim()}” toe
                </button>
              </>
            ) : (
              'Nog geen spelers. Tik op + om iemand toe te voegen.'
            )}
          </div>
        )}

        {SHOW_SAMPLE && data.players.length === 0 && (
          <button
            type="button"
            className="mt-4 h-11 w-full rounded-[12px] border border-line bg-surface text-[14px] font-semibold"
            onClick={async () => {
              await loadSampleData()
              toast('Voorbeelddata geladen')
            }}
          >
            Laad voorbeelddata
          </button>
        )}
      </Page>

      <BottomActions>
        <PrimaryButton onClick={onPrimary} disabled={!running && courts === 0}>
          {running ? `Ga naar ronde ${running.number}` : `Maak indeling voor ronde ${nextNo}`}
        </PrimaryButton>
      </BottomActions>

      <AddPlayerSheet
        initial={adding}
        onClose={() => setAdding(null)}
        onAdd={async (name) => {
          await addPlayer(name)
          setAdding(null)
          setQuery('')
          toast(`${name} toegevoegd en aangevinkt`)
        }}
      />
      <EditPlayerSheet player={editing} onClose={() => setEditing(null)} toast={toast} />
    </>
  )
}

function PlayerRow({
  player,
  checked,
  sub,
  onToggle,
  onLongPress,
}: {
  player: Player
  checked: boolean
  sub: string
  onToggle: () => void
  onLongPress: () => void
}) {
  const handlers = useLongPress(onLongPress, onToggle)
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      {...handlers}
      className={cx(
        'flex min-h-[60px] w-full items-center gap-3 rounded-[16px] border px-3 py-2.5 text-left transition-colors',
        checked ? 'border-line bg-surface' : 'border-transparent bg-transparent active:bg-subtle',
      )}
    >
      <Avatar name={player.name} active={checked} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold">{player.name}</span>
        <span className="block truncate text-[13px] text-muted">{sub}</span>
      </span>
      <span
        aria-hidden
        className={cx(
          'grid size-8 shrink-0 place-items-center rounded-[9px] border-2',
          checked ? 'border-green bg-green text-white' : 'border-[#B9B5A8] bg-surface',
        )}
      >
        {checked && <Check size={20} strokeWidth={3} />}
      </span>
    </button>
  )
}

function AddPlayerSheet({
  initial,
  onClose,
  onAdd,
}: {
  initial: string | null
  onClose: () => void
  onAdd: (name: string) => void
}) {
  const [name, setName] = useState('')
  const open = initial !== null
  const [lastInitial, setLastInitial] = useState<string | null>(null)
  if (initial !== lastInitial) {
    setLastInitial(initial)
    setName(initial ?? '')
  }
  return (
    <Sheet open={open} onClose={onClose} title="Speler of gast toevoegen">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim()) onAdd(name.trim())
        }}
      >
        <label className="eyebrow block" htmlFor="new-name">
          Naam
        </label>
        <input
          id="new-name"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="off"
          className="mt-2 h-12 w-full rounded-[14px] border border-line bg-surface px-4 text-[16px] focus:border-green focus:outline-none"
        />
        <p className="mt-2 text-[13px] text-muted">Wordt meteen aangevinkt als aanwezig.</p>
        <PrimaryButton className="mt-4" disabled={!name.trim()} icon={<Plus size={20} aria-hidden />}>
          Toevoegen
        </PrimaryButton>
      </form>
    </Sheet>
  )
}

function EditPlayerSheet({
  player,
  onClose,
  toast,
}: {
  player: Player | null
  onClose: () => void
  toast: (m: string) => void
}) {
  const [name, setName] = useState('')
  const [lastId, setLastId] = useState<string | null>(null)
  if ((player?.id ?? null) !== lastId) {
    setLastId(player?.id ?? null)
    setName(player?.name ?? '')
  }
  return (
    <Sheet open={!!player} onClose={onClose} title={player?.name ?? ''}>
      {player && (
        <>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (!name.trim()) return
              await renamePlayer(player.id, name)
              toast('Naam gewijzigd')
              onClose()
            }}
          >
            <label className="eyebrow block" htmlFor="edit-name">
              Naam wijzigen
            </label>
            <div className="mt-2 flex gap-2">
              <input
                id="edit-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="off"
                className="h-12 min-w-0 flex-1 rounded-[14px] border border-line bg-surface px-4 text-[16px] focus:border-green focus:outline-none"
              />
              <button
                type="submit"
                disabled={!name.trim() || name.trim() === player.name}
                className="h-12 rounded-[14px] bg-yellow px-4 text-[15px] font-semibold text-ink disabled:bg-subtle disabled:text-muted"
              >
                Bewaar
              </button>
            </div>
          </form>
          <button
            type="button"
            onClick={async () => {
              await setArchived(player.id, true)
              toast(`${player.name} gearchiveerd`)
              onClose()
            }}
            className="mt-5 h-12 w-full rounded-[14px] border border-line bg-surface text-[15px] font-semibold text-ink active:bg-subtle"
          >
            Archiveren
          </button>
          <p className="mt-2 text-[13px] text-muted">
            Gearchiveerde spelers verdwijnen uit de lijst. Hun geschiedenis blijft bewaard; terugzetten kan bij Spelers.
          </p>
        </>
      )}
    </Sheet>
  )
}
