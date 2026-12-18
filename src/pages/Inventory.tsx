import { AlertTriangle, Package, Search } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Fab } from '../components/bits'
import { Badge, Card, Chip, Empty, Input, Page } from '../components/ui'
import { ITEM_CATEGORIES, itemCategory } from '../lib/constants'
import { daysBetween, fmtDate, todayISO } from '../lib/date'
import { fmtQty } from '../lib/format'
import { stockLevel, stockMap } from '../lib/inventory'
import { useData } from '../lib/store'
import type { ItemCategory } from '../lib/types'

export default function Inventory() {
  const d = useData()
  const nav = useNavigate()
  const [cat, setCat] = useState<ItemCategory | '' | 'low' | 'archived'>('')
  const [q, setQ] = useState('')
  const stock = stockMap(d.stock)
  const today = todayISO()
  const list = d.items
    .filter((i) => (cat === 'archived' ? i.archived : !i.archived))
    .filter((i) => (cat === 'low' ? stockLevel(i, stock.get(i.id) ?? 0) !== 'ok' : cat && cat !== 'archived' ? i.category === cat : true))
    .filter((i) => !q.trim() || [i.name, i.supplier, i.storage].some((x) => x.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => a.name.localeCompare(b.name))
  const low = d.items.filter((i) => !i.archived && stockLevel(i, stock.get(i.id) ?? 0) !== 'ok').length
  const used = ITEM_CATEGORIES.filter((c) => d.items.some((i) => i.category === c.value && !i.archived))
  return (
    <Page title="Inventory" subtitle="Feed, supplies and equipment" back>
      {d.items.length > 0 && (
        <>
          <div className="relative mb-3">
            <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search items" className="pl-10" aria-label="Search items" />
          </div>
          <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
            <Chip active={!cat} onClick={() => setCat('')}>All</Chip>
            {low > 0 && <Chip active={cat === 'low'} onClick={() => setCat('low')}><AlertTriangle size={14} /> Low stock ({low})</Chip>}
            {used.map((c) => <Chip key={c.value} active={cat === c.value} onClick={() => setCat(c.value)}>{c.label}</Chip>)}
            {d.items.some((i) => i.archived) && <Chip active={cat === 'archived'} onClick={() => setCat('archived')}>Archived</Chip>}
          </div>
        </>
      )}
      {list.length ? (
        <div className="space-y-2">
          {list.map((i) => {
            const qn = stock.get(i.id) ?? 0
            const lv = stockLevel(i, qn)
            const exp = i.expiry ? daysBetween(today, i.expiry) : null
            return (
              <Card key={i.id} onClick={() => nav(`/inventory/${i.id}`)}>
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-strong dark:text-accent"><Package size={20} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{i.name}</div>
                    <div className="truncate text-xs text-muted">
                      {itemCategory(i.category)}
                      {i.minStock !== null && ` · min ${fmtQty(i.minStock, i.unit)}`}
                      {exp !== null && exp <= 30 && <span className={exp < 0 ? 'text-danger' : 'text-warn'}> · {exp < 0 ? 'expired' : 'expires'} {fmtDate(i.expiry)}</span>}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`font-bold tabular-nums ${lv === 'negative' ? 'text-danger' : ''}`}>{fmtQty(qn, i.unit)}</div>
                    {lv !== 'ok' && <Badge tone={lv === 'low' ? 'warn' : 'danger'}>{lv === 'low' ? 'Low' : lv === 'out' ? 'Out' : 'Below zero'}</Badge>}
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      ) : (
        <Empty icon={<Package size={32} />} title={d.items.length ? 'No items here' : 'No inventory yet'} text={d.items.length ? undefined : 'Add feed, vitamins, cleaning supplies, incubation and feeding equipment, veterinary supplies and packaging. Set a minimum to get low-stock warnings.'} />
      )}
      <Fab label="Add item" onClick={() => nav('/inventory/new')} />
    </Page>
  )
}
