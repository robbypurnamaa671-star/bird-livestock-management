import { Archive, ArchiveRestore, Bird as BirdIcon, Egg, HeartPulse, MoreVertical, NotebookPen, Pencil, Plus, Trash2, Users, Utensils } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { BirdStatusBadge, KV } from '../components/bits'
import { LineChart } from '../components/charts'
import History from '../components/History'
import { ActionSheet, Badge, Button, Card, Empty, IconButton, Notice, Page, Section, Segmented, confirmDialog } from '../components/ui'
import { isActiveBird } from '../lib/constants'
import { addDays, fmtDate, fmtShort, todayISO } from '../lib/date'
import { fmtPct, plural } from '../lib/format'
import { fmtNum } from '../lib/num'
import { birdLabel, groupPop, populationOn } from '../lib/population'
import { eggTotals, productionRate } from '../lib/production'
import { openSheet } from '../lib/sheets'
import { archiveGroup, deleteGroup, restoreGroup, useData } from '../lib/store'
import { toast } from '../lib/toast'

export default function GroupDetail() {
  const { id = '' } = useParams()
  const d = useData()
  const nav = useNavigate()
  const g = d.groups.find((x) => x.id === id)
  const [menu, setMenu] = useState(false)
  const [tab, setTab] = useState<'history' | 'birds'>('history')
  const pop = useMemo(() => groupPop(d, id), [d, id])
  const trend = useMemo(() => {
    const t = todayISO()
    return Array.from({ length: 13 }, (_, i) => {
      const day = addDays(t, -7 * (12 - i))
      return { key: day, label: fmtShort(day), v: populationOn(d, day, id) }
    })
  }, [d, id])
  if (!g) return <Page title="Group" back="/livestock"><Empty title="Group not found" /></Page>
  const sp = d.species.find((s) => s.id === g.speciesId)
  const br = d.breeds.find((b) => b.id === g.breedId)
  const birds = d.birds.filter((b) => b.groupId === id)
  const live = birds.filter((b) => isActiveBird(b.status))
  const eggs = d.eggs.filter((e) => e.target === 'group' && e.groupId === id)
  const e30 = eggTotals(eggs, addDays(todayISO(), -29), todayISO())
  const rate = productionRate(eggs, addDays(todayISO(), -29), todayISO())
  const openHealth = d.health.filter((h) => (h.groupId === id) && !h.resolved && ['sick', 'watch', 'recovering'].includes(h.status))
  const archived = g.status === 'archived'

  const doArchive = async () => {
    const ok = await confirmDialog({
      title: 'Archive this group?',
      text: `${pop.head.total ? `The ${plural(pop.head.total, 'bird')} still counted in it will be closed off (no longer counted). ` : ''}${live.length ? `${plural(live.length, 'registered bird')} will leave the group but stay in your livestock. ` : ''}All history is kept and the group can be restored.`,
      confirm: 'Archive',
    })
    if (ok && (await archiveGroup(id))) toast('Group archived')
  }
  const doDelete = async () => {
    const hasHistory = d.events.some((e) => e.groupId === id) || d.feedings.some((f) => f.groupId === id) || d.eggs.some((e) => e.groupId === id) || d.health.some((h) => h.groupId === id)
    const ok = await confirmDialog({
      title: 'Delete this group permanently?',
      text: hasHistory
        ? 'This group has history. Its population history will be deleted, and its feeding, health, egg and money records will lose their link to it. Archiving keeps everything instead.'
        : 'This cannot be undone.',
      confirm: 'Delete permanently',
      danger: true,
    })
    if (ok && (await deleteGroup(id))) {
      toast('Group deleted')
      nav('/livestock', { replace: true })
    }
  }

  return (
    <Page
      title={g.name}
      subtitle={[sp?.name, br?.name].filter(Boolean).join(' · ')}
      back
      actions={
        <>
          <IconButton label="Edit group" onClick={() => nav(`/groups/${id}/edit`)}>
            <Pencil size={19} />
          </IconButton>
          <IconButton label="More actions" onClick={() => setMenu(true)}>
            <MoreVertical size={20} />
          </IconButton>
        </>
      }
    >
      {archived && <Notice tone="info" className="mb-4" icon={<Archive size={18} />}>This group is archived. Its records are kept for reports.</Notice>}
      <Card className="mb-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs text-muted">Population</div>
            <div className="text-4xl font-bold tabular-nums">{fmtNum(pop.all.total, 0)}</div>
            <div className="mt-1 text-sm text-muted">
              ♀ {pop.all.female} · ♂ {pop.all.male} · unsexed {pop.all.unknown}
            </div>
          </div>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent-strong dark:text-accent">
            <Users size={24} />
          </span>
        </div>
        {pop.reg.total > 0 && (
          <p className="mt-2 text-xs text-muted">
            {pop.head.total} counted by number + {pop.reg.total} registered individually
          </p>
        )}
        {!archived && (
          <Button variant="primary" className="mt-3 w-full" onClick={() => openSheet('movement', { groupId: id })}>
            Population change
          </Button>
        )}
        {trend.some((t) => t.v > 0) && (
          <div className="mt-4">
            <div className="mb-1 text-xs text-muted">Last 12 weeks</div>
            <LineChart points={trend} height={120} format={(n) => plural(n, 'bird')} ariaLabel="Population trend" />
          </div>
        )}
      </Card>

      {!archived && (
        <div className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4">
          <Button size="sm" icon={<Utensils size={16} />} onClick={() => nav(`/feeding/new?groupId=${id}`)}>Feeding</Button>
          <Button size="sm" icon={<Egg size={16} />} onClick={() => nav(`/eggs/new?groupId=${id}`)}>Eggs</Button>
          <Button size="sm" icon={<HeartPulse size={16} />} onClick={() => nav(`/health/new?groupId=${id}`)}>Health</Button>
          <Button size="sm" icon={<NotebookPen size={16} />} onClick={() => openSheet('activity', { groupId: id })}>Activity</Button>
          <Button size="sm" icon={<Plus size={16} />} onClick={() => nav(`/birds/new?groupId=${id}`)}>Register bird</Button>
        </div>
      )}

      {openHealth.length > 0 && (
        <Notice tone="warn" className="mb-4" icon={<HeartPulse size={18} />}>
          {plural(openHealth.length, 'open health record')} for this group.{' '}
          <button type="button" className="font-semibold underline" onClick={() => nav(`/health?groupId=${id}`)}>
            View
          </button>
        </Notice>
      )}

      {eggs.length > 0 && (
        <Section title="Eggs, last 30 days">
          <div className="grid grid-cols-3 gap-2">
            <Card className="p-3"><div className="text-xs text-muted">Total</div><div className="text-lg font-bold">{fmtNum(e30.total, 0)}</div></Card>
            <Card className="p-3"><div className="text-xs text-muted">Per day</div><div className="text-lg font-bold">{fmtNum(e30.avgPerDay, 1)}</div></Card>
            <Card className="p-3"><div className="text-xs text-muted">Lay rate</div><div className="text-lg font-bold">{fmtPct(rate.rate)}</div></Card>
          </div>
        </Section>
      )}

      <Section title="Details">
        <Card>
          <KV
            rows={[
              ['Purpose', g.purpose],
              ['Location', g.location],
              ['Started', g.startDate && fmtDate(g.startDate)],
              ['Notes', g.notes],
            ]}
          />
          {!g.purpose && !g.location && !g.startDate && !g.notes && <p className="text-sm text-muted">No details added.</p>}
        </Card>
      </Section>

      <Segmented
        className="mb-3"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'history', label: 'History' },
          { value: 'birds', label: `Registered birds (${live.length})` },
        ]}
      />
      {tab === 'history' ? (
        <History groupId={id} />
      ) : birds.length ? (
        <div className="space-y-2">
          {birds.map((b) => (
            <Card key={b.id} onClick={() => nav(`/birds/${b.id}`)} className="py-3">
              <div className="flex items-center gap-3">
                <BirdIcon size={18} className="text-muted" />
                <span className="min-w-0 flex-1 truncate">{birdLabel(b)} {b.sex === 'male' ? '♂' : b.sex === 'female' ? '♀' : ''}</span>
                <BirdStatusBadge s={b.status} />
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <p className="py-4 text-center text-sm text-muted">No birds registered individually in this group.</p>
      )}
      {d.breedingGroups.some((b) => b.groupId === id) && (
        <p className="mt-4 text-sm text-muted">
          <Badge tone="accent">Breeding</Badge> Linked breeding groups:{' '}
          {d.breedingGroups.filter((b) => b.groupId === id).map((b) => b.name).join(', ')}
        </p>
      )}

      <ActionSheet
        open={menu}
        onClose={() => setMenu(false)}
        title={g.name}
        actions={[
          archived
            ? { label: 'Restore group', icon: <ArchiveRestore size={20} />, onClick: async () => (await restoreGroup(id)) && toast('Group restored') }
            : { label: 'Archive group', icon: <Archive size={20} />, onClick: doArchive },
          { label: 'Delete group…', icon: <Trash2 size={20} />, danger: true, onClick: doDelete },
        ]}
      />
    </Page>
  )
}
