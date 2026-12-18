// Money formatting and cash-flow sums. Amounts are added in minor units (cents) so that
// decimal values never pick up floating-point noise. Records in a currency other than the
// selected one are never converted or mixed in: they are reported separately.
import { CURRENCIES } from './constants'
import { parseDate, toISODate, todayISO } from './date'
import type { Money } from './types'

const cache = new Map<string, Intl.NumberFormat>()
export function currencyDigits(code: string): number {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits ?? 2
  } catch {
    return 2
  }
}

export function fmtMoney(n: number | null | undefined, code: string, compact = false): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—'
  const locale = CURRENCIES.find((c) => c.code === code)?.locale ?? 'en-US'
  const key = `${code}|${compact}`
  let f = cache.get(key)
  if (!f) {
    try {
      f = new Intl.NumberFormat(locale, compact ? { style: 'currency', currency: code, notation: 'compact', maximumFractionDigits: 1 } : { style: 'currency', currency: code })
    } catch {
      f = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
    }
    cache.set(key, f)
  }
  return f.format(n)
}

const toMinor = (n: number) => Math.round(n * 100)
export const sumMoney = (list: number[]) => list.reduce((s, n) => s + toMinor(n), 0) / 100

export interface CashSummary {
  income: number
  expense: number
  net: number
  count: number
  /** Totals of records in other currencies, not included above. */
  other: { currency: string; income: number; expense: number; count: number }[]
}

export function summarize(list: Money[], currency: string, from = '', to = '9999-12-31'): CashSummary {
  let inc = 0
  let exp = 0
  let count = 0
  const other = new Map<string, { currency: string; income: number; expense: number; count: number }>()
  for (const m of list) {
    if (m.date < from || m.date > to) continue
    if (m.currency !== currency) {
      const o = other.get(m.currency) ?? { currency: m.currency, income: 0, expense: 0, count: 0 }
      if (m.type === 'income') o.income = sumMoney([o.income, m.amount])
      else o.expense = sumMoney([o.expense, m.amount])
      o.count++
      other.set(m.currency, o)
      continue
    }
    count++
    if (m.type === 'income') inc += toMinor(m.amount)
    else exp += toMinor(m.amount)
  }
  return { income: inc / 100, expense: exp / 100, net: (inc - exp) / 100, count, other: [...other.values()] }
}

export function byCategory(list: Money[], type: Money['type'], currency: string, from = '', to = '9999-12-31') {
  const m = new Map<string, number>()
  for (const x of list) {
    if (x.type !== type || x.currency !== currency || x.date < from || x.date > to) continue
    m.set(x.category, (m.get(x.category) ?? 0) + toMinor(x.amount))
  }
  const total = [...m.values()].reduce((a, b) => a + b, 0)
  return [...m]
    .map(([category, v]) => ({ category, amount: v / 100, share: total ? v / total : 0 }))
    .sort((a, b) => b.amount - a.amount)
}

export function monthRange(iso = todayISO()): [string, string] {
  const d = parseDate(iso)
  return [toISODate(new Date(d.getFullYear(), d.getMonth(), 1)), toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0))]
}

export function monthlyCash(list: Money[], currency: string, months: number, end = todayISO()) {
  const e = parseDate(end)
  const out: { month: string; income: number; expense: number; net: number }[] = []
  for (let i = months - 1; i >= 0; i--) {
    const first = toISODate(new Date(e.getFullYear(), e.getMonth() - i, 1))
    const [from, to] = monthRange(first)
    const s = summarize(list, currency, from, to)
    out.push({ month: first, income: s.income, expense: s.expense, net: s.net })
  }
  return out
}

/** A likely duplicate: same type, date, amount, currency and category (and description, when given). */
export function findDuplicate(list: Money[], m: Money): Money | undefined {
  return list.find(
    (x) =>
      x.id !== m.id &&
      x.type === m.type &&
      x.date === m.date &&
      x.currency === m.currency &&
      toMinor(x.amount) === toMinor(m.amount) &&
      x.category === m.category &&
      x.description.trim().toLowerCase() === m.description.trim().toLowerCase(),
  )
}
