import { ChevronDown, Download, Pencil, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { exportBackup, importBackup, loadSampleData, setScore, validateBackup, type Backup } from '../actions'
import { IS_DEMO, SHOW_SAMPLE } from '../env'
import { cx, Page, PrimaryButton, Sheet } from '../components/ui'
import { longDate, monthShort, time } from '../format'
import type { AppData } from '../hooks'
import { hasResult } from '../logic/rating'
import { roundsOf } from '../logic/stats'
import type { Court, Round } from '../logic/types'
import { ScoreRow } from './Uitslagen'

interface Editing {
  round: Round
  court: Court
}

export function Historie({ data, toast }: { data: AppData; toast: (m: string) => void }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [pending, setPending] = useState<{ text: string; action: () => Promise<void>; done: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const name = (id: string) => data.names[id] ?? 'Onbekend'

  const evenings = data.evenings
    .map((e) => ({ e, rounds: roundsOf(e.id, data.rounds) }))
    .filter((x) => x.rounds.length > 0)
    .sort((a, b) => (a.e.date < b.e.date ? 1 : -1))
  const allCourts = data.rounds.flatMap((r) => r.courts)
  const withResult = allCourts.filter(hasResult).length
  const pct = allCourts.length ? Math.round((withResult / allCourts.length) * 100) : 0

  async function doExport() {
    const backup = await exportBackup()
    if (IS_DEMO) {
      // downloads zijn in de demo-omgeving geblokkeerd: kopieer naar het klembord
      try {
        await navigator.clipboard.writeText(JSON.stringify(backup))
        toast('Back-up gekopieerd naar het klembord')
      } catch {
        toast('Kopiëren lukte niet in deze omgeving')
      }
      return
    }
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `baanmeester-backup-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    toast('Back-up gedownload')
  }

  async function doImport(file: File) {
    try {
      const parsed = JSON.parse(await file.text())
      if (!validateBackup(parsed)) {
        toast('Dit is geen geldige Baanmeester-back-up')
        return
      }
      const backup: Backup = parsed
      setPending({
        text: `Back-up met ${backup.players.length} spelers en ${backup.evenings.length} avonden terugzetten? Dit vervangt alle huidige gegevens op deze telefoon.`,
        action: () => importBackup(backup),
        done: 'Back-up teruggezet',
      })
    } catch {
      toast('Kon het bestand niet lezen')
    }
  }

  return (
    <>
      <Page>
        <div className="pt-2" />
        <h1 className="page-title mt-2">Historie</h1>

        <div className="mt-4 grid grid-cols-3 gap-2">
          {(
            [
              [evenings.length, 'avonden'],
              [allCourts.length, 'wedstrijden'],
              [`${pct}%`, 'met uitslag'],
            ] as const
          ).map(([v, l]) => (
            <div key={l} className="rounded-[16px] border border-line bg-surface px-3 py-3">
              <div className="font-display text-[28px] leading-none font-bold tabular-nums">{v}</div>
              <div className="mt-1.5 text-[13px] text-muted">{l}</div>
            </div>
          ))}
        </div>

        <ul className="mt-5 flex flex-col gap-2.5">
          {evenings.map(({ e, rounds }) => {
            const open = openId === e.id
            const matches = rounds.reduce((s, r) => s + r.courts.length, 0)
            const people = new Set([...e.presentIds, ...rounds.flatMap((r) => [...r.bench, ...r.courts.flatMap((c) => [...c.teamA, ...c.teamB])])])
            const d = new Date(e.date)
            return (
              <li key={e.id} className="overflow-hidden rounded-[18px] border border-line bg-surface">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : e.id)}
                  className="flex min-h-[72px] w-full items-center gap-3 px-3.5 py-3 text-left"
                >
                  <span className="flex size-12 shrink-0 flex-col items-center justify-center rounded-[12px] bg-yellow-soft text-yellow-ink">
                    <span className="font-display text-[20px] leading-none font-bold">{d.getDate()}</span>
                    <span className="text-[11px] font-semibold">{monthShort(d)}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-semibold">{longDate(d)}</span>
                    <span className="block text-[13px] leading-snug text-muted">
                      {e.status === 'open' && <span className="font-semibold text-green">Avond open · </span>}
                      {people.size} spelers · {rounds.length} {rounds.length === 1 ? 'ronde' : 'rondes'} · {matches}{' '}
                      wedstrijden
                    </span>
                  </span>
                  <ChevronDown
                    size={20}
                    strokeWidth={2}
                    aria-hidden
                    className={cx('shrink-0 text-muted transition-transform', open && 'rotate-180')}
                  />
                </button>
                {open && (
                  <div className="border-t border-line px-3.5 pt-1 pb-3">
                    {rounds.map((r) => (
                      <div key={r.id} className="mt-3">
                        <h3 className="eyebrow">
                          Ronde {r.number} · {time(r.startedAt)}
                        </h3>
                        <ul className="mt-1">
                          {r.courts.map((c) => (
                            <li key={c.court}>
                              <button
                                type="button"
                                onClick={() => setEditing({ round: r, court: c })}
                                aria-label={`Uitslag baan ${c.court} ronde ${r.number} aanpassen`}
                                className="flex min-h-11 w-full items-center gap-2 rounded-[10px] py-1.5 text-left text-[14px] active:bg-ground"
                              >
                                <span className="min-w-0 flex-1">
                                  {name(c.teamA[0])} &amp; {name(c.teamA[1])} – {name(c.teamB[0])} &amp;{' '}
                                  {name(c.teamB[1])}
                                </span>
                                {hasResult(c) ? (
                                  <span className="shrink-0 font-semibold tabular-nums">
                                    {c.scoreA}–{c.scoreB}
                                  </span>
                                ) : (
                                  <span className="shrink-0 text-[13px] text-muted">geen uitslag</span>
                                )}
                                <Pencil size={14} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </li>
            )
          })}
        </ul>

        {evenings.length === 0 && (
          <p className="mt-6 rounded-[18px] border border-dashed border-line p-5 text-center text-[15px] text-muted">
            Nog geen gespeelde avonden.
          </p>
        )}

        <div className="mt-6 flex flex-col gap-2">
          <button
            type="button"
            onClick={doExport}
            className="flex h-12 items-center justify-center gap-2 rounded-[14px] border border-line bg-surface text-[15px] font-semibold active:bg-subtle"
          >
            <Download size={18} strokeWidth={2} aria-hidden />
            {IS_DEMO ? 'Kopieer back-up (JSON)' : 'Exporteer back-up (JSON)'}
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex h-12 items-center justify-center gap-2 rounded-[14px] border border-line bg-surface text-[15px] font-semibold active:bg-subtle"
          >
            <Upload size={18} strokeWidth={2} aria-hidden />
            Importeer back-up
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void doImport(f)
            }}
          />
          {SHOW_SAMPLE && (
            <button
              type="button"
              onClick={() =>
                setPending({
                  text: 'Voorbeelddata laden? Dit vervangt alle huidige gegevens.',
                  action: loadSampleData,
                  done: 'Voorbeelddata geladen',
                })
              }
              className="h-12 rounded-[14px] border border-dashed border-line text-[14px] font-semibold text-muted"
            >
              Laad voorbeelddata
            </button>
          )}
        </div>
      </Page>

      <Sheet open={!!pending} onClose={() => setPending(null)} title="Weet je het zeker?">
        {pending && (
          <>
            <p className="text-[15px]">{pending.text}</p>
            <PrimaryButton
              className="mt-4"
              onClick={async () => {
                const p = pending
                setPending(null)
                await p.action()
                toast(p.done)
              }}
            >
              Ja, doorgaan
            </PrimaryButton>
            <button
              type="button"
              onClick={() => setPending(null)}
              className="mt-1 h-11 w-full text-[15px] font-semibold underline underline-offset-4"
            >
              Annuleren
            </button>
          </>
        )}
      </Sheet>

      <EditScoreSheet editing={editing} names={data.names} onClose={() => setEditing(null)} toast={toast} />
    </>
  )
}

function EditScoreSheet({
  editing,
  names,
  onClose,
  toast,
}: {
  editing: Editing | null
  names: Record<string, string>
  onClose: () => void
  toast: (m: string) => void
}) {
  const [a, setA] = useState<number | undefined>()
  const [b, setB] = useState<number | undefined>()
  const [key, setKey] = useState<string | null>(null)
  const k = editing ? `${editing.round.id}-${editing.court.court}` : null
  if (k !== key) {
    setKey(k)
    setA(editing?.court.scoreA)
    setB(editing?.court.scoreB)
  }
  const n = (id: string) => names[id] ?? 'Onbekend'
  return (
    <Sheet
      open={!!editing}
      onClose={onClose}
      title={editing ? `Ronde ${editing.round.number} · baan ${editing.court.court}` : ''}
    >
      {editing && (
        <>
          <div className="rounded-[18px] border border-line bg-surface px-4 py-1">
            <ScoreRow
              names={`${n(editing.court.teamA[0])} & ${n(editing.court.teamA[1])}`}
              value={a}
              winner={false}
              onChange={(v) => {
                setA(v)
                if (b === undefined) setB(0)
              }}
            />
            <div className="h-px bg-line" aria-hidden />
            <ScoreRow
              names={`${n(editing.court.teamB[0])} & ${n(editing.court.teamB[1])}`}
              value={b}
              winner={false}
              onChange={(v) => {
                setB(v)
                if (a === undefined) setA(0)
              }}
            />
          </div>
          <p className="mt-2 text-[13px] text-muted">Het niveau wordt opnieuw berekend uit de hele geschiedenis.</p>
          <PrimaryButton
            className="mt-4"
            onClick={async () => {
              await setScore(editing.round.id, editing.court.court, a, b)
              toast('Uitslag aangepast')
              onClose()
            }}
          >
            Bewaar uitslag
          </PrimaryButton>
          <button
            type="button"
            onClick={async () => {
              await setScore(editing.round.id, editing.court.court, undefined, undefined)
              toast('Uitslag gewist')
              onClose()
            }}
            className="mt-1 h-11 w-full text-[15px] font-semibold underline underline-offset-4"
          >
            Geen uitslag
          </button>
        </>
      )}
    </Sheet>
  )
}
