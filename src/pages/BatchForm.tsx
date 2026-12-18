import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { DateField, FormButtons, SpeciesSelect, useDraft } from '../components/bits'
import { Empty, FieldError, Input, Label, NumberInput, Notice, Page, Select, TextArea } from '../components/ui'
import { addDays, fmtDate, fmtShort, todayISO } from '../lib/date'
import { parseNum } from '../lib/num'
import { saveBatch, useData } from '../lib/store'
import { toast } from '../lib/toast'
import type { Batch } from '../lib/types'

export default function BatchForm() {
  const { id } = useParams()
  const [sp] = useSearchParams()
  const d = useData()
  const nav = useNavigate()
  const existing = id ? d.batches.find((b) => b.id === id) : undefined
  const bg = d.breedingGroups.find((g) => g.id === sp.get('breedingGroupId'))
  const [v, set] = useDraft<Batch>(() => {
    if (existing) return existing
    const s = d.species.find((x) => x.id === bg?.speciesId)
    return { id: '', name: `Batch ${fmtShort(todayISO())}`, speciesId: s?.id ?? '', breedingGroupId: bg?.id ?? '', startDate: todayISO(), eggs: 0, incubationDays: s?.incubationDays || 0, tempC: s?.incTempC ?? null, humidity: s?.incHumidity ?? null, status: 'incubating', removed: 0, hatchDate: '', hatched: 0, toGroupId: '', eventId: '', notes: '', createdAt: '', updatedAt: '' }
  })
  const [raw, setRaw] = useDraft(() => ({ eggs: existing ? String(existing.eggs) : '', days: v.incubationDays ? String(v.incubationDays) : '', temp: v.tempC != null ? String(v.tempC) : '', hum: v.humidity != null ? String(v.humidity) : '' }))
  const [errs, setErrs] = useState<Record<string, string>>({})
  if (id && !existing) return <Page title="Batch" back><Empty title="Batch not found" /></Page>
  const species = d.species.find((s) => s.id === v.speciesId)
  const days = parseInt(raw.days, 10)

  const pickSpecies = (speciesId: string) => {
    const s = d.species.find((x) => x.id === speciesId)
    set({ speciesId })
    setRaw({ days: s?.incubationDays ? String(s.incubationDays) : raw.days, temp: s?.incTempC != null ? String(s.incTempC) : raw.temp, hum: s?.incHumidity != null ? String(s.incHumidity) : raw.hum })
  }
  const save = async () => {
    const e: Record<string, string> = {}
    if (!v.name.trim()) e.name = 'Enter a name.'
    const eggs = parseNum(raw.eggs)
    if (eggs === null || Number.isNaN(eggs) || !Number.isInteger(eggs) || eggs < 1) e.eggs = 'Enter how many eggs were set (at least 1).'
    else if (existing && eggs < existing.removed + existing.hatched) e.eggs = `At least ${existing.removed + existing.hatched} (eggs already removed or hatched).`
    if (!Number.isInteger(days) || days < 1 || days > 120) e.days = 'Enter the incubation length in days (1–120).'
    const t = parseNum(raw.temp)
    if (t !== null && (Number.isNaN(t) || t < 20 || t > 45)) e.temp = 'Enter a temperature between 20 and 45 °C, or leave empty.'
    const h = parseNum(raw.hum)
    if (h !== null && (Number.isNaN(h) || h < 0 || h > 100)) e.hum = 'Enter 0–100 %, or leave empty.'
    if (v.startDate > todayISO()) e.start = 'The start date cannot be in the future.'
    setErrs(e)
    if (Object.keys(e).length) return
    const rec = await saveBatch({ ...v, name: v.name.trim(), eggs: eggs!, incubationDays: days, tempC: t, humidity: h })
    if (rec) {
      toast(existing ? 'Batch updated' : 'Batch started')
      if (existing) nav(-1)
      else nav(`/incubation/${rec.id}`, { replace: true })
    }
  }

  return (
    <Page title={existing ? 'Edit batch' : 'New incubation batch'} back>
      <Label label="Batch name">
        <Input value={v.name} onChange={(e) => set({ name: e.target.value })} maxLength={80} />
        <FieldError msg={errs.name} />
      </Label>
      <Label label="Species">
        <SpeciesSelect value={v.speciesId} onChange={pickSpecies} />
      </Label>
      <Label label="Eggs from breeding group (optional)">
        <Select value={v.breedingGroupId} onChange={(breedingGroupId) => set({ breedingGroupId })} options={[{ value: '', label: 'None' }, ...d.breedingGroups.map((g) => ({ value: g.id, label: g.name }))]} />
      </Label>
      <DateField label="Incubation start date" value={v.startDate} max={todayISO()} onChange={(startDate) => set({ startDate })} error={errs.start} />
      <Label label="Number of eggs set">
        <NumberInput value={raw.eggs} onChange={(eggs) => setRaw({ eggs })} decimal={false} invalid={!!errs.eggs} />
        <FieldError msg={errs.eggs} />
      </Label>
      <Label label="Incubation period" hint={species?.notes || 'Incubation periods differ by species and breed.'}>
        <NumberInput value={raw.days} onChange={(d2) => setRaw({ days: d2 })} decimal={false} unit="days" invalid={!!errs.days} />
        <FieldError msg={errs.days} />
      </Label>
      {Number.isInteger(days) && days > 0 && <Notice className="mb-4">Expected hatch date: <b>{fmtDate(addDays(v.startDate, days))}</b></Notice>}
      <div className="grid grid-cols-2 gap-2">
        <Label label="Target temperature">
          <NumberInput value={raw.temp} onChange={(temp) => setRaw({ temp })} unit="°C" invalid={!!errs.temp} />
        </Label>
        <Label label="Target humidity">
          <NumberInput value={raw.hum} onChange={(hum) => setRaw({ hum })} unit="% RH" invalid={!!errs.hum} />
        </Label>
      </div>
      <FieldError msg={errs.temp || errs.hum} />
      <p className="-mt-2 mb-4 text-xs text-muted">Take settings from your incubator manual or reliable guidance for this species. They differ between species and incubator types (still-air vs forced-air). Defaults can be stored per species in Settings.</p>
      <Label label="Notes">
        <TextArea value={v.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={2000} />
      </Label>
      <FormButtons onSave={save} onCancel={() => nav(-1)} label={existing ? 'Save changes' : 'Start batch'} />
    </Page>
  )
}
