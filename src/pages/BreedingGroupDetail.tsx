import { Egg, Pencil, Plus, Thermometer } from 'lucide-react'
import { useNavigate, useParams } from 'react-router'
import { BirdStatusBadge, KV } from '../components/bits'
import { Badge, Button, Card, Empty, IconButton, Page, Section } from '../components/ui'
import { fmtDate } from '../lib/date'
import { fmtPct, plural } from '../lib/format'
import { birdLabel } from '../lib/population'
import { eggTotals, hatchRate } from '../lib/production'
import { useData } from '../lib/store'

export default function BreedingGroupDetail() {
  const { id = '' } = useParams()
  const d = useData()
  const nav = useNavigate()
  const g = d.breedingGroups.find((x) => x.id === id)
  if (!g) return <Page title="Breeding group" back="/breeding"><Empty title="Not found" /></Page>
  const sp = d.species.find((s) => s.id === g.speciesId)
  const br = d.breeds.find((s) => s.id === g.breedId)
  const flock = d.groups.find((x) => x.id === g.groupId)
  const members = [...g.maleIds, ...g.femaleIds].map((bid) => d.birds.find((b) => b.id === bid)).filter((b) => !!b)
  const recs = d.breedingRecords.filter((r) => r.breedingGroupId === id).sort((a, b) => b.date.localeCompare(a.date))
  const eggs = d.eggs.filter((e) => e.breedingGroupId === id)
  const et = eggTotals(eggs, '0000-01-01', '9999-12-31')
  const batches = d.batches.filter((b) => b.breedingGroupId === id).sort((a, b) => b.startDate.localeCompare(a.startDate))
  return (
    <Page title={g.name} subtitle={[sp?.name, br?.name].filter(Boolean).join(' · ')} back actions={<IconButton label="Edit" onClick={() => nav(`/breeding/groups/${id}/edit`)}><Pencil size={19} /></IconButton>}>
      <Card className="mb-4">
        <div className="mb-2 flex gap-2">
          <Badge tone={g.active ? 'accent' : 'muted'}>{g.active ? 'Active' : `Ended ${g.endDate ? fmtDate(g.endDate) : ''}`}</Badge>
        </div>
        <KV
          rows={[
            ['Males', `${g.maleIds.length + g.extraMales}${g.extraMales ? ` (${g.extraMales} not registered)` : ''}`],
            ['Females', `${g.femaleIds.length + g.extraFemales}${g.extraFemales ? ` (${g.extraFemales} not registered)` : ''}`],
            ['Started', fmtDate(g.startDate)],
            ['Purpose', g.purpose],
            ['Flock group', flock && <button type="button" className="text-accent-strong underline dark:text-accent" onClick={() => nav(`/groups/${flock.id}`)}>{flock.name}</button>],
            ['Notes', g.notes],
          ]}
        />
      </Card>
      <div className="mb-5 grid grid-cols-3 gap-2">
        <Button size="sm" icon={<Plus size={16} />} onClick={() => nav(`/breeding/records/new?breedingGroupId=${id}`)}>Record</Button>
        <Button size="sm" icon={<Egg size={16} />} onClick={() => nav(`/eggs/new?breedingGroupId=${id}`)}>Eggs</Button>
        <Button size="sm" icon={<Thermometer size={16} />} onClick={() => nav(`/incubation/new?breedingGroupId=${id}`)}>Incubate</Button>
      </div>
      {members.length > 0 && (
        <Section title="Registered members">
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {members.map((b) => (
                <li key={b.id}>
                  <button type="button" onClick={() => nav(`/birds/${b.id}`)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                    <span className="w-5 text-muted">{g.maleIds.includes(b.id) ? '♂' : '♀'}</span>
                    <span className="flex-1 truncate">{birdLabel(b)}</span>
                    <BirdStatusBadge s={b.status} />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </Section>
      )}
      <Section title="Eggs collected">
        <p className="text-sm">{et.records ? `${plural(et.total, 'egg')} in ${plural(et.records, 'record')} · ${et.selected} selected for hatching` : 'No eggs recorded for this breeding group.'}</p>
      </Section>
      {batches.length > 0 && (
        <Section title="Incubation batches">
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {batches.map((b) => (
                <li key={b.id}>
                  <button type="button" onClick={() => nav(`/incubation/${b.id}`)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                    <span className="flex-1 truncate">{b.name} · {plural(b.eggs, 'egg')}</span>
                    <span className="text-sm text-muted">{b.status === 'incubating' ? 'incubating' : `${fmtPct(hatchRate(b))} hatched`}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </Section>
      )}
      <Section title="Breeding records">
        {recs.length ? (
          <div className="space-y-2">
            {recs.map((r) => (
              <Card key={r.id} onClick={() => nav(`/breeding/records/${r.id}/edit`)}>
                <div className="text-xs text-muted">{fmtDate(r.date)}</div>
                <div className="text-sm">{r.pairing || [birdLabel(d.birds.find((b) => b.id === r.fatherId)), birdLabel(d.birds.find((b) => b.id === r.motherId))].join(' × ')}</div>
                {r.observations && <div className="line-clamp-2 text-sm text-muted">{r.observations}</div>}
                {r.result && <div className="text-sm">Result: {r.result}</div>}
              </Card>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">No records yet.</p>
        )}
      </Section>
    </Page>
  )
}
