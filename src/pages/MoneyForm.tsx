import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { DateField, FormButtons, TargetPicker, useDraft } from '../components/bits'
import { Button, Empty, FieldError, Input, Label, NumberInput, Notice, Page, Segmented, Select, TextArea, confirmDialog } from '../components/ui'
import { CURRENCIES, EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYMENT_METHODS } from '../lib/constants'
import { todayISO } from '../lib/date'
import { confirmNotDuplicate } from '../lib/guards'
import { currencyDigits } from '../lib/money'
import { parseNum, round } from '../lib/num'
import { deleteMoney, saveMoney, useData, useSettings } from '../lib/store'
import { toast } from '../lib/toast'
import type { Money, MoneyType } from '../lib/types'

export default function MoneyForm() {
  const { id } = useParams()
  const [sp] = useSearchParams()
  const d = useData()
  const s = useSettings()
  const nav = useNavigate()
  const existing = id ? d.money.find((m) => m.id === id) : undefined
  const [v, set] = useDraft<Money>(() => {
    if (existing) return existing
    const type = (sp.get('type') === 'income' ? 'income' : 'expense') as MoneyType
    return { id: '', type, category: type === 'income' ? 'Egg sales' : 'Feed', amount: 0, currency: s.currency, date: todayISO(), description: '', qty: null, party: '', method: '', target: 'none', groupId: sp.get('groupId') ?? '', birdId: '', linkId: '', notes: '', createdAt: '', updatedAt: '' }
  })
  const [raw, setRaw] = useDraft({ amount: existing ? String(existing.amount) : '', qty: existing?.qty != null ? String(existing.qty) : '' })
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  if (id && !existing) return <Page title="Transaction" back><Empty title="Record not found" /></Page>
  const cats = v.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES
  const linkedStock = existing ? d.stock.find((x) => x.moneyId === existing.id) : undefined
  const linkedEvent = existing ? d.events.find((x) => x.moneyId === existing.id) : undefined
  const digits = currencyDigits(v.currency)

  const save = async () => {
    const e: Record<string, string> = {}
    const a = parseNum(raw.amount)
    if (a === null || Number.isNaN(a) || a <= 0) e.amount = 'Enter an amount greater than zero.'
    else if (round(a, digits) !== a) e.amount = digits === 0 ? `${v.currency} amounts have no decimals.` : `Use at most ${digits} decimals.`
    const q = parseNum(raw.qty)
    if (q !== null && (Number.isNaN(q) || q < 0)) e.qty = 'Enter a valid quantity.'
    if (!v.category.trim()) e.category = 'Choose a category.'
    if (v.date > todayISO()) e.date = 'The date cannot be in the future.'
    if (v.target === 'group' && !v.groupId) e.target = 'Choose a group.'
    if (v.target === 'bird' && !v.birdId) e.target = 'Choose a bird.'
    setErrs(e)
    if (Object.keys(e).length) return
    const rec: Money = { ...v, amount: a!, qty: q, description: v.description.trim() }
    if (!(await confirmNotDuplicate(rec))) return
    setSaving(true)
    const ok = await saveMoney(rec)
    setSaving(false)
    if (ok) {
      toast(existing ? 'Record updated' : v.type === 'income' ? 'Income recorded' : 'Expense recorded')
      nav(-1)
    }
  }
  const del = async () => {
    const ok = await confirmDialog({ title: 'Delete this record?', text: linkedStock ? 'The stock purchase it came from stays in Inventory.' : linkedEvent ? 'The sale stays in the bird or group history.' : undefined, confirm: 'Delete', danger: true })
    if (ok && (await deleteMoney(existing!.id))) {
      toast('Record deleted')
      nav(-1)
    }
  }

  return (
    <Page title={existing ? 'Edit record' : v.type === 'income' ? 'New income' : 'New expense'} back>
      {!existing && (
        <Segmented className="mb-4" value={v.type} onChange={(type) => set({ type, category: type === 'income' ? 'Egg sales' : 'Feed' })} options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }]} />
      )}
      {(linkedStock || linkedEvent) && <Notice className="mb-4">{linkedStock ? 'Created from an inventory purchase. Edit the purchase to keep both in step.' : 'Created from a recorded sale.'}</Notice>}
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Label label="Amount">
          <NumberInput value={raw.amount} onChange={(amount) => setRaw({ amount })} invalid={!!errs.amount} />
        </Label>
        <Label label="Currency">
          <Select value={v.currency} onChange={(currency) => set({ currency })} options={[...new Set([v.currency, s.currency, ...CURRENCIES.map((c) => c.code)])].map((c) => ({ value: c, label: c }))} className="w-24" />
        </Label>
      </div>
      <FieldError msg={errs.amount} />
      {v.currency !== s.currency && <p className="-mt-2 mb-4 text-xs text-warn">This record is in {v.currency}. Totals in {s.currency} will list it separately; amounts are never converted.</p>}
      <Label label="Category">
        <Select value={cats.includes(v.category) ? v.category : 'Other'} onChange={(category) => set({ category })} options={cats.map((c) => ({ value: c, label: c }))} />
        <FieldError msg={errs.category} />
      </Label>
      <DateField label="Date" value={v.date} max={todayISO()} onChange={(date) => set({ date })} error={errs.date} />
      <Label label="Description">
        <Input value={v.description} onChange={(e) => set({ description: e.target.value })} placeholder={v.type === 'income' ? 'e.g. 10 trays of eggs' : 'e.g. 2 sacks layer feed'} maxLength={200} />
      </Label>
      <div className="grid grid-cols-2 gap-2">
        <Label label="Quantity (optional)">
          <NumberInput value={raw.qty} onChange={(qty) => setRaw({ qty })} invalid={!!errs.qty} />
        </Label>
        <Label label={v.type === 'income' ? 'Buyer (optional)' : 'Supplier (optional)'}>
          <Input value={v.party} onChange={(e) => set({ party: e.target.value })} maxLength={200} />
        </Label>
      </div>
      <FieldError msg={errs.qty} />
      <Label label="Payment method (optional)">
        <Select value={v.method} onChange={(method) => set({ method })} options={[{ value: '', label: 'Not specified' }, ...PAYMENT_METHODS.map((m) => ({ value: m, label: m }))]} />
      </Label>
      <TargetPicker target={v.target} groupId={v.groupId} birdId={v.birdId} onChange={set} label="Related to (optional)" noneLabel="Whole farm" />
      <FieldError msg={errs.target} />
      <Label label="Notes">
        <TextArea value={v.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={2000} />
      </Label>
      <FormButtons onSave={save} onCancel={() => nav(-1)} saving={saving} label={existing ? 'Save changes' : 'Save'} />
      {existing && <Button variant="danger" className="mt-3 w-full" icon={<Trash2 size={17} />} onClick={del}>Delete record</Button>}
    </Page>
  )
}
