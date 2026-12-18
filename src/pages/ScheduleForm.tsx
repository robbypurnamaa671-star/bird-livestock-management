import { Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { DateField, FeedTypeSelect, FormButtons, TargetPicker, useDraft } from '../components/bits'
import { Button, Empty, FieldError, Input, Label, NumberInput, Page, Select, TextArea, Toggle, confirmDialog } from '../components/ui'
import { UNITS, WEEKDAYS } from '../lib/constants'
import { todayISO } from '../lib/date'
import { unitsFor } from '../lib/inventory'
import { parseNum } from '../lib/num'
import { deleteSchedule, saveSchedule, useData, useSettings } from '../lib/store'
import { toast } from '../lib/toast'
import type { Schedule, Unit } from '../lib/types'
import { cx } from '../lib/util'

export default function ScheduleForm() {
  const { id } = useParams()
  const d = useData()
  const s = useSettings()
  const nav = useNavigate()
  const existing = id ? d.schedules.find((x) => x.id === id) : undefined
  const [v, set] = useDraft<Schedule>(
    () =>
      existing ?? { id: '', title: '', target: 'group', groupId: '', birdId: '', feedTypeId: '', qty: null, unit: 'kg', itemId: '', times: ['07:00', '16:00'], days: [0, 1, 2, 3, 4, 5, 6], startDate: todayISO(), active: true, notes: '', createdAt: '', updatedAt: '' },
  )
  const [qty, setQty] = useState(existing?.qty != null ? String(existing.qty) : '')
  const [errs, setErrs] = useState<Record<string, string>>({})
  if (id && !existing) return <Page title="Schedule" back><Empty title="Schedule not found" /></Page>
  const item = d.items.find((i) => i.id === v.itemId)

  const save = async () => {
    const e: Record<string, string> = {}
    const times = [...new Set(v.times.filter(Boolean))].sort()
    if (!times.length) e.times = 'Add at least one feeding time.'
    if (!v.days.length) e.days = 'Choose at least one day.'
    if (v.target === 'group' && !v.groupId) e.target = 'Choose a group.'
    if (v.target === 'bird' && !v.birdId) e.target = 'Choose a bird.'
    const q = parseNum(qty)
    if (q !== null && (Number.isNaN(q) || q <= 0)) e.qty = 'Enter a valid quantity or leave it empty.'
    setErrs(e)
    if (Object.keys(e).length) return
    const g = d.groups.find((x) => x.id === v.groupId)
    const title = v.title.trim() || `Feed ${g?.name ?? 'birds'}`
    if (await saveSchedule({ ...v, title, times, qty: q })) {
      toast(existing ? 'Schedule updated' : 'Schedule created')
      nav(-1)
    }
  }
  const del = async () => {
    const ok = await confirmDialog({ title: 'Delete this schedule?', text: 'Feeding records made from it are kept.', confirm: 'Delete', danger: true })
    if (ok && (await deleteSchedule(existing!.id))) {
      toast('Schedule deleted')
      nav(-1)
    }
  }

  return (
    <Page title={existing ? 'Edit schedule' : 'Feeding schedule'} back>
      <Label label="Name">
        <Input value={v.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Layers morning & afternoon" maxLength={80} />
      </Label>
      <TargetPicker target={v.target} groupId={v.groupId} birdId={v.birdId} onChange={set} label="Birds" noneLabel="Not specified" />
      <FieldError msg={errs.target} />
      <Label label="Feeding times" group>
        <div className="flex flex-wrap gap-2">
          {v.times.map((t, i) => (
            <div key={i} className="flex items-center gap-1 rounded-xl border border-line bg-surface pl-1">
              <Input type="time" value={t} aria-label={`Feeding time ${i + 1}`} onChange={(e) => set({ times: v.times.map((x, j) => (j === i ? e.target.value : x)) })} className="h-10 w-28 border-0" />
              <button type="button" aria-label="Remove time" onClick={() => set({ times: v.times.filter((_, j) => j !== i) })} className="flex h-10 w-9 items-center justify-center text-muted">
                <X size={16} />
              </button>
            </div>
          ))}
          {v.times.length < 12 && (
            <Button size="sm" icon={<Plus size={16} />} onClick={() => set({ times: [...v.times, '12:00'] })} className="h-11">
              Add time
            </Button>
          )}
        </div>
        <span className="mt-1 block text-xs text-muted">{v.times.length} feeding{v.times.length === 1 ? '' : 's'} a day</span>
        <FieldError msg={errs.times} />
      </Label>
      <Label label="Days" group>
        <div className="grid grid-cols-7 gap-1">
          {[1, 2, 3, 4, 5, 6, 0].map((day) => {
            const on = v.days.includes(day)
            return (
              <button key={day} type="button" aria-pressed={on} onClick={() => set({ days: on ? v.days.filter((x) => x !== day) : [...v.days, day].sort() })} className={cx('h-10 rounded-lg text-xs font-medium', on ? 'bg-accent text-accent-ink' : 'border border-line bg-surface text-muted')}>
                {WEEKDAYS[day]}
              </button>
            )
          })}
        </div>
        <FieldError msg={errs.days} />
      </Label>
      <Label label="Feed type (optional)">
        <FeedTypeSelect value={v.feedTypeId} onChange={(feedTypeId) => set({ feedTypeId })} />
      </Label>
      <Label label="Take from inventory (optional)">
        <Select value={v.itemId} onChange={(itemId) => { const it = d.items.find((i) => i.id === itemId); set({ itemId, unit: it ? it.unit : v.unit, feedTypeId: it?.feedTypeId || v.feedTypeId }) }} options={[{ value: '', label: 'Do not update inventory' }, ...d.items.filter((i) => !i.archived && (i.category === 'feed' || i.id === v.itemId)).map((i) => ({ value: i.id, label: `${i.name} (${i.unit})` }))]} />
      </Label>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Label label="Amount per feeding (optional)">
          <NumberInput value={qty} onChange={setQty} invalid={!!errs.qty} />
        </Label>
        <Label label="Unit">
          <Select value={v.unit} onChange={(unit) => set({ unit: unit as Unit })} options={(item ? unitsFor(item.unit) : UNITS.map((u) => u.value)).map((u) => ({ value: u, label: u }))} className="w-24" />
        </Label>
      </div>
      <FieldError msg={errs.qty} />
      <p className="-mt-2 mb-4 text-xs text-muted">With a feed type and amount, ticking a feeding on the Today tab records it in one tap{v.itemId ? ' and takes it out of stock' : ''}.</p>
      <DateField label="Starts on" value={v.startDate} onChange={(startDate) => set({ startDate })} />
      <Toggle checked={v.active} onChange={(active) => set({ active })} label="Active" hint="Paused schedules don't appear on the Today list." />
      {s.notifications && <p className="mb-2 text-xs text-muted">Reminders are on: you'll get a notification at each feeding time.</p>}
      <Label label="Notes">
        <TextArea value={v.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={2000} />
      </Label>
      <FormButtons onSave={save} onCancel={() => nav(-1)} label={existing ? 'Save changes' : 'Create schedule'} />
      {existing && (
        <Button variant="danger" className="mt-3 w-full" icon={<Trash2 size={17} />} onClick={del}>
          Delete schedule
        </Button>
      )}
    </Page>
  )
}
