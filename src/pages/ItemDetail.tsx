import { Archive, ArchiveRestore, Minus, MoreVertical, Pencil, Plus, Scale, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { DateField, KV } from '../components/bits'
import { ActionSheet, Badge, Button, Card, Empty, FieldError, IconButton, Input, Label, NumberInput, Notice, Page, Section, Select, Sheet, TextArea, Toggle, confirmDialog } from '../components/ui'
import { itemCategory, PAYMENT_METHODS, STOCK_KINDS } from '../lib/constants'
import { daysBetween, fmtDate, todayISO } from '../lib/date'
import { fmtQty } from '../lib/format'
import { avgCost, onHand, stockLevel } from '../lib/inventory'
import { fmtMoney } from '../lib/money'
import { parseNum, round } from '../lib/num'
import { deleteItem, deleteStock, saveItem, saveStock, useData, useSettings } from '../lib/store'
import { toast } from '../lib/toast'
import type { StockMove } from '../lib/types'
import { cx } from '../lib/util'

type Mode = 'purchase' | 'usage' | 'adjust'

export default function ItemDetail() {
  const { id = '' } = useParams()
  const d = useData()
  const s = useSettings()
  const nav = useNavigate()
  const [mode, setMode] = useState<Mode | null>(null)
  const [edit, setEdit] = useState<StockMove | null>(null)
  const [menu, setMenu] = useState(false)
  const [limit, setLimit] = useState(30)
  const item = d.items.find((i) => i.id === id)
  if (!item) return <Page title="Item" back="/inventory"><Empty title="Item not found" /></Page>
  const qty = onHand(d.stock, id)
  const lv = stockLevel(item, qty)
  const moves = d.stock.filter((m) => m.itemId === id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  const avg = avgCost(d.stock, id)
  const exp = item.expiry ? daysBetween(todayISO(), item.expiry) : null
  const used30 = -d.stock.filter((m) => m.itemId === id && (m.kind === 'usage' || m.kind === 'feeding') && daysBetween(m.date, todayISO()) < 30).reduce((n, m) => n + m.qty, 0)

  const delMove = async (m: StockMove) => {
    if (m.feedingId) return toast('This entry belongs to a feeding record. Edit or delete the feeding instead.', 'error')
    let also = false
    if (m.moneyId) also = await confirmDialog({ title: 'Also delete the linked expense?', text: 'This purchase was also recorded as an expense in Finances.', confirm: 'Delete both' })
    if (!(await confirmDialog({ title: 'Delete this stock entry?', text: `${STOCK_KINDS[m.kind]} of ${fmtQty(Math.abs(m.qty), item.unit)} on ${fmtDate(m.date)}. The stock level is recalculated.`, confirm: 'Delete', danger: true }))) return
    if (await deleteStock(m.id, also)) toast('Entry deleted')
  }

  return (
    <Page
      title={item.name}
      subtitle={itemCategory(item.category)}
      back
      actions={
        <>
          <IconButton label="Edit item" onClick={() => nav(`/inventory/${id}/edit`)}><Pencil size={19} /></IconButton>
          <IconButton label="More actions" onClick={() => setMenu(true)}><MoreVertical size={20} /></IconButton>
        </>
      }
    >
      <Card className="mb-4">
        <div className="text-xs text-muted">In stock</div>
        <div className={cx('text-4xl font-bold tabular-nums', lv === 'negative' && 'text-danger')}>{fmtQty(qty, item.unit)}</div>
        <div className="mt-1 flex flex-wrap gap-2">
          {lv !== 'ok' && <Badge tone={lv === 'low' ? 'warn' : 'danger'}>{lv === 'low' ? 'Low stock' : lv === 'out' ? 'Out of stock' : 'Below zero: correct the count'}</Badge>}
          {item.archived && <Badge>Archived</Badge>}
        </div>
        {used30 > 0 && <p className="mt-2 text-sm text-muted">Used in the last 30 days: {fmtQty(round(used30, 3), item.unit)}{qty > 0 ? ` · lasts about ${Math.floor(qty / (used30 / 30))} more days at this rate` : ''}</p>}
        <div className="mt-4 grid grid-cols-3 gap-2">
          <Button size="sm" variant="primary" icon={<Plus size={16} />} onClick={() => setMode('purchase')}>Purchase</Button>
          <Button size="sm" icon={<Minus size={16} />} onClick={() => setMode('usage')}>Usage</Button>
          <Button size="sm" icon={<Scale size={16} />} onClick={() => setMode('adjust')}>Count</Button>
        </div>
      </Card>
      {exp !== null && exp <= 30 && <Notice tone={exp < 0 ? 'danger' : 'warn'} className="mb-4">{exp < 0 ? `Expired on ${fmtDate(item.expiry)}.` : `Expires ${fmtDate(item.expiry)}.`}</Notice>}
      <Section title="Details">
        <Card>
          <KV rows={[
            ['Minimum stock', item.minStock !== null && fmtQty(item.minStock, item.unit)],
            ['Feed type', d.feedTypes.find((f) => f.id === item.feedTypeId)?.name],
            ['Average purchase cost', avg !== null && `${fmtMoney(avg, s.currency)} per ${item.unit}`],
            ['Supplier', item.supplier],
            ['Storage', item.storage],
            ['Expiry', item.expiry && fmtDate(item.expiry)],
            ['Notes', item.notes],
          ]} />
          {item.minStock === null && !item.supplier && !item.storage && !item.notes && avg === null && <p className="text-sm text-muted">Set a minimum stock level to get low-stock warnings.</p>}
        </Card>
      </Section>
      <Section title="Stock history">
        {moves.length ? (
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {moves.slice(0, limit).map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => (m.feedingId ? nav(`/feeding/${m.feedingId}/edit`) : setEdit(m))}>
                    <span className="block text-[15px]">{STOCK_KINDS[m.kind]}</span>
                    <span className="block truncate text-xs text-muted">{fmtDate(m.date)}{m.cost !== null && ` · ${fmtMoney(m.cost, s.currency)}`}{m.supplier && ` · ${m.supplier}`}{m.notes && ` · ${m.notes}`}{m.moneyId && ' · in Finances'}</span>
                  </button>
                  <span className={cx('font-semibold tabular-nums', m.qty < 0 ? 'text-danger' : 'text-good')}>{m.qty > 0 ? '+' : ''}{fmtQty(m.qty, item.unit)}</span>
                  {!m.feedingId && (
                    <button type="button" aria-label="Delete stock entry" onClick={() => delMove(m)} className="flex h-9 w-9 items-center justify-center text-muted"><Trash2 size={16} /></button>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <p className="text-sm text-muted">No stock recorded yet.</p>
        )}
        {moves.length > limit && <Button className="mt-3 w-full" onClick={() => setLimit(limit + 50)}>Show more</Button>}
      </Section>
      {(mode || edit) && <StockSheet itemId={id} mode={edit ? (edit.kind === 'purchase' ? 'purchase' : edit.kind === 'adjust' || edit.kind === 'opening' ? 'adjust' : 'usage') : mode!} existing={edit} onClose={() => { setMode(null); setEdit(null) }} />}
      <ActionSheet
        open={menu}
        onClose={() => setMenu(false)}
        title={item.name}
        actions={[
          item.archived
            ? { label: 'Restore item', icon: <ArchiveRestore size={20} />, onClick: async () => (await saveItem({ ...item, archived: false })) && toast('Item restored') }
            : { label: 'Archive item', icon: <Archive size={20} />, onClick: async () => (await saveItem({ ...item, archived: true })) && toast('Item archived') },
          { label: 'Delete item…', icon: <Trash2 size={20} />, danger: true, onClick: async () => {
            if (await confirmDialog({ title: 'Delete this item?', text: 'Its stock history is deleted. Feeding records and expenses are kept but no longer linked. Archive it instead to keep the history.', confirm: 'Delete', danger: true })) {
              await deleteItem(id)
              toast('Item deleted')
              nav('/inventory', { replace: true })
            }
          } },
        ]}
      />
    </Page>
  )
}

function StockSheet({ itemId, mode, existing, onClose }: { itemId: string; mode: Mode; existing: StockMove | null; onClose: () => void }) {
  const d = useData()
  const s = useSettings()
  const item = d.items.find((i) => i.id === itemId)!
  const current = onHand(d.stock, itemId, existing?.id)
  const linked = existing?.moneyId ? d.money.find((m) => m.id === existing.moneyId) : undefined
  const [date, setDate] = useState(existing?.date ?? todayISO())
  const [q, setQ] = useState(existing ? String(mode === 'adjust' ? round(current + existing.qty, 6) : Math.abs(existing.qty)) : '')
  const [cost, setCost] = useState(existing?.cost != null ? String(existing.cost) : '')
  const [supplier, setSupplier] = useState(existing?.supplier ?? item.supplier)
  const [notes, setNotes] = useState(existing?.notes ?? '')
  const [expense, setExpense] = useState(existing ? !!existing.moneyId : true)
  const [method, setMethod] = useState(linked?.method ?? 'Cash')
  const [err, setErr] = useState('')
  const save = async () => {
    const n = parseNum(q)
    if (n === null || Number.isNaN(n) || n < 0 || (mode !== 'adjust' && n === 0)) return setErr(mode === 'adjust' ? 'Enter the quantity you counted.' : 'Enter a quantity.')
    const c = parseNum(cost)
    if (c !== null && (Number.isNaN(c) || c < 0)) return setErr('Enter a valid cost.')
    if (date > todayISO()) return setErr('The date cannot be in the future.')
    let delta = mode === 'purchase' ? n : mode === 'usage' ? -n : round(n - current, 6)
    if (mode === 'adjust' && delta === 0 && !existing) return setErr('The count matches the recorded stock; nothing to correct.')
    if (mode === 'usage' && current - n < 0) {
      const ok = await confirmDialog({ title: 'Not enough in stock', text: `Only ${fmtQty(current, item.unit)} recorded. Saving makes the stock negative (${fmtQty(current - n, item.unit)}). Save anyway?`, confirm: 'Save anyway', danger: true })
      if (!ok) return
    }
    delta = round(delta, 6)
    const rec: StockMove = {
      id: existing?.id ?? '', itemId, date, kind: mode === 'adjust' ? (existing?.kind === 'opening' ? 'opening' : 'adjust') : mode, qty: delta, cost: mode === 'purchase' ? c : null, supplier: mode === 'purchase' ? supplier : '', feedingId: '', moneyId: existing?.moneyId ?? '', notes, createdAt: existing?.createdAt ?? '', updatedAt: '',
    }
    if (await saveStock(rec, { expense: mode === 'purchase' && expense && !!c, method })) {
      toast(mode === 'purchase' ? 'Purchase recorded' : mode === 'usage' ? 'Usage recorded' : 'Stock corrected')
      onClose()
    }
  }
  return (
    <Sheet open onClose={onClose} title={`${mode === 'purchase' ? 'Purchase' : mode === 'usage' ? 'Usage' : 'Stock count'} · ${item.name}`} footer={<><Button variant="ghost" className="flex-1" onClick={onClose}>Cancel</Button><Button variant="primary" className="flex-[2]" onClick={save}>Save</Button></>}>
      <DateField label="Date" value={date} max={todayISO()} onChange={setDate} />
      <Label label={mode === 'adjust' ? 'Quantity counted in stock' : 'Quantity'} hint={mode === 'adjust' ? `Recorded now: ${fmtQty(current, item.unit)}. The difference is saved as a correction.` : `In stock: ${fmtQty(current, item.unit)}`}>
        <NumberInput value={q} onChange={setQ} unit={item.unit} invalid={!!err} />
      </Label>
      {mode === 'purchase' && (
        <>
          <Label label="Total price paid (optional)">
            <NumberInput value={cost} onChange={setCost} unit={s.currency} />
          </Label>
          <Label label="Supplier">
            <Input value={supplier} onChange={(e) => setSupplier(e.target.value)} maxLength={200} />
          </Label>
          <Toggle checked={expense} onChange={setExpense} label="Also record as an expense" hint={cost ? 'One linked expense in Finances, updated if you edit this purchase.' : 'Needs a price.'} />
          {expense && cost && (
            <Label label="Payment method">
              <Select value={method} onChange={setMethod} options={PAYMENT_METHODS.map((m) => ({ value: m, label: m }))} />
            </Label>
          )}
        </>
      )}
      <Label label="Notes">
        <TextArea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} rows={2} />
      </Label>
      <FieldError msg={err} />
    </Sheet>
  )
}
