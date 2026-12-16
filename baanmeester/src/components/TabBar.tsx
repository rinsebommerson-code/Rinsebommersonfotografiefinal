import { CalendarCheck, History, Users } from 'lucide-react'
import { navigate, type Route } from '../hooks'
import { cx } from './ui'

const TABS = [
  { id: 'vanavond', label: 'Vanavond', icon: CalendarCheck },
  { id: 'spelers', label: 'Spelers', icon: Users },
  { id: 'historie', label: 'Historie', icon: History },
] as const

export function TabBar({ route }: { route: Route }) {
  const active = route === 'indeling' || route === 'uitslagen' ? 'vanavond' : route
  return (
    <nav
      aria-label="Hoofdmenu"
      className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur"
    >
      <ul className="mx-auto flex h-16 max-w-[480px]">
        {TABS.map(({ id, label, icon: Icon }) => {
          const on = active === id
          return (
            <li key={id} className="flex-1">
              <a
                href={id === 'vanavond' ? '#/' : `#/${id}`}
                aria-current={on ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault()
                  navigate(id)
                }}
                className={cx(
                  'flex h-full flex-col items-center justify-center gap-1 text-[12px] font-semibold',
                  on ? 'text-green' : 'text-muted',
                )}
              >
                <Icon size={22} strokeWidth={2} aria-hidden />
                {label}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
