// Stock levels and unit conversion. Stock on hand = sum of an item's stock movements.
import { round } from './num'
import type { Item, StockMove, Unit } from './types'

const FAMILY: Record<Unit, { fam: string; f: number }> = {
  g: { fam: 'mass', f: 1 },
  kg: { fam: 'mass', f: 1000 },
  ml: { fam: 'vol', f: 1 },
  L: { fam: 'vol', f: 1000 },
  pcs: { fam: 'pcs', f: 1 },
  sack: { fam: 'sack', f: 1 },
  pack: { fam: 'pack', f: 1 },
  dose: { fam: 'dose', f: 1 },
}

export const compatible = (a: Unit, b: Unit) => FAMILY[a].fam === FAMILY[b].fam

/** Convert a quantity between compatible units (g↔kg, ml↔L). Returns null when incompatible. */
export function convert(qty: number, from: Unit, to: Unit): number | null {
  if (!compatible(from, to)) return null
  return round((qty * FAMILY[from].f) / FAMILY[to].f, 6)
}

/** Units a record linked to this item may use. */
export const unitsFor = (u: Unit): Unit[] => (Object.keys(FAMILY) as Unit[]).filter((x) => compatible(x, u))

export function onHand(stock: StockMove[], itemId: string, excludeId = ''): number {
  let n = 0
  for (const s of stock) if (s.itemId === itemId && s.id !== excludeId) n += s.qty
  return round(n, 6)
}

export function stockMap(stock: StockMove[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const s of stock) m.set(s.itemId, (m.get(s.itemId) ?? 0) + s.qty)
  for (const [k, v] of m) m.set(k, round(v, 6))
  return m
}

export type StockLevel = 'ok' | 'low' | 'out' | 'negative'
export function stockLevel(item: Item, qty: number): StockLevel {
  if (qty < 0) return 'negative'
  if (qty === 0) return 'out'
  if (item.minStock !== null && qty <= item.minStock) return 'low'
  return 'ok'
}

/** Average cost per unit from recorded purchases (null when no priced purchases). */
export function avgCost(stock: StockMove[], itemId: string): number | null {
  let q = 0
  let c = 0
  for (const s of stock) if (s.itemId === itemId && s.kind === 'purchase' && s.cost !== null && s.qty > 0) {
    q += s.qty
    c += s.cost
  }
  return q > 0 ? c / q : null
}
