const DAYS = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag']
const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december']

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function time(d: Date | string): string {
  const x = typeof d === 'string' ? new Date(d) : d
  return `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`
}

/** "wo 16 dec · 19:42" */
export function headerDate(d: Date): string {
  return `${DAYS[d.getDay()].slice(0, 2)} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} · ${time(d)}`
}

/** "9 dec" */
export function shortDate(d: Date | string): string {
  const x = typeof d === 'string' ? new Date(d) : d
  return `${x.getDate()} ${MONTHS[x.getMonth()].slice(0, 3)}`
}

/** "Woensdag 9 december" */
export function longDate(d: Date | string): string {
  const x = typeof d === 'string' ? new Date(d) : d
  return `${cap(DAYS[x.getDay()])} ${x.getDate()} ${MONTHS[x.getMonth()]}`
}

export function monthShort(d: Date | string): string {
  const x = typeof d === 'string' ? new Date(d) : d
  return MONTHS[x.getMonth()].slice(0, 3)
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}
