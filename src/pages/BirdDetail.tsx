import { ArchiveRestore, ArrowRightLeft, Bird as BirdIcon, Egg, HeartPulse, LogOut, MoreVertical, NotebookPen, Pencil, Scale, Tag, Trash2, Utensils } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { BirdStatusBadge, KV } from '../components/bits'
import { LineChart } from '../components/charts'
import History from '../components/History'
import { ActionSheet, Button, Card, Empty, IconButton, Notice, Page, Section, confirmDialog } from '../components/ui'
import { isActiveBird, SEXES } from '../lib/constants'
import { daysBetween, fmtDate, fmtShort, todayISO } from '../lib/date'
import { fmtWeight } from '../lib/format'
import { fmtMoney } from '../lib/money'
import { birdLabel } from '../lib/population'
import { openSheet } from '../lib/sheets'
import { deleteBird, restoreBird, useData, useSettings } from '../lib/store'
import { toast } from '../lib/toast'

export function ageText(hatch: string, until = todayISO()): string {
  const days = daysBetween(hatch, until)
  if (days < 0) return ''
  if (days < 14) return `${days} day${days === 1 ? '' : 's'}`
  if (days < 70) return `${Math.floor(days / 7)} weeks`
  const months = Math.floor(days / 30.44)
  if (months < 24) return `${months} months`
  const y = Math.floor(months / 12)
  const m = months % 12
  return `${y} year${y === 1 ? '' : 's'}${m ? ` ${m} mo` : ''}`
}

