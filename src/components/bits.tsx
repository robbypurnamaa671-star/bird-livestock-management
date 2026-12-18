// Domain-specific building blocks shared by many screens.
import { Camera, Plus, Trash2 } from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { birdStatus, isActiveBird } from '../lib/constants'
import { addDays, fmtDate, todayISO } from '../lib/date'
import { birdLabel } from '../lib/population'
import { useData, useSettings } from '../lib/store'
import type { TargetKind, BirdStatus } from '../lib/types'
import { cx } from '../lib/util'
import { Badge, Button, Input, Label, Segmented, Select } from './ui'

export function useDraft<T extends object>(initial: T | (() => T)) {
  const [v, setV] = useState<T>(initial)
  const set = (patch: Partial<T>) => setV((p) => ({ ...p, ...patch }))
  return [v, set, setV] as const
}

export function BirdStatusBadge({ s }: { s: BirdStatus }) {
  const st = birdStatus(s)
  return <Badge tone={st.tone}>{st.label}</Badge>
}

export function SpeciesSelect({ value, onChange, allowEmpty = true }: { value: string; onChange: (v: string) => void; allowEmpty?: boolean }) {
  const d = useData()
  return <Select value={value} onChange={onChange} options={[...(allowEmpty ? [{ value: '', label: 'Choose species' }] : []), ...d.species.map((s) => ({ value: s.id, label: s.name }))]} />
}

export function BreedSelect({ speciesId, value, onChange }: { speciesId: string; value: string; onChange: (v: string) => void }) {
  const d = useData()
  const list = d.breeds.filter((b) => b.speciesId === speciesId)
  return <Select value={value} onChange={onChange} options={[{ value: '', label: speciesId ? (list.length ? 'Not specified' : 'No breeds for this species yet') : 'Choose a species first' }, ...list.map((b) => ({ value: b.id, label: b.name }))]} />
}

export function GroupSelect({ value, onChange, empty = 'No group', includeArchived = false, exclude = '', ariaLabel }: { value: string; onChange: (v: string) => void; empty?: string; includeArchived?: boolean; exclude?: string; ariaLabel?: string }) {
  const d = useData()
  const list = d.groups.filter((g) => (includeArchived || g.status === 'active' || g.id === value) && g.id !== exclude)
  return <Select ariaLabel={ariaLabel} value={value} onChange={onChange} options={[{ value: '', label: empty }, ...list.map((g) => ({ value: g.id, label: g.name + (g.status === 'archived' ? ' (archived)' : '') }))]} />
}

export function BirdSelect({ value, onChange, empty = 'Choose a bird', filter, ariaLabel }: { value: string; onChange: (v: string) => void; empty?: string; ariaLabel?: string; filter?: (b: ReturnType<typeof useData>['birds'][number]) => boolean }) {
  const d = useData()
  const list = d.birds.filter((b) => b.id === value || ((filter ? filter(b) : true) && isActiveBird(b.status)))
  return <Select ariaLabel={ariaLabel} value={value} onChange={onChange} options={[{ value: '', label: empty }, ...list.map((b) => ({ value: b.id, label: birdLabel(b) + (b.sex !== 'unknown' ? ` (${b.sex === 'male' ? '♂' : '♀'})` : '') }))]} />
}

export function FeedTypeSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const d = useData()
  return <Select value={value} onChange={onChange} options={[{ value: '', label: 'Choose feed type' }, ...d.feedTypes.map((f) => ({ value: f.id, label: f.name }))]} />
}

