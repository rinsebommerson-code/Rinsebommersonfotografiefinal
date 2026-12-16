import { ArrowRight, ChevronLeft, X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { initials } from '../format'

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

export function Page({ children, bottom = 0 }: { children: ReactNode; bottom?: number }) {
  // ruimte voor vaste onderknoppen + tabbalk (64px)
  return (
    <main
      className="pt-safe mx-auto w-full max-w-[480px] px-5"
      style={{ paddingBottom: `calc(${bottom + 64 + 24}px + env(safe-area-inset-bottom))` }}
    >
      {children}
    </main>
  )
}

export function TopRow({ left, right }: { left?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 pt-2">
      <div className="min-w-0">{left}</div>
      <div className="shrink-0">{right}</div>
    </div>
  )
}

export function BackButton({ onClick, label = 'Terug' }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-ml-2 inline-flex h-11 items-center gap-1 rounded-[12px] pr-3 pl-1 text-[15px] font-medium text-ink active:bg-subtle"
    >
      <ChevronLeft size={22} strokeWidth={2} aria-hidden />
      {label}
    </button>
  )
}

export function Pill({
  children,
  tone = 'yellow',
  className,
}: {
  children: ReactNode
  tone?: 'yellow' | 'green' | 'grey' | 'yellow-soft'
  className?: string
}) {
  const tones = {
    yellow: 'bg-yellow text-ink',
    'yellow-soft': 'bg-yellow-soft text-yellow-ink',
    green: 'bg-green-soft text-green',
    grey: 'bg-subtle text-muted',
  }
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

export function Avatar({ name, active }: { name: string; active?: boolean }) {
  return (
    <span
      aria-hidden
      className={cx(
        'grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-semibold',
        active ? 'bg-green-soft text-green' : 'bg-subtle text-muted',
      )}
    >
      {initials(name)}
    </span>
  )
}

export function PrimaryButton({
  children,
  onClick,
  disabled,
  icon = <ArrowRight size={20} strokeWidth={2} aria-hidden />,
  iconLeft,
  className,
}: {
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  icon?: ReactNode
  iconLeft?: ReactNode
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cx(
        'flex h-[54px] w-full items-center justify-center gap-2 rounded-[16px] bg-yellow px-5 text-[16px] font-semibold text-ink shadow-[0_1px_0_rgba(0,0,0,0.06)] transition active:brightness-95 disabled:bg-subtle disabled:text-muted',
        className,
      )}
    >
      {iconLeft}
      <span className="truncate">{children}</span>
      {!iconLeft && icon}
    </button>
  )
}

export function SecondaryButton({
  children,
  onClick,
  icon,
  className,
  disabled,
}: {
  children: ReactNode
  onClick?: () => void
  icon?: ReactNode
  className?: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cx(
        'flex h-[54px] items-center justify-center gap-2 rounded-[16px] border-[1.5px] border-ink/80 bg-surface px-4 text-[15px] font-semibold text-ink active:bg-subtle disabled:opacity-50',
        className,
      )}
    >
      {icon}
      {children}
    </button>
  )
}

/** Vaste balk met knoppen boven de tabbalk. */
export function BottomActions({ children }: { children: ReactNode }) {
  return (
    <div
      className="fixed inset-x-0 z-20 bg-gradient-to-t from-ground from-70% to-ground/0 pt-5"
      style={{ bottom: 'calc(64px + env(safe-area-inset-bottom))' }}
    >
      <div className="mx-auto w-full max-w-[480px] px-5 pb-3">{children}</div>
    </div>
  )
}

export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    ref.current?.focus()
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <button type="button" aria-label="Sluiten" className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="sheet-up relative max-h-[88dvh] w-full max-w-[480px] overflow-y-auto rounded-t-[22px] bg-ground px-5 pt-2 outline-none"
        style={{ paddingBottom: 'calc(20px + env(safe-area-inset-bottom))' }}
      >
        <div className="mx-auto mb-1 h-1 w-10 rounded-full bg-line" aria-hidden />
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-[22px] font-bold tracking-[-0.01em]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluiten"
            className="grid size-11 place-items-center rounded-full text-muted active:bg-subtle"
          >
            <X size={22} strokeWidth={2} aria-hidden />
          </button>
        </div>
        <div className="mt-2">{children}</div>
      </div>
    </div>
  )
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-[18px] border border-line bg-surface', className)}>{children}</div>
}

export function Toast({ message }: { message: string | null }) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center px-5 pt-safe"
    >
      {message && (
        <div className="mt-2 rounded-[14px] bg-ink px-4 py-3 text-[14px] font-medium text-ground shadow-lg">
          {message}
        </div>
      )}
    </div>
  )
}
