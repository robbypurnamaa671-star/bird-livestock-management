import { Pencil, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { Badge, Button, Card, FieldError, Input, Label, NumberInput, Page, Sheet, TextArea, confirmDialog } from '../components/ui'
import { breedUse, deleteBreed, deleteSpecies, saveBreed, saveSpecies, speciesUse, useData } from '../lib/store'
import { parseNum } from '../lib/num'
import { toast } from '../lib/toast'
import type { Species } from '../lib/types'

const blank: Species = { id: '', name: '', incubationDays: 0, incTempC: null, incHumidity: null, lockdownDay: null, builtin: false, notes: '', createdAt: '', updatedAt: '' }

export default function SpeciesSettings() {
  const d = useData()
  const [edit, setEdit] = useState<Species | null>(null)
  const [newBreed, setNewBreed] = useState<Record<string, string>>({})
  const addBreed = async (speciesId: string) => {
    const name = (newBreed[speciesId] ?? '').trim()
    if (!name) return
    if (d.breeds.some((b) => b.speciesId === speciesId && b.name.toLowerCase() === name.toLowerCase())) return toast('This breed already exists.', 'error')
    if (await saveBreed({ id: '', speciesId, name: name.slice(0, 80), createdAt: '', updatedAt: '' })) setNewBreed({ ...newBreed, [speciesId]: '' })
  }
  return (
    <Page title="Species & breeds" back>
      <p className="mb-4 text-sm text-muted">Add any bird species you keep. Incubation settings are used as defaults for new incubation batches; take them from reliable guidance for your species and incubator.</p>
      <div className="space-y-3">
        {d.species.map((sp) => {
          const breeds = d.breeds.filter((b) => b.speciesId === sp.id)
          const used = speciesUse(sp.id)
          return (
            <Card key={sp.id}>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{sp.name} {used > 0 && <Badge className="ml-1">in use</Badge>}</div>
                  <div className="text-xs text-muted">
                    Incubation {sp.incubationDays ? `${sp.incubationDays} days` : 'not set'}
                    {sp.incTempC !== null && ` · ${sp.incTempC} °C`}
                    {sp.incHumidity !== null && ` · ${sp.incHumidity}% RH`}
                    {sp.lockdownDay !== null && ` · lockdown day ${sp.lockdownDay}`}
                  </div>
                </div>
                <button type="button" aria-label={`Edit ${sp.name}`} onClick={() => setEdit(sp)} className="flex h-9 w-9 items-center justify-center rounded-lg text-muted active:bg-surface-2"><Pencil size={17} /></button>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {breeds.map((b) => (
                  <span key={b.id} className="inline-flex h-8 items-center gap-1 rounded-full border border-line pl-3 pr-1 text-sm">
                    {b.name}
                    <button type="button" aria-label={`Delete breed ${b.name}`} onClick={async () => {
                      if (breedUse(b.id)) return toast(`${b.name} is used by birds or groups and cannot be deleted.`, 'error')
                      if (await confirmDialog({ title: `Delete breed “${b.name}”?`, confirm: 'Delete', danger: true })) await deleteBreed(b.id)
                    }} className="flex h-6 w-6 items-center justify-center rounded-full text-muted"><X size={14} /></button>
                  </span>
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                <Input value={newBreed[sp.id] ?? ''} onChange={(e) => setNewBreed({ ...newBreed, [sp.id]: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && addBreed(sp.id)} placeholder="Add a breed" aria-label={`New breed for ${sp.name}`} maxLength={80} className="h-10" />
                <Button size="sm" className="h-10" onClick={() => addBreed(sp.id)}>Add</Button>
              </div>
            </Card>
          )
        })}
      </div>
      <Button variant="primary" className="mt-4 w-full" icon={<Plus size={18} />} onClick={() => setEdit({ ...blank })}>Add species</Button>
      {edit && <SpeciesSheet sp={edit} onClose={() => setEdit(null)} />}
    </Page>
  )
}

function SpeciesSheet({ sp, onClose }: { sp: Species; onClose: () => void }) {
  const d = useData()
  const [name, setName] = useState(sp.name)
  const [raw, setRaw] = useState({ days: sp.incubationDays ? String(sp.incubationDays) : '', temp: sp.incTempC != null ? String(sp.incTempC) : '', hum: sp.incHumidity != null ? String(sp.incHumidity) : '', lock: sp.lockdownDay != null ? String(sp.lockdownDay) : '' })
  const [notes, setNotes] = useState(sp.notes)
  const [err, setErr] = useState('')
  const save = async () => {
    if (!name.trim()) return setErr('Enter a name.')
    if (d.species.some((x) => x.id !== sp.id && x.name.toLowerCase() === name.trim().toLowerCase())) return setErr('This species already exists.')
    const days = parseNum(raw.days)
    const temp = parseNum(raw.temp)
    const hum = parseNum(raw.hum)
    const lock = parseNum(raw.lock)
    if (days !== null && (Number.isNaN(days) || !Number.isInteger(days) || days < 1 || days > 120)) return setErr('Incubation days must be a whole number from 1 to 120.')
    if (temp !== null && (Number.isNaN(temp) || temp < 20 || temp > 45)) return setErr('Temperature must be between 20 and 45 °C.')
    if (hum !== null && (Number.isNaN(hum) || hum < 0 || hum > 100)) return setErr('Humidity must be 0–100 %.')
    if (lock !== null && (Number.isNaN(lock) || !Number.isInteger(lock) || lock < 1 || (days !== null && lock > days))) return setErr('Lockdown day must be within the incubation period.')
    if (await saveSpecies({ ...sp, name: name.trim(), incubationDays: days ?? 0, incTempC: temp, incHumidity: hum, lockdownDay: lock, notes })) {
      toast('Species saved')
      onClose()
    }
  }
  return (
    <Sheet open onClose={onClose} title={sp.id ? `Edit ${sp.name}` : 'New species'} footer={<>
      {sp.id && <Button variant="danger" aria-label="Delete species" onClick={async () => {
        if (speciesUse(sp.id) || d.breeds.some((b) => b.speciesId === sp.id && breedUse(b.id))) return toast('This species is used by birds, groups or batches and cannot be deleted.', 'error')
        if (await confirmDialog({ title: `Delete ${sp.name}?`, text: 'Its breeds are deleted too.', confirm: 'Delete', danger: true })) {
          await deleteSpecies(sp.id)
          onClose()
        }
      }}><Trash2 size={17} /></Button>}
      <Button variant="ghost" className="flex-1" onClick={onClose}>Cancel</Button>
      <Button variant="primary" className="flex-[2]" onClick={save}>Save</Button>
    </>}>
      <Label label="Species name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Guinea fowl" maxLength={80} /></Label>
      <Label label="Typical incubation period"><NumberInput value={raw.days} onChange={(days) => setRaw({ ...raw, days })} decimal={false} unit="days" /></Label>
      <div className="grid grid-cols-2 gap-2">
        <Label label="Incubator temperature"><NumberInput value={raw.temp} onChange={(temp) => setRaw({ ...raw, temp })} unit="°C" /></Label>
        <Label label="Humidity"><NumberInput value={raw.hum} onChange={(hum) => setRaw({ ...raw, hum })} unit="% RH" /></Label>
      </div>
      <Label label="Lockdown day (stop turning)" hint="Optional. Shown on incubation batches."><NumberInput value={raw.lock} onChange={(lock) => setRaw({ ...raw, lock })} decimal={false} /></Label>
      <Label label="Notes / source of these settings"><TextArea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} rows={2} /></Label>
      <FieldError msg={err} />
    </Sheet>
  )
}
