import { AlertTriangle, Bird, CalendarClock, ChevronRight, ClipboardCheck, Egg, HeartPulse, NotebookPen, Package, Plus, Receipt, Settings as SettingsIcon, Utensils } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useTargetName } from '../components/bits'
import { Badge, Card, IconButton, Page, ProgressBar, Section } from '../components/ui'
import { EVENT_LABELS, healthKind, healthStatus } from '../lib/constants'
import { addDays, fmtDate, fmtLongToday, fmtShort, relDays, daysBetween, todayISO } from '../lib/date'
import { fmtQty, plural } from '../lib/format'
import { stockLevel, stockMap } from '../lib/inventory'
import { fmtMoney, monthRange, summarize } from '../lib/money'
import { fmtNum } from '../lib/num'
import { birdLabel, totalPopulation } from '../lib/population'
import { usable } from '../lib/production'
import { slotsFor, taskState } from '../lib/schedule'
import { openSheet } from '../lib/sheets'
import { useData, useSettings } from '../lib/store'
import { cx } from '../lib/util'

const QUICK = [
  { label: 'Add bird', icon: Bird, to: '/birds/new' },
  { label: 'Record feeding', icon: Utensils, to: '/feeding/new' },
  { label: 'Record eggs', icon: Egg, to: '/eggs/new' },
  { label: 'Health record', icon: HeartPulse, to: '/health/new' },
  { label: 'Add expense', icon: Receipt, to: '/finance/new?type=expense' },
  { label: 'Daily activity', icon: NotebookPen, to: '' },
]

