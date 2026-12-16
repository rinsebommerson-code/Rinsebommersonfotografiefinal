import { ArrowLeftRight, Check, Info, Play, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ensureDraft, makeDraft, slotPlayer, startRound, swapInDraft, type Slot } from '../actions'
import { BackButton, BottomActions, cx, Page, Pill, PrimaryButton, SecondaryButton, TopRow } from '../components/ui'
import { navigate, useRatings, useRedirectIf, type AppData } from '../hooks'
import { balanceLabel, type BalanceLabel } from '../logic/rating'
import { isFairBench, newPartnerStats } from '../logic/schedule'
import { newArrivals, roundsOf, runningRound } from '../logic/stats'
import type { ID } from '../logic/types'

const BALANCE: Record<BalanceLabel, { text: string; tone: 'green' | 'grey' | 'yellow-soft' }> = {
  gelijk: { text: 'Gelijk opgaand', tone: 'green' },
  licht: { text: 'Licht verschil', tone: 'grey' },
  duidelijk: { text: 'Duidelijk verschil', tone: 'yellow-soft' },
}

const sameSlot = (a: Slot, b: Slot) =>
  a.kind === 'bench'
    ? b.kind === 'bench' && a.index === b.index
    : b.kind === 'court' && a.court === b.court && a.team === b.team && a.pos === b.pos

