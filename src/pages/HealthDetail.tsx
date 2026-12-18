import { CheckCircle2, Pencil, Plus, Trash2 } from 'lucide-react'
import { useNavigate, useParams } from 'react-router'
import { KV, useTargetName } from '../components/bits'
import { Badge, Button, Card, Empty, IconButton, Notice, Page, Section, confirmDialog } from '../components/ui'
import { healthKind, healthStatus, LEVELS } from '../lib/constants'
import { fmtDate } from '../lib/date'
import { fmtWeight } from '../lib/format'
import { deleteHealth, saveHealth, useData, useSettings } from '../lib/store'
import { toast } from '../lib/toast'

export default function HealthDetail() {
  const { id = '' } = useParams()
  const d = useData()
  const s = useSettings()
  const nav = useNavigate()
  const targetName = useTargetName()
  const h = d.health.find((x) => x.id === id)
  if (!h) return <Page title="Health record" back="/health"><Empty title="Record not found" /></Page>
  const st = healthStatus(h.status)
  const lvl = (x: string) => LEVELS.find((l) => l.value === x)?.label ?? ''
  const task = d.tasks.find((t) => t.sourceId === h.id)
  const related = d.health
    .filter((x) => x.id !== h.id && ((h.birdId && x.birdId === h.birdId) || (!h.birdId && h.groupId && x.groupId === h.groupId && !x.birdId)))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 8)
  const del = async () => {
    const ok = await confirmDialog({ title: 'Delete this health record?', text: task && !task.done ? 'Its open reminder task is deleted too.' : undefined, confirm: 'Delete', danger: true })
    if (ok && (await deleteHealth(id))) {
      toast('Record deleted')
      nav(-1)
    }
  }
  return (
    <Page
      title={healthKind(h.kind)}
      subtitle={targetName(h)}
      back
      actions={
        <IconButton label="Edit record" onClick={() => nav(`/health/${id}/edit`)}>
          <Pencil size={19} />
        </IconButton>
      }
    >
      <div className="mb-4 flex flex-wrap gap-2">
        <Badge tone={st.tone}>{st.label}</Badge>
        {h.isolated && <Badge tone="warn">Isolated{h.isolationEnd ? ` until ${fmtDate(h.isolationEnd)}` : ''}</Badge>}
        {h.resolved && <Badge>Case closed</Badge>}
      </div>
      {h.diagnosis && (
        <Notice tone={h.diagnosisBy === 'vet' ? 'info' : 'warn'} className="mb-4">
          <b>{h.diagnosisBy === 'vet' ? `Veterinary diagnosis${h.vetName ? ` (${h.vetName})` : ''}` : 'Own suspicion, not a veterinary diagnosis'}:</b> {h.diagnosis}
        </Notice>
      )}
      <Card className="mb-4">
        <KV
          rows={[
            ['Date', fmtDate(h.date)],
            ['Bird / group', targetName(h)],
            ['Birds affected', h.affected !== null && String(h.affected)],
            ['Symptoms', h.symptoms.join(', ')],
            [h.kind === 'treatment' ? 'Treatment' : 'Condition', h.condition],
            ['Appetite', lvl(h.appetite) !== 'Not noted' && lvl(h.appetite)],
            ['Activity', lvl(h.activity) !== 'Not noted' && lvl(h.activity)],
            ['Weight', h.weight !== null && fmtWeight(h.weight, s.weightUnit)],
            [h.kind === 'vaccination' ? 'Vaccine' : 'Product / medication', h.product],
            ['Dosage (as prescribed)', h.dosage],
            ['Duration', h.duration],
            ['Responsible', h.responsible],
            ['Veterinarian', !h.diagnosis && h.vetName],
            [h.kind === 'vaccination' ? 'Next vaccination' : 'Follow-up', h.nextDate && fmtDate(h.nextDate)],
            ['Notes', h.notes],
          ]}
        />
      </Card>
      {task && (
        <Card className="mb-4" onClick={() => nav(`/tasks/${task.id}/edit`)}>
          <div className="text-sm">
            <b>Reminder task:</b> {task.title} · {task.done ? 'done' : fmtDate(task.due)}
          </div>
        </Card>
      )}
      <div className="mb-6 flex flex-col gap-2">
        {!h.resolved && (
          <Button variant="primary" icon={<CheckCircle2 size={18} />} onClick={async () => (await saveHealth({ ...h, resolved: true, status: h.status === 'died' ? 'died' : 'recovered' }, { reminder: !!task && !task.done })) && toast('Case closed')}>
            Close case as recovered
          </Button>
        )}
        <Button icon={<Plus size={18} />} onClick={() => nav(`/health/new?${h.birdId ? `birdId=${h.birdId}` : `groupId=${h.groupId}`}`)}>
          Add follow-up record
        </Button>
      </div>
      {related.length > 0 && (
        <Section title="Earlier records for the same birds">
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {related.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => nav(`/health/${r.id}`)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{healthKind(r.kind)}{r.product ? `: ${r.product}` : r.symptoms[0] ? `: ${r.symptoms[0]}` : ''}</span>
                      <span className="block text-xs text-muted">{fmtDate(r.date)}</span>
                    </span>
                    <Badge tone={healthStatus(r.status).tone}>{healthStatus(r.status).label}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </Section>
      )}
      <Button variant="danger" className="w-full" icon={<Trash2 size={17} />} onClick={del}>
        Delete record
      </Button>
    </Page>
  )
}
