import { Bell, CalendarDays, Check, ChevronLeft, ChevronRight, ClipboardList, Pencil, RotateCcw, SkipForward, Utensils } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Fab, useTargetName } from '../components/bits'
import { Badge, Button, Card, Chip, Empty, Page, ProgressBar, Section, Segmented } from '../components/ui'
import { taskKind, WEEKDAYS } from '../lib/constants'
import { addDays, fmtDate, fmtShort, parseDate, relDays, daysBetween, toISODate, todayISO } from '../lib/date'
import { fmtQty, plural } from '../lib/format'
import { confirmStockUse } from '../lib/guards'
import { fmtNum } from '../lib/num'
import { missedSlots, nextDue, occurrences, slotsFor, taskState, type Slot } from '../lib/schedule'
import { completeTask, markSlot, setCareAll, toggleCare, undoTask, unmarkSlot, useData, useSettings } from '../lib/store'
import { toast } from '../lib/toast'
import type { Feeding, Task } from '../lib/types'
import { cx, uid } from '../lib/util'

type Tab = 'today' | 'feeding' | 'tasks' | 'calendar'

export default function Activities() {
  const [sp, setSp] = useSearchParams()
  const nav = useNavigate()
  const tab = (['today', 'feeding', 'tasks', 'calendar'].includes(sp.get('tab') ?? '') ? sp.get('tab') : 'today') as Tab
  return (
    <Page title="Activities" subtitle="Feeding, daily care and tasks">
      <Segmented
        className="mb-4"
        value={tab}
        onChange={(t) => setSp({ tab: t }, { replace: true })}
        options={[
          { value: 'today', label: 'Today' },
          { value: 'feeding', label: 'Feeding' },
          { value: 'tasks', label: 'Tasks' },
          { value: 'calendar', label: 'Calendar' },
        ]}
      />
      {tab === 'today' && <Today />}
      {tab === 'feeding' && <FeedingTab />}
      {tab === 'tasks' && <TasksTab />}
      {tab === 'calendar' && <CalendarTab />}
      {tab === 'tasks' || tab === 'calendar' ? <Fab label="New task" onClick={() => nav('/tasks/new')} /> : <Fab label="Record feeding" onClick={() => nav('/feeding/new')} />}
    </Page>
  )
}

/** Record a scheduled feeding in one tap (when the schedule has a quantity), or open the form. */
export function useSlotActions() {
  const nav = useNavigate()
  const complete = async (s: Slot) => {
    const sc = s.schedule
    if (sc.qty === null || !sc.feedTypeId) {
      nav(`/feeding/new?scheduleId=${sc.id}&date=${s.date}&time=${s.time}`)
      return
    }
    if (sc.itemId && !(await confirmStockUse(sc.itemId, sc.qty, sc.unit))) return
    const f: Feeding = {
      id: uid(), at: `${s.date}T${s.time}`, target: sc.target, groupId: sc.groupId, birdId: sc.birdId, feedTypeId: sc.feedTypeId, qty: sc.qty, unit: sc.unit, consumed: null, consumedKind: '', itemId: sc.itemId, scheduleId: sc.id, notes: '', createdAt: '', updatedAt: '',
    }
    if (await markSlot(sc.id, s.date, s.time, 'done', f)) toast(`Feeding recorded: ${fmtQty(sc.qty, sc.unit)}`, 'ok', { label: 'Undo', run: () => unmarkSlot(s.key) })
  }
  const skip = async (s: Slot) => {
    if (await markSlot(s.schedule.id, s.date, s.time, 'skipped')) toast('Marked as skipped', 'ok', { label: 'Undo', run: () => unmarkSlot(s.key) })
  }
  const undo = async (s: Slot) => {
    if (await unmarkSlot(s.key)) toast(s.done?.feedingId ? 'Undone; the feeding record was removed' : 'Undone')
  }
  return { complete, skip, undo }
}

