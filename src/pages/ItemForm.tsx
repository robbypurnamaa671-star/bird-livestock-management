import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { DateField, FeedTypeSelect, FormButtons, useDraft } from '../components/bits'
import { Empty, FieldError, Input, Label, NumberInput, Page, Select, TextArea } from '../components/ui'
import { ITEM_CATEGORIES, UNITS } from '../lib/constants'
import { todayISO } from '../lib/date'
import { parseNum } from '../lib/num'
import { saveItem, useData } from '../lib/store'
import { toast } from '../lib/toast'
import type { Item, ItemCategory, Unit } from '../lib/types'

export default function ItemForm() {
  const { id } = useParams()
  const [sp] = useSearchParams()
  const d = useData()
  const nav = useNavigate()
  const existing = id ? d.items.find((i) => i.id === id) : undefined
  const [v, set] = useDraft<Item>(() => existing ?? { id: '', name: '', category: (sp.get('category') as ItemCategory) || 'feed', feedTypeId: '', unit: 'kg', minStock: null, supplier: '', storage: '', expiry: '', archived: false, notes: '', createdAt: '', updatedAt: '' })
  const [raw, setRaw] = useDraft({ opening: '', min: existing?.minStock != null ? String(existing.minStock) : '' })
  const [errs, setErrs] = useState<Record<string, string>>({})
  if (id && !existing) return <Page title="Item" back><Empty title="Item not found" /></Page>
  const hasMoves = existing ? d.stock.some((s) => s.itemId === existing.id) : false

  const save = async () => {
    const e: Record<string, string> = {}
    if (!v.name.trim()) e.name = 'Enter a name.'
    else if (d.items.some((i) => i.id !== v.id && !i.archived && i.name.trim().toLowerCase() === v.name.trim().toLowerCase())) e.name = 'An item with this name already exists.'
    const o = parseNum(raw.opening)
    if (o !== null && (Number.isNaN(o) || o < 0)) e.opening = 'Enter a valid quantity.'
    const m = parseNum(raw.min)
    if (m !== null && (Number.isNaN(m) || m < 0)) e.min = 'Enter a valid quantity.'
    setErrs(e)
    if (Object.keys(e).length) return
    const rec = await saveItem({ ...v, name: v.name.trim(), minStock: m, feedTypeId: v.category === 'feed' ? v.feedTypeId : '' }, existing ? undefined : o ? { qty: o, date: todayISO() } : undefined)
    if (rec) {
      toast(existing ? 'Item updated' : 'Item added')
      if (existing) nav(-1)
      else nav(`/inventory/${rec.id}`, { replace: true })
    }
  }
  return (
    <Page title={existing ? 'Edit item' : 'New inventory item'} back>
      <Label label="Name">
        <Input value={v.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Layer pellets 50 kg" maxLength={80} />
        <FieldError msg={errs.name} />
      </Label>
      <Label label="Category">
        <Select value={v.category} onChange={(category) => set({ category })} options={ITEM_CATEGORIES} />
      </Label>
      {v.category === 'feed' && (
        <Label label="Feed type" hint="Used to fill in feeding records.">
          <FeedTypeSelect value={v.feedTypeId} onChange={(feedTypeId) => set({ feedTypeId })} />
        </Label>
      )}
      <Label label="Stock unit" hint={hasMoves ? 'The unit cannot change once stock has been recorded, so quantities stay correct.' : 'Feeding records in g or kg (or ml / L) are converted to this unit.'}>
        <Select value={v.unit} onChange={(unit) => !hasMoves && set({ unit: unit as Unit })} options={UNITS.filter((u) => !hasMoves || u.value === v.unit)} />
      </Label>
      {!existing && (
        <Label label="Quantity in stock now" hint="Recorded as opening stock. To record a purchase with its price, use “Purchase” on the item page.">
          <NumberInput value={raw.opening} onChange={(opening) => setRaw({ opening })} unit={v.unit} invalid={!!errs.opening} />
          <FieldError msg={errs.opening} />
        </Label>
      )}
      <Label label="Minimum stock level (optional)" hint="You get a low-stock warning at or below this amount.">
        <NumberInput value={raw.min} onChange={(min) => setRaw({ min })} unit={v.unit} invalid={!!errs.min} />
        <FieldError msg={errs.min} />
      </Label>
      <Label label="Supplier">
        <Input value={v.supplier} onChange={(e) => set({ supplier: e.target.value })} maxLength={200} />
      </Label>
      <Label label="Storage location">
        <Input value={v.storage} onChange={(e) => set({ storage: e.target.value })} maxLength={200} />
      </Label>
      <DateField label="Expiry date (optional)" value={v.expiry} onChange={(expiry) => set({ expiry })} />
      <Label label="Notes">
        <TextArea value={v.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={2000} />
      </Label>
      <FormButtons onSave={save} onCancel={() => nav(-1)} label={existing ? 'Save changes' : 'Add item'} />
    </Page>
  )
}