export default function Dashboard() {
  const d = useData()
  const s = useSettings()
  const nav = useNavigate()
  const today = todayISO()
  const targetName = useTargetName()
  const pop = useMemo(() => totalPopulation(d), [d])
  const speciesCount = useMemo(() => {
    const ids = new Set<string>()
    d.birds.forEach((b) => ['healthy', 'observation', 'sick', 'breeding'].includes(b.status) && b.speciesId && ids.add(b.speciesId))
    d.groups.forEach((g) => g.status === 'active' && g.speciesId && ids.add(g.speciesId))
    return ids.size
  }, [d.birds, d.groups])
  const breedingGroups = d.breedingGroups.filter((g) => g.active).length
  const slots = slotsFor(d, today)
  const slotsDone = slots.filter((x) => x.state === 'done' || x.state === 'skipped').length
  const care = d.careLogs.find((c) => c.id === today)
  const careDone = s.checklist.filter((c) => care?.done.includes(c.id)).length
  const tasks = d.tasks
    .filter((t) => !t.done && t.due <= addDays(today, 7))
    .sort((a, b) => a.due.localeCompare(b.due) || (a.time || '99').localeCompare(b.time || '99'))
  const overdue = tasks.filter((t) => taskState(t) === 'overdue').length
  const eggsToday = d.eggs.filter((e) => e.date === today)
  const eggTotal = eggsToday.reduce((n, e) => n + e.total, 0)
  const eggUsable = eggsToday.reduce((n, e) => n + usable(e), 0)
  const health = [...d.health].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0, 3)
  const isolated = d.health.filter((h) => h.isolated && !h.resolved && (!h.isolationEnd || h.isolationEnd >= today)).length
  const stock = stockMap(d.stock)
  const feeds = d.items.filter((i) => i.category === 'feed' && !i.archived)
  const lowItems = d.items.filter((i) => !i.archived && ['low', 'out', 'negative'].includes(stockLevel(i, stock.get(i.id) ?? 0)))
  const [mFrom, mTo] = monthRange(today)
  const month = summarize(d.money, s.currency, mFrom, mTo)
  const incubating = d.batches.filter((b) => b.status === 'incubating')

  const recent = useMemo(() => {
    type R = { key: string; date: string; at: string; title: string; sub: string; to: string }
    const out: R[] = []
    for (const e of d.events) out.push({ key: 'e' + e.id, date: e.date, at: e.createdAt, title: e.kind === 'note' ? e.detail : EVENT_LABELS[e.kind] + (e.dMale + e.dFemale + e.dUnknown ? ` (${e.dMale + e.dFemale + e.dUnknown > 0 ? '+' : ''}${e.dMale + e.dFemale + e.dUnknown})` : ''), sub: e.birdId ? birdLabel(d.birds.find((b) => b.id === e.birdId)) : (d.groups.find((g) => g.id === e.groupId)?.name ?? 'Whole farm'), to: e.birdId ? `/birds/${e.birdId}` : e.groupId ? `/groups/${e.groupId}` : '' })
    for (const f of d.feedings) out.push({ key: 'f' + f.id, date: f.at.slice(0, 10), at: f.createdAt, title: `Fed ${fmtQty(f.qty, f.unit)} ${d.feedTypes.find((t) => t.id === f.feedTypeId)?.name ?? ''}`.trim(), sub: targetName(f), to: `/feeding/${f.id}/edit` })
    for (const h of d.health) out.push({ key: 'h' + h.id, date: h.date, at: h.createdAt, title: healthKind(h.kind) + (h.product ? `: ${h.product}` : h.symptoms.length ? `: ${h.symptoms[0]}` : ''), sub: targetName(h), to: `/health/${h.id}` })
    for (const e of d.eggs) out.push({ key: 'g' + e.id, date: e.date, at: e.createdAt, title: `${plural(e.total, 'egg')} collected`, sub: targetName(e), to: `/eggs/${e.id}/edit` })
    for (const m of d.money) out.push({ key: 'm' + m.id, date: m.date, at: m.createdAt, title: `${m.type === 'income' ? 'Income' : 'Expense'}: ${fmtMoney(m.amount, m.currency)}`, sub: m.description || m.category, to: `/finance/${m.id}/edit` })
    return out.sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at)).slice(0, 6)
  }, [d, targetName])

  const empty = !d.groups.length && !d.birds.length

  return (
    <Page
      title={s.farmName || 'Bird Livestock'}
      subtitle={fmtLongToday()}
      actions={
        <IconButton label="Settings" onClick={() => nav('/settings')}>
          <SettingsIcon size={21} />
        </IconButton>
      }
    >
      <div className="hero card-shadow mb-4 rounded-3xl p-5 text-white">
        <div className="text-sm text-white/80">Active birds</div>
        <div className="mt-0.5 text-4xl font-bold tracking-tight tabular-nums">{fmtNum(pop.total, 0)}</div>
        <div className="mt-1 text-xs text-white/75">
          {fmtNum(pop.female, 0)} female · {fmtNum(pop.male, 0)} male · {fmtNum(pop.unknown, 0)} unsexed
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          {[
            ['Species', speciesCount, '/livestock'],
            ['Groups', d.groups.filter((g) => g.status === 'active').length, '/livestock'],
            ['Breeding', breedingGroups, '/breeding'],
          ].map(([l, v, to]) => (
            <button key={l as string} type="button" onClick={() => nav(to as string)} className="rounded-2xl bg-white/12 px-2 py-2.5 active:bg-white/20">
              <div className="text-xl font-bold tabular-nums">{v}</div>
              <div className="truncate text-[11px] text-white/80">{l}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="mb-6 grid grid-cols-3 gap-2">
        {QUICK.map(({ label, icon: Icon, to }) => (
          <button key={label} type="button" onClick={() => (to ? nav(to) : openSheet('activity'))} className="card-shadow flex min-h-[78px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-line bg-surface px-1 py-2 text-center text-xs font-medium transition active:scale-95">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent-strong dark:text-accent">
              <Icon size={19} />
            </span>
            {label}
          </button>
        ))}
      </div>

      {empty && (
        <Card className="mb-6">
          <p className="font-semibold">Start with a group or a bird</p>
          <p className="mt-1 text-sm text-muted">Create a group for a flock you count by number (e.g. “Layer Group A, 50 hens”), or register individual birds with their own profile.</p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => nav('/groups/new')} className="flex h-10 items-center gap-1.5 rounded-xl bg-accent px-3 text-sm font-medium text-accent-ink">
              <Plus size={16} /> New group
            </button>
            <button type="button" onClick={() => nav('/birds/new')} className="flex h-10 items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-medium">
              <Plus size={16} /> New bird
            </button>
          </div>
        </Card>
      )}

      <Section title="Today">
        <div className="grid grid-cols-2 gap-2">
          <Card onClick={() => nav('/activities')}>
            <div className="flex items-center gap-1.5 text-xs text-muted">
              <Utensils size={14} /> Feeding
            </div>
            <div className="mt-1 text-xl font-bold tabular-nums">{slots.length ? `${slotsDone}/${slots.length}` : '—'}</div>
            <div className="text-xs text-muted">{slots.length ? `${slots.filter((x) => x.state === 'late').length ? `${slots.filter((x) => x.state === 'late').length} late · ` : ''}scheduled feedings` : 'No schedule set'}</div>
            {slots.length > 0 && <ProgressBar className="mt-2" pct={(slotsDone / slots.length) * 100} />}
          </Card>
          <Card onClick={() => nav('/activities')}>
            <div className="flex items-center gap-1.5 text-xs text-muted">
              <ClipboardCheck size={14} /> Care checklist
            </div>
            <div className="mt-1 text-xl font-bold tabular-nums">{s.checklist.length ? `${careDone}/${s.checklist.length}` : '—'}</div>
            <div className="text-xs text-muted">{careDone === s.checklist.length && careDone > 0 ? 'All done' : 'items done'}</div>
            {s.checklist.length > 0 && <ProgressBar className="mt-2" tone={careDone === s.checklist.length ? 'good' : 'accent'} pct={(careDone / s.checklist.length) * 100} />}
          </Card>
          <Card onClick={() => nav('/production')}>
            <div className="flex items-center gap-1.5 text-xs text-muted">
              <Egg size={14} /> Eggs today
            </div>
            <div className="mt-1 text-xl font-bold tabular-nums">{eggsToday.length ? fmtNum(eggTotal, 0) : '—'}</div>
            <div className="text-xs text-muted">{eggsToday.length ? `${fmtNum(eggUsable, 0)} usable` : 'Not recorded yet'}</div>
          </Card>
          <Card onClick={() => nav('/incubation')}>
            <div className="flex items-center gap-1.5 text-xs text-muted">
              <CalendarClock size={14} /> Incubating
            </div>
            <div className="mt-1 text-xl font-bold tabular-nums">{incubating.length || '—'}</div>
            <div className="truncate text-xs text-muted">
              {incubating.length
                ? (() => {
                    const next = incubating.map((b) => addDays(b.startDate, b.incubationDays)).sort()[0]
                    return `Next hatch ${relDays(daysBetween(today, next))}`
                  })()
                : 'No active batches'}
            </div>
          </Card>
        </div>
      </Section>

      <Section title="Upcoming tasks" action={<More onClick={() => nav('/activities?tab=tasks')} />}>
        {tasks.length ? (
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {tasks.slice(0, 4).map((t) => {
                const st = taskState(t)
                return (
                  <li key={t.id}>
                    <button type="button" onClick={() => nav(`/tasks/${t.id}/edit`)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                      <span className={cx('h-2.5 w-2.5 shrink-0 rounded-full', st === 'overdue' ? 'bg-danger' : st === 'today' ? 'bg-amber' : 'bg-line')} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px]">{t.title}</span>
                        <span className={cx('block text-xs', st === 'overdue' ? 'text-danger' : 'text-muted')}>
                          {st === 'overdue' ? `Overdue · ${fmtShort(t.due)}` : st === 'today' ? 'Today' : fmtDate(t.due)}
                          {t.time && ` · ${t.time}`}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </Card>
        ) : (
          <EmptyLine text="No tasks due in the next 7 days." />
        )}
        {overdue > 0 && <p className="mt-2 text-xs font-medium text-danger">{plural(overdue, 'task')} overdue</p>}
      </Section>

      {(lowItems.length > 0 || isolated > 0) && (
        <Section title="Needs attention">
          <div className="space-y-2">
            {isolated > 0 && <Alert onClick={() => nav('/health?filter=isolation')} text={`${plural(isolated, 'isolation record')} active`} />}
            {lowItems.slice(0, 3).map((i) => (
              <Alert key={i.id} onClick={() => nav(`/inventory/${i.id}`)} text={`${i.name}: ${(stock.get(i.id) ?? 0) <= 0 ? 'out of stock' : `low (${fmtQty(stock.get(i.id) ?? 0, i.unit)})`}`} />
            ))}
          </div>
        </Section>
      )}

      <Section title="This month" action={<More onClick={() => nav('/finance')} />}>
        <Card onClick={() => nav('/finance')}>
          <div className="grid grid-cols-3 gap-2">
            <Money label="Revenue" v={fmtMoney(month.income, s.currency, true)} cls="text-good" />
            <Money label="Expenses" v={fmtMoney(month.expense, s.currency, true)} cls="text-danger" />
            <Money label="Net cash flow" v={fmtMoney(month.net, s.currency, true)} cls={month.net < 0 ? 'text-danger' : ''} />
          </div>
          <p className="mt-2 text-[11px] text-muted">Cash flow = recorded income − recorded expenses. Not a full profit figure.</p>
        </Card>
      </Section>

      <Section title="Feed stock" action={<More onClick={() => nav('/inventory')} />}>
        {feeds.length ? (
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {feeds.slice(0, 4).map((i) => {
                const q = stock.get(i.id) ?? 0
                const lv = stockLevel(i, q)
                return (
                  <li key={i.id}>
                    <button type="button" onClick={() => nav(`/inventory/${i.id}`)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                      <Package size={18} className="shrink-0 text-muted" />
                      <span className="min-w-0 flex-1 truncate text-[15px]">{i.name}</span>
                      <span className="text-sm font-medium tabular-nums">{fmtQty(q, i.unit)}</span>
                      {lv !== 'ok' && <Badge tone={lv === 'low' ? 'warn' : 'danger'}>{lv === 'low' ? 'Low' : 'Out'}</Badge>}
                    </button>
                  </li>
                )
              })}
            </ul>
          </Card>
        ) : (
          <EmptyLine text="No feed in inventory yet." action={() => nav('/inventory/new?category=feed')} actionLabel="Add feed" />
        )}
      </Section>

      <Section title="Latest health records" action={<More onClick={() => nav('/health')} />}>
        {health.length ? (
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {health.map((h) => {
                const st = healthStatus(h.status)
                return (
                  <li key={h.id}>
                    <button type="button" onClick={() => nav(`/health/${h.id}`)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                      <HeartPulse size={18} className="shrink-0 text-muted" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px]">
                          {healthKind(h.kind)} · {targetName(h)}
                        </span>
                        <span className="block text-xs text-muted">{fmtDate(h.date)}</span>
                      </span>
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </button>
                  </li>
                )
              })}
            </ul>
          </Card>
        ) : (
          <EmptyLine text="No health records yet." />
        )}
      </Section>

      <Section title="Recent activity">
        {recent.length ? (
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {recent.map((r) => (
                <li key={r.key}>
                  <button type="button" disabled={!r.to} onClick={() => r.to && nav(r.to)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px]">{r.title}</span>
                      <span className="block truncate text-xs text-muted">
                        {r.sub} · {r.date === today ? 'Today' : fmtShort(r.date)}
                      </span>
                    </span>
                    {r.to && <ChevronRight size={16} className="text-muted" />}
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <EmptyLine text="Your records will appear here." />
        )}
      </Section>
    </Page>
  )
}

function More({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="text-xs font-semibold text-accent-strong dark:text-accent">
      See all
    </button>
  )
}

function Money({ label, v, cls }: { label: string; v: string; cls?: string }) {
  return (
    <div className="min-w-0">
      <div className="truncate text-xs text-muted">{label}</div>
      <div className={cx('truncate text-[17px] font-bold tabular-nums', cls)}>{v}</div>
    </div>
  )
}

function Alert({ text, onClick }: { text: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-2xl border border-warn/30 bg-warn/10 px-4 py-3 text-left text-sm">
      <AlertTriangle size={18} className="shrink-0 text-warn" />
      <span className="flex-1">{text}</span>
      <ChevronRight size={16} className="text-muted" />
    </button>
  )
}

function EmptyLine({ text, action, actionLabel }: { text: string; action?: () => void; actionLabel?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-line px-4 py-3 text-sm text-muted">
      <span>{text}</span>
      {action && (
        <button type="button" onClick={action} className="shrink-0 font-semibold text-accent-strong dark:text-accent">
          {actionLabel}
        </button>
      )}
    </div>
  )
}