export function Indeling({ data }: { data: AppData }) {
  const ratings = useRatings(data)
  const [selected, setSelected] = useState<Slot | null>(null)
  const [busy, setBusy] = useState(false)
  const ev = data.open
  const running = runningRound(ev, data.rounds)

  useRedirectIf(!ev, 'vanavond')
  useRedirectIf(!!running && !busy, 'uitslagen')
  const needsDraft = !!ev && !running
  useEffect(() => {
    if (needsDraft) void ensureDraft()
  }, [needsDraft, ev?.presentIds.length])

  const draft = ev?.draft
  if (!ev || !draft || !ratings) {
    return (
      <Page>
        <TopRow left={<BackButton onClick={() => navigate('vanavond')} />} />
        <p className="mt-10 text-center text-muted">Indeling maken…</p>
      </Page>
    )
  }

  const tonight = roundsOf(ev.id, data.rounds)
  const { fresh, playing } = newPartnerStats(draft.courts, tonight)
  const fair = isFairBench(ev.presentIds, tonight, draft.bench, newArrivals(ev, tonight))
  const name = (id: ID) => data.names[id] ?? 'Onbekend'

  async function tap(slot: Slot) {
    if (!selected) return setSelected(slot)
    if (sameSlot(selected, slot)) return setSelected(null)
    const a = selected
    setSelected(null)
    await swapInDraft(a, slot)
  }

  const nameBtn = (slot: Slot) => {
    const id = slotPlayer(draft, slot)
    const on = !!selected && sameSlot(selected, slot)
    return (
      <button
        key={slot.kind === 'bench' ? `b${slot.index}` : `${slot.court}${slot.team}${slot.pos}`}
        type="button"
        aria-pressed={on}
        onClick={() => tap(slot)}
        className={cx(
          'h-11 min-w-0 flex-1 truncate rounded-[10px] border px-2.5 text-[15px] font-semibold transition-colors',
          on ? 'border-2 border-yellow-line bg-yellow-soft' : 'border-line bg-ground/60 active:bg-subtle',
        )}
      >
        {name(id)}
      </button>
    )
  }

  const selectedName = selected ? name(slotPlayer(draft, selected)) : ''
  const courts = draft.courts.length

  return (
    <>
      <Page bottom={70}>
        <TopRow
          left={<BackButton onClick={() => navigate('vanavond')} />}
          right={
            <span className="text-[14px] font-medium text-muted">
              {ev.presentIds.length} aanwezig · {courts} {courts === 1 ? 'baan' : 'banen'}
            </span>
          }
        />
        <h1 className="page-title mt-2">Ronde {draft.number}</h1>

        <p className="mt-2 flex items-start gap-2 text-[14px] font-medium">
          {fair ? (
            <Check size={18} strokeWidth={2.5} className="mt-px shrink-0 text-green" aria-hidden />
          ) : (
            <Info size={18} strokeWidth={2} className="mt-px shrink-0 text-yellow-ink" aria-hidden />
          )}
          <span>
            {fair ? 'Eerlijk verdeeld' : 'Bankbeurten wijken af'} · {fresh} van {playing} spelers met een nieuwe
            partner
            {draft.manuallyEdited && <span className="text-muted"> · handmatig aangepast</span>}
          </span>
        </p>

        <div
          aria-live="polite"
          className={cx(
            'mt-4 flex min-h-11 items-center gap-2.5 rounded-[12px] px-3.5 py-2.5 text-[14px] transition-colors',
            selected ? 'bg-yellow-soft text-yellow-ink' : 'bg-subtle text-muted',
          )}
        >
          <ArrowLeftRight size={18} strokeWidth={2} className="shrink-0" aria-hidden />
          {selected ? (
            <span>
              Tik nu de speler waarmee <strong className="font-semibold">{selectedName}</strong> wisselt.
            </span>
          ) : (
            <span>Niet tevreden? Tik twee spelers om ze te wisselen.</span>
          )}
        </div>

        <ol className="mt-4 flex flex-col gap-3">
          {draft.courts.map((c) => {
            const b = BALANCE[balanceLabel(ratings.ratings, c.teamA, c.teamB)]
            return (
              <li key={c.court} className="flex overflow-hidden rounded-[18px] border border-line bg-surface">
                <div className="flex w-[58px] shrink-0 flex-col items-center justify-center bg-green text-white">
                  <span className="text-[10.5px] font-semibold tracking-[0.08em]">BAAN</span>
                  <span className="font-display text-[30px] leading-none font-bold">{c.court}</span>
                </div>
                <div className="min-w-0 flex-1 p-2.5">
                  <div className="flex gap-2">
                    {nameBtn({ kind: 'court', court: c.court, team: 'A', pos: 0 })}
                    {nameBtn({ kind: 'court', court: c.court, team: 'A', pos: 1 })}
                  </div>
                  <div className="my-1.5 flex items-center gap-2">
                    <span className="h-px flex-1 bg-line" aria-hidden />
                    <span className="text-[10.5px] font-semibold tracking-[0.08em] text-muted">TEGEN</span>
                    <span className="h-px flex-1 bg-line" aria-hidden />
                    <Pill tone={b.tone} className="!px-2 !py-0.5 !text-[11px]">
                      {b.text}
                    </Pill>
                  </div>
                  <div className="flex gap-2">
                    {nameBtn({ kind: 'court', court: c.court, team: 'B', pos: 0 })}
                    {nameBtn({ kind: 'court', court: c.court, team: 'B', pos: 1 })}
                  </div>
                </div>
              </li>
            )
          })}
        </ol>

        {draft.bench.length > 0 && (
          <section className="mt-3 rounded-[18px] border-2 border-dashed border-yellow-line bg-surface p-3.5">
            <h2 className="eyebrow !text-yellow-ink">Op de bank deze ronde</h2>
            <ul className="mt-2 flex flex-col gap-2">
              {draft.bench.map((id, i) => (
                <li key={id} className="flex items-center gap-3">
                  <div className="flex w-[44%] shrink-0">
                    {nameBtn({ kind: 'bench', index: i })}
                  </div>
                  <span className="min-w-0 text-[13px] leading-snug text-muted">{draft.benchReasons[id]}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </Page>

      <BottomActions>
        <div className="flex gap-2.5">
          <SecondaryButton
            disabled={busy}
            onClick={async () => {
              setSelected(null)
              setBusy(true)
              await makeDraft({ again: true })
              setBusy(false)
            }}
            icon={<RotateCcw size={19} strokeWidth={2} aria-hidden className={busy ? 'animate-spin' : ''} />}
            className="w-[40%]"
          >
            Opnieuw
          </SecondaryButton>
          <PrimaryButton
            className="flex-1"
            disabled={busy || courts === 0}
            iconLeft={<Play size={19} strokeWidth={2} fill="currentColor" aria-hidden />}
            onClick={async () => {
              const r = await startRound()
              if (r) navigate('uitslagen', true)
            }}
          >
            Start ronde {draft.number}
          </PrimaryButton>
        </div>
      </BottomActions>
    </>
  )
}
