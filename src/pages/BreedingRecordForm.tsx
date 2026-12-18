import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { BirdSelect, DateField, FormButtons, useDraft } from '../components/bits'
import { Button, Empty, FieldError, Input, Label, Page, Select, TextArea, confirmDialog } from '../components/ui'
import { todayISO } from '../lib/date'
import { deleteBreedingRecord, saveBreedingRecord, useData } from '../lib/store'
import { toast } from '../lib/toast'
import type { BreedingRecord } from '../lib/types'

export default function BreedingRecordForm() {
  const { id } = useParams()
  const [sp] = useSearchParams()
  const d = useData()
  const nav = useNavigate()
  const existing = id ? d.breedingRecords.find((r) => r.id === id) : undefined
  const [v, set] = useDraft<BreedingRecord>(() => {
    if (existing) return existing
    const bg = d.breedingGroups.find((g) => g.id === sp.get('breedingGroupId'))
    return { id: '', date: todayISO(), breedingGroupId: bg?.id ?? '', fatherId: bg?.maleIds.length === 1 ? bg.maleIds[0] : '', motherId: bg?.femaleIds.length === 1 ? bg.femaleIds[0] : '', pairing: '', observations: '', layFrom: '', layTo: '', result: '', notes: '', createdAt: '', updatedAt: '' }
  })
  const [errs, setErrs] = useState<Record<string, string>>({})
  if (id && !existing) return <Page title="Breeding record" back><Empty title="Not found" /></Page>
  const bg = d.breedingGroups.find((g) => g.id === v.breedingGroupId)
  const save = async () => {
    const e: Record<string, string> = {}
    if (!v.breedingGroupId && !v.fatherId && !v.motherId && !v.pairing.trim()) e.who = 'Choose a breeding group or the parent birds.'
    if (v.fatherId && v.fatherId === v.motherId) e.who = 'Father and mother must be different birds.'
    if (v.layFrom && v.layTo && v.layTo < v.layFrom) e.lay = 'The end of the laying period must be after its start.'
    setErrs(e)
    if (Object.keys(e).length) return
    if (await saveBreedingRecord(v)) {
      toast(existing ? 'Record updated' : 'Breeding record saved')
      nav(-1)
    }
  }
  const del = async () => {
    if ((await confirmDialog({ title: 'Delete this breeding record?', confirm: 'Delete', danger: true })) && (await deleteBreedingRecord(existing!.id))) {
      toast('Record deleted')
      nav(-1)
    }
  }
  return (
    <Page title={existing ? 'Edit breeding record' : 'Breeding record'} back>
      <DateField label="Breeding date" value={v.date} max={todayISO()} onChange={(date) => set({ date })} />
      <Label label="Breeding group">
        <Select value={v.breedingGroupId} onChange={(breedingGroupId) => set({ breedingGroupId })} options={[{ value: '', label: 'None' }, ...d.breedingGroups.filter((g) => g.active || g.id === v.breedingGroupId).map((g) => ({ value: g.id, label: g.name }))]} />
      </Label>
      <div className="grid grid-cols-2 gap-2">
        <Label label="Father">
          <BirdSelect value={v.fatherId} onChange={(fatherId) => set({ fatherId })} empty="Not specified" filter={(b) => b.sex !== 'female' && (!bg || bg.maleIds.length === 0 || bg.maleIds.includes(b.id))} />
        </Label>
        <Label label="Mother">
          <BirdSelect value={v.motherId} onChange={(motherId) => set({ motherId })} empty="Not specified" filter={(b) => b.sex !== 'male' && (!bg || bg.femaleIds.length === 0 || bg.femaleIds.includes(b.id))} />
        </Label>
      </div>
      <FieldError msg={errs.who} />
      <Label label="Pairing information">
        <Input value={v.pairing} onChange={(e) => set({ pairing: e.target.value })} placeholder="e.g. 1 cock with 5 hens, pair in cage 4" maxLength={200} />
      </Label>
      <Label label="Observations">
        <TextArea value={v.observations} onChange={(e) => set({ observations: e.target.value })} maxLength={2000} />
      </Label>
      <div className="grid grid-cols-2 gap-2">
        <DateField label="Expected laying from" value={v.layFrom} onChange={(layFrom) => set({ layFrom })} />
        <DateField label="Expected laying to" value={v.layTo} onChange={(layTo) => set({ layTo })} error={errs.lay} />
      </div>
      <Label label="Result">
        <Input value={v.result} onChange={(e) => set({ result: e.target.value })} placeholder="e.g. 2 fertile eggs, no laying yet" maxLength={200} />
      </Label>
      <Label label="Notes">
        <TextArea value={v.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={2000} />
      </Label>
      <FormButtons onSave={save} onCancel={() => nav(-1)} label={existing ? 'Save changes' : 'Save record'} />
      {existing && <Button variant="danger" className="mt-3 w-full" icon={<Trash2 size={17} />} onClick={del}>Delete record</Button>}
    </Page>
  )
}
