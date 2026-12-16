import { Lock, Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { closeEvening, finishRound, makeDraft, setScore } from '../actions'
import { BackButton, BottomActions, cx, Page, Pill, PrimaryButton, TopRow } from '../components/ui'
import { navigate, useNow, useRedirectIf, type AppData } from '../hooks'
import { isFinished } from '../logic/rating'
import { runningRound } from '../logic/stats'
import type { Court } from '../logic/types'

export function courtStatus(c: Court): 'leeg' | 'bezig' | 'klaar' {
  if (c.scoreA === undefined && c.scoreB === undefined) return 'leeg'
  return isFinished(c) ? 'klaar' : 'bezig'
}

export function Uitslagen({ data, toast }: { data: AppData; toast: (m: string) => void }) {
  const now = useNow(15000)
  const round = runningRound(data.open, data.rounds)
  const [busy, setBusy] = useState(false)

  useRedirectIf(!round && !busy, 'vanavond')

  if (!round) return null
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(round.startedAt).getTime()) / 60000))
  const name = (id: string) => data.names[id] ?? 'Onbekend'

  async function saveAndNext() {
    setBusy(true)
    await finishRound(round!.id)
    const d = await makeDraft()
    setBusy(false)
    navigate(d && d.courts.length ? 'indeling' : 'vanavond', true)
  }

  async function close() {
    setBusy(true)
    await closeEvening()
    toast('Avond afgesloten en bewaard')
    navigate('historie', true)
    setBusy(false)
  }

  return (
    <>
      <Page bottom={116}>
        <TopRow
          left={<BackButton onClick={() => navigate('vanavond')} />}
          right={
            <Pill tone="yellow-soft">
              <span className="pulse-dot size-2 rounded-full bg-yellow-line" aria-hidden />
              Ronde loopt · {minutes} min
            </Pill>
          }
        />
        <h1 className="page-title mt-2">Uitslagen ronde {round.number}</h1>
        <p className="mt-2 text-[15px] text-muted">Vul in wat je hoort. Een gemiste uitslag is geen probleem.</p>

        <ol className="mt-5 flex flex-col gap-3">
          {round.courts.map((c) => {
            const status = courtStatus(c)
            const winA = status === 'klaar' && c.scoreA! > c.scoreB!
            const winB = status === 'klaar' && c.scoreB! > c.scoreA!
            return (
              <li key={c.court} className="rounded-[18px] border border-line bg-surface px-4 pt-3 pb-2">
                <div className="flex items-center justify-between">
                  <h2 className="eyebrow !text-ink">Baan {c.court}</h2>
                  <span
                    className={cx(
                      'text-[13px] font-semibold',
                      status === 'klaar' ? 'text-green' : status === 'bezig' ? 'text-yellow-ink' : 'text-muted',
                    )}
                  >
                    {status === 'klaar' ? 'Klaar' : status === 'bezig' ? 'Bezig' : 'Nog geen uitslag'}
                  </span>
                </div>
                <ScoreRow
                  names={`${name(c.teamA[0])} & ${name(c.teamA[1])}`}
                  value={c.scoreA}
                  winner={winA}
                  onChange={(v) => setScore(round.id, c.court, v, c.scoreB)}
                />
                <div className="h-px bg-line" aria-hidden />
                <ScoreRow
                  names={`${name(c.teamB[0])} & ${name(c.teamB[1])}`}
                  value={c.scoreB}
                  winner={winB}
                  onChange={(v) => setScore(round.id, c.court, c.scoreA, v)}
                />
              </li>
            )
          })}
        </ol>

        <p className="mt-4 flex items-start gap-2 text-[13px] text-muted">
          <Lock size={15} strokeWidth={2} className="mt-0.5 shrink-0" aria-hidden />
          Uitslagen helpen de app het niveau in te schatten. Alleen jij ziet die inschatting; spelers zien geen
          ranglijst.
        </p>
      </Page>

      <BottomActions>
        <PrimaryButton onClick={saveAndNext} disabled={busy}>
          Opslaan en indeling ronde {round.number + 1}
        </PrimaryButton>
        <button
          type="button"
          onClick={close}
          disabled={busy}
          className="mt-1 h-11 w-full text-[15px] font-semibold text-ink underline underline-offset-4"
        >
          Avond afsluiten
        </button>
      </BottomActions>
    </>
  )
}

export function ScoreRow({
  names,
  value,
  winner,
  onChange,
}: {
  names: string
  value?: number
  winner: boolean
  onChange: (v: number) => void
}) {
  const [typing, setTyping] = useState(false)
  const [text, setText] = useState('')
  const v = value ?? 0
  const commit = () => {
    setTyping(false)
    if (text.trim() === '') return
    const n = Math.max(0, Math.min(30, parseInt(text, 10)))
    if (!Number.isNaN(n)) onChange(n)
  }
  return (
    <div className="flex items-center gap-2 py-2">
      <span className={cx('min-w-0 flex-1 truncate text-[15px]', winner ? 'font-bold' : 'font-medium')}>{names}</span>
      <button
        type="button"
        aria-label={`Punt eraf voor ${names}`}
        disabled={v <= 0}
        onClick={() => onChange(v - 1)}
        className="grid size-11 shrink-0 place-items-center rounded-[12px] border border-line bg-ground text-ink active:bg-subtle disabled:opacity-40"
      >
        <Minus size={20} strokeWidth={2} aria-hidden />
      </button>
      {typing ? (
        <input
          autoFocus
          type="number"
          inputMode="numeric"
          min={0}
          max={30}
          aria-label={`Score ${names}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && commit()}
          className="font-display h-11 w-14 shrink-0 rounded-[10px] border-2 border-green bg-surface text-center text-[28px] font-bold focus:outline-none"
        />
      ) : (
        <button
          type="button"
          aria-label={`Score ${names}: ${value ?? 'leeg'}. Tik om te typen.`}
          onClick={() => {
            setText(value === undefined ? '' : String(value))
            setTyping(true)
          }}
          className={cx(
            'font-display h-11 w-14 shrink-0 rounded-[10px] text-center text-[30px] leading-none font-bold tabular-nums',
            winner ? 'text-green' : value === undefined ? 'text-muted' : 'text-ink',
          )}
        >
          {value ?? '–'}
        </button>
      )}
      <button
        type="button"
        aria-label={`Punt erbij voor ${names}`}
        disabled={v >= 30}
        onClick={() => onChange(v + 1)}
        className="grid size-11 shrink-0 place-items-center rounded-[12px] border border-line bg-ground text-ink active:bg-subtle disabled:opacity-40"
      >
        <Plus size={20} strokeWidth={2} aria-hidden />
      </button>
    </div>
  )
}
