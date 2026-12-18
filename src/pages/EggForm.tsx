import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { BirdSelect, DateField, FormButtons, GroupSelect, useDraft } from '../components/bits'
import { Button, Empty, FieldError, Input, Label, NumberInput, Notice, Page, Select, TextArea, confirmDialog } from '../components/ui'
import { todayISO, fmtDate } from '../lib/date'
import { plural } from '../lib/format'
import { parseNum } from '../lib/num'
import { groupPop } from '../lib/population'
import { findSameDayRecord, usable } from '../lib/production'
import { deleteEggs, saveEggs, useData } from '../lib/store'
import { toast } from '../lib/toast'
import type { EggRecord } from '../lib/types'

type Src = EggRecord['target']

export default function EggForm() {
  const { id } = useParams()
  const [sp] = useSearchParams()
  const d = useData()
  const nav = useNavigate()
  const existing = id ? d.eggs.find((e) => e.id === id) : undefined
  const [v, set] = useDraft<EggRecord>(() => {
    if (existing) return existing
    const birdId = sp.get('birdId') ?? ''
    const bg = sp.get('breedingGroupId') ?? ''
    const groupId = sp.get('groupId') ?? (birdId ? '' : d.groups.filter((g) => g.status === 'active').length === 1 ? d.groups.find((g) => g.status === 'active')!.id : '')
    const target: Src = bg ? 'breeding' : birdId ? 'bird' : groupId || d.groups.length ? 'group' : 'none'
    return { id: '', date: todayISO(), target, groupId, birdId, breedingGroupId: bg, total: 0, broken: 0, damaged: 0, rejected: 0, selected: 0, layingFemales: null, quality: '', notes: '', createdAt: '', updatedAt: '' }
  })
  const females = (p: Partial<EggRecord>) => {
    const x = { ...v, ...p }
    if (x.target === 'group' && x.groupId) return groupPop(d, x.groupId).all.female || null
    if (x.target === 'bird' && x.birdId) return 1
    if (x.target === 'breeding') {
      const g = d.breedingGroups.find((b) => b.id === x.breedingGroupId)
      return g ? g.femaleIds.length + g.extraFemales || null : null
    }
    return null
  }
  const [raw, setRaw] = useDraft(() => ({
    total: existing ? String(existing.total) : '',
    broken: existing?.broken ? String(existing.broken) : '',
    damaged: existing?.damaged ? String(existing.damaged) : '',
    rejected: existing?.rejected ? String(existing.rejected) : '',
    selected: existing?.selected ? String(existing.selected) : '',
    females: existing ? (existing.layingFemales != null ? String(existing.layingFemales) : '') : String(females({}) ?? ''),
  }))
  const [errs, setErrs] = useState<Record<string, string>>({})
  if (id && !existing) return <Page title="Eggs" back><Empty title="Record not found" /></Page>

  const n = (s: string) => {
    const x = parseNum(s)
    return x === null ? 0 : x
  }
  const preview = Math.max(0, n(raw.total) - n(raw.broken) - n(raw.damaged) - n(raw.rejected))
  const changeTarget = (p: Partial<EggRecord>) => {
    set(p)
    if (!existing) setRaw({ females: String(females(p) ?? '') })
  }
  const linkedBg = v.target === 'breeding' ? d.breedingGroups.find((b) => b.id === v.breedingGroupId) : undefined

  const save = async () => {
    const e: Record<string, string> = {}
    const vals = { total: n(raw.total), broken: n(raw.broken), damaged: n(raw.damaged), rejected: n(raw.rejected), selected: n(raw.selected) }
    if (Object.values(vals).some((x) => Number.isNaN(x) || !Number.isInteger(x) || x < 0)) e.total = 'Egg counts must be whole numbers.'
    else if (!raw.total.trim()) e.total = 'Enter the number of eggs collected.'
    else if (vals.broken + vals.damaged + vals.rejected > vals.total) e.loss = 'Broken, damaged and rejected eggs cannot add up to more than the total.'
    else if (vals.selected > vals.total - vals.broken - vals.damaged - vals.rejected) e.selected = 'Eggs selected for hatching must come from the usable eggs.'
    if (v.date > todayISO()) e.date = 'The date cannot be in the future.'
    if (v.target === 'group' && !v.groupId) e.target = 'Choose a group.'
    if (v.target === 'bird' && !v.birdId) e.target = 'Choose a bird.'
    if (v.target === 'breeding' && !v.breedingGroupId) e.target = 'Choose a breeding group.'
    const lf = raw.females.trim() ? parseNum(raw.females) : null
    if (lf !== null && (Number.isNaN(lf) || !Number.isInteger(lf) || lf < 1)) e.females = 'Enter a whole number, or leave empty.'
    setErrs(e)
    if (Object.keys(e).length) return
    const rec: EggRecord = { ...v, ...vals, layingFemales: lf, groupId: v.target === 'group' ? v.groupId : v.target === 'bird' ? v.groupId : v.target === 'breeding' ? (linkedBg?.groupId ?? '') : '', birdId: v.target === 'bird' ? v.birdId : '', breedingGroupId: v.target === 'breeding' ? v.breedingGroupId : '' }
    const dup = findSameDayRecord(d.eggs, rec)
    if (dup) {
      const ok = await confirmDialog({ title: 'Already recorded for this day', text: `There is already a record of ${plural(dup.total, 'egg')} from this source on ${fmtDate(dup.date)}. Saving another adds to the day's total. If you collected more eggs later, that is fine; if not, edit the existing record instead.`, confirm: 'Save another record' })
      if (!ok) return
    }
    if (rec.target === 'breeding' && rec.groupId && d.eggs.some((x) => x.id !== rec.id && x.date === rec.date && x.target === 'group' && x.groupId === rec.groupId)) {
      const ok = await confirmDialog({ title: 'Check for double counting', text: 'The flock group this breeding group belongs to also has an egg record for this day. Make sure the same eggs are not recorded twice.', confirm: 'Save' })
      if (!ok) return
    }
    if (await saveEggs(rec)) {
      toast(existing ? 'Record updated' : 'Eggs recorded')
      nav(-1)
    }
  }
  const del = async () => {
    const ok = await confirmDialog({ title: 'Delete this egg record?', confirm: 'Delete', danger: true })
    if (ok && (await deleteEggs(existing!.id))) {
      toast('Record deleted')
      nav(-1)
    }
  }

  return (
    <Page title={existing ? 'Edit egg record' : 'Record eggs'} back>
      <DateField label="Collection date" value={v.date} max={todayISO()} onChange={(date) => set({ date })} error={errs.date} />
      <Label label="Collected from">
        <Select
          value={v.target}
          onChange={(target) => changeTarget({ target, groupId: '', birdId: '', breedingGroupId: '' })}
          options={[
            { value: 'group', label: 'A group' },
            { value: 'bird', label: 'A single bird' },
            { value: 'breeding', label: 'A breeding group' },
            { value: 'none', label: 'Not specified' },
          ]}
        />
      </Label>
      {v.target === 'group' && (
        <Label label="Group">
          <GroupSelect value={v.groupId} onChange={(groupId) => changeTarget({ groupId })} empty="Choose a group" />
        </Label>
      )}
      {v.target === 'bird' && (
        <Label label="Bird">
          <BirdSelect value={v.birdId} onChange={(birdId) => changeTarget({ birdId, groupId: d.birds.find((b) => b.id === birdId)?.groupId ?? '' })} filter={(b) => b.sex !== 'male'} />
        </Label>
      )}
      {v.target === 'breeding' && (
        <Label label="Breeding group">
          <Select value={v.breedingGroupId} onChange={(breedingGroupId) => changeTarget({ breedingGroupId })} options={[{ value: '', label: 'Choose a breeding group' }, ...d.breedingGroups.filter((b) => b.active || b.id === v.breedingGroupId).map((b) => ({ value: b.id, label: b.name }))]} />
        </Label>
      )}
      <FieldError msg={errs.target} />

      <Label label="Total eggs collected">
        <NumberInput value={raw.total} onChange={(total) => setRaw({ total })} decimal={false} invalid={!!errs.total} />
        <FieldError msg={errs.total} />
      </Label>
      <div className="grid grid-cols-3 gap-2">
        <Label label="Broken">
          <NumberInput value={raw.broken} onChange={(broken) => setRaw({ broken })} decimal={false} placeholder="0" />
        </Label>
        <Label label="Damaged">
          <NumberInput value={raw.damaged} onChange={(damaged) => setRaw({ damaged })} decimal={false} placeholder="0" />
        </Label>
        <Label label="Rejected">
          <NumberInput value={raw.rejected} onChange={(rejected) => setRaw({ rejected })} decimal={false} placeholder="0" />
        </Label>
      </div>
      <FieldError msg={errs.loss} />
      <Notice className="mb-4">
        Usable eggs: <b>{preview}</b> <span className="text-muted">(total − broken − damaged − rejected)</span>
      </Notice>
      <Label label="Selected for hatching (optional)" hint="Usable eggs set aside for incubation.">
        <NumberInput value={raw.selected} onChange={(selected) => setRaw({ selected })} decimal={false} placeholder="0" />
        <FieldError msg={errs.selected} />
      </Label>
      <Label label="Laying females present (for lay rate)" hint="Only hens/females old enough to lay. Pre-filled from the current female count; correct it if some are too young, broody or retired.">
        <NumberInput value={raw.females} onChange={(females) => setRaw({ females })} decimal={false} invalid={!!errs.females} />
        <FieldError msg={errs.females} />
      </Label>
      <Label label="Egg quality observations">
        <Input value={v.quality} onChange={(e) => set({ quality: e.target.value })} placeholder="e.g. Thin shells, some dirty eggs" maxLength={200} />
      </Label>
      <Label label="Notes">
        <TextArea value={v.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={2000} />
      </Label>
      <FormButtons onSave={save} onCancel={() => nav(-1)} label={existing ? 'Save changes' : 'Save'} />
      {existing && (
        <Button variant="danger" className="mt-3 w-full" icon={<Trash2 size={17} />} onClick={del}>
          Delete record
        </Button>
      )}
      {existing && <p className="mt-2 text-center text-xs text-muted">Usable eggs in this record: {usable(existing)}</p>}
    </Page>
  )
}
