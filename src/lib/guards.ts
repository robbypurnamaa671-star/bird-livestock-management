// Confirmation guards shared by forms: stock going below zero, duplicate money records,
// a second egg record for the same source and day.
import { confirmDialog } from '../components/ui'
import { fmtQty } from './format'
import { convert, onHand } from './inventory'
import { fmtMoney, findDuplicate } from './money'
import { getData } from './store'
import type { Money, Unit } from './types'

/**
 * Before using `qty unit` of an item: if stock would go negative, ask first.
 * `previous` is the quantity (in the item's unit) already taken by the record being edited.
 */
export async function confirmStockUse(itemId: string, qty: number, unit: Unit, excludeMoveId = ''): Promise<boolean> {
  const d = getData()
  const item = d.items.find((i) => i.id === itemId)
  if (!item) return true
  const need = convert(qty, unit, item.unit)
  if (need === null) return true
  const have = onHand(d.stock, itemId, excludeMoveId)
  if (have - need >= 0) return true
  return confirmDialog({
    title: 'Not enough in stock',
    text: `${item.name}: ${fmtQty(have, item.unit)} recorded in stock, this uses ${fmtQty(need, item.unit)}. Saving will make the stock negative (${fmtQty(have - need, item.unit)}). Save anyway? You can correct the stock later in Inventory.`,
    confirm: 'Save anyway',
    danger: true,
  })
}

export async function confirmNotDuplicate(m: Money): Promise<boolean> {
  const dup = findDuplicate(getData().money, m)
  if (!dup) return true
  return confirmDialog({
    title: 'Possible duplicate',
    text: `There is already ${dup.type === 'income' ? 'an income' : 'an expense'} record of ${fmtMoney(dup.amount, dup.currency)} for “${dup.category}${dup.description ? ' · ' + dup.description : ''}” on the same date. Save another one?`,
    confirm: 'Save anyway',
  })
}