/** Who a record is about: a group, an individual bird, or neither. */
export function TargetPicker({
  target, groupId, birdId, onChange, noneLabel = 'General', label = 'For',
}: {
  target: TargetKind
  groupId: string
  birdId: string
  onChange: (p: { target: TargetKind; groupId: string; birdId: string }) => void
  noneLabel?: string
  label?: string
}) {
  const d = useData()
  return (
    <Label label={label} group>
      <Segmented
        value={target}
        onChange={(t) => onChange({ target: t, groupId: t === 'group' ? groupId : '', birdId: t === 'bird' ? birdId : '' })}
        options={[
          { value: 'group', label: 'Group' },
          { value: 'bird', label: 'Single bird' },
          { value: 'none', label: noneLabel },
        ]}
      />
      {target === 'group' && (
        <div className="mt-2">
          {d.groups.some((g) => g.status === 'active') ? <GroupSelect ariaLabel="Group" value={groupId} onChange={(v) => onChange({ target, groupId: v, birdId: '' })} empty="Choose a group" /> : <p className="text-sm text-muted">No groups yet. Create one under Livestock.</p>}
        </div>
      )}
      {target === 'bird' && (
        <div className="mt-2">
          {d.birds.some((b) => isActiveBird(b.status)) ? <BirdSelect ariaLabel="Bird" value={birdId} onChange={(v) => onChange({ target, groupId: d.birds.find((b) => b.id === v)?.groupId ?? '', birdId: v })} /> : <p className="text-sm text-muted">No birds registered yet.</p>}
        </div>
      )}
    </Label>
  )
}

export function useTargetName() {
  const d = useData()
  return useMemo(() => {
    const g = new Map(d.groups.map((x) => [x.id, x.name]))
    const b = new Map(d.birds.map((x) => [x.id, birdLabel(x)]))
    const bg = new Map(d.breedingGroups.map((x) => [x.id, x.name]))
    return (r: { target: string; groupId: string; birdId: string; breedingGroupId?: string }) =>
      r.target === 'group' ? (g.get(r.groupId) ?? 'Removed group') : r.target === 'bird' ? (b.get(r.birdId) ?? 'Removed bird') : r.target === 'breeding' ? (bg.get(r.breedingGroupId ?? '') ?? 'Breeding group') : 'Whole farm'
  }, [d.groups, d.birds, d.breedingGroups])
}

/** Resize an image file to a small JPEG data URL so photos stay light in IndexedDB. */
function resizeImage(file: File, max = 640): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * s)
      c.height = Math.round(img.height * s)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      resolve(c.toDataURL('image/jpeg', 0.8))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('This image could not be read.'))
    }
    img.src = url
  })
}

export function PhotoPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const [err, setErr] = useState('')
  return (
    <div className="mb-4">
      <span className="mb-1.5 block text-sm font-medium">Photo (optional)</span>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => ref.current?.click()} className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-dashed border-line bg-surface-2 text-muted" aria-label={value ? 'Change photo' : 'Add photo'}>
          {value ? <img src={value} alt="" className="h-full w-full object-cover" /> : <Camera size={24} />}
        </button>
        <div className="flex flex-col gap-2">
          <Button size="sm" onClick={() => ref.current?.click()} icon={<Camera size={16} />}>
            {value ? 'Change photo' : 'Add photo'}
          </Button>
          {value && (
            <Button size="sm" variant="ghost" onClick={() => onChange('')} icon={<Trash2 size={16} />}>
              Remove
            </Button>
          )}
        </div>
      </div>
      {err && <p className="mt-1 text-xs text-danger">{err}</p>}
      <input
        ref={ref}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          try {
            setErr('')
            onChange(await resizeImage(f))
          } catch (x) {
            setErr((x as Error).message)
          }
        }}
      />
    </div>
  )
}

/** Floating add button, sits above the bottom navigation. */
export function Fab({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="fixed bottom-[calc(80px+var(--sab))] right-4 z-20 flex h-14 items-center gap-2 rounded-2xl bg-accent px-5 font-semibold text-accent-ink shadow-lg transition active:scale-95 sm:right-[max(1rem,calc(50vw-24rem+1rem))]">
      <Plus size={22} />
      <span className="text-[15px]">{label}</span>
    </button>
  )
}

