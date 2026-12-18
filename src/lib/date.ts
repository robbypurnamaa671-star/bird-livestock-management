// Local calendar dates as 'YYYY-MM-DD' strings. Never parse these with new Date(str),
// which treats them as UTC and can shift the day.

const pad = (n: number) => String(n).padStart(2, '0')

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function todayISO(): string {
  return toISODate(new Date())
}

export function nowLocal(): string {
  const d = new Date()
  return `${toISODate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function isISODate(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const d = parseDate(s)
  return toISODate(d) === s
}

export function isLocalDateTime(s: unknown): s is string {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) && isISODate(s.slice(0, 10)) && +s.slice(11, 13) < 24 && +s.slice(14, 16) < 60
}

export function parseDate(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function parseDateTime(s: string): Date {
  const d = parseDate(s)
  if (s.length >= 16) d.setHours(+s.slice(11, 13), +s.slice(14, 16))
  return d
}

export function addDays(iso: string, n: number): string {
  const d = parseDate(iso)
  d.setDate(d.getDate() + n)
  return toISODate(d)
}

/** Add calendar months; the 31st plus one month becomes the last day of the next month. */
export function addMonths(iso: string, n: number): string {
  const d = parseDate(iso)
  const day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + n)
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(day, last))
  return toISODate(d)
}

/** Whole calendar days from a to b (b − a), unaffected by daylight-saving shifts. */
export function daysBetween(a: string, b: string): number {
  const ua = Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))
  const ub = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10))
  return Math.round((ub - ua) / 86400000)
}

const dFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const dShort = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
const tFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })
const wFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

export const fmtDate = (iso: string) => (iso ? dFmt.format(parseDate(iso)) : '—')
export const fmtShort = (iso: string) => dShort.format(parseDate(iso))
export const fmtDateTime = (s: string) => `${dFmt.format(parseDate(s))}, ${tFmt.format(parseDateTime(s))}`
export const fmtLongToday = () => wFmt.format(new Date())

/** "in 3 days", "today", "5 days ago". */
export function relDays(n: number): string {
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n === -1) return 'yesterday'
  return n > 0 ? `in ${n} days` : `${-n} days ago`
}