export default function BirdDetail() {
  const { id = '' } = useParams()
  const d = useData()
  const s = useSettings()
  const nav = useNavigate()
  const [menu, setMenu] = useState(false)
  const b = d.birds.find((x) => x.id === id)
  if (!b) return <Page title="Bird" back="/livestock?tab=birds"><Empty title="Bird not found" /></Page>
  const live = isActiveBird(b.status)
  const sp = d.species.find((x) => x.id === b.speciesId)
  const br = d.breeds.find((x) => x.id === b.breedId)
  const g = d.groups.find((x) => x.id === b.groupId)
  const mother = d.birds.find((x) => x.id === b.motherId)
  const father = d.birds.find((x) => x.id === b.fatherId)
  const offspring = d.birds.filter((x) => x.motherId === id || x.fatherId === id)
  const weights = d.events
    .filter((e) => e.birdId === id && e.kind === 'weight')
    .map((e) => ({ date: e.date, at: e.createdAt, g: parseFloat(e.detail) }))
    .filter((w) => Number.isFinite(w.g))
    .sort((a, z) => a.date.localeCompare(z.date) || a.at.localeCompare(z.at))
  const openHealth = d.health.filter((h) => h.birdId === id && !h.resolved && ['sick', 'watch', 'recovering'].includes(h.status))
  const breeding = d.breedingGroups.filter((x) => x.active && (x.maleIds.includes(id) || x.femaleIds.includes(id)))
  const exitEv = d.events.filter((e) => e.birdId === id && ['sold', 'died', 'culled', 'archived'].includes(e.kind)).sort((a, z) => z.date.localeCompare(a.date))[0]

  const doDelete = async () => {
    const ok = await confirmDialog({
      title: `Delete ${birdLabel(b)} permanently?`,
      text: 'Its profile and history are deleted. Health, feeding, egg and money records stay but lose the link to this bird. To keep everything, archive the bird instead.',
      confirm: 'Delete permanently',
      danger: true,
    })
    if (ok && (await deleteBird(id))) {
      toast('Bird deleted')
      nav('/livestock?tab=birds', { replace: true })
    }
  }

  return (
    <Page
      title={birdLabel(b)}
      subtitle={[sp?.name, br?.name].filter(Boolean).join(' · ')}
      back
      actions={
        <>
          <IconButton label="Edit bird" onClick={() => nav(`/birds/${id}/edit`)}>
            <Pencil size={19} />
          </IconButton>
          <IconButton label="More actions" onClick={() => setMenu(true)}>
            <MoreVertical size={20} />
          </IconButton>
        </>
      }
    >
      <Card className="mb-4">
        <div className="flex gap-4">
          <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-accent-soft text-accent-strong dark:text-accent">
            {b.photo ? <img src={b.photo} alt={`Photo of ${birdLabel(b)}`} className="h-full w-full object-cover" /> : <BirdIcon size={40} />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex flex-wrap gap-1.5">
              <BirdStatusBadge s={b.status} />
              {breeding.length > 0 && b.status !== 'breeding' && <span className="text-xs text-muted">in breeding group</span>}
            </div>
            <div className="text-sm text-muted">{SEXES.find((x) => x.value === b.sex)?.label}</div>
            <div className="text-sm">{b.hatchDate ? `Age ${ageText(b.hatchDate, live ? todayISO() : exitEv?.date)}` : b.ageEstimate ? `Age ${b.ageEstimate} (estimated)` : 'Age unknown'}</div>
            <div className="text-sm">Weight {fmtWeight(b.weight, s.weightUnit)}</div>
            {g && (
              <button type="button" onClick={() => nav(`/groups/${g.id}`)} className="mt-1 truncate text-sm font-medium text-accent-strong dark:text-accent">
                {g.name}
              </button>
            )}
          </div>
        </div>
        {!live && exitEv && (
          <p className="mt-3 text-sm text-muted">
            {b.status === 'sold' ? 'Sold' : b.status === 'archived' ? 'Archived' : 'Died'} on {fmtDate(exitEv.date)}
            {exitEv.amount !== null && ` for ${fmtMoney(exitEv.amount, s.currency)}`}
          </p>
        )}
      </Card>

      {live ? (
        <div className="mb-5 grid grid-cols-4 gap-2">
          {[
            { l: 'Weight', i: Scale, f: () => openSheet('weight', { birdId: id }) },
            { l: 'Status', i: Tag, f: () => openSheet('birdStatus', { birdId: id }) },
            { l: 'Move', i: ArrowRightLeft, f: () => openSheet('birdMove', { birdId: id }) },
            { l: 'Left flock', i: LogOut, f: () => openSheet('birdExit', { birdId: id }) },
            { l: 'Feeding', i: Utensils, f: () => nav(`/feeding/new?birdId=${id}`) },
            { l: 'Health', i: HeartPulse, f: () => nav(`/health/new?birdId=${id}`) },
            { l: 'Eggs', i: Egg, f: () => nav(`/eggs/new?birdId=${id}`) },
            { l: 'Activity', i: NotebookPen, f: () => openSheet('activity', { birdId: id }) },
          ].map(({ l, i: Icon, f }) => (
            <button key={l} type="button" onClick={f} className="flex flex-col items-center gap-1 rounded-2xl border border-line bg-surface py-2.5 text-[11px] font-medium active:bg-surface-2">
              <Icon size={19} className="text-accent-strong dark:text-accent" />
              {l}
            </button>
          ))}
        </div>
      ) : (
        <Button className="mb-5 w-full" icon={<ArchiveRestore size={18} />} onClick={async () => {
          const ok = await confirmDialog({ title: 'Return this bird to the live flock?', text: 'Use this to correct a mistake. The bird will count in the population again. A linked income record is not removed.', confirm: 'Restore' })
          if (ok && (await restoreBird(id))) toast('Bird restored')
        }}>
          Restore to live flock
        </Button>
      )}

      {openHealth.length > 0 && (
        <Notice tone="warn" className="mb-4" icon={<HeartPulse size={18} />}>
          Open health record: {openHealth.map((h) => h.symptoms[0] || h.condition || 'observation').join(', ')}.{' '}
          <button type="button" className="font-semibold underline" onClick={() => nav(`/health/${openHealth[0].id}`)}>
            Open
          </button>
        </Notice>
      )}

      {weights.length > 1 && (
        <Section title="Weight">
          <Card>
            <LineChart points={weights.map((w, i) => ({ key: String(i), label: fmtShort(w.date), v: s.weightUnit === 'kg' ? w.g / 1000 : w.g }))} format={(n) => `${n} ${s.weightUnit}`} ariaLabel="Weight history" height={140} />
          </Card>
        </Section>
      )}

      <Section title="Profile">
        <Card>
          <KV
            rows={[
              ['Hatch date', b.hatchDate && fmtDate(b.hatchDate)],
              ['Acquired', [b.acquiredOn && fmtDate(b.acquiredOn), b.acquiredFrom].filter(Boolean).join(' · ')],
              ['Purchase price', b.price !== null && fmtMoney(b.price, s.currency)],
              ['Color / description', b.color],
              ['Location', b.location],
              ['Mother', mother && <button type="button" className="text-accent-strong underline dark:text-accent" onClick={() => nav(`/birds/${mother.id}`)}>{birdLabel(mother)}</button>],
              ['Father', father && <button type="button" className="text-accent-strong underline dark:text-accent" onClick={() => nav(`/birds/${father.id}`)}>{birdLabel(father)}</button>],
              ['Hatched in batch', d.batches.find((x) => x.id === b.batchId)?.name],
              ['Breeding groups', breeding.map((x) => x.name).join(', ')],
              ['Notes', b.notes],
            ]}
          />
        </Card>
      </Section>

      {offspring.length > 0 && (
        <Section title={`Offspring (${offspring.length})`}>
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {offspring.map((o) => (
                <li key={o.id}>
                  <button type="button" onClick={() => nav(`/birds/${o.id}`)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                    <span className="flex-1 truncate">{birdLabel(o)}</span>
                    <BirdStatusBadge s={o.status} />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </Section>
      )}

      <Section title="History">
        <History birdId={id} />
      </Section>

      <ActionSheet open={menu} onClose={() => setMenu(false)} title={birdLabel(b)} actions={[{ label: 'Delete bird…', icon: <Trash2 size={20} />, danger: true, onClick: doDelete }]} />
    </Page>
  )
}
