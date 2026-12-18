// Chronological history list for a bird or a group (lifecycle events, health, feeding,
// eggs), newest first. Count-changing entries can be deleted with confirmation.
import { Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { EVENT_LABELS, healthKind } from '../lib/constants'
import { fmtDate } from '../lib/date'
import { fmtQty, plural } from '../lib/format'
import { fmtMoney } from '../lib/money'
import { birdLabel } from '../lib/population'
import { deleteEvent, useData } from '../lib/store'
import { toast } from '../lib/toast'
import type { LifeEvent } from '../lib/types'
import { cx } from '../lib/util'
import { Button, Chip, confirmDialog } from './ui'

type Kind = 'all' | 'life' | 'health' | 'feeding' | 'eggs'
interface Row {
  key: string
  date: string
  at: string
  kind: Kind
  title: string
  sub: string
  delta?: number
  to?: string
  event?: LifeEvent
}

export function deltaText(e: LifeEvent) {
  const parts = []
  if (e.dFemale) parts.push(`${e.dFemale > 0 ? '+' : ''}${e.dFemale} ♀`)
  if (e.dMale) parts.push(`${e.dMale > 0 ? '+' : ''}${e.dMale} ♂`)
  if (e.dUnknown) parts.push(`${e.dUnknown > 0 ? '+' : ''}${e.dUnknown} unsexed`)
  return parts.join(', ')
}

export default function History({ birdId, groupId }: { birdId?: string; groupId?: string }) {
  const d = useData()
  const nav = useNavigate()
  const [kind, setKind] = useState<Kind>('all')
  const [limit, setLimit] = useState(30)
  const rows = useMemo(() => {
    const out: Row[] = []
    const gName = (id: string) => d.groups.find((g) => g.id === id)?.name ?? 'another group'
    const match = (r: { birdId?: string; groupId?: string }) => (birdId ? r.birdId === birdId : r.groupId === groupId)
    for (const e of d.events) {
      if (birdId ? e.birdId !== birdId : e.groupId !== groupId) continue
      let sub = [e.detail, e.notes].filter(Boolean).join(' · ')
      if (e.kind === 'transfer_in') sub = `From ${gName(e.otherGroupId)}${sub ? ' · ' + sub : ''}`
      if (e.kind === 'transfer_out') sub = `To ${gName(e.otherGroupId)}${sub ? ' · ' + sub : ''}`
      if (e.kind === 'joined' || e.kind === 'left') sub = `${e.kind === 'joined' ? 'Joined' : 'Left'} ${gName(e.groupId)}${sub ? ' · ' + sub : ''}`
      if (!birdId && e.birdId) sub = `${birdLabel(d.birds.find((b) => b.id === e.birdId))}${sub ? ' · ' + sub : ''}`
      if (e.amount !== null) sub = `${fmtMoney(e.amount, d.money.find((m) => m.id === e.moneyId)?.currency ?? 'IDR')}${sub ? ' · ' + sub : ''}`
      out.push({ key: 'e' + e.id, date: e.date, at: e.createdAt, kind: 'life', title: (e.kind === 'note' ? e.detail : EVENT_LABELS[e.kind]) + (deltaText(e) ? ` (${deltaText(e)})` : ''), sub: e.kind === 'note' ? e.notes : sub, event: e })
    }
    for (const h of d.health) if (match(h)) out.push({ key: 'h' + h.id, date: h.date, at: h.createdAt, kind: 'health', title: healthKind(h.kind) + (h.product ? `: ${h.product}` : ''), sub: [h.symptoms.join(', '), h.diagnosis && `${h.diagnosisBy === 'vet' ? 'Vet diagnosis' : 'Suspected'}: ${h.diagnosis}`, h.notes].filter(Boolean).join(' · '), to: `/health/${h.id}` })
    for (const f of d.feedings) if (match(f)) out.push({ key: 'f' + f.id, date: f.at.slice(0, 10), at: f.at, kind: 'feeding', title: `Fed ${fmtQty(f.qty, f.unit)} ${d.feedTypes.find((t) => t.id === f.feedTypeId)?.name ?? ''}`, sub: `${f.at.slice(11)}${f.notes ? ' · ' + f.notes : ''}`, to: `/feeding/${f.id}/edit` })
    for (const e of d.eggs) if (match(e)) out.push({ key: 'g' + e.id, date: e.date, at: e.createdAt, kind: 'eggs', title: `${plural(e.total, 'egg')} collected`, sub: e.notes, to: `/eggs/${e.id}/edit` })
    return out.sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at))
  }, [d, birdId, groupId])
  const shown = rows.filter((r) => kind === 'all' || r.kind === kind)

  const del = async (e: LifeEvent) => {
    const counted = e.dMale || e.dFemale || e.dUnknown
    const ok = await confirmDialog({
      title: 'Delete this history entry?',
      text: counted ? 'The group count will be recalculated without it.' + (e.moneyId ? ' The linked income record stays in Finances.' : '') : 'This cannot be undone.',
      confirm: 'Delete',
      danger: true,
    })
    if (!ok) return
    const err = await deleteEvent(e.id)
    toast(err || 'Entry deleted', err ? 'error' : 'ok')
  }

  return (
    <div>
      <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
        {(['all', 'life', 'health', 'feeding', 'eggs'] as Kind[]).map((k) => (
          <Chip key={k} active={kind === k} onClick={() => setKind(k)}>
            {{ all: 'All', life: 'Lifecycle', health: 'Health', feeding: 'Feeding', eggs: 'Eggs' }[k]}
          </Chip>
        ))}
      </div>
      {shown.length ? (
        <ol className="relative ml-2 border-l border-line">
          {shown.slice(0, limit).map((r) => (
            <li key={r.key} className="relative pb-4 pl-5">
              <span className={cx('absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full', r.kind === 'health' ? 'bg-danger' : r.kind === 'eggs' ? 'bg-amber' : r.kind === 'feeding' ? 'bg-upcoming' : 'bg-accent')} />
              <div className="flex items-start gap-2">
                <button type="button" disabled={!r.to} onClick={() => r.to && nav(r.to)} className="min-w-0 flex-1 text-left">
                  <div className="text-xs text-muted">{fmtDate(r.date)}</div>
                  <div className="text-[15px] font-medium">{r.title}</div>
                  {r.sub && <div className="line-clamp-2 text-sm text-muted">{r.sub}</div>}
                </button>
                {r.event && !['archived', 'restored'].includes(r.event.kind) && (
                  <button type="button" aria-label="Delete entry" onClick={() => del(r.event!)} className="flex h-9 w-9 items-center justify-center rounded-lg text-muted active:bg-surface-2">
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="py-4 text-center text-sm text-muted">No history yet.</p>
      )}
      {shown.length > limit && (
        <Button className="w-full" onClick={() => setLimit(limit + 50)}>
          Show more
        </Button>
      )}
    </div>
  )
}