export function KV({ rows }: { rows: [ReactNode, ReactNode][] }) {
  const shown = rows.filter(([, v]) => v !== '' && v !== null && v !== undefined && v !== false)
  if (!shown.length) return null
  return (
    <dl className="divide-y divide-line">
      {shown.map(([k, v], i) => (
        <div key={i} className="flex gap-3 py-2.5 text-sm">
          <dt className="w-36 shrink-0 text-muted">{k}</dt>
          <dd className="min-w-0 flex-1 whitespace-pre-wrap break-words">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

export function FormButtons({ onSave, onCancel, saving, label = 'Save', extra }: { onSave: () => void; onCancel: () => void; saving?: boolean; label?: string; extra?: ReactNode }) {
  return (
    <div className="mt-6 flex gap-2">
      <Button variant="ghost" className="flex-1" onClick={onCancel}>
        Cancel
      </Button>
      {extra}
      <Button variant="primary" className="flex-[2]" onClick={onSave} disabled={saving}>
        {saving ? 'Saving…' : label}
      </Button>
    </div>
  )
}

export function DateField({ label, value, onChange, max, min, hint, error }: { label: string; value: string; onChange: (v: string) => void; max?: string; min?: string; hint?: string; error?: string }) {
  return (
    <Label label={label} hint={hint}>
      <Input type="date" value={value} max={max} min={min} onChange={(e) => onChange(e.target.value)} className={cx(error && 'border-danger')} />
      {error && <span className="mt-1 block text-xs font-medium text-danger">{error}</span>}
    </Label>
  )
}

// ---------- period picker ----------

export type PeriodKey = '7d' | '30d' | 'month' | 'lastMonth' | '90d' | 'year' | 'all' | 'custom'
export interface Period {
  key: PeriodKey
  from: string
  to: string
}

export function periodFor(key: PeriodKey, custom?: { from: string; to: string }): Period {
  const t = todayISO()
  const y = +t.slice(0, 4)
  const m = +t.slice(5, 7)
  const pad = (n: number) => String(n).padStart(2, '0')
  const lastDay = (yy: number, mm: number) => new Date(yy, mm, 0).getDate()
  switch (key) {
    case '7d':
      return { key, from: addDays(t, -6), to: t }
    case '30d':
      return { key, from: addDays(t, -29), to: t }
    case '90d':
      return { key, from: addDays(t, -89), to: t }
    case 'month':
      return { key, from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(lastDay(y, m))}` }
    case 'lastMonth': {
      const yy = m === 1 ? y - 1 : y
      const mm = m === 1 ? 12 : m - 1
      return { key, from: `${yy}-${pad(mm)}-01`, to: `${yy}-${pad(mm)}-${pad(lastDay(yy, mm))}` }
    }
    case 'year':
      return { key, from: `${y}-01-01`, to: `${y}-12-31` }
    case 'all':
      return { key, from: '0000-01-01', to: '9999-12-31' }
    case 'custom':
      return { key, from: custom?.from || addDays(t, -29), to: custom?.to || t }
  }
}

export const PERIODS: { value: PeriodKey; label: string }[] = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'month', label: 'This month' },
  { value: 'lastMonth', label: 'Last month' },
  { value: '90d', label: 'Last 90 days' },
  { value: 'year', label: 'This year' },
  { value: 'all', label: 'All time' },
  { value: 'custom', label: 'Custom range' },
]

export function PeriodPicker({ value, onChange, options = PERIODS }: { value: Period; onChange: (p: Period) => void; options?: typeof PERIODS }) {
  return (
    <div>
      <Select value={value.key} onChange={(k) => onChange(periodFor(k, value))} options={options} />
      {value.key === 'custom' && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Input type="date" aria-label="From" value={value.from} max={value.to} onChange={(e) => e.target.value && onChange({ ...value, from: e.target.value })} />
          <Input type="date" aria-label="To" value={value.to} min={value.from} onChange={(e) => e.target.value && onChange({ ...value, to: e.target.value })} />
        </div>
      )}
    </div>
  )
}

export const periodText = (p: Period) => (p.key === 'all' ? 'All time' : `${fmtDate(p.from)} – ${fmtDate(p.to)}`)

export function useCurrency() {
  return useSettings().currency
}
