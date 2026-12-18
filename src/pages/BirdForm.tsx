import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { BirdSelect, BreedSelect, DateField, FormButtons, GroupSelect, PhotoPicker, SpeciesSelect, useDraft } from '../components/bits'
import { Empty, FieldError, Input, Label, NumberInput, Page, Segmented, TextArea, Toggle } from '../components/ui'
import { BIRD_STATUSES, SEXES } from '../lib/constants'
import { todayISO } from '../lib/date'
import { inputToGrams, weightToInput } from '../lib/format'
import { parseNum } from '../lib/num'
import { headcount } from '../lib/population'
import { saveBird, useData, useSettings } from '../lib/store'
import { toast } from '../lib/toast'
import type { Bird, BirdStatus } from '../lib/types'

export default function BirdForm() {
  const { id } = useParams()
  const [sp] = useSearchParams()
  const d = useData()
  const s = useSettings()
  const nav = useNavigate()
  const existing = id ? d.birds.find((b) => b.id === id) : undefined
  const presetGroup = d.groups.find((g) => g.id === sp.get('groupId'))
  const [v, set] = useDraft<Bird>(
    () =>
      existing ?? {
        id: '', tag: '', name: '', speciesId: presetGroup?.speciesId ?? '', breedId: presetGroup?.breedId ?? '', sex: 'female', hatchDate: '', ageEstimate: '', acquiredOn: todayISO(), acquiredFrom: '',
        weight: null, color: '', location: presetGroup?.location ?? '', price: null, status: 'healthy', groupId: presetGroup?.id ?? '', motherId: '', fatherId: '', batchId: '', photo: '', notes: '', createdAt: '', updatedAt: '',
      },
  )
  const [raw, setRaw] = useDraft({ weight: weightToInput(existing?.weight ?? null, s.weightUnit), price: existing?.price != null ? String(existing.price) : '' })
  const [fromHead, setFromHead] = useState(false)
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  if (id && !existing) return <Page title="Bird" back><Empty title="Bird not found" /></Page>
  const live = existing ? ['healthy', 'observation', 'sick', 'breeding'].includes(existing.status) : true
  const head = v.groupId ? headcount(d.events, v.groupId) : null
  const headOfSex = head ? head[v.sex] : 0

  const save = async () => {
    const e: Record<string, string> = {}
    if (!v.tag.trim() && !v.name.trim()) e.tag = 'Enter an ID number or a name.'
    if (v.tag.trim() && d.birds.some((b) => b.id !== v.id && b.tag.trim().toLowerCase() === v.tag.trim().toLowerCase() && b.speciesId === v.speciesId)) e.tag = 'Another bird of this species already uses this ID.'
    if (!v.speciesId) e.species = 'Choose a species.'
    if (v.hatchDate && v.hatchDate > todayISO()) e.hatch = 'The hatch date cannot be in the future.'
    if (v.acquiredOn && v.acquiredOn > todayISO()) e.acq = 'The acquisition date cannot be in the future.'
    if (v.hatchDate && v.acquiredOn && v.acquiredOn < v.hatchDate) e.acq = 'The bird cannot be acquired before it hatched.'
    const w = parseNum(raw.weight)
    if (w !== null && (Number.isNaN(w) || w <= 0 || w > (s.weightUnit === 'kg' ? 100 : 100000))) e.weight = 'Enter a valid weight.'
    const p = parseNum(raw.price)
    if (p !== null && (Number.isNaN(p) || p < 0)) e.price = 'Enter a valid price.'
    if (v.motherId && v.motherId === v.fatherId) e.parents = 'Mother and father must be different birds.'
    setErrs(e)
    if (Object.keys(e).length) return
    setSaving(true)
    const rec = await saveBird({ ...v, tag: v.tag.trim(), name: v.name.trim(), weight: w === null ? null : inputToGrams(w, s.weightUnit), price: p }, { fromHeadcount: !existing && fromHead && headOfSex > 0 })
    setSaving(false)
    if (rec) {
      toast(existing ? 'Bird updated' : 'Bird added')
      if (existing) nav(-1)
      else nav(`/birds/${rec.id}`, { replace: true })
    }
  }

  return (
    <Page title={existing ? 'Edit bird' : 'New bird'} back>
      <PhotoPicker value={v.photo} onChange={(photo) => set({ photo })} />
      <div className="grid grid-cols-2 gap-2">
        <Label label="ID / ring number">
          <Input value={v.tag} onChange={(e) => set({ tag: e.target.value })} placeholder="e.g. A-012" maxLength={80} />
        </Label>
        <Label label="Name">
          <Input value={v.name} onChange={(e) => set({ name: e.target.value })} placeholder="Optional" maxLength={80} />
        </Label>
      </div>
      <FieldError msg={errs.tag} />
      <Label label="Species">
        <SpeciesSelect value={v.speciesId} onChange={(speciesId) => set({ speciesId, breedId: '' })} />
        <FieldError msg={errs.species} />
      </Label>
      <Label label="Breed">
        <BreedSelect speciesId={v.speciesId} value={v.breedId} onChange={(breedId) => set({ breedId })} />
      </Label>
      <Label label="Sex" group>
        <Segmented value={v.sex} onChange={(sex) => set({ sex })} options={SEXES} />
      </Label>
      <div className="grid grid-cols-2 gap-2">
        <DateField label="Hatch date" value={v.hatchDate} max={todayISO()} onChange={(hatchDate) => set({ hatchDate })} error={errs.hatch} />
        <Label label="Or estimated age">
          <Input value={v.ageEstimate} onChange={(e) => set({ ageEstimate: e.target.value })} placeholder="e.g. about 8 months" maxLength={80} />
        </Label>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <DateField label="Acquired on" value={v.acquiredOn} max={todayISO()} onChange={(acquiredOn) => set({ acquiredOn })} error={errs.acq} />
        <Label label="Acquired from">
          <Input value={v.acquiredFrom} onChange={(e) => set({ acquiredFrom: e.target.value })} placeholder="Seller, own hatch…" maxLength={200} />
        </Label>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Label label="Current weight">
          <NumberInput value={raw.weight} onChange={(weight) => setRaw({ weight })} unit={s.weightUnit} invalid={!!errs.weight} />
          <FieldError msg={errs.weight} />
        </Label>
        <Label label="Purchase price">
          <NumberInput value={raw.price} onChange={(price) => setRaw({ price })} unit={s.currency} invalid={!!errs.price} />
          <FieldError msg={errs.price} />
        </Label>
      </div>
      <Label label="Color / physical description">
        <Input value={v.color} onChange={(e) => set({ color: e.target.value })} placeholder="e.g. Black with copper hackles" maxLength={200} />
      </Label>
      <Label label="Cage, coop or enclosure">
        <Input value={v.location} onChange={(e) => set({ location: e.target.value })} maxLength={200} />
      </Label>
      {live && (
        <Label label="Status" group>
          <div className="grid grid-cols-2 gap-2">
            {BIRD_STATUSES.filter((x) => ['healthy', 'observation', 'sick', 'breeding'].includes(x.value)).map((x) => (
              <button key={x.value} type="button" onClick={() => set({ status: x.value as BirdStatus })} aria-pressed={v.status === x.value} className={`h-11 rounded-xl border text-sm font-medium ${v.status === x.value ? 'border-accent bg-accent-soft text-accent-strong dark:text-accent' : 'border-line bg-surface text-muted'}`}>
                {x.label}
              </button>
            ))}
          </div>
          <span className="mt-1 block text-xs text-muted">Sold, deceased and archived are recorded from the bird’s page, so the history stays complete.</span>
        </Label>
      )}
      <Label label="Group">
        <GroupSelect value={v.groupId} onChange={(groupId) => set({ groupId })} />
      </Label>
      {!existing && v.groupId && headOfSex > 0 && (
        <Toggle checked={fromHead} onChange={setFromHead} label={`This bird is already counted in the group`} hint={`Takes 1 ${v.sex === 'unknown' ? 'unsexed bird' : v.sex} off the group's number count (${headOfSex}) so it is not counted twice.`} />
      )}
      <div className="grid grid-cols-2 gap-2">
        <Label label="Mother">
          <BirdSelect value={v.motherId} onChange={(motherId) => set({ motherId })} empty="Unknown" filter={(b) => b.id !== v.id && b.sex !== 'male' && (!v.speciesId || b.speciesId === v.speciesId)} />
        </Label>
        <Label label="Father">
          <BirdSelect value={v.fatherId} onChange={(fatherId) => set({ fatherId })} empty="Unknown" filter={(b) => b.id !== v.id && b.sex !== 'female' && (!v.speciesId || b.speciesId === v.speciesId)} />
        </Label>
      </div>
      <FieldError msg={errs.parents} />
      <Label label="Notes">
        <TextArea value={v.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={2000} />
      </Label>
      <FormButtons onSave={save} onCancel={() => nav(-1)} saving={saving} label={existing ? 'Save changes' : 'Add bird'} />
    </Page>
  )
}
