import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { BreedSelect, DateField, FormButtons, GroupSelect, SpeciesSelect, useDraft } from '../components/bits'
import { Button, Empty, FieldError, Input, Label, NumberInput, Page, TextArea, Toggle, confirmDialog } from '../components/ui'
import { isActiveBird } from '../lib/constants'
import { todayISO } from '../lib/date'
import { parseNum } from '../lib/num'
import { birdLabel } from '../lib/population'
import { deleteBreedingGroup, saveBreedingGroup, useData } from '../lib/store'
import { toast } from '../lib/toast'
import type { BreedingGroup } from '../lib/types'
import { cx } from '../lib/util'

export default function BreedingGroupForm() {
  const { id } = useParams()
  const d = useData()
  const nav = useNavigate()
  const existing = id ? d.breedingGroups.find((g) => g.id === id) : undefined
  const [v, set] = useDraft<BreedingGroup>(
    () => existing ?? { id: '', name: '', speciesId: '', breedId: '', maleIds: [], femaleIds: [], extraMales: 0, extraFemales: 0, groupId: '', startDate: todayISO(), endDate: '', purpose: '', active: true, notes: '', createdAt: '', updatedAt: '' },
  )
  const [extra, setExtra] = useDraft({ m: existing?.extraMales ? String(existing.extraMales) : '', f: existing?.extraFemales ? String(existing.extraFemales) : '' })
  const [errs, setErrs] = useState<Record<string, string>>({})
  if (id && !existing) return <Page title="Breeding group" back><Empty title="Not found" /></Page>
  const candidates = d.birds.filter((b) => (isActiveBird(b.status) || v.maleIds.includes(b.id) || v.femaleIds.includes(b.id)) && (!v.speciesId || b.speciesId === v.speciesId))
  const males = candidates.filter((b) => b.sex !== 'female')
  const females = candidates.filter((b) => b.sex !== 'male')
  const toggle = (key: 'maleIds' | 'femaleIds', bid: string) => set({ [key]: v[key].includes(bid) ? v[key].filter((x) => x !== bid) : [...v[key], bid] } as Partial<BreedingGroup>)

  const save = async () => {
    const e: Record<string, string> = {}
    if (!v.name.trim()) e.name = 'Enter a name.'
    if (!v.speciesId) e.species = 'Choose a species.'
    const m = parseNum(extra.m) ?? 0
    const f = parseNum(extra.f) ?? 0
    if ([m, f].some((x) => Number.isNaN(x) || !Number.isInteger(x) || x < 0)) e.extra = 'Counts must be whole numbers.'
    else if (v.maleIds.length + m + v.femaleIds.length + f === 0) e.extra = 'Add at least one bird.'
    if (v.maleIds.some((x) => v.femaleIds.includes(x))) e.extra = 'A bird cannot be both a male and a female member.'
    if (v.endDate && v.endDate < v.startDate) e.end = 'The end date must be after the start date.'
    setErrs(e)
    if (Object.keys(e).length) return
    if (await saveBreedingGroup({ ...v, name: v.name.trim(), extraMales: m, extraFemales: f, endDate: v.active ? '' : v.endDate || todayISO() })) {
      toast(existing ? 'Breeding group updated' : 'Breeding group created')
      nav(-1)
    }
  }
  const del = async () => {
    const ok = await confirmDialog({ title: 'Delete this breeding group?', text: 'Its breeding records, egg records and incubation batches are kept but lose the link.', confirm: 'Delete', danger: true })
    if (ok && (await deleteBreedingGroup(existing!.id))) {
      toast('Breeding group deleted')
      nav('/breeding', { replace: true })
    }
  }
  const pick = (list: typeof candidates, k: 'maleIds' | 'femaleIds') =>
    list.length ? (
      <div className="flex flex-wrap gap-2">
        {list.map((b) => (
          <button key={b.id} type="button" aria-pressed={v[k].includes(b.id)} onClick={() => toggle(k, b.id)} className={cx('h-9 rounded-full border px-3 text-sm', v[k].includes(b.id) ? 'border-accent bg-accent-soft font-medium text-accent-strong dark:text-accent' : 'border-line text-muted')}>
            {birdLabel(b)}
          </button>
        ))}
      </div>
    ) : (
      <p className="text-sm text-muted">No registered {k === 'maleIds' ? 'males' : 'females'}{v.speciesId ? ' of this species' : ''}.</p>
    )

  return (
    <Page title={existing ? 'Edit breeding group' : 'New breeding group'} back>
      <Label label="Name">
        <Input value={v.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Pigeon pair 3, Quail colony A" maxLength={80} />
        <FieldError msg={errs.name} />
      </Label>
      <Label label="Species">
        <SpeciesSelect value={v.speciesId} onChange={(speciesId) => set({ speciesId, breedId: '' })} />
        <FieldError msg={errs.species} />
      </Label>
      <Label label="Breed">
        <BreedSelect speciesId={v.speciesId} value={v.breedId} onChange={(breedId) => set({ breedId })} />
      </Label>
      <Label label="Male birds" group>
        {pick(males, 'maleIds')}
      </Label>
      <Label label="Female birds" group>
        {pick(females, 'femaleIds')}
      </Label>
      <div className="grid grid-cols-2 gap-2">
        <Label label="Other males (not registered)">
          <NumberInput value={extra.m} onChange={(m) => setExtra({ m })} decimal={false} placeholder="0" />
        </Label>
        <Label label="Other females (not registered)">
          <NumberInput value={extra.f} onChange={(f) => setExtra({ f })} decimal={false} placeholder="0" />
        </Label>
      </div>
      <FieldError msg={errs.extra} />
      <Label label="Flock group (optional)" hint="Where these birds are housed and counted.">
        <GroupSelect value={v.groupId} onChange={(groupId) => set({ groupId })} />
      </Label>
      <DateField label="Starting date" value={v.startDate} onChange={(startDate) => set({ startDate })} />
      <Label label="Breeding purpose">
        <Input value={v.purpose} onChange={(e) => set({ purpose: e.target.value })} placeholder="e.g. Replacement layers, color line" maxLength={200} />
      </Label>
      <Toggle checked={v.active} onChange={(active) => set({ active })} label="Active" hint="Turn off when the pairing ends." />
      {!v.active && <DateField label="End date" value={v.endDate || todayISO()} onChange={(endDate) => set({ endDate })} error={errs.end} />}
      <Label label="Notes">
        <TextArea value={v.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={2000} />
      </Label>
      <FormButtons onSave={save} onCancel={() => nav(-1)} label={existing ? 'Save changes' : 'Create'} />
      {existing && (
        <Button variant="danger" className="mt-3 w-full" icon={<Trash2 size={17} />} onClick={del}>
          Delete breeding group
        </Button>
      )}
    </Page>
  )
}
