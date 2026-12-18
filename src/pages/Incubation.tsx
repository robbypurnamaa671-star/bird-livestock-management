import { Thermometer } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Fab } from '../components/bits'
import { Badge, Card, Empty, Page, ProgressBar, Section } from '../components/ui'
import { daysBetween, fmtDate, relDays, todayISO } from '../lib/date'
import { fmtPct, plural } from '../lib/format'
import { expectedHatch, hatchRate, hatchSummary, incubationDay } from '../lib/production'
import { useData } from '../lib/store'

export default function Incubation() {
  const d = useData()
  const nav = useNavigate()
  const today = todayISO()
  const sp = new Map(d.species.map((s) => [s.id, s.name]))
  const active = d.batches.filter((b) => b.status === 'incubating').sort((a, b) => expectedHatch(a).localeCompare(expectedHatch(b)))
  const done = d.batches.filter((b) => b.status !== 'incubating').sort((a, b) => (b.hatchDate || b.startDate).localeCompare(a.hatchDate || a.startDate))
  const sum = hatchSummary(d.batches)
  return (
    <Page title="Incubation" subtitle="Batches, candling and hatch results" back>
      {sum.batches > 0 && (
        <Card className="mb-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div><div className="text-xl font-bold">{sum.batches}</div><div className="text-xs text-muted">finished batches</div></div>
            <div><div className="text-xl font-bold">{sum.hatched}/{sum.eggs}</div><div className="text-xs text-muted">hatched / set</div></div>
            <div><div className="text-xl font-bold">{fmtPct(sum.rate)}</div><div className="text-xs text-muted">hatch success</div></div>
          </div>
          <p className="mt-2 text-[11px] text-muted">Hatch success = hatchlings ÷ eggs incubated × 100</p>
        </Card>
      )}
      <Section title="Incubating now">
        {active.length ? (
          <div className="space-y-2">
            {active.map((b) => {
              const day = incubationDay(b)
              const eh = expectedHatch(b)
              const left = daysBetween(today, eh)
              return (
                <Card key={b.id} onClick={() => nav(`/incubation/${b.id}`)}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-semibold">{b.name}</div>
                      <div className="text-xs text-muted">{[sp.get(b.speciesId), plural(b.eggs - b.removed, 'egg')].filter(Boolean).join(' · ')}</div>
                    </div>
                    <Badge tone={left < 0 ? 'danger' : left <= 3 ? 'warn' : 'accent'}>{left < 0 ? `Due ${relDays(left)}` : left === 0 ? 'Hatch day' : `Hatch ${relDays(left)}`}</Badge>
                  </div>
                  <ProgressBar className="mt-3" pct={(Math.min(day, b.incubationDays) / b.incubationDays) * 100} tone={left < 0 ? 'danger' : 'accent'} />
                  <div className="mt-1 flex justify-between text-xs text-muted">
                    <span>Day {Math.max(1, day)} of {b.incubationDays}</span>
                    <span>Expected {fmtDate(eh)}</span>
                  </div>
                </Card>
              )
            })}
          </div>
        ) : (
          <Empty icon={<Thermometer size={30} />} title="No eggs incubating" text="Start a batch to track temperature, humidity, turning, candling and the hatch date." />
        )}
      </Section>
      {done.length > 0 && (
        <Section title="Finished">
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {done.map((b) => (
                <li key={b.id}>
                  <button type="button" onClick={() => nav(`/incubation/${b.id}`)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{b.name}</span>
                      <span className="block text-xs text-muted">{fmtDate(b.hatchDate || b.startDate)} · {b.hatched}/{b.eggs} hatched</span>
                    </span>
                    <span className="font-semibold tabular-nums">{fmtPct(hatchRate(b))}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </Section>
      )}
      <Fab label="New batch" onClick={() => nav('/incubation/new')} />
    </Page>
  )
}
