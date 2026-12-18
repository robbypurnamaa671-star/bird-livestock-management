// Egg production and incubation calculations. All figures come from saved records.
import { addDays, daysBetween, parseDate, toISODate, todayISO } from './date'
import { round } from './num'
import type { AppData, Batch, EggRecord } from './types'

export const usable = (e: Pick<EggRecord, 'total' | 'broken' | 'damaged' | 'rejected'>) => Math.max(0, e.total - e.broken - e.damaged - e.rejected)
export const pct = (n: number, d: number) => (d > 0 ? round((n / d) * 100, 1) : null)

/** Key identifying where eggs came from, used to detect a second record for the same source and day. */
export const eggSourceKey = (e: Pick<EggRecord, 'target' | 'groupId' | 'birdId' | 'breedingGroupId'>) =>
  e.target === 'group' ? `g:${e.groupId}` : e.target === 'bird' ? `b:${e.birdId}` : e.target === 'breeding' ? `bg:${e.breedingGroupId}` : 'none'

export function findSameDayRecord(eggs: EggRecord[], rec: EggRecord): EggRecord | undefined {
  const k = eggSourceKey(rec)
  return eggs.find((e) => e.id !== rec.id && e.date === rec.date && eggSourceKey(e) === k)
}

export interface EggTotals {
  records: number
  total: number
  usable: number
  broken: number
  damaged: number
  rejected: number
  selected: number
  days: number
  avgPerDay: number | null
  usablePct: number | null
}

export function eggTotals(list: EggRecord[], from: string, to: string): EggTotals {
  const t = { records: 0, total: 0, usable: 0, broken: 0, damaged: 0, rejected: 0, selected: 0 }
  for (const e of list) {
    if (e.date < from || e.date > to) continue
    t.records++
    t.total += e.total
    t.usable += usable(e)
    t.broken += e.broken
    t.damaged += e.damaged
    t.rejected += e.rejected
    t.selected += e.selected
  }
  // Average over the calendar days of the period that have started (up to today).
  const end = to < todayISO() ? to : todayISO()
  const days = end >= from ? daysBetween(from, end) + 1 : 0
  return { ...t, days, avgPerDay: days > 0 ? round(t.total / days, 1) : null, usablePct: pct(t.usable, t.total) }
}

/** Daily totals for each day in [from, to]. */
export function dailySeries(list: EggRecord[], from: string, to: string): { date: string; total: number; usable: number }[] {
  const m = new Map<string, { total: number; usable: number }>()
  for (const e of list) {
    if (e.date < from || e.date > to) continue
    const x = m.get(e.date) ?? { total: 0, usable: 0 }
    x.total += e.total
    x.usable += usable(e)
    m.set(e.date, x)
  }
  const out = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push({ date: d, ...(m.get(d) ?? { total: 0, usable: 0 }) })
  return out
}

/** Monday-based week start. */
export function weekStart(iso: string): string {
  const d = parseDate(iso)
  const dow = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - dow)
  return toISODate(d)
}

export function weeklySeries(list: EggRecord[], weeks: number, end = todayISO()) {
  const last = weekStart(end)
  const out: { date: string; total: number; usable: number }[] = []
  for (let i = weeks - 1; i >= 0; i--) {
    const from = addDays(last, -7 * i)
    const to = addDays(from, 6)
    const t = eggTotals(list, from, to)
    out.push({ date: from, total: t.total, usable: t.usable })
  }
  return out
}

export function monthlySeries(list: EggRecord[], months: number, end = todayISO()) {
  const out: { date: string; total: number; usable: number }[] = []
  const e = parseDate(end)
  for (let i = months - 1; i >= 0; i--) {
    const first = new Date(e.getFullYear(), e.getMonth() - i, 1)
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0)
    const t = eggTotals(list, toISODate(first), toISODate(last))
    out.push({ date: toISODate(first), total: t.total, usable: t.usable })
  }
  return out
}

/**
 * Hen-day egg production rate = eggs laid ÷ (laying females present × days) × 100.
 * Only records that state how many eligible laying females were present that day are used,
 * so the denominator is always the birds that could actually have laid.
 */
export function productionRate(list: EggRecord[], from: string, to: string): { rate: number | null; eggs: number; femaleDays: number; used: number; skipped: number } {
  let eggs = 0
  let fd = 0
  let used = 0
  let skipped = 0
  for (const e of list) {
    if (e.date < from || e.date > to) continue
    if (!e.layingFemales) {
      skipped++
      continue
    }
    eggs += e.total
    fd += e.layingFemales
    used++
  }
  return { rate: pct(eggs, fd), eggs, femaleDays: fd, used, skipped }
}

/** Per-source comparison for a period. */
export function bySource(d: AppData, from: string, to: string) {
  const m = new Map<string, { key: string; label: string; total: number; usable: number; records: number; list: EggRecord[] }>()
  const gName = new Map(d.groups.map((g) => [g.id, g.name]))
  const bgName = new Map(d.breedingGroups.map((g) => [g.id, g.name]))
  const bName = new Map(d.birds.map((b) => [b.id, [b.tag, b.name].filter(Boolean).join(' · ') || 'Bird']))
  for (const e of d.eggs) {
    if (e.date < from || e.date > to) continue
    const key = eggSourceKey(e)
    const label = e.target === 'group' ? (gName.get(e.groupId) ?? 'Group') : e.target === 'bird' ? (bName.get(e.birdId) ?? 'Bird') : e.target === 'breeding' ? `${bgName.get(e.breedingGroupId) ?? 'Breeding group'} (breeding)` : 'Unassigned'
    const x = m.get(key) ?? { key, label, total: 0, usable: 0, records: 0, list: [] }
    x.total += e.total
    x.usable += usable(e)
    x.records++
    x.list.push(e)
    m.set(key, x)
  }
  return [...m.values()]
    .map((x) => ({ ...x, rate: productionRate(x.list, from, to).rate }))
    .sort((a, b) => b.total - a.total)
}

// ---------- incubation ----------

export const expectedHatch = (b: Pick<Batch, 'startDate' | 'incubationDays'>) => addDays(b.startDate, b.incubationDays)

/** Day of incubation (day 1 = the start date). */
export const incubationDay = (b: Pick<Batch, 'startDate'>, today = todayISO()) => daysBetween(b.startDate, today) + 1

/** Hatch success rate = successful hatchlings ÷ eggs incubated × 100. */
export const hatchRate = (b: Pick<Batch, 'eggs' | 'hatched'>) => pct(b.hatched, b.eggs)

/** Eggs that did not hatch (including those removed at candling). */
export const unsuccessful = (b: Pick<Batch, 'eggs' | 'hatched' | 'status'>) => (b.status === 'incubating' ? 0 : Math.max(0, b.eggs - b.hatched))

export function hatchSummary(batches: Batch[], from = '', to = '9999-12-31') {
  const done = batches.filter((b) => b.status !== 'incubating' && (b.hatchDate || b.startDate) >= from && (b.hatchDate || b.startDate) <= to)
  const eggs = done.reduce((n, b) => n + b.eggs, 0)
  const hatched = done.reduce((n, b) => n + b.hatched, 0)
  return { batches: done.length, eggs, hatched, rate: pct(hatched, eggs) }
}
