import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { FeedTypeSelect, FormButtons, TargetPicker, useDraft } from '../components/bits'
import { Button, Empty, FieldError, Input, Label, NumberInput, Page, Segmented, Select, TextArea, confirmDialog } from '../components/ui'
import { UNITS } from '../lib/constants'
import { isLocalDateTime, nowLocal } from '../lib/date'
import { fmtQty } from '../lib/format'
import { confirmStockUse } from '../lib/guards'
import { compatible, convert, onHand, unitsFor } from '../lib/inventory'
import { parseNum } from '../lib/num'
import { deleteFeeding, markSlot, saveFeeding, useData } from '../lib/store'
import { toast } from '../lib/toast'
import type { Feeding, Unit } from '../lib/types'
import { uid } from '../lib/util'

export default function FeedingForm() {
  const { id } = useParams()
  const [sp] = useSearchParams()
  const d = useData()
  const nav = useNavigate()
  const existing = id ? d.feedings.find((f) => f.id === id) : undefined
  const sched = d.schedules.find((s) => s.id === sp.get('scheduleId'))
  const last = [...d.feedings].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  const [v, set] = useDraft<Feeding>(() => {
    if (existing) return existing
    const birdId = sp.get('birdId') ?? ''
    const groupId = sp.get('groupId') ?? d.birds.find((b) => b.id === birdId)?.groupId ?? ''
    const at = sp.get('date') && sp.get('time') ? `${sp.get('date')}T${sp.get('time')}` : nowLocal()
    if (sched) return { id: '', at, target: sched.target, groupId: sched.groupId, birdId: sched.birdId, feedTypeId: sched.feedTypeId, qty: 0, unit: sched.unit, consumed: null, consumedKind: '', itemId: sched.itemId, scheduleId: sched.id, notes: '', createdAt: '', updatedAt: '' }
    return { id: '', at, target: birdId ? 'bird' : groupId || !d.birds.length ? 'group' : 'group', groupId, birdId, feedTypeId: last?.feedTypeId ?? '', qty: 0, unit: last?.unit ?? 'kg', consumed: null, consumedKind: '', itemId: last?.itemId ?? '', scheduleId: '', notes: '', createdAt: '', updatedAt: '' }
  })
  const [raw, setRaw] = useDraft({ qty: existing ? String(existing.qty) : sched?.qty != null ? String(sched.qty) : '', consumed: existing?.consumed != null ? String(existing.consumed) : '' })
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  if (id && !existing) return <Page title="Feeding" back><Empty title="Record not found" /></Page>

  const feedItems = d.items.filter((i) => !i.archived && (i.category === 'feed' || i.category === 'supplement' || i.id === v.itemId))
  const item = d.items.find((i) => i.id === v.itemId)
  const linkedMove = existing ? d.stock.find((s) => s.feedingId === existing.id) : undefined
  const unitOptions = item ? unitsFor(item.unit) : UNITS.map((u) => u.value)
  const stockNow = item ? onHand(d.stock, item.id, linkedMove?.id) : null

  const pickItem = (itemId: string) => {
    const it = d.items.find((i) => i.id === itemId)
    set({ itemId, unit: it && !compatible(v.unit, it.unit) ? it.unit : v.unit, feedTypeId: it?.feedTypeId || v.feedTypeId })
  }

  const save = async () => {
    const e: Record<string, string> = {}
    if (!isLocalDateTime(v.at)) e.at = 'Choose a date and time.'
    else if (v.at.slice(0, 10) > nowLocal().slice(0, 10)) e.at = 'Feeding cannot be recorded for a future date.'
    if (v.target === 'group' && !v.groupId) e.target = 'Choose a group.'
    if (v.target === 'bird' && !v.birdId) e.target = 'Choose a bird.'
    if (!v.feedTypeId) e.feed = 'Choose a feed type.'
    const qty = parseNum(raw.qty)
    if (qty === null || Number.isNaN(qty) || qty <= 0) e.qty = 'Enter the quantity given.'
    const consumed = parseNum(raw.consumed)
    if (consumed !== null && (Number.isNaN(consumed) || consumed < 0)) e.consumed = 'Enter a valid amount.'
    else if (consumed !== null && qty && consumed > qty) e.consumed = 'Eaten cannot be more than the amount given.'
    if (item && convert(1, v.unit, item.unit) === null) e.qty = `Use a unit that matches the stock item (${item.unit}).`
    setErrs(e)
    if (Object.keys(e).length) return
    if (v.itemId && !(await confirmStockUse(v.itemId, qty!, v.unit, linkedMove?.id))) return
    setSaving(true)
    const rec: Feeding = { ...v, qty: qty!, consumed, consumedKind: consumed === null ? '' : v.consumedKind || 'estimated' }
    let ok: boolean
    if (!existing && sched && sp.get('date') && sp.get('time')) ok = await markSlot(sched.id, sp.get('date')!, sp.get('time')!, 'done', { ...rec, id: uid() })
    else ok = !!(await saveFeeding(rec))
    setSaving(false)
    if (ok) {
      toast(existing ? 'Feeding updated' : 'Feeding recorded')
      nav(-1)
    }
  }

  const del = async () => {
    const ok = await confirmDialog({ title: 'Delete this feeding record?', text: linkedMove ? 'The feed taken from inventory is put back into stock.' : undefined, confirm: 'Delete', danger: true })
    if (ok && (await deleteFeeding(existing!.id))) {
      toast('Feeding deleted')
      nav(-1)
    }
  }

  return (
    <Page title={existing ? 'Edit feeding' : 'Record feeding'} subtitle={sched ? `Schedule: ${sched.title}` : undefined} back>
      <Label label="Date and time">
        <Input type="datetime-local" value={v.at} onChange={(e) => set({ at: e.target.value })} max={nowLocal().slice(0, 10) + 'T23:59'} />
        <FieldError msg={errs.at} />
      </Label>
      <TargetPicker target={v.target} groupId={v.groupId} birdId={v.birdId} onChange={set} label="Fed to" noneLabel="Not specified" />
      <FieldError msg={errs.target} />
      <Label label="Feed type">
        <FeedTypeSelect value={v.feedTypeId} onChange={(feedTypeId) => set({ feedTypeId })} />
        <FieldError msg={errs.feed} />
      </Label>
      <Label label="Take from inventory" hint={item ? `In stock: ${fmtQty(stockNow, item.unit)}. Saving takes the quantity out of stock.` : 'Optional. Link to a stock item to update inventory automatically.'}>
        <Select value={v.itemId} onChange={pickItem} options={[{ value: '', label: 'Do not update inventory' }, ...feedItems.map((i) => ({ value: i.id, label: `${i.name} (${i.unit})` }))]} />
      </Label>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Label label="Quantity given">
          <NumberInput value={raw.qty} onChange={(qty) => setRaw({ qty })} invalid={!!errs.qty} />
        </Label>
        <Label label="Unit">
          <Select value={v.unit} onChange={(unit) => set({ unit: unit as Unit })} options={unitOptions.map((u) => ({ value: u, label: u }))} className="w-24" />
        </Label>
      </div>
      <FieldError msg={errs.qty} />
      <Label label="Amount eaten (optional)" hint="If you weigh or estimate leftovers.">
        <NumberInput value={raw.consumed} onChange={(consumed) => setRaw({ consumed })} unit={v.unit} invalid={!!errs.consumed} />
        <FieldError msg={errs.consumed} />
      </Label>
      {raw.consumed && (
        <Label label="This amount is" group>
          <Segmented value={v.consumedKind || 'estimated'} onChange={(consumedKind) => set({ consumedKind })} options={[{ value: 'estimated', label: 'Estimated' }, { value: 'actual', label: 'Measured' }]} />
        </Label>
      )}
      <Label label="Notes">
        <TextArea value={v.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={2000} />
      </Label>
      <FormButtons onSave={save} onCancel={() => nav(-1)} saving={saving} label={existing ? 'Save changes' : 'Save feeding'} />
      {existing && (
        <Button variant="danger" className="mt-3 w-full" icon={<Trash2 size={17} />} onClick={del}>
          Delete record
        </Button>
      )}
    </Page>
  )
}