function SlotRow({ s }: { s: Slot }) {
  const a = useSlotActions()
  const targetName = useTargetName()
  const d = useData()
  const ft = d.feedTypes.find((f) => f.id === s.schedule.feedTypeId)?.name
  const done = s.state === 'done' || s.state === 'skipped'
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span className={cx('w-12 shrink-0 text-sm font-semibold tabular-nums', s.state === 'late' || s.state === 'missed' ? 'text-danger' : done ? 'text-muted' : '')}>{s.time}</span>
      <span className="min-w-0 flex-1">
        <span className={cx('block truncate text-[15px]', done && 'text-muted line-through')}>{s.schedule.title}</span>
        <span className="block truncate text-xs text-muted">
          {[targetName(s.schedule), ft, s.schedule.qty !== null && fmtQty(s.schedule.qty, s.schedule.unit)].filter(Boolean).join(' · ')}
          {s.state === 'late' && ' · late'}
          {s.state === 'missed' && ` · missed ${fmtShort(s.date)}`}
          {s.state === 'skipped' && ' · skipped'}
        </span>
      </span>
      {done ? (
        <button type="button" aria-label="Undo" onClick={() => a.undo(s)} className="flex h-10 w-10 items-center justify-center rounded-xl text-muted active:bg-surface-2">
          <RotateCcw size={17} />
        </button>
      ) : (
        <>
          <button type="button" aria-label={`Skip ${s.schedule.title} at ${s.time}`} onClick={() => a.skip(s)} className="flex h-10 w-10 items-center justify-center rounded-xl text-muted active:bg-surface-2">
            <SkipForward size={17} />
          </button>
          <button type="button" aria-label={`Done: ${s.schedule.title} at ${s.time}`} onClick={() => a.complete(s)} className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-accent-ink active:scale-95">
            <Check size={19} />
          </button>
        </>
      )}
    </li>
  )
}

function TaskRow({ t, due }: { t: Task; due?: string }) {
  const nav = useNavigate()
  const st = taskState(t)
  const done = async () => {
    const r = await completeTask(t.id)
    if (r) toast(t.repeat === 'none' ? 'Task completed' : `Done. Next: ${fmtDate(nextDue(t))}`, 'ok', { label: 'Undo', run: () => undoTask(r.prev, r.log.id) })
  }
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <button type="button" aria-label={`Complete ${t.title}`} onClick={done} disabled={t.done || (!!due && due !== t.due)} className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 disabled:opacity-40', st === 'overdue' ? 'border-danger' : 'border-accent')}>
        {t.done && <Check size={15} />}
      </button>
      <button type="button" onClick={() => nav(`/tasks/${t.id}/edit`)} className="min-w-0 flex-1 text-left">
        <span className={cx('block truncate text-[15px]', t.done && 'text-muted line-through')}>{t.title}</span>
        <span className={cx('block truncate text-xs', st === 'overdue' ? 'text-danger' : 'text-muted')}>
          {taskKind(t.kind)} · {st === 'overdue' ? `overdue since ${fmtShort(t.due)}` : due ? (due === todayISO() ? 'today' : fmtDate(due)) : relDays(daysBetween(todayISO(), t.due))}
          {t.time && ` · ${t.time}`}
          {t.repeat !== 'none' && ` · repeats ${t.every > 1 ? `every ${t.every} ` : ''}${t.repeat === 'daily' ? (t.every > 1 ? 'days' : 'daily') : t.repeat === 'weekly' ? (t.every > 1 ? 'weeks' : 'weekly') : t.every > 1 ? 'months' : 'monthly'}`}
        </span>
      </button>
      {t.notify && <Bell size={15} className="shrink-0 text-muted" aria-label="Reminder on" />}
    </li>
  )
}

