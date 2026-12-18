import { Download, FileJson, Printer, Share2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { GroupSelect, PeriodPicker, periodFor, periodText, type Period } from '../components/bits'
import { BarChart, Breakdown } from '../components/charts'
import { Button, Card, Label, Page, Section, Stat } from '../components/ui'
import { CSV_EXPORTS } from '../lib/csv'
import { addDays, parseDate, toISODate, todayISO } from '../lib/date'
import { fmtPct, plural } from '../lib/format'
import { convert } from '../lib/inventory'
import { byCategory, fmtMoney, summarize } from '../lib/money'
import { fmtNum, round } from '../lib/num'
import { byBreed, bySpecies, movements, populationOn, totalPopulation } from '../lib/population'
import { bySource, eggTotals, hatchSummary, monthlySeries } from '../lib/production'
import { exportFile, shareText } from '../lib/share'
import { useData, useSettings } from '../lib/store'
import { toast } from '../lib/toast'
import type { AppData } from '../lib/types'

/** Restrict the data to one group: its records, its birds and their records. */
function forGroup(d: AppData, gid: string): AppData {
  if (!gid) return d
  const birds = new Set(d.birds.filter((b) => b.groupId === gid).map((b) => b.id))
  const m = <T extends { groupId?: string; birdId?: string }>(r: T) => r.groupId === gid || (!!r.birdId && birds.has(r.birdId))
  return {
    ...d,
    groups: d.groups.filter((g) => g.id === gid),
    birds: d.birds.filter((b) => birds.has(b.id)),
    events: d.events.filter(m),
    feedings: d.feedings.filter(m),
    health: d.health.filter(m),
    eggs: d.eggs.filter(m),
    money: d.money.filter(m),
    batches: d.batches.filter((b) => b.toGroupId === gid),
  }
}

export default function Reports() {
  const all = useData()
  const s = useSettings()
  const nav = useNavigate()
  const [period, setPeriod] = useState<Period>(() => periodFor('month'))
  const [groupId, setGroupId] = useState('')
  const d = useMemo(() => forGroup(all, groupId), [all, groupId])
  const today = todayISO()
  const from = period.key === 'all' ? '0000-01-01' : period.from
  const to = period.to
  const cur = s.currency

  const pop = totalPopulation(d)
  const startPop = period.key === 'all' ? 0 : populationOn(d, addDays(from, -1), groupId)
  const endPop = populationOn(d, to > today ? today : to, groupId)
  const mv = movements(d, from, to, groupId)
  const species = bySpecies(d)
  const breeds = byBreed(d)
  const health = d.health.filter((h) => h.date >= from && h.date <= to)
  const eggs = eggTotals(d.eggs, from, to > today ? today : to)
  const srcs = bySource(d, from, to)
  const hatch = hatchSummary(d.batches, from, to)
  const money = summarize(d.money, cur, from, to)
  const expCats = byCategory(d.money, 'expense', cur, from, to)
  const incCats = byCategory(d.money, 'income', cur, from, to)

  const feed = useMemo(() => {
    const m = new Map<string, { name: string; kg: number; other: Map<string, number> }>()
    for (const f of d.feedings) {
      const day = f.at.slice(0, 10)
      if (day < from || day > to) continue
      const name = all.feedTypes.find((t) => t.id === f.feedTypeId)?.name ?? 'Other'
      const x = m.get(name) ?? { name, kg: 0, other: new Map() }
      const kg = convert(f.qty, f.unit, 'kg') ?? (f.unit === 'L' || f.unit === 'ml' ? null : null)
      if (kg !== null) x.kg += kg
      else x.other.set(f.unit, (x.other.get(f.unit) ?? 0) + f.qty)
      m.set(name, x)
    }
    return [...m.values()].sort((a, b) => b.kg - a.kg)
  }, [d.feedings, all.feedTypes, from, to])

  const deathsMonthly = useMemo(() => {
    const e = parseDate(today)
    return Array.from({ length: 12 }, (_, i) => {
      const first = new Date(e.getFullYear(), e.getMonth() - (11 - i), 1)
      const a = toISODate(first)
      const b = toISODate(new Date(first.getFullYear(), first.getMonth() + 1, 0))
      const n = d.events.filter((x) => (x.kind === 'died' || x.kind === 'culled') && x.date >= a && x.date <= b).reduce((s2, x) => s2 + (x.birdId ? 1 : Math.abs(x.dMale + x.dFemale + x.dUnknown)), 0)
      return { key: a, label: first.toLocaleDateString('en-GB', { month: 'short' }), title: first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }), a: n }
    })
  }, [d.events, today])
  const eggsMonthly = useMemo(() => monthlySeries(d.eggs, 12).map((x) => ({ key: x.date, label: parseDate(x.date).toLocaleDateString('en-GB', { month: 'short' }), title: parseDate(x.date).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }), a: x.total, b: x.usable })), [d.eggs])

  const groupName = all.groups.find((g) => g.id === groupId)?.name
  const summaryText = () =>
    [
      `${s.farmName || 'Bird Livestock'} · report`,
      `${periodText(period)}${groupName ? ` · ${groupName}` : ''}`,
      '',
      `Population now: ${pop.total} (${pop.female} F, ${pop.male} M, ${pop.unknown} unsexed)`,
      period.key !== 'all' ? `Population at start → end: ${startPop} → ${endPop}` : '',
      `Added ${mv.added}, hatched ${mv.hatched}, sold ${mv.sold}, died ${mv.died}, culled ${mv.culled}`,
      '',
      `Health records: ${health.length} (${health.filter((h) => h.kind === 'treatment').length} treatments, ${health.filter((h) => h.kind === 'vaccination').length} vaccinations)`,
      `Eggs: ${eggs.total} total, ${eggs.usable} usable (${fmtPct(eggs.usablePct)}), ${fmtNum(eggs.avgPerDay, 1)} per day`,
      hatch.batches ? `Hatching: ${hatch.hatched}/${hatch.eggs} (${fmtPct(hatch.rate)})` : '',
      feed.length ? `Feed used: ${feed.map((f) => `${f.name} ${fmtNum(f.kg, 2)} kg`).join(', ')}` : '',
      '',
      `Income: ${fmtMoney(money.income, cur)}`,
      `Expenses: ${fmtMoney(money.expense, cur)}`,
      `Net cash flow: ${fmtMoney(money.net, cur)} (recorded income − recorded expenses; not full profit)`,
    ]
      .filter((x, i, arr) => x !== '' || arr[i - 1] !== '')
      .join('\n')

  const doExport = async (key: string) => {
    const e = CSV_EXPORTS.find((x) => x.key === key)!
    const csv = e.fn(all, { from, to, groupId })
    const name = `bird-livestock-${key}-${period.key === 'all' ? 'all' : `${from}_${to}`}.csv`
    toast(await exportFile(name, csv, 'text/csv'))
  }

  return (
    <Page title="Reports" subtitle={periodText(period)} back>
      <div className="no-print mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Label label="Period" group><PeriodPicker value={period} onChange={setPeriod} /></Label>
        <Label label="Group"><GroupSelect value={groupId} onChange={setGroupId} empty="All birds and groups" includeArchived /></Label>
      </div>

      <Section title="Livestock">
        <div className="mb-3 grid grid-cols-2 gap-2">
          <Stat label="Population now" value={fmtNum(pop.total, 0)} sub={`${pop.female} F · ${pop.male} M · ${pop.unknown} unsexed`} />
          <Stat label={period.key === 'all' ? 'End of period' : 'Start → end of period'} value={period.key === 'all' ? fmtNum(endPop, 0) : `${startPop} → ${endPop}`} sub={`${endPop - startPop >= 0 ? '+' : ''}${endPop - startPop} change`} />
        </div>
        <Card className="mb-3">
          <div className="grid grid-cols-3 gap-3 text-center text-sm">
            {[['Acquired', mv.added], ['Hatched', mv.hatched], ['Sold', mv.sold], ['Died', mv.died], ['Culled', mv.culled], ['Corrections', mv.adjusted]].map(([l, n]) => (
              <div key={l as string}><div className="text-lg font-bold tabular-nums">{n}</div><div className="text-xs text-muted">{l}</div></div>
            ))}
          </div>
          {groupId && (mv.transferredIn || mv.transferredOut) ? <p className="mt-2 text-center text-xs text-muted">Transfers: {mv.transferredIn} in, {mv.transferredOut} out</p> : null}
        </Card>
        <div className="grid gap-3 sm:grid-cols-2">
          <Card><div className="mb-2 text-sm font-semibold">Species</div><Breakdown rows={species.map((x) => ({ key: x.id || 'none', label: x.name, value: x.count }))} empty="No live birds." /></Card>
          <Card><div className="mb-2 text-sm font-semibold">Breeds</div><Breakdown rows={breeds.map((x) => ({ key: x.id || 'none', label: x.name, value: x.count }))} empty="No live birds." /></Card>
        </div>
      </Section>

      <Section title="Health">
        <div className="mb-3 grid grid-cols-2 gap-2">
          <Stat label="Health records" value={health.length} sub={`${health.filter((h) => h.kind === 'observation').length} observations · ${health.filter((h) => h.kind === 'treatment').length} treatments`} />
          <Stat label="Vaccinations" value={health.filter((h) => h.kind === 'vaccination').length} sub={`${health.filter((h) => h.isolated || h.kind === 'isolation').length} isolation records`} />
        </div>
        <Card>
          <div className="mb-1 text-sm font-semibold">Deaths and culls, last 12 months</div>
          <BarChart data={deathsMonthly} aLabel="Birds" format={(n) => plural(n, 'bird')} ariaLabel="Mortality by month" height={140} />
        </Card>
      </Section>

      <Section title="Production">
        <div className="mb-3 grid grid-cols-2 gap-2">
          <Stat label="Eggs" value={fmtNum(eggs.total, 0)} sub={`${fmtNum(eggs.usable, 0)} usable (${fmtPct(eggs.usablePct)})`} />
          <Stat label="Hatch success" value={fmtPct(hatch.rate)} sub={hatch.batches ? `${hatch.hatched} of ${hatch.eggs} eggs, ${plural(hatch.batches, 'batch', 'batches')}` : 'No finished batches'} />
        </div>
        <Card className="mb-3">
          <div className="mb-1 text-sm font-semibold">Eggs per month</div>
          <BarChart data={eggsMonthly} aLabel="Total" bLabel="Usable" format={(n) => fmtNum(n, 0)} ariaLabel="Eggs per month" height={150} />
        </Card>
        {srcs.length > 0 && (
          <Card className="mb-3"><div className="mb-2 text-sm font-semibold">Eggs by source</div><Breakdown rows={srcs.map((x) => ({ key: x.key, label: x.label, value: x.total }))} /></Card>
        )}
        <Card>
          <div className="mb-2 text-sm font-semibold">Feed consumption (given)</div>
          {feed.length ? (
            <ul className="space-y-1 text-sm">
              {feed.map((f) => (
                <li key={f.name} className="flex justify-between gap-3">
                  <span>{f.name}</span>
                  <span className="tabular-nums">{[f.kg ? `${fmtNum(round(f.kg, 2), 2)} kg` : '', ...[...f.other].map(([u, q]) => `${fmtNum(q, 2)} ${u}`)].filter(Boolean).join(' + ')}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">No feeding records in this period.</p>
          )}
        </Card>
      </Section>

      <Section title="Finances">
        <div className="mb-3 grid grid-cols-3 gap-2">
          <Stat label="Income" value={fmtMoney(money.income, cur, true)} />
          <Stat label="Expenses" value={fmtMoney(money.expense, cur, true)} />
          <Stat label="Net cash flow" value={fmtMoney(money.net, cur, true)} />
        </div>
        <p className="mb-3 text-xs text-muted">Recorded income − recorded expenses, in {cur} only{money.other.length ? `; ${money.other.reduce((n, o) => n + o.count, 0)} record(s) in other currencies are left out` : ''}. Not a full profit calculation.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Card><div className="mb-2 text-sm font-semibold">Expense categories</div><Breakdown rows={expCats.map((c) => ({ key: c.category, label: c.category, value: c.amount }))} format={(n) => fmtMoney(n, cur)} empty="No expenses." /></Card>
          <Card><div className="mb-2 text-sm font-semibold">Income categories</div><Breakdown rows={incCats.map((c) => ({ key: c.category, label: c.category, value: c.amount }))} format={(n) => fmtMoney(n, cur)} empty="No income." /></Card>
        </div>
      </Section>

      <Section title="Export" className="no-print">
        <div className="mb-3 grid grid-cols-2 gap-2">
          <Button icon={<Share2 size={17} />} onClick={async () => { const r = await shareText('Bird livestock report', summaryText()); if (r === 'copied') toast('Summary copied') }}>Share summary</Button>
          <Button icon={<Printer size={17} />} onClick={() => window.print()}>Print</Button>
        </div>
        <Card className="p-0">
          <div className="border-b border-line px-4 py-2 text-xs text-muted">CSV files use the period and group above (inventory and tasks export everything).</div>
          <ul className="divide-y divide-line">
            {CSV_EXPORTS.map((e) => (
              <li key={e.key}>
                <button type="button" onClick={() => doExport(e.key)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                  <Download size={17} className="text-muted" />
                  <span className="flex-1 text-[15px]">{e.label}</span>
                  <span className="text-xs text-muted">CSV</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
        <Button className="mt-3 w-full" icon={<FileJson size={17} />} onClick={() => nav('/settings/data')}>Full backup (JSON)</Button>
      </Section>
    </Page>
  )
}
