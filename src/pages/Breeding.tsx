import { Heart } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Fab } from '../components/bits'
import { Badge, Card, Empty, Page, Segmented } from '../components/ui'
import { fmtDate } from '../lib/date'
import { plural } from '../lib/format'
import { birdLabel } from '../lib/population'
import { useData } from '../lib/store'

export default function Breeding() {
  const d = useData()
  const nav = useNavigate()
  const [tab, setTab] = useState<'groups' | 'records'>('groups')
  const sp = new Map(d.species.map((s) => [s.id, s.name]))
  const bgName = new Map(d.breedingGroups.map((s) => [s.id, s.name]))
  const bird = (id: string) => (id ? birdLabel(d.birds.find((b) => b.id === id)) : '')
  const groups = [...d.breedingGroups].sort((a, b) => Number(b.active) - Number(a.active) || b.startDate.localeCompare(a.startDate))
  const records = [...d.breedingRecords].sort((a, b) => b.date.localeCompare(a.date))
  return (
    <Page title="Breeding" subtitle="Breeding groups and pairing records" back>
      <Segmented className="mb-4" value={tab} onChange={setTab} options={[{ value: 'groups', label: 'Breeding groups' }, { value: 'records', label: 'Breeding records' }]} />
      {tab === 'groups' ? (
        groups.length ? (
          <div className="space-y-2">
            {groups.map((g) => {
              const m = g.maleIds.length + g.extraMales
              const f = g.femaleIds.length + g.extraFemales
              return (
                <Card key={g.id} onClick={() => nav(`/breeding/groups/${g.id}`)}>
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">{g.name}</div>
                      <div className="truncate text-xs text-muted">{[sp.get(g.speciesId), g.purpose].filter(Boolean).join(' · ')}</div>
                      <div className="mt-1 text-sm">♂ {m} · ♀ {f} · since {fmtDate(g.startDate)}</div>
                    </div>
                    <Badge tone={g.active ? 'accent' : 'muted'}>{g.active ? 'Active' : 'Ended'}</Badge>
                  </div>
                </Card>
              )
            })}
          </div>
        ) : (
          <Empty icon={<Heart size={32} />} title="No breeding groups" text="A breeding group holds the males and females you pair: a pair of pigeons, a trio of chickens, a quail colony…" />
        )
      ) : records.length ? (
        <div className="space-y-2">
          {records.map((r) => (
            <Card key={r.id} onClick={() => nav(`/breeding/records/${r.id}/edit`)}>
              <div className="text-xs text-muted">{fmtDate(r.date)}</div>
              <div className="font-semibold">{bgName.get(r.breedingGroupId) ?? ([bird(r.fatherId), bird(r.motherId)].filter(Boolean).join(' × ') || 'Breeding record')}</div>
              {(r.fatherId || r.motherId) && r.breedingGroupId && <div className="text-sm">{[bird(r.fatherId), bird(r.motherId)].filter(Boolean).join(' × ')}</div>}
              {r.result && <div className="text-sm text-muted">Result: {r.result}</div>}
            </Card>
          ))}
        </div>
      ) : (
        <Empty icon={<Heart size={32} />} title="No breeding records" text="Record pairings, observations, expected laying period and results." />
      )}
      {d.breedingGroups.length > 0 && tab === 'groups' && <p className="mt-4 text-center text-xs text-muted">{plural(d.breedingGroups.filter((g) => g.active).length, 'active group')}</p>}
      <Fab label={tab === 'groups' ? 'New breeding group' : 'New record'} onClick={() => nav(tab === 'groups' ? '/breeding/groups/new' : '/breeding/records/new')} />
    </Page>
  )
}
