// Shared quick-entry sheets opened from several screens: activity notes, group head-count
// movements, and bird weight / status / move / exit.
import { useState } from 'react'
import { BIRD_STATUSES, INCOME_CATEGORIES } from '../lib/constants'
import { todayISO } from '../lib/date'
import { inputToGrams } from '../lib/format'
import { fmtMoney } from '../lib/money'
import { parseNum } from '../lib/num'
import { headcount, birdLabel } from '../lib/population'
import { closeSheet, useQuickSheet, type QuickSheet } from '../lib/sheets'
import { birdExit, getData, moveBird, newEvent, recordMovement, recordWeight, saveActivity, setBirdStatus, useData, useSettings, type Movement } from '../lib/store'
import { toast } from '../lib/toast'
import type { BirdStatus } from '../lib/types'
import { DateField, GroupSelect, TargetPicker, useDraft } from './bits'
import { Button, FieldError, Input, Label, NumberInput, Notice, Segmented, Select, Sheet, TextArea, Toggle } from './ui'

function Footer({ onSave, label = 'Save', busy }: { onSave: () => void; label?: string; busy?: boolean }) {
  return (
    <>
      <Button variant="ghost" className="flex-1" onClick={closeSheet}>
        Cancel
      </Button>
      <Button variant="primary" className="flex-[2]" onClick={onSave} disabled={busy}>
        {label}
      </Button>
    </>
  )
}

