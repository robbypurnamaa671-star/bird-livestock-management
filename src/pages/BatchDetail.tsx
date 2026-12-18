import { Droplets, Egg, Lightbulb, MoreVertical, NotebookPen, Pencil, RefreshCw, RotateCcw, Thermometer, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { DateField, GroupSelect, KV } from '../components/bits'
import { ActionSheet, Badge, Button, Card, Empty, FieldError, IconButton, Input, Label, NumberInput, Notice, Page, ProgressBar, Section, Segmented, Sheet, TextArea, confirmDialog } from '../components/ui'
import { addDays, daysBetween, fmtDate, fmtDateTime, isLocalDateTime, nowLocal, relDays, todayISO } from '../lib/date'
import { fmtPct, plural } from '../lib/format'
import { fmtNum, parseNum } from '../lib/num'
import { expectedHatch, hatchRate, incubationDay } from '../lib/production'
import { deleteBatch, deleteBatchLog, recordHatch, reopenBatch, saveBatchLog, useData } from '../lib/store'
import { toast } from '../lib/toast'
import type { BatchLog, BatchLogKind } from '../lib/types'

export default function BatchDetail() {
  const { id = '' } = useParams()
  const d = useData()
  const nav = useNavigate()
  const [logKind, setLogKind] = useState<BatchLogKind | null>(null)
  const [hatchOpen, setHatchOpen] = useState(false)
  const [menu, setMenu] = useState(false)
  const b = d.batches.find((x) => x.id === id)
  if (!b) return <Page title="Batch" back="/incubation"><Empty title="Batch not found" /></Page>
  const sp = d.species.find((s) => s.id === b.speciesId)
  const today = todayISO()
  const eh = expectedHatch(b)
  const day = incubationDay(b)
  const left = daysBetween(today, eh)
  const logs = d.batchLogs.filter((l) => l.batchId === id).sort((a, z) => z.at.localeCompare(a.at))
  const inside = b.eggs - b.removed
  const lockdown = sp?.lockdownDay ? addDays(b.startDate, sp.lockdownDay - 1) : ''
  const bg = d.breedingGroups.find((g) => g.id === b.breedingGroupId)
  const toGroup = d.groups.find((g) => g.id === b.toGroupId)
  const active = b.status === 'incubating'
  const turnsToday = logs.filter((l) => l.kind === 'turning' && l.at.startsWith(today)).reduce((n, l) => n + (l.turns ?? 0), 0)

  return (
    <Page
      title={b.name}
      subtitle={[sp?.name, plural(b.eggs, 'egg')].filter(Boolean).join(' · ')}
      back
      actions={
        <>
          <IconButton label="Edit batch" onClick={() => nav(`/incubation/${id}/edit`)}><Pencil size={19} /></IconButton>
          <IconButton label="More actions" onClick={() => setMenu(true)}><MoreVertical size={20} /></IconButton>
        </>
      }
    >
      {active ? (
        <Card className="mb-4">
          <div className="flex items-end justify-between">
            <div>
              <div className="text-xs text-muted">Incubation day</div>
              <div className="text-3xl font-bold">{Math.max(1, day)} <span className="text-base font-normal text-muted">of {b.incubationDays}</span></div>
            </div>
            <Badge tone={left < 0 ? 'danger' : left <= 3 ? 'warn' : 'accent'}>{left < 0 ? `Expected ${relDays(left)}` : left === 0 ? 'Hatch day' : `Hatch ${relDays(left)}`}</Badge>
          </div>
          <ProgressBar className="mt-3" pct={(Math.min(day, b.incubationDays) / b.incubationDays) * 100} />
          <div className="mt-2 grid grid-cols-3 gap-2 text-center text-sm">
            <div><div className="font-semibold">{b.eggs}</div><div className="text-xs text-muted">set</div></div>
            <div><div className="font-semibold">{b.removed}</div><div className="text-xs text-muted">removed</div></div>
            <div><div className="font-semibold">{inside}</div><div className="text-xs text-muted">in incubator</div></div>
          </div>
          {left < -3 && <Notice tone="warn" className="mt-3">The expected hatch date has passed. Record the result, or check the incubation period for this species.</Notice>}
          <Button variant="primary" className="mt-4 w-full" icon={<Egg size={18} />} onClick={() => setHatchOpen(true)}>Record hatch result</Button>
        </Card>
      ) : (
        <Card className="mb-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-muted">Hatch success rate</div>
              <div className="text-3xl font-bold">{fmtPct(hatchRate(b))}</div>
            </div>
            <Badge tone={b.hatched ? 'good' : 'muted'}>{b.status === 'hatched' ? 'Hatched' : 'Ended'}</Badge>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
            <div><div className="font-semibold">{b.eggs}</div><div className="text-xs text-muted">incubated</div></div>
            <div><div className="font-semibold text-good">{b.hatched}</div><div className="text-xs text-muted">hatched</div></div>
            <div><div className="font-semibold">{b.eggs - b.hatched}</div><div className="text-xs text-muted">unsuccessful</div></div>
          </div>
          <p className="mt-2 text-[11px] text-muted">{b.hatched} ÷ {b.eggs} eggs incubated × 100{b.removed ? `. ${b.removed} of the unsuccessful eggs were removed at candling.` : ''}</p>
          {toGroup && <p className="mt-2 text-sm">Hatchlings added to <button type="button" className="font-medium text-accent-strong underline dark:text-accent" onClick={() => nav(`/groups/${toGroup.id}`)}>{toGroup.name}</button></p>}
          <Button className="mt-3 w-full" onClick={() => setHatchOpen(true)}>Edit result</Button>
        </Card>
      )}

      {active && (
        <div className="mb-5 grid grid-cols-4 gap-2">
          {([
            ['reading', 'Reading', Thermometer],
            ['turning', 'Turning', RefreshCw],
            ['candling', 'Candling', Lightbulb],
            ['note', 'Note', NotebookPen],
          ] as const).map(([k, l, Icon]) => (
            <button key={k} type="button" onClick={() => setLogKind(k)} className="flex flex-col items-center gap-1 rounded-2xl border border-line bg-surface py-2.5 text-[11px] font-medium active:bg-surface-2">
              <Icon size={19} className="text-accent-strong dark:text-accent" />
              {l}
            </button>
          ))}
        </div>
      )}
      {active && turnsToday > 0 && <p className="-mt-3 mb-4 text-xs text-muted">Turned {plural(turnsToday, 'time')} today.</p>}

      <Section title="Details">
        <Card>
          <KV
            rows={[
              ['Started', fmtDate(b.startDate)],
              ['Expected hatch', fmtDate(eh)],
              ['Lockdown (stop turning)', lockdown && fmtDate(lockdown)],
              ['Actual hatch', b.hatchDate && fmtDate(b.hatchDate)],
              ['Target temperature', b.tempC !== null && `${fmtNum(b.tempC, 1)} °C`],
              ['Target humidity', b.humidity !== null && `${fmtNum(b.humidity, 0)} %`],
              ['Breeding group', bg?.name],
              ['Notes', b.notes],
            ]}
          />
        </Card>
      </Section>

      <Section title={`Log (${logs.length})`}>
        {logs.length ? (
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {logs.map((l) => (
                <li key={l.id} className="flex items-start gap-3 px-4 py-3">
                  <span className="mt-0.5 text-muted">{l.kind === 'reading' ? <Thermometer size={17} /> : l.kind === 'turning' ? <RefreshCw size={17} /> : l.kind === 'candling' ? <Lightbulb size={17} /> : <NotebookPen size={17} />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-muted">{fmtDateTime(l.at)} · day {daysBetween(b.startDate, l.at.slice(0, 10)) + 1}</span>
                    <span className="block text-[15px]">
                      {l.kind === 'reading' && [l.tempC !== null && `${fmtNum(l.tempC, 1)} °C`, l.humidity !== null && `${fmtNum(l.humidity, 0)} % RH`].filter(Boolean).join(' · ')}
                      {l.kind === 'turning' && `Turned ${l.turns ? plural(l.turns, 'time') : ''}`}
                      {l.kind === 'candling' && `Candling: ${l.clear ? `${plural(l.clear, 'egg')} removed (clear / not developing)` : 'all developing'}`}
                      {l.kind === 'note' && 'Note'}
                    </span>
                    {l.notes && <span className="block text-sm text-muted">{l.notes}</span>}
                  </span>
                  <button type="button" aria-label="Delete log entry" className="flex h-9 w-9 items-center justify-center rounded-lg text-muted" onClick={async () => (await confirmDialog({ title: 'Delete this log entry?', confirm: 'Delete', danger: true })) && deleteBatchLog(l.id)}>
                    <Trash2 size={16} />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <p className="text-sm text-muted">No readings, turning or candling recorded yet.</p>
        )}
      </Section>

      {logKind && <LogSheet kind={logKind} batchId={id} maxClear={inside} onClose={() => setLogKind(null)} />}
      {hatchOpen && <HatchSheet batchId={id} onClose={() => setHatchOpen(false)} />}
      <ActionSheet
        open={menu}
        onClose={() => setMenu(false)}
        title={b.name}
        actions={[
          ...(!active ? [{ label: 'Reopen batch', icon: <RotateCcw size={20} />, onClick: async () => {
            if (await confirmDialog({ title: 'Reopen this batch?', text: b.eventId ? 'The hatchlings added to the group are taken back out of its count.' : 'The hatch result is cleared.', confirm: 'Reopen' })) await reopenBatch(id)
          } }] : []),
          { label: 'Delete batch…', icon: <Trash2 size={20} />, danger: true, onClick: async () => {
            if (await confirmDialog({ title: 'Delete this batch?', text: `Its log is deleted.${b.eventId ? ' Hatchlings already added to a group stay counted there.' : ''}`, confirm: 'Delete', danger: true })) {
              await deleteBatch(id)
              toast('Batch deleted')
              nav('/incubation', { replace: true })
            }
          } },
        ]}
      />
    </Page>
  )
}

function LogSheet({ kind, batchId, maxClear, onClose }: { kind: BatchLogKind; batchId: string; maxClear: number; onClose: () => void }) {
  const [k, setK] = useState(kind)
  const [at, setAt] = useState(nowLocal())
  const [raw, setRaw] = useState({ temp: '', hum: '', turns: kind === 'turning' ? '1' : '', clear: '' })
  const [notes, setNotes] = useState('')
  const [err, setErr] = useState('')
  const save = async () => {
    const t = parseNum(raw.temp)
    const h = parseNum(raw.hum)
    const turns = parseNum(raw.turns)
    const clear = parseNum(raw.clear)
    if (!isLocalDateTime(at)) return setErr('Choose a date and time.')
    if (k === 'reading' && t === null && h === null) return setErr('Enter a temperature or humidity reading.')
    if (t !== null && (Number.isNaN(t) || t < 0 || t > 60)) return setErr('Enter a temperature between 0 and 60 °C.')
    if (h !== null && (Number.isNaN(h) || h < 0 || h > 100)) return setErr('Humidity must be 0–100 %.')
    if (k === 'turning' && (turns === null || Number.isNaN(turns) || !Number.isInteger(turns) || turns < 1)) return setErr('Enter how many times the eggs were turned.')
    if (clear !== null && (Number.isNaN(clear) || !Number.isInteger(clear) || clear < 0 || clear > maxClear)) return setErr(`Enter 0–${maxClear}.`)
    if (k === 'note' && !notes.trim()) return setErr('Write a note.')
    const rec: BatchLog = { id: '', batchId, at, kind: k, tempC: k === 'reading' ? t : null, humidity: k === 'reading' ? h : null, turns: k === 'turning' ? turns : null, clear: k === 'candling' ? (clear ?? 0) : null, notes, createdAt: '', updatedAt: '' }
    if (await saveBatchLog(rec)) {
      toast('Saved')
      onClose()
    }
  }
  return (
    <Sheet open onClose={onClose} title="Incubation log" footer={<><Button variant="ghost" className="flex-1" onClick={onClose}>Cancel</Button><Button variant="primary" className="flex-[2]" onClick={save}>Save</Button></>}>
      <Segmented className="mb-4" value={k} onChange={setK} options={[{ value: 'reading', label: 'Reading' }, { value: 'turning', label: 'Turning' }, { value: 'candling', label: 'Candling' }, { value: 'note', label: 'Note' }]} />
      <Label label="Date and time">
        <Input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
      </Label>
      {k === 'reading' && (
        <div className="grid grid-cols-2 gap-2">
          <Label label="Temperature"><NumberInput value={raw.temp} onChange={(temp) => setRaw({ ...raw, temp })} unit="°C" /></Label>
          <Label label="Humidity"><NumberInput value={raw.hum} onChange={(hum) => setRaw({ ...raw, hum })} unit="%" /></Label>
        </div>
      )}
      {k === 'turning' && (
        <Label label="Times turned"><NumberInput value={raw.turns} onChange={(turns) => setRaw({ ...raw, turns })} decimal={false} /></Label>
      )}
      {k === 'candling' && (
        <Label label="Eggs removed (clear, not developing, cracked)" hint={`${maxClear} eggs currently in the incubator. Removed eggs count as unsuccessful in the hatch rate.`}>
          <NumberInput value={raw.clear} onChange={(clear) => setRaw({ ...raw, clear })} decimal={false} placeholder="0" />
        </Label>
      )}
      <Label label={k === 'candling' ? 'Candling observations' : 'Notes'}>
        <TextArea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
      </Label>
      <FieldError msg={err} />
    </Sheet>
  )
}

function HatchSheet({ batchId, onClose }: { batchId: string; onClose: () => void }) {
  const d = useData()
  const b = d.batches.find((x) => x.id === batchId)!
  const [date, setDate] = useState(b.hatchDate || (expectedHatch(b) <= todayISO() ? expectedHatch(b) : todayISO()))
  const [n, setN] = useState(b.status === 'incubating' ? '' : String(b.hatched))
  const [group, setGroup] = useState(b.toGroupId)
  const [notes, setNotes] = useState('')
  const [err, setErr] = useState('')
  const max = b.eggs - b.removed
  const x = parseNum(n)
  const save = async () => {
    if (x === null || Number.isNaN(x) || !Number.isInteger(x) || x < 0) return setErr('Enter the number of successful hatchlings (0 if none hatched).')
    if (x > max) return setErr(`At most ${max} (eggs set minus eggs removed at candling).`)
    if (date < b.startDate) return setErr('The hatch date cannot be before the start date.')
    if (date > todayISO()) return setErr('The hatch date cannot be in the future.')
    if (await recordHatch(batchId, { date, hatched: x, toGroupId: group, notes })) {
      toast(x === 0 ? 'Batch ended with no hatchlings' : `${plural(x, 'hatchling')} recorded`)
      onClose()
    }
  }
  return (
    <Sheet open onClose={onClose} title="Hatch result" footer={<><Button variant="ghost" className="flex-1" onClick={onClose}>Cancel</Button><Button variant="primary" className="flex-[2]" onClick={save}>Save result</Button></>}>
      <DateField label="Hatch date" value={date} min={b.startDate} max={todayISO()} onChange={setDate} />
      <Label label="Successful hatchlings">
        <NumberInput value={n} onChange={setN} decimal={false} invalid={!!err} />
      </Label>
      {x !== null && !Number.isNaN(x) && x <= max && (
        <Notice className="mb-4">
          Hatch success: <b>{fmtPct(hatchRate({ eggs: b.eggs, hatched: x }))}</b> ({x} ÷ {b.eggs} eggs incubated). Unsuccessful: {b.eggs - x}.
        </Notice>
      )}
      <Label label="Add hatchlings to group (optional)" hint="Added as unsexed birds to the group's count, with a 'Hatched' history entry.">
        <GroupSelect value={group} onChange={setGroup} empty="Don't add to a group" />
      </Label>
      <Label label="Notes">
        <TextArea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
      </Label>
      <FieldError msg={err} />
      <p className="text-xs text-muted"><Droplets size={12} className="inline" /> To track hatchlings individually, register them under Livestock afterwards.</p>
    </Sheet>
  )
}