function Today() {
  const d = useData()
  const s = useSettings()
  const nav = useNavigate()
  const [day, setDay] = useState(todayISO())
  const today = todayISO()
  const slots = slotsFor(d, day)
  const missed = day === today ? missedSlots(d, 7) : []
  const care = d.careLogs.find((c) => c.id === day)
  const careDone = s.checklist.filter((c) => care?.done.includes(c.id)).length
  const tasks = d.tasks.filter((t) => !t.done && (day === today ? t.due <= today : occurrences(t, day, day).length > 0)).sort((a, b) => a.due.localeCompare(b.due) || (a.time || '99').localeCompare(b.time || '99'))
  const fed = d.feedings.filter((f) => f.at.startsWith(day))
  return (
    <>
      <div className="mb-4 flex items-center gap-2">
        <Button size="sm" variant="ghost" aria-label="Previous day" onClick={() => setDay(addDays(day, -1))}>
          <ChevronLeft size={18} />
        </Button>
        <div className="flex-1 text-center">
          <div className="font-semibold">{day === today ? 'Today' : fmtDate(day)}</div>
          <div className="text-xs text-muted">{parseDate(day).toLocaleDateString('en-GB', { weekday: 'long' })}</div>
        </div>
        <Button size="sm" variant="ghost" aria-label="Next day" onClick={() => setDay(addDays(day, 1))} disabled={day >= addDays(today, 30)}>
          <ChevronRight size={18} />
        </Button>
      </div>
      {day !== today && (
        <button type="button" className="-mt-2 mb-3 w-full text-center text-xs font-semibold text-accent-strong dark:text-accent" onClick={() => setDay(today)}>
          Back to today
        </button>
      )}

      <Section title="Feeding schedule" action={<button type="button" className="text-xs font-semibold text-accent-strong dark:text-accent" onClick={() => nav('/schedules/new')}>Add schedule</button>}>
        {slots.length ? (
          <Card className="p-0">
            <ul className="divide-y divide-line">{slots.map((x) => <SlotRow key={x.key} s={x} />)}</ul>
          </Card>
        ) : (
          <Empty icon={<Utensils size={26} />} title="No scheduled feedings" text={d.schedules.length ? 'No schedule runs on this day.' : 'Set up a recurring schedule so each feeding is one tap.'} action={!d.schedules.length && <Button size="sm" variant="primary" onClick={() => nav('/schedules/new')}>Create schedule</Button>} />
        )}
        {fed.length > 0 && <p className="mt-2 text-xs text-muted">{plural(fed.length, 'feeding record')} on this day.</p>}
      </Section>

      {missed.length > 0 && (
        <Section title={`Missed in the last 7 days (${missed.length})`}>
          <Card className="p-0">
            <ul className="divide-y divide-line">{missed.slice(0, 6).map((x) => <SlotRow key={x.key} s={x} />)}</ul>
          </Card>
          {missed.length > 6 && <p className="mt-2 text-xs text-muted">And {missed.length - 6} more. Mark them done or skipped to clear the list.</p>}
        </Section>
      )}

      <Section
        title={`Daily care checklist ${s.checklist.length ? `(${careDone}/${s.checklist.length})` : ''}`}
        action={<button type="button" className="text-xs font-semibold text-accent-strong dark:text-accent" onClick={() => nav('/settings/checklist')}>Customize</button>}
      >
        {s.checklist.length ? (
          <Card className="p-0">
            <div className="px-4 pt-3">
              <ProgressBar pct={(careDone / s.checklist.length) * 100} tone={careDone === s.checklist.length ? 'good' : 'accent'} />
            </div>
            <ul className="divide-y divide-line">
              {s.checklist.map((c) => {
                const on = !!care?.done.includes(c.id)
                return (
                  <li key={c.id}>
                    <button type="button" role="checkbox" aria-checked={on} onClick={() => toggleCare(day, c.id)} className="flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left">
                      <span className={cx('flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 transition', on ? 'border-accent bg-accent text-accent-ink' : 'border-line')}>{on && <Check size={15} strokeWidth={3} />}</span>
                      <span className={cx('text-[15px]', on && 'text-muted line-through')}>{c.label}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
            <div className="flex gap-2 border-t border-line p-2">
              <Button size="sm" variant="ghost" className="flex-1" onClick={() => setCareAll(day, s.checklist.map((c) => c.id))}>
                Mark all done
              </Button>
              <Button size="sm" variant="ghost" className="flex-1" onClick={() => setCareAll(day, [])} disabled={!careDone}>
                Clear
              </Button>
            </div>
          </Card>
        ) : (
          <Empty icon={<ClipboardList size={26} />} title="Checklist is empty" action={<Button size="sm" onClick={() => nav('/settings/checklist')}>Add items</Button>} />
        )}
      </Section>

      <Section title={day === today ? 'Tasks due' : 'Tasks on this day'}>
        {tasks.length ? (
          <Card className="p-0">
            <ul className="divide-y divide-line">{tasks.map((t) => <TaskRow key={t.id} t={t} due={day === today ? undefined : day} />)}</ul>
          </Card>
        ) : (
          <p className="rounded-2xl border border-dashed border-line px-4 py-3 text-sm text-muted">No tasks {day === today ? 'due' : 'on this day'}.</p>
        )}
      </Section>
    </>
  )
}

function FeedingTab() {
  const d = useData()
  const nav = useNavigate()
  const targetName = useTargetName()
  const [group, setGroup] = useState('')
  const [limit, setLimit] = useState(40)
  const list = d.feedings.filter((f) => !group || f.groupId === group).sort((a, b) => b.at.localeCompare(a.at))
  const byDay = useMemo(() => {
    const m = new Map<string, Feeding[]>()
    for (const f of list.slice(0, limit)) {
      const k = f.at.slice(0, 10)
      m.set(k, [...(m.get(k) ?? []), f])
    }
    return [...m]
  }, [list, limit])
  const ftName = new Map(d.feedTypes.map((f) => [f.id, f.name]))
  const total = (fs: Feeding[]) => {
    const m = new Map<string, number>()
    for (const f of fs) {
      const u = f.unit === 'g' ? 'kg' : f.unit === 'ml' ? 'L' : f.unit
      const q = f.unit === 'g' || f.unit === 'ml' ? f.qty / 1000 : f.qty
      m.set(u, (m.get(u) ?? 0) + q)
    }
    return [...m].map(([u, q]) => `${fmtNum(q, 2)} ${u}`).join(' + ')
  }
  return (
    <>
      <Section title="Schedules" action={<button type="button" className="text-xs font-semibold text-accent-strong dark:text-accent" onClick={() => nav('/schedules/new')}>Add</button>}>
        {d.schedules.length ? (
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {d.schedules.map((sc) => (
                <li key={sc.id}>
                  <button type="button" onClick={() => nav(`/schedules/${sc.id}/edit`)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                    <span className="min-w-0 flex-1">
                      <span className={cx('block truncate text-[15px]', !sc.active && 'text-muted')}>{sc.title}</span>
                      <span className="block truncate text-xs text-muted">
                        {sc.times.join(', ')} · {sc.days.length === 7 ? 'every day' : sc.days.map((x) => WEEKDAYS[x]).join(' ')} · {targetName(sc)}
                      </span>
                    </span>
                    {!sc.active && <Badge>Paused</Badge>}
                    <Pencil size={15} className="text-muted" />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <p className="rounded-2xl border border-dashed border-line px-4 py-3 text-sm text-muted">No feeding schedules yet.</p>
        )}
      </Section>
      <Section title="Feeding records">
        {d.groups.length > 0 && (
          <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
            <Chip active={!group} onClick={() => setGroup('')}>All</Chip>
            {d.groups.filter((g) => g.status === 'active').map((g) => (
              <Chip key={g.id} active={group === g.id} onClick={() => setGroup(g.id)}>{g.name}</Chip>
            ))}
          </div>
        )}
        {byDay.length ? (
          <div className="space-y-3">
            {byDay.map(([day, fs]) => (
              <Card key={day} className="p-0">
                <div className="flex items-center justify-between border-b border-line px-4 py-2 text-xs text-muted">
                  <span className="font-semibold">{day === todayISO() ? 'Today' : fmtDate(day)}</span>
                  <span>{plural(fs.length, 'feeding')} · {total(fs)}</span>
                </div>
                <ul className="divide-y divide-line">
                  {fs.map((f) => (
                    <li key={f.id}>
                      <button type="button" onClick={() => nav(`/feeding/${f.id}/edit`)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left">
                        <span className="w-11 text-sm tabular-nums text-muted">{f.at.slice(11)}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px]">{fmtQty(f.qty, f.unit)} {ftName.get(f.feedTypeId) ?? 'feed'}</span>
                          <span className="block truncate text-xs text-muted">{targetName(f)}{f.consumed !== null && ` · ate ${fmtQty(f.consumed, f.unit)} (${f.consumedKind || 'estimated'})`}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
            {list.length > limit && <Button className="w-full" onClick={() => setLimit(limit + 60)}>Show more</Button>}
          </div>
        ) : (
          <Empty icon={<Utensils size={26} />} title="No feeding records" text="Record what you feed, or tick scheduled feedings on the Today tab." />
        )}
      </Section>
    </>
  )
}

function TasksTab() {
  const d = useData()
  const today = todayISO()
  const open = d.tasks.filter((t) => !t.done).sort((a, b) => a.due.localeCompare(b.due) || (a.time || '99').localeCompare(b.time || '99'))
  const overdue = open.filter((t) => t.due < today)
  const due = open.filter((t) => t.due === today)
  const upcoming = open.filter((t) => t.due > today)
  const logs = [...d.taskLogs].sort((a, b) => b.doneAt.localeCompare(a.doneAt)).slice(0, 15)
  const tName = new Map(d.tasks.map((t) => [t.id, t.title]))
  if (!d.tasks.length) return <Empty icon={<CalendarDays size={30} />} title="No tasks yet" text="Plan cleaning, vaccinations, health checks, egg collection, incubation checks, inventory checks and more. Recurring tasks move to their next date when you tick them." />
  return (
    <>
      {overdue.length > 0 && (
        <Section title={`Overdue (${overdue.length})`}>
          <Card className="p-0 ring-1 ring-danger/30"><ul className="divide-y divide-line">{overdue.map((t) => <TaskRow key={t.id} t={t} />)}</ul></Card>
        </Section>
      )}
      <Section title="Today">
        {due.length ? <Card className="p-0"><ul className="divide-y divide-line">{due.map((t) => <TaskRow key={t.id} t={t} />)}</ul></Card> : <p className="text-sm text-muted">Nothing due today.</p>}
      </Section>
      <Section title="Upcoming">
        {upcoming.length ? <Card className="p-0"><ul className="divide-y divide-line">{upcoming.map((t) => <TaskRow key={t.id} t={t} />)}</ul></Card> : <p className="text-sm text-muted">No upcoming tasks.</p>}
      </Section>
      {logs.length > 0 && (
        <Section title="Recently completed">
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {logs.map((l) => (
                <li key={l.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <Check size={16} className={l.status === 'done' ? 'text-good' : 'text-muted'} />
                  <span className="min-w-0 flex-1 truncate">{tName.get(l.taskId)}</span>
                  <span className="text-xs text-muted">{l.status === 'skipped' ? 'skipped · ' : ''}due {fmtShort(l.due)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </Section>
      )}
    </>
  )
}

function CalendarTab() {
  const d = useData()
  const [view, setView] = useState<'day' | 'week' | 'month'>('month')
  const [sel, setSel] = useState(todayISO())
  const today = todayISO()
  const range = useMemo(() => {
    const dt = parseDate(sel)
    if (view === 'day') return [sel, sel]
    if (view === 'week') {
      const start = addDays(sel, -((dt.getDay() + 6) % 7))
      return [start, addDays(start, 6)]
    }
    const first = toISODate(new Date(dt.getFullYear(), dt.getMonth(), 1))
    const last = toISODate(new Date(dt.getFullYear(), dt.getMonth() + 1, 0))
    return [first, last]
  }, [sel, view])
  const occ = useMemo(() => {
    const m = new Map<string, Task[]>()
    for (const t of d.tasks) for (const day of occurrences(t, range[0], range[1])) m.set(day, [...(m.get(day) ?? []), t])
    // Completed occurrences in the range, from the log.
    return m
  }, [d.tasks, range])
  const doneOn = useMemo(() => {
    const m = new Map<string, number>()
    for (const l of d.taskLogs) if (l.status === 'done' && l.due >= range[0] && l.due <= range[1]) m.set(l.due, (m.get(l.due) ?? 0) + 1)
    return m
  }, [d.taskLogs, range])
  const move = (n: number) => {
    if (view === 'day') setSel(addDays(sel, n))
    else if (view === 'week') setSel(addDays(sel, 7 * n))
    else {
      const dt = parseDate(sel)
      setSel(toISODate(new Date(dt.getFullYear(), dt.getMonth() + n, 1)))
    }
  }
  const title = view === 'month' ? parseDate(sel).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : view === 'week' ? `${fmtShort(range[0])} – ${fmtShort(range[1])}` : fmtDate(sel)
  const days: string[] = []
  for (let x = range[0]; x <= range[1]; x = addDays(x, 1)) days.push(x)
  const lead = view === 'month' ? (parseDate(range[0]).getDay() + 6) % 7 : 0
  const dayList = (day: string) => {
    const ts = occ.get(day) ?? []
    const sl = slotsFor(d, day)
    return { ts, sl }
  }
  const selected = dayList(sel)

  return (
    <>
      <Segmented className="mb-3" value={view} onChange={setView} options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
      <div className="mb-3 flex items-center gap-2">
        <Button size="sm" variant="ghost" aria-label="Previous" onClick={() => move(-1)}><ChevronLeft size={18} /></Button>
        <div className="flex-1 text-center font-semibold">{title}</div>
        <Button size="sm" variant="ghost" aria-label="Next" onClick={() => move(1)}><ChevronRight size={18} /></Button>
      </div>
      {view === 'month' && (
        <Card className="mb-4 p-2">
          <div className="grid grid-cols-7 text-center text-[11px] text-muted">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w) => <div key={w} className="py-1">{w}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {Array.from({ length: lead }, (_, i) => <div key={'l' + i} />)}
            {days.map((day) => {
              const n = occ.get(day)?.length ?? 0
              const over = day < today && n > 0
              return (
                <button key={day} type="button" onClick={() => setSel(day)} aria-label={`${fmtDate(day)}, ${plural(n, 'task')}`} aria-pressed={sel === day} className={cx('flex aspect-square flex-col items-center justify-center rounded-xl text-sm', sel === day ? 'bg-accent text-accent-ink' : day === today ? 'bg-accent-soft font-bold' : 'active:bg-surface-2')}>
                  {+day.slice(8)}
                  <span className="mt-0.5 flex h-1.5 gap-0.5">
                    {n > 0 && <span className={cx('h-1.5 w-1.5 rounded-full', sel === day ? 'bg-accent-ink' : over ? 'bg-danger' : 'bg-amber')} />}
                    {(doneOn.get(day) ?? 0) > 0 && <span className={cx('h-1.5 w-1.5 rounded-full', sel === day ? 'bg-accent-ink/60' : 'bg-good')} />}
                  </span>
                </button>
              )
            })}
          </div>
        </Card>
      )}
      {view === 'week' ? (
        <div className="space-y-2">
          {days.map((day) => {
            const { ts, sl } = dayList(day)
            return (
              <Card key={day} className={cx('p-0', day === today && 'ring-1 ring-accent')}>
                <div className="flex items-center justify-between border-b border-line px-4 py-2 text-xs">
                  <span className="font-semibold">{parseDate(day).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                  <span className="text-muted">{plural(sl.length, 'feeding')} · {plural(ts.length, 'task')}</span>
                </div>
                {ts.length > 0 ? <ul className="divide-y divide-line">{ts.map((t) => <TaskRow key={t.id + day} t={t} due={day} />)}</ul> : <p className="px-4 py-2 text-xs text-muted">No tasks</p>}
              </Card>
            )
          })}
        </div>
      ) : (
        <>
          <Section title={sel === today ? 'Today' : fmtDate(sel)}>
            {selected.ts.length ? <Card className="p-0"><ul className="divide-y divide-line">{selected.ts.map((t) => <TaskRow key={t.id} t={t} due={sel} />)}</ul></Card> : <p className="text-sm text-muted">No tasks on this day.</p>}
          </Section>
          {selected.sl.length > 0 && (
            <Section title="Feeding schedule">
              <Card className="p-0"><ul className="divide-y divide-line">{selected.sl.map((x) => <SlotRow key={x.key} s={x} />)}</ul></Card>
            </Section>
          )}
        </>
      )}
      <p className="mt-4 text-center text-xs text-muted">
        <span className="inline-block h-2 w-2 rounded-full bg-amber" /> task due · <span className="inline-block h-2 w-2 rounded-full bg-danger" /> overdue · <span className="inline-block h-2 w-2 rounded-full bg-good" /> completed
      </p>
    </>
  )
}
