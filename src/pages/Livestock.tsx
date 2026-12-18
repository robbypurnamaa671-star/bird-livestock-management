import { Bird as BirdIcon, Search, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { BirdStatusBadge, Fab } from '../components/bits'
import { Badge, Card, Chip, Empty, Input, Page, Segmented } from '../components/ui'
import { isActiveBird } from '../lib/constants'
import { fmtNum } from '../lib/num'
import { birdLabel, groupPop } from '../lib/population'
import { useData } from '../lib/store'

type Tab = 'groups' | 'birds'
type BirdFilter = 'active' | 'sold' | 'deceased' | 'archived' | 'all'

export default function Livestock() {
  const d = useData()
  const nav = useNavigate()
  const [sp, setSp] = useSearchParams()
  const tab: Tab = sp.get('tab') === 'birds' ? 'birds' : 'groups'
  const [q, setQ] = useState('')
  const [gShow, setGShow] = useState<'active' | 'archived'>('active')
  const [bShow, setBShow] = useState<BirdFilter>('active')
  const [species, setSpecies] = useState('')
  const spName = useMemo(() => new Map(d.species.map((s) => [s.id, s.name])), [d.species])
  const brName = useMemo(() => new Map(d.breeds.map((s) => [s.id, s.name])), [d.breeds])
  const gName = useMemo(() => new Map(d.groups.map((s) => [s.id, s.name])), [d.groups])
  const ql = q.trim().toLowerCase()

  const groups = d.groups
    .filter((g) => g.status === gShow && (!species || g.speciesId === species))
    .filter((g) => !ql || [g.name, g.location, g.purpose, spName.get(g.speciesId), brName.get(g.breedId)].some((x) => x?.toLowerCase().includes(ql)))
    .sort((a, b) => a.name.localeCompare(b.name))
  const birds = d.birds
    .filter((b) => (bShow === 'all' ? true : bShow === 'active' ? isActiveBird(b.status) : bShow === 'deceased' ? b.status === 'deceased' : b.status === bShow) && (!species || b.speciesId === species))
    .filter((b) => !ql || [b.tag, b.name, b.color, b.location, spName.get(b.speciesId), brName.get(b.breedId), gName.get(b.groupId)].some((x) => x?.toLowerCase().includes(ql)))
    .sort((a, b) => (a.tag || a.name).localeCompare(b.tag || b.name, undefined, { numeric: true }))
  const usedSpecies = d.species.filter((s) => d.groups.some((g) => g.speciesId === s.id) || d.birds.some((b) => b.speciesId === s.id))

  return (
    <Page title="Livestock" subtitle={`${d.groups.filter((g) => g.status === 'active').length} groups · ${d.birds.filter((b) => isActiveBird(b.status)).length} registered birds`}>
      <Segmented
        className="mb-3"
        value={tab}
        onChange={(t) => setSp({ tab: t }, { replace: true })}
        options={[
          { value: 'groups', label: 'Groups' },
          { value: 'birds', label: 'Individual birds' },
        ]}
      />
      <div className="relative mb-3">
        <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === 'groups' ? 'Search groups' : 'Search by ID, name, color, location…'} className="pl-10" aria-label="Search" />
      </div>
      <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
        {tab === 'groups' ? (
          <>
            <Chip active={gShow === 'active'} onClick={() => setGShow('active')}>Active</Chip>
            <Chip active={gShow === 'archived'} onClick={() => setGShow('archived')}>Archived</Chip>
          </>
        ) : (
          (['active', 'sold', 'deceased', 'archived', 'all'] as BirdFilter[]).map((f) => (
            <Chip key={f} active={bShow === f} onClick={() => setBShow(f)}>
              {f === 'active' ? 'Live' : f[0].toUpperCase() + f.slice(1)}
            </Chip>
          ))
        )}
        {usedSpecies.length > 1 && <span className="mx-1 w-px shrink-0 bg-line" />}
        {usedSpecies.length > 1 &&
          usedSpecies.map((s) => (
            <Chip key={s.id} active={species === s.id} onClick={() => setSpecies(species === s.id ? '' : s.id)}>
              {s.name}
            </Chip>
          ))}
      </div>

      {tab === 'groups' ? (
        groups.length ? (
          <div className="space-y-2">
            {groups.map((g) => {
              const p = groupPop(d, g.id)
              return (
                <Card key={g.id} onClick={() => nav(`/groups/${g.id}`)}>
                  <div className="flex items-start gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-strong dark:text-accent">
                      <Users size={20} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">{g.name}</div>
                      <div className="truncate text-xs text-muted">{[spName.get(g.speciesId), brName.get(g.breedId), g.purpose].filter(Boolean).join(' · ') || 'No species set'}</div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs text-muted">
                        <span>♀ {fmtNum(p.all.female, 0)}</span>
                        <span>♂ {fmtNum(p.all.male, 0)}</span>
                        {p.all.unknown > 0 && <span>? {fmtNum(p.all.unknown, 0)}</span>}
                        {g.location && <span>· {g.location}</span>}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-bold tabular-nums">{fmtNum(p.all.total, 0)}</div>
                      <div className="text-[11px] text-muted">birds</div>
                    </div>
                  </div>
                </Card>
              )
            })}
          </div>
        ) : (
          <Empty icon={<Users size={32} />} title={gShow === 'archived' ? 'No archived groups' : ql ? 'No groups match' : 'No groups yet'} text={gShow === 'active' && !ql ? 'Groups hold flocks you count by number, such as a layer flock or a broiler batch.' : undefined} />
        )
      ) : birds.length ? (
        <div className="space-y-2">
          {birds.map((b) => (
            <Card key={b.id} onClick={() => nav(`/birds/${b.id}`)}>
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-accent-soft text-accent-strong dark:text-accent">
                  {b.photo ? <img src={b.photo} alt="" className="h-full w-full object-cover" /> : <BirdIcon size={22} />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">
                    {birdLabel(b)} <span className="font-normal text-muted">{b.sex === 'male' ? '♂' : b.sex === 'female' ? '♀' : ''}</span>
                  </div>
                  <div className="truncate text-xs text-muted">{[spName.get(b.speciesId), brName.get(b.breedId), gName.get(b.groupId)].filter(Boolean).join(' · ') || 'No species set'}</div>
                </div>
                <BirdStatusBadge s={b.status} />
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Empty icon={<BirdIcon size={32} />} title={ql ? 'No birds match' : 'No birds here'} text={bShow === 'active' && !ql ? 'Register birds you want to follow individually, such as breeders, show birds or pets.' : undefined} />
      )}
      {tab === 'groups' && d.groups.length > 0 && gShow === 'active' && (
        <p className="mt-4 text-center text-xs text-muted">
          <Badge>Tip</Badge> Open a group to record births, purchases, sales, deaths and transfers.
        </p>
      )}
      <Fab label={tab === 'groups' ? 'New group' : 'New bird'} onClick={() => nav(tab === 'groups' ? '/groups/new' : '/birds/new')} />
    </Page>
  )
}
