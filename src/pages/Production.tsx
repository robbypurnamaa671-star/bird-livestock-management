import { Egg, Heart, Info, Thermometer } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { Fab, PeriodPicker, periodFor, useTargetName, type Period } from '../components/bits'
import { BarChart, Legend } from '../components/charts'
import { Card, Chip, Empty, MenuRow, Page, Section, Segmented, Stat } from '../components/ui'
import { addDays, daysBetween, fmtDate, fmtShort, parseDate, todayISO } from '../lib/date'
import { fmtPct, plural } from '../lib/format'
import { fmtNum } from '../lib/num'
import { bySource, dailySeries, eggSourceKey, eggTotals, monthlySeries, productionRate, usable, weeklySeries } from '../lib/production'
import { useData } from '../lib/store'
import { cx } from '../lib/util'

export default function Production() {
  const d = useData()
  const nav = useNavigate()
  const targetName = useTargetName()
  const [period, setPeriod] = useState<Period>(() => periodFor('30d'))
  const [source, setSource] = useState('')
  const [chart, setChart] = useState<'daily' | 'weekly' | 'monthly'>('daily')
  const [limit, setLimit] = useState(20)
  const today = todayISO()
  const eggs = useMemo(() => d.eggs.filter((e) => !source || eggSourceKey(e) === source), [d.eggs, source])
  const to = period.to > today ? today : period.to
  const from = period.key === 'all' ? (eggs.map((e) => e.date).sort()[0] ?? today) : period.from
  const t = eggTotals(eggs, from, to)
  const rate = productionRate(eggs, from, to)
  const len = daysBetween(from, to) + 1
  const prev = eggTotals(eggs, addDays(from, -len), addDays(from, -1))
  const sources = useMemo(() => bySource(d, '0000-01-01', '9999-12-31'), [d])
  const compare = useMemo(() => bySource(d, from, to), [d, from, to])
  const todayT = eggTotals(eggs, today, today)
  const series = useMemo(() => {
    if (chart === 'weekly') return weeklySeries(eggs, 12).map((x) => ({ key: x.date, label: fmtShort(x.date), title: `Week of ${fmtDate(x.date)}`, a: x.total, b: x.usable }))
    if (chart === 'monthly') return monthlySeries(eggs, 12).map((x) => ({ key: x.date, label: parseDate(x.date).toLocaleDateString('en-GB', { month: 'short' }), title: parseDate(x.date).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }), a: x.total, b: x.usable }))
    const start = daysBetween(from, to) > 59 ? addDays(to, -59) : from
    return dailySeries(eggs, start, to).map((x) => ({ key: x.date, label: fmtShort(x.date).split(' ')[0], title: fmtDate(x.date), a: x.total, b: x.usable }))
  }, [chart, eggs, from, to])
  const records = [...eggs].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  const change = prev.total > 0 && t.days === len ? ((t.total - prev.total) / prev.total) * 100 : null

  return (
    <Page title="Production" subtitle="Egg production, breeding and hatching">
      <div className="mb-4 grid grid-cols-2 gap-2">
        <Card onClick={() => nav('/incubation')} className="py-3">
          <div className="flex items-center gap-2 text-sm font-medium"><Thermometer size={17} className="text-amber" /> Incubation</div>
          <div className="text-xs text-muted">{plural(d.batches.filter((b) => b.status === 'incubating').length, 'active batch', 'active batches')}</div>
        </Card>
        <Card onClick={() => nav('/breeding')} className="py-3">
          <div className="flex items-center gap-2 text-sm font-medium"><Heart size={17} className="text-amber" /> Breeding</div>
          <div className="text-xs text-muted">{plural(d.breedingGroups.filter((b) => b.active).length, 'active group')}</div>
        </Card>
      </div>

      {!d.eggs.length ? (
        <Empty icon={<Egg size={32} />} title="No egg records yet" text="Record each day's collection per group or bird. Totals, usable-egg rate, lay rate and charts are calculated from your records." />
      ) : (
        <>
          <div className="mb-3 grid grid-cols-1 gap-2">
            <PeriodPicker value={period} onChange={setPeriod} />
          </div>
          {sources.length > 1 && (
            <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
              <Chip active={!source} onClick={() => setSource('')}>All sources</Chip>
              {sources.map((s) => (
                <Chip key={s.key} active={source === s.key} onClick={() => setSource(s.key)}>{s.label}</Chip>
              ))}
            </div>
          )}

          <div className="mb-4 grid grid-cols-2 gap-2">
            <Stat label="Total eggs" value={fmtNum(t.total, 0)} sub={change !== null ? `${change >= 0 ? '+' : ''}${fmtNum(change, 0)}% vs previous ${len} days` : `${plural(t.records, 'record')}`} />
            <Stat label="Usable" value={fmtPct(t.usablePct)} sub={`${fmtNum(t.usable, 0)} usable · ${fmtNum(t.broken + t.damaged + t.rejected, 0)} lost`} />
            <Stat label="Average per day" value={fmtNum(t.avgPerDay, 1)} sub={`over ${plural(t.days, 'day')}`} />
            <Stat label="Lay rate (hen-day)" value={fmtPct(rate.rate)} sub={rate.used ? `${plural(rate.used, 'record')} with female count` : 'Needs laying-female count'} />
          </div>
          <p className="-mt-2 mb-4 flex gap-1.5 text-xs text-muted">
            <Info size={14} className="mt-0.5 shrink-0" />
            <span>
              Lay rate = eggs ÷ (laying females present × days) × 100, using only records where you entered how many eligible laying females were present that day (not males, young or retired birds).
              {rate.skipped > 0 && ` ${plural(rate.skipped, 'record')} without a female count ${rate.skipped === 1 ? 'is' : 'are'} left out of this figure.`}
            </span>
          </p>
          {todayT.records > 0 && (
            <Card className="mb-4 py-3">
              <div className="text-sm">
                <b>Today:</b> {plural(todayT.total, 'egg')} · {fmtNum(todayT.usable, 0)} usable
              </div>
            </Card>
          )}

          <Section title="Trend">
            <Card>
              <Segmented className="mb-3" value={chart} onChange={setChart} options={[{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: '12 weeks' }, { value: 'monthly', label: '12 months' }]} />
              <BarChart data={series} aLabel="Total" bLabel="Usable" format={(n) => fmtNum(n, 0)} ariaLabel="Egg production chart" />
              <Legend items={[{ label: 'Total eggs', color: 'var(--chart-line)' }, { label: 'Usable eggs', color: 'var(--chart-2)' }]} />
            </Card>
          </Section>

          {compare.length > 1 && (
            <Section title="By group or bird">
              <Card className="p-0">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs text-muted">
                      <th className="px-4 py-2 font-medium">Source</th>
                      <th className="px-2 py-2 text-right font-medium">Eggs</th>
                      <th className="px-2 py-2 text-right font-medium">Usable</th>
                      <th className="px-4 py-2 text-right font-medium">Lay rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {compare.map((c) => (
                      <tr key={c.key} className="border-b border-line last:border-0">
                        <td className="max-w-[140px] truncate px-4 py-2.5">{c.label}</td>
                        <td className="px-2 py-2.5 text-right tabular-nums">{fmtNum(c.total, 0)}</td>
                        <td className="px-2 py-2.5 text-right tabular-nums">{fmtPct(c.total ? (c.usable / c.total) * 100 : null)}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{fmtPct(c.rate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            </Section>
          )}

          <Section title="Records">
            <Card className="p-0">
              <ul className="divide-y divide-line">
                {records.slice(0, limit).map((e) => {
                  const lost = e.broken + e.damaged + e.rejected
                  return (
                    <li key={e.id}>
                      <button type="button" onClick={() => nav(`/eggs/${e.id}/edit`)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px]">{targetName(e)}</span>
                          <span className="block text-xs text-muted">
                            {fmtDate(e.date)}
                            {lost > 0 && ` · ${lost} lost`}
                            {e.selected > 0 && ` · ${e.selected} for hatching`}
                          </span>
                        </span>
                        <span className="text-right">
                          <span className="block font-semibold tabular-nums">{e.total}</span>
                          <span className={cx('block text-xs tabular-nums', lost ? 'text-warn' : 'text-muted')}>{usable(e)} usable</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </Card>
            {records.length > limit && (
              <button type="button" className="mt-3 w-full text-sm font-semibold text-accent-strong dark:text-accent" onClick={() => setLimit(limit + 40)}>
                Show more
              </button>
            )}
          </Section>
        </>
      )}
      <Section title="Related">
        <Card className="overflow-hidden p-0">
          <MenuRow icon={<Thermometer size={20} />} title="Incubation batches" sub="Hatch dates, candling and hatch rates" onClick={() => nav('/incubation')} />
          <MenuRow icon={<Heart size={20} />} title="Breeding" sub="Breeding groups and pairing records" onClick={() => nav('/breeding')} />
        </Card>
      </Section>
      <Fab label="Record eggs" onClick={() => nav('/eggs/new')} />
    </Page>
  )
}
