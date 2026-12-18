import { ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { DateField, FormButtons, TargetPicker, useDraft } from '../components/bits'
import { Chip, Empty, FieldError, Input, Label, NumberInput, Notice, Page, Segmented, Select, TextArea, Toggle } from '../components/ui'
import { HEALTH_KINDS, HEALTH_STATUSES, LEVELS, SERIOUS_SYMPTOMS, SYMPTOMS } from '../lib/constants'
import { todayISO } from '../lib/date'
import { inputToGrams, weightToInput } from '../lib/format'
import { parseNum } from '../lib/num'
import { saveHealth, useData, useSettings } from '../lib/store'
import { toast } from '../lib/toast'
import type { BirdStatus, HealthKind, HealthRecord } from '../lib/types'

export default function HealthForm() {
  const { id } = useParams()
  const [sp] = useSearchParams()
  const d = useData()
  const s = useSettings()
  const nav = useNavigate()
  const existing = id ? d.health.find((h) => h.id === id) : undefined
  const [v, set] = useDraft<HealthRecord>(() => {
    if (existing) return existing
    const birdId = sp.get('birdId') ?? ''
    const groupId = sp.get('groupId') ?? d.birds.find((b) => b.id === birdId)?.groupId ?? ''
    return {
      id: '', kind: (sp.get('kind') as HealthKind) || 'observation', date: todayISO(), target: birdId ? 'bird' : 'group', groupId, birdId, affected: null, symptoms: [], condition: '', appetite: '', activity: '', weight: null, status: 'watch',
      diagnosisBy: '', diagnosis: '', vetName: '', product: '', dosage: '', duration: '', responsible: '', nextDate: '', isolated: false, isolationEnd: '', resolved: false, notes: '', createdAt: '', updatedAt: '',
    }
  })
  const [raw, setRaw] = useDraft({ weight: weightToInput(existing?.weight ?? null, s.weightUnit), affected: existing?.affected != null ? String(existing.affected) : '' })
  const [custom, setCustom] = useState('')
  const [reminder, setReminder] = useState(existing ? d.tasks.some((t) => t.sourceId === existing.id && !t.done) : true)
  const [birdStatus, setBirdStatus] = useState<BirdStatus | ''>('')
  const [errs, setErrs] = useState<Record<string, string>>({})
  if (id && !existing) return <Page title="Health record" back><Empty title="Record not found" /></Page>
  const k = v.kind
  const serious = v.symptoms.some((x) => SERIOUS_SYMPTOMS.has(x)) || v.status === 'sick' || v.status === 'died'
  const bird = v.target === 'bird' ? d.birds.find((b) => b.id === v.birdId) : undefined

  const toggleSym = (x: string) => set({ symptoms: v.symptoms.includes(x) ? v.symptoms.filter((y) => y !== x) : [...v.symptoms, x] })
  const save = async () => {
    const e: Record<string, string> = {}
    if (v.date > todayISO()) e.date = 'The date cannot be in the future.'
    if (v.target === 'group' && !v.groupId) e.target = 'Choose a group.'
    if (v.target === 'bird' && !v.birdId) e.target = 'Choose a bird.'
    if (k === 'vaccination' && !v.product.trim()) e.product = 'Enter the vaccine name.'
    if (k === 'treatment' && !v.product.trim() && !v.condition.trim()) e.product = 'Describe the treatment or product.'
    if (v.nextDate && v.nextDate < v.date) e.next = 'The next date must be after the record date.'
    if (v.isolationEnd && v.isolationEnd < v.date) e.iso = 'The end date must be after the start.'
    const w = parseNum(raw.weight)
    if (w !== null && (Number.isNaN(w) || w <= 0)) e.weight = 'Enter a valid weight.'
    const a = parseNum(raw.affected)
    if (a !== null && (Number.isNaN(a) || !Number.isInteger(a) || a < 0)) e.affected = 'Enter a whole number.'
    if (v.diagnosis.trim() && !v.diagnosisBy) e.diag = 'Say whether this is your own suspicion or a veterinarian’s diagnosis.'
    setErrs(e)
    if (Object.keys(e).length) return
    const rec = await saveHealth(
      { ...v, weight: w === null ? null : inputToGrams(w, s.weightUnit), affected: v.target === 'group' ? a : null, isolated: v.kind === 'isolation' ? true : v.isolated },
      { reminder: !!v.nextDate && reminder, birdStatus },
    )
    if (rec) {
      toast(existing ? 'Record updated' : 'Health record saved')
      if (existing) nav(-1)
      else nav(`/health/${rec.id}`, { replace: true })
    }
  }

  return (
    <Page title={existing ? 'Edit health record' : 'Health record'} back>
      <Label label="Record type" group>
        <Segmented value={k} onChange={(kind) => set({ kind })} options={HEALTH_KINDS} />
      </Label>
      <DateField label="Date" value={v.date} max={todayISO()} onChange={(date) => set({ date })} error={errs.date} />
      <TargetPicker target={v.target} groupId={v.groupId} birdId={v.birdId} onChange={set} label="Bird or group" noneLabel="Whole farm" />
      <FieldError msg={errs.target} />
      {v.target === 'group' && (
        <Label label="Birds affected (optional)">
          <NumberInput value={raw.affected} onChange={(affected) => setRaw({ affected })} decimal={false} invalid={!!errs.affected} />
          <FieldError msg={errs.affected} />
        </Label>
      )}

      {(k === 'observation' || k === 'isolation') && (
        <>
          <Label label="Symptoms observed" group>
            <div className="flex flex-wrap gap-2">
              {[...SYMPTOMS, ...v.symptoms.filter((x) => !SYMPTOMS.includes(x))].map((x) => (
                <Chip key={x} active={v.symptoms.includes(x)} onClick={() => toggleSym(x)}>{x}</Chip>
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              <Input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Other symptom" maxLength={80} />
              <button type="button" className="h-11 shrink-0 rounded-xl border border-line px-3 text-sm font-medium" onClick={() => { const c = custom.trim(); if (c && !v.symptoms.includes(c)) set({ symptoms: [...v.symptoms, c] }); setCustom('') }}>
                Add
              </button>
            </div>
          </Label>
          <Label label="General condition">
            <Input value={v.condition} onChange={(e) => set({ condition: e.target.value })} placeholder="e.g. Hunched, feathers fluffed" maxLength={200} />
          </Label>
          <div className="grid grid-cols-2 gap-2">
            <Label label="Appetite"><Select value={v.appetite} onChange={(appetite) => set({ appetite })} options={LEVELS} /></Label>
            <Label label="Activity"><Select value={v.activity} onChange={(activity) => set({ activity })} options={LEVELS} /></Label>
          </div>
          <Label label="Weight (optional)">
            <NumberInput value={raw.weight} onChange={(weight) => setRaw({ weight })} unit={s.weightUnit} invalid={!!errs.weight} />
            <FieldError msg={errs.weight} />
          </Label>
        </>
      )}

      {(k === 'treatment' || k === 'vaccination') && (
        <>
          <Label label={k === 'vaccination' ? 'Vaccine name' : 'Treatment / product or medication'}>
            <Input value={v.product} onChange={(e) => set({ product: e.target.value })} maxLength={200} />
            <FieldError msg={errs.product} />
          </Label>
          {k === 'treatment' && (
            <Label label="Treatment description">
              <Input value={v.condition} onChange={(e) => set({ condition: e.target.value })} placeholder="What was done" maxLength={200} />
            </Label>
          )}
          <Label label={k === 'vaccination' ? 'Dose / route (as on the label or from your vet)' : 'Dosage (as prescribed)'} hint="Copy it exactly from the veterinarian’s prescription or the product label. The app does not suggest doses.">
            <Input value={v.dosage} onChange={(e) => set({ dosage: e.target.value })} maxLength={200} />
          </Label>
          {k === 'treatment' && (
            <Label label="Duration">
              <Input value={v.duration} onChange={(e) => set({ duration: e.target.value })} placeholder="e.g. 5 days" maxLength={80} />
            </Label>
          )}
          <Label label="Person responsible">
            <Input value={v.responsible} onChange={(e) => set({ responsible: e.target.value })} maxLength={80} />
          </Label>
        </>
      )}

      <Label label="Veterinarian (optional)">
        <Input value={v.vetName} onChange={(e) => set({ vetName: e.target.value })} maxLength={80} />
      </Label>
      <Label label="Named condition (optional)">
        <Input value={v.diagnosis} onChange={(e) => set({ diagnosis: e.target.value })} maxLength={200} />
      </Label>
      {v.diagnosis.trim() && (
        <Label label="Who identified it" group>
          <Segmented value={v.diagnosisBy || ('' as never)} onChange={(diagnosisBy) => set({ diagnosisBy })} options={[{ value: 'own', label: 'My own suspicion' }, { value: 'vet', label: 'Veterinarian' }]} />
          <FieldError msg={errs.diag} />
        </Label>
      )}

      <Label label="Health status">
        <Select value={v.status} onChange={(status) => set({ status })} options={HEALTH_STATUSES} />
      </Label>
      {bird && ['healthy', 'observation', 'sick', 'breeding'].includes(bird.status) && (
        <Label label="Also update the bird's status">
          <Select value={birdStatus} onChange={(x) => setBirdStatus(x as BirdStatus | '')} options={[{ value: '', label: `Keep (${bird.status})` }, { value: 'healthy', label: 'Healthy' }, { value: 'observation', label: 'Under observation' }, { value: 'sick', label: 'Sick' }]} />
        </Label>
      )}
      {serious && (
        <Notice tone="warn" icon={<ShieldAlert size={18} />} className="mb-4">
          Respiratory signs, abnormal droppings, sudden deaths or several sick birds can mean a contagious disease. Separate affected birds, limit visitors, and contact a veterinarian or local animal health office. Some bird diseases (such as avian influenza) must be reported.
        </Notice>
      )}

      {k !== 'vaccination' && (
        <Toggle checked={v.isolated || k === 'isolation'} onChange={(isolated) => set({ isolated })} label="Bird(s) isolated" hint="Kept apart from the flock while observed." />
      )}
      {(v.isolated || k === 'isolation') && <DateField label="Isolation until (optional)" value={v.isolationEnd} min={v.date} onChange={(isolationEnd) => set({ isolationEnd })} error={errs.iso} />}

      <DateField label={k === 'vaccination' ? 'Next vaccination date (optional)' : 'Follow-up date (optional)'} value={v.nextDate} min={v.date} onChange={(nextDate) => set({ nextDate })} error={errs.next} hint={k === 'vaccination' ? 'Vaccination schedules differ by species, area and disease risk. Use the schedule from your veterinarian or vaccine supplier.' : undefined} />
      {v.nextDate && <Toggle checked={reminder} onChange={setReminder} label="Add a task for this date" hint="Shows in Tasks and the calendar, with a reminder if notifications are on." />}

      <Label label="Notes / recovery notes">
        <TextArea value={v.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={2000} />
      </Label>
      {existing && <Toggle checked={v.resolved} onChange={(resolved) => set({ resolved })} label="Case closed" hint="Closed records stay in the history." />}
      <FormButtons onSave={save} onCancel={() => nav(-1)} label={existing ? 'Save changes' : 'Save record'} />
    </Page>
  )
}