function ActivitySheet({ s }: { s: QuickSheet }) {
  const [v, set] = useDraft({ date: todayISO(), target: (s.params.groupId ? 'group' : s.params.birdId ? 'bird' : 'none') as 'group' | 'bird' | 'none', groupId: s.params.groupId ?? '', birdId: s.params.birdId ?? '', detail: '', notes: '' })
  const [err, setErr] = useState('')
  const save = async () => {
    if (!v.detail.trim()) return setErr('Describe the activity.')
    if (v.target === 'group' && !v.groupId) return setErr('Choose a group.')
    if (v.target === 'bird' && !v.birdId) return setErr('Choose a bird.')
    if (await saveActivity(newEvent({ kind: 'note', date: v.date, groupId: v.groupId, birdId: v.birdId, detail: v.detail.trim().slice(0, 200), notes: v.notes }))) {
      toast('Activity saved')
      closeSheet()
    }
  }
  return (
    <Sheet open onClose={closeSheet} title="Add daily activity" footer={<Footer onSave={save} />}>
      <Label label="What was done">
        <Input value={v.detail} onChange={(e) => set({ detail: e.target.value })} placeholder="e.g. Changed litter in coop 2" maxLength={200} autoFocus />
      </Label>
      <FieldError msg={err} />
      <DateField label="Date" value={v.date} max={todayISO()} onChange={(date) => set({ date })} />
      <TargetPicker target={v.target} groupId={v.groupId} birdId={v.birdId} onChange={set} noneLabel="Whole farm" />
      <Label label="Notes">
        <TextArea value={v.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={2000} />
      </Label>
    </Sheet>
  )
}

const MOVE_KINDS: { value: Movement['kind']; label: string }[] = [
  { value: 'acquired', label: 'Birds acquired / bought' },
  { value: 'hatched', label: 'Birds hatched' },
  { value: 'sold', label: 'Birds sold' },
  { value: 'died', label: 'Birds died' },
  { value: 'culled', label: 'Culled / slaughtered' },
  { value: 'transfer', label: 'Move to another group' },
  { value: 'adjust', label: 'Correct the count' },
]

function MovementSheet({ s }: { s: QuickSheet }) {
  const d = useData()
  const settings = useSettings()
  const g = d.groups.find((x) => x.id === s.params.groupId)
  const head = headcount(d.events, s.params.groupId ?? '')
  const [v, set] = useDraft({ kind: (s.params.kind as Movement['kind']) || 'acquired', date: todayISO(), male: '', female: '', unknown: '', toGroupId: '', amount: '', income: true, category: 'Bird sales', buyer: '', notes: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  if (!g) return null
  const adjust = v.kind === 'adjust'
  const n = (raw: string) => {
    const x = parseNum(raw)
    return x === null ? 0 : x
  }
  const save = async () => {
    const male = n(v.male)
    const female = n(v.female)
    const unknown = n(v.unknown)
    if ([male, female, unknown].some((x) => Number.isNaN(x) || !Number.isInteger(x))) return setErr('Counts must be whole numbers.')
    if (adjust && male === 0 && female === 0 && unknown === 0) return setErr('Enter the change (use a minus sign to lower a count).')
    const amount = v.amount ? parseNum(v.amount) : null
    if (amount !== null && (Number.isNaN(amount) || amount < 0)) return setErr('Enter a valid amount.')
    setBusy(true)
    const e = await recordMovement({ groupId: g.id, kind: v.kind, date: v.date, male, female, unknown, toGroupId: v.toGroupId, amount, income: v.income, incomeCategory: v.category, buyer: v.buyer, notes: v.notes })
    setBusy(false)
    if (e) return setErr(e)
    toast('Population updated')
    closeSheet()
  }
  return (
    <Sheet open onClose={closeSheet} title={`Population change · ${g.name}`} footer={<Footer onSave={save} busy={busy} />}>
      <Label label="What happened">
        <Select value={v.kind} onChange={(kind) => set({ kind })} options={MOVE_KINDS} />
      </Label>
      <p className="-mt-2 mb-4 text-xs text-muted">
        Counted in this group now: {head.female} female, {head.male} male, {head.unknown} unsexed. Birds with their own profile are changed from the profile.
      </p>
      <DateField label="Date" value={v.date} max={todayISO()} onChange={(date) => set({ date })} />
      <div className="grid grid-cols-3 gap-2">
        <Label label="Females">
          <NumberInput value={v.female} onChange={(female) => set({ female })} decimal={false} negative={adjust} placeholder="0" />
        </Label>
        <Label label="Males">
          <NumberInput value={v.male} onChange={(male) => set({ male })} decimal={false} negative={adjust} placeholder="0" />
        </Label>
        <Label label="Unsexed">
          <NumberInput value={v.unknown} onChange={(unknown) => set({ unknown })} decimal={false} negative={adjust} placeholder="0" />
        </Label>
      </div>
      {adjust && <p className="-mt-2 mb-4 text-xs text-muted">Enter the difference, e.g. −2 if you counted two fewer birds than recorded. Use this only for counting mistakes; record deaths and sales as such.</p>}
      {v.kind === 'transfer' && (
        <Label label="Move to group">
          <GroupSelect value={v.toGroupId} onChange={(toGroupId) => set({ toGroupId })} empty="Choose a group" exclude={g.id} />
        </Label>
      )}
      {(v.kind === 'sold' || v.kind === 'acquired') && (
        <Label label={v.kind === 'sold' ? 'Total sale amount (optional)' : 'Total cost (optional, for the record)'}>
          <NumberInput value={v.amount} onChange={(amount) => set({ amount })} unit={settings.currency} placeholder="0" />
        </Label>
      )}
      {v.kind === 'sold' && (
        <>
          <Toggle checked={v.income} onChange={(income) => set({ income })} label="Also record as income" hint={v.amount ? `Adds ${fmtMoney(parseNum(v.amount) || 0, settings.currency)} to Finances` : 'Needs an amount'} />
          {v.income && (
            <Label label="Income category">
              <Select value={v.category} onChange={(category) => set({ category })} options={INCOME_CATEGORIES.map((c) => ({ value: c, label: c }))} />
            </Label>
          )}
          <Label label="Buyer (optional)">
            <Input value={v.buyer} onChange={(e) => set({ buyer: e.target.value })} maxLength={200} />
          </Label>
        </>
      )}
      {v.kind === 'acquired' && <p className="-mt-2 mb-4 text-xs text-muted">To track the purchase cost as an expense, add it in Finances.</p>}
      {(v.kind === 'died' || v.kind === 'culled') && (n(v.female) + n(v.male) + n(v.unknown) >= 3 || v.kind === 'died') && (
        <Notice tone="warn" className="mb-4">
          Several deaths in a short time, or deaths with signs of illness, can mean contagious disease. Isolate sick birds and contact a veterinarian or your local animal health office.
        </Notice>
      )}
      <Label label="Notes">
        <TextArea value={v.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={2000} />
      </Label>
      <FieldError msg={err} />
    </Sheet>
  )
}

function WeightSheet({ s }: { s: QuickSheet }) {
  const settings = useSettings()
  const b = getData().birds.find((x) => x.id === s.params.birdId)
  const [w, setW] = useState('')
  const [date, setDate] = useState(todayISO())
  const [err, setErr] = useState('')
  if (!b) return null
  const save = async () => {
    const x = parseNum(w)
    if (x === null || Number.isNaN(x) || x <= 0 || x > (settings.weightUnit === 'kg' ? 100 : 100000)) return setErr('Enter a valid weight.')
    if (await recordWeight(b.id, inputToGrams(x, settings.weightUnit), date)) {
      toast('Weight recorded')
      closeSheet()
    }
  }
  return (
    <Sheet open onClose={closeSheet} title={`Weight · ${birdLabel(b)}`} footer={<Footer onSave={save} />}>
      <Label label="Weight">
        <NumberInput value={w} onChange={setW} unit={settings.weightUnit} invalid={!!err} />
      </Label>
      <FieldError msg={err} />
      <DateField label="Date" value={date} max={todayISO()} onChange={setDate} />
    </Sheet>
  )
}

function StatusSheet({ s }: { s: QuickSheet }) {
  const b = getData().birds.find((x) => x.id === s.params.birdId)
  const [st, setSt] = useState<BirdStatus>(b?.status ?? 'healthy')
  const [date, setDate] = useState(todayISO())
  const [notes, setNotes] = useState('')
  if (!b) return null
  const save = async () => {
    if (st === b.status) return closeSheet()
    if (await setBirdStatus(b.id, st, date, notes)) {
      toast('Status changed')
      closeSheet()
    }
  }
  return (
    <Sheet open onClose={closeSheet} title={`Status · ${birdLabel(b)}`} footer={<Footer onSave={save} />}>
      <Label label="Status" group>
        <div className="grid grid-cols-2 gap-2">
          {BIRD_STATUSES.filter((x) => ['healthy', 'observation', 'sick', 'breeding'].includes(x.value)).map((x) => (
            <Button key={x.value} variant={st === x.value ? 'primary' : 'secondary'} onClick={() => setSt(x.value)}>
              {x.label}
            </Button>
          ))}
        </div>
      </Label>
      {st === 'sick' && <Notice tone="warn" className="mb-4">Consider isolating the bird and adding a health record. Contact a veterinarian if symptoms are severe or other birds fall ill.</Notice>}
      <DateField label="Date" value={date} max={todayISO()} onChange={setDate} />
      <Label label="Notes">
        <TextArea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
      </Label>
      <p className="text-xs text-muted">To record a sale, death or archive, use “Bird left the flock”.</p>
    </Sheet>
  )
}

function MoveSheet({ s }: { s: QuickSheet }) {
  const b = getData().birds.find((x) => x.id === s.params.birdId)
  const [to, setTo] = useState('')
  const [date, setDate] = useState(todayISO())
  const [notes, setNotes] = useState('')
  const [err, setErr] = useState('')
  if (!b) return null
  const save = async () => {
    if (to === b.groupId) return setErr('The bird is already in this group.')
    if (await moveBird(b.id, to, date, notes)) {
      toast(to ? 'Bird moved' : 'Bird removed from group')
      closeSheet()
    }
  }
  return (
    <Sheet open onClose={closeSheet} title={`Move · ${birdLabel(b)}`} footer={<Footer onSave={save} label="Move" />}>
      <Label label="New group">
        <GroupSelect value={to} onChange={setTo} empty="No group" exclude={b.groupId} />
      </Label>
      <FieldError msg={err} />
      <DateField label="Date" value={date} max={todayISO()} onChange={setDate} />
      <Label label="Notes">
        <TextArea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
      </Label>
      <p className="text-xs text-muted">The move is kept in the bird’s history; earlier records stay linked to the bird.</p>
    </Sheet>
  )
}

function ExitSheet({ s }: { s: QuickSheet }) {
  const settings = useSettings()
  const b = getData().birds.find((x) => x.id === s.params.birdId)
  const [kind, setKind] = useState<'sold' | 'died' | 'culled' | 'archived'>((s.params.kind as 'sold') || 'sold')
  const [date, setDate] = useState(todayISO())
  const [amount, setAmount] = useState('')
  const [income, setIncome] = useState(true)
  const [buyer, setBuyer] = useState('')
  const [notes, setNotes] = useState('')
  const [err, setErr] = useState('')
  if (!b) return null
  const save = async () => {
    const a = amount ? parseNum(amount) : null
    if (a !== null && (Number.isNaN(a) || a < 0)) return setErr('Enter a valid amount.')
    if (await birdExit(b.id, kind, date, { amount: a, income, buyer, notes })) {
      toast(kind === 'sold' ? 'Sale recorded' : kind === 'archived' ? 'Bird archived' : 'Recorded')
      closeSheet()
    }
  }
  return (
    <Sheet open onClose={closeSheet} title={`Bird left the flock · ${birdLabel(b)}`} footer={<Footer onSave={save} />}>
      <Label label="Reason" group>
        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            { value: 'sold', label: 'Sold' },
            { value: 'died', label: 'Died' },
            { value: 'culled', label: 'Culled' },
            { value: 'archived', label: 'Archive' },
          ]}
        />
      </Label>
      <DateField label="Date" value={date} max={todayISO()} onChange={setDate} />
      {kind === 'sold' && (
        <>
          <Label label="Sale price (optional)">
            <NumberInput value={amount} onChange={setAmount} unit={settings.currency} />
          </Label>
          <Toggle checked={income} onChange={setIncome} label="Also record as income" hint="Adds one income record to Finances" />
          <Label label="Buyer (optional)">
            <Input value={buyer} onChange={(e) => setBuyer(e.target.value)} maxLength={200} />
          </Label>
        </>
      )}
      {kind === 'died' && <Notice tone="warn" className="mb-4">If several birds die in a short time or show signs of illness, contact a veterinarian or local animal health office. Some bird diseases must be reported.</Notice>}
      {kind === 'archived' && <p className="mb-4 text-sm text-muted">Archived birds are no longer counted in the population but keep all their records. You can restore them later.</p>}
      <Label label="Notes">
        <TextArea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
      </Label>
      <FieldError msg={err} />
    </Sheet>
  )
}

export default function QuickSheets() {
  const s = useQuickSheet()
  if (!s) return null
  switch (s.kind) {
    case 'activity':
      return <ActivitySheet key={s.key} s={s} />
    case 'movement':
      return <MovementSheet key={s.key} s={s} />
    case 'weight':
      return <WeightSheet key={s.key} s={s} />
    case 'birdStatus':
      return <StatusSheet key={s.key} s={s} />
    case 'birdMove':
      return <MoveSheet key={s.key} s={s} />
    case 'birdExit':
      return <ExitSheet key={s.key} s={s} />
  }
}
