import { HeartPulse, ShieldAlert, Syringe } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Fab, useTargetName } from '../components/bits'
import { Badge, Card, Chip, Empty, Notice, Page, Section } from '../components/ui'
import { healthKind, healthStatus } from '../lib/constants'
import { fmtDate, relDays, daysBetween, todayISO } from '../lib/date'
import { useData } from '../lib/store'
import type { HealthRecord } from '../lib/types'

type F = 'all' | 'open' | 'observation' | 'treatment' | 'vaccination' | 'isolation'

export const isOpen = (h: HealthRecord) => !h.resolved && ['watch', 'sick', 'recovering'].includes(h.status)

export default function Health() {
  const d = useData()
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const targetName = useTargetName()
  const [f, setF] = useState<F>((sp.get('filter') as F) || 'all')
  const groupId = sp.get('groupId') ?? ''
  const today = todayISO()
  const list = d.health
    .filter((h) => !groupId || h.groupId === groupId)
    .filter((h) => (f === 'all' ? true : f === 'open' ? isOpen(h) : f === 'isolation' ? h.isolated || h.kind === 'isolation' : h.kind === f))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  const dueVacc = d.health.filter((h) => h.kind === 'vaccination' && h.nextDate && h.nextDate >= today && daysBetween(today, h.nextDate) <= 30).sort((a, b) => a.nextDate.localeCompare(b.nextDate))
  const g = d.groups.find((x) => x.id === groupId)
  return (
    <Page title="Health records" subtitle={g ? g.name : 'Observations, treatments, vaccinations'} back>
      <Notice tone="warn" icon={<ShieldAlert size={18} />} className="mb-4">
        Records here are your own notes. The app does not diagnose disease or suggest medicines or doses. Contact a veterinarian for severe symptoms, unusual deaths or suspected contagious disease.
      </Notice>
      {dueVacc.length > 0 && (
        <Section title="Vaccinations due in 30 days">
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {dueVacc.map((h) => (
                <li key={h.id}>
                  <button type="button" onClick={() => nav(`/health/${h.id}`)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                    <Syringe size={18} className="text-amber" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{h.product || 'Vaccination'} · {targetName(h)}</span>
                      <span className="block text-xs text-muted">{fmtDate(h.nextDate)} ({relDays(daysBetween(today, h.nextDate))})</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </Section>
      )}
      <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
        {(['all', 'open', 'observation', 'treatment', 'vaccination', 'isolation'] as F[]).map((k) => (
          <Chip key={k} active={f === k} onClick={() => setF(k)}>
            {k === 'all' ? 'All' : k === 'open' ? 'Open cases' : healthKind(k as HealthRecord['kind'])}
          </Chip>
        ))}
      </div>
      {list.length ? (
        <div className="space-y-2">
          {list.map((h) => {
            const st = healthStatus(h.status)
            return (
              <Card key={h.id} onClick={() => nav(`/health/${h.id}`)}>
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{healthKind(h.kind)}{h.product ? `: ${h.product}` : ''}</div>
                    <div className="truncate text-sm">{targetName(h)}{h.affected ? ` · ${h.affected} affected` : ''}</div>
                    <div className="truncate text-xs text-muted">{fmtDate(h.date)}{h.symptoms.length ? ` · ${h.symptoms.join(', ')}` : ''}</div>
                    {h.diagnosis && <div className="mt-1 truncate text-xs">{h.diagnosisBy === 'vet' ? 'Vet diagnosis' : 'Own suspicion (not a diagnosis)'}: {h.diagnosis}</div>}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge tone={st.tone}>{st.label}</Badge>
                    {h.isolated && !h.resolved && <Badge tone="warn">Isolated</Badge>}
                    {h.resolved && <Badge>Closed</Badge>}
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      ) : (
        <Empty icon={<HeartPulse size={32} />} title="No health records" text="Record observations, treatments a veterinarian or product label prescribed, vaccinations and isolation." />
      )}
      <Fab label="Health record" onClick={() => nav(`/health/new${groupId ? `?groupId=${groupId}` : ''}`)} />
    </Page>
  )
}
