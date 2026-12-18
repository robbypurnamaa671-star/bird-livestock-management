import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { BreedSelect, DateField, FormButtons, SpeciesSelect, useDraft } from '../components/bits'
import { Empty, FieldError, Input, Label, NumberInput, Page, Select, TextArea } from '../components/ui'
import { GROUP_PURPOSES } from '../lib/constants'
import { todayISO } from '../lib/date'
import { parseNum } from '../lib/num'
import { saveGroup, useData } from '../lib/store'
import { toast } from '../lib/toast'
import type { Group } from '../lib/types'

export default function GroupForm() {
  const { id } = useParams()
  const d = useData()
  const nav = useNavigate()
  const existing = id ? d.groups.find((g) => g.id === id) : undefined
  const [v, set] = useDraft<Group>(
    () =>
      existing ?? { id: '', name: '', speciesId: '', breedId: '', purpose: '', location: '', startDate: todayISO(), status: 'active', notes: '', createdAt: '', updatedAt: '' },
  )
  const [counts, setCounts] = useDraft({ female: '', male: '', unknown: '' })
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  if (id && !existing) return <Page title="Group" back><Empty title="Group not found" /></Page>

  const save = async () => {
    const e: Record<string, string> = {}
    if (!v.name.trim()) e.name = 'Enter a group name.'
    else if (d.groups.some((g) => g.id !== v.id && g.name.trim().toLowerCase() === v.name.trim().toLowerCase())) e.name = 'Another group already has this name.'
    if (!v.speciesId) e.species = 'Choose a species.'
    const c = { female: parseNum(counts.female) ?? 0, male: parseNum(counts.male) ?? 0, unknown: parseNum(counts.unknown) ?? 0 }
    if (Object.values(c).some((x) => Number.isNaN(x) || !Number.isInteger(x) || x < 0 || x > 1_000_000)) e.counts = 'Counts must be whole numbers.'
    setErrs(e)
    if (Object.keys(e).length) return
    setSaving(true)
    const rec = await saveGroup({ ...v, name: v.name.trim() }, existing ? undefined : { ...c, date: v.startDate || todayISO() })
    setSaving(false)
    if (rec) {
      toast(existing ? 'Group updated' : 'Group created')
      if (existing) nav(-1)
      else nav(`/groups/${rec.id}`, { replace: true })
    }
  }

  return (
    <Page title={existing ? 'Edit group' : 'New group'} back>
      <Label label="Group name">
        <Input value={v.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Layer Chickens Group A" maxLength={80} />
        <FieldError msg={errs.name} />
      </Label>
      <Label label="Species">
        <SpeciesSelect value={v.speciesId} onChange={(speciesId) => set({ speciesId, breedId: '' })} />
        <FieldError msg={errs.species} />
      </Label>
      <Label label="Breed" hint="Add species and breeds in Settings → Species & breeds.">
        <BreedSelect speciesId={v.speciesId} value={v.breedId} onChange={(breedId) => set({ breedId })} />
      </Label>
      <Label label="Purpose">
        <Select value={GROUP_PURPOSES.includes(v.purpose) || !v.purpose ? v.purpose : 'Other'} onChange={(purpose) => set({ purpose })} options={[{ value: '', label: 'Not specified' }, ...GROUP_PURPOSES.map((p) => ({ value: p, label: p }))]} />
      </Label>
      <Label label="Housing location">
        <Input value={v.location} onChange={(e) => set({ location: e.target.value })} placeholder="e.g. Coop 2, north side" maxLength={200} />
      </Label>
      <DateField label="Starting / acquisition date" value={v.startDate} max={todayISO()} onChange={(startDate) => set({ startDate })} />
      {!existing && (
        <>
          <span className="mb-1.5 block text-sm font-medium">Starting population</span>
          <div className="grid grid-cols-3 gap-2">
            <Label label="Females">
              <NumberInput value={counts.female} onChange={(female) => setCounts({ female })} decimal={false} placeholder="0" />
            </Label>
            <Label label="Males">
              <NumberInput value={counts.male} onChange={(male) => setCounts({ male })} decimal={false} placeholder="0" />
            </Label>
            <Label label="Unsexed">
              <NumberInput value={counts.unknown} onChange={(unknown) => setCounts({ unknown })} decimal={false} placeholder="0" />
            </Label>
          </div>
          <FieldError msg={errs.counts} />
          <p className="-mt-2 mb-4 text-xs text-muted">Birds counted by number. Birds you register individually later can be added to the group from their profile.</p>
        </>
      )}
      {existing && <p className="mb-4 text-sm text-muted">To change the number of birds, use “Population change” on the group page so the history stays complete.</p>}
      <Label label="Notes">
        <TextArea value={v.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={2000} />
      </Label>
      <FormButtons onSave={save} onCancel={() => nav(-1)} saving={saving} label={existing ? 'Save changes' : 'Create group'} />
    </Page>
  )
}
