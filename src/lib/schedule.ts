// Recurring tasks and feeding-schedule slots.
import { addDays, addMonths, parseDate, todayISO } from './date'
import type { AppData, Repeat, Schedule, ScheduleDone, Task } from './types'

export function step(date: string, repeat: Repeat, every: number): string {
  const n = Math.max(1, every || 1)
  if (repeat === 'daily') return addDays(date, n)
  if (repeat === 'weekly') return addDays(date, 7 * n)
  if (repeat === 'monthly') return addMonths(date, n)
  return date
}

/** Next due date after completing the occurrence on `due`; skips occurrences already in the past. */
export function nextDue(t: Pick<Task, 'due' | 'repeat' | 'every'>, today = todayISO()): string {
  if (t.repeat === 'none') return t.due
  let d = step(t.due, t.repeat, t.every)
  let guard = 0
  while (d < today && guard++ < 5000) d = step(d, t.repeat, t.every)
  return d
}

/** Occurrences of a task in [from, to] (open tasks only; recurring tasks are projected forward). */
export function occurrences(t: Task, from: string, to: string, max = 400): string[] {
  if (t.done) return []
  const out: string[] = []
  let d = t.due
  let guard = 0
  while (d <= to && guard++ < 5000) {
    if (d >= from) out.push(d)
    if (t.repeat === 'none' || out.length >= max) break
    d = step(d, t.repeat, t.every)
  }
  return out
}

export type TaskState = 'overdue' | 'today' | 'upcoming' | 'done'
export function taskState(t: Task, today = todayISO()): TaskState {
  if (t.done) return 'done'
  if (t.due < today) return 'overdue'
  if (t.due === today) return 'today'
  return 'upcoming'
}

// ---------- feeding schedule slots ----------

export interface Slot {
  key: string
  schedule: Schedule
  date: string
  time: string
  done?: ScheduleDone
  state: 'done' | 'skipped' | 'pending' | 'late' | 'missed'
}

export const slotKey = (scheduleId: string, date: string, time: string) => `${scheduleId}|${date}|${time}`

export function runsOn(s: Schedule, date: string) {
  return s.active && s.startDate <= date && s.days.includes(parseDate(date).getDay())
}

export function slotsFor(d: Pick<AppData, 'schedules' | 'scheduleDone'>, date: string, now = new Date()): Slot[] {
  const done = new Map(d.scheduleDone.map((x) => [x.id, x]))
  const today = todayISO()
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  const out: Slot[] = []
  for (const s of d.schedules) {
    if (!runsOn(s, date)) continue
    for (const time of s.times) {
      const key = slotKey(s.id, date, time)
      const dn = done.get(key)
      let state: Slot['state'] = dn ? dn.status : 'pending'
      if (!dn) {
        if (date < today) state = 'missed'
        else if (date === today && time < hhmm) state = 'late'
      }
      out.push({ key, schedule: s, date, time, done: dn, state })
    }
  }
  return out.sort((a, b) => a.time.localeCompare(b.time) || a.schedule.title.localeCompare(b.schedule.title))
}

/** Missed slots in the last `days` days (not counting today). */
export function missedSlots(d: Pick<AppData, 'schedules' | 'scheduleDone'>, days = 7): Slot[] {
  const today = todayISO()
  const out: Slot[] = []
  for (let i = days; i >= 1; i--) out.push(...slotsFor(d, addDays(today, -i)).filter((s) => s.state === 'missed'))
  return out.reverse()
}
