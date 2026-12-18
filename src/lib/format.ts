import { fmtNum, round } from './num'
import type { Settings, Unit } from './types'

/** Bird weights are stored in grams and shown in the unit chosen in Settings. */
export function fmtWeight(g: number | null | undefined, u: Settings['weightUnit']): string {
  if (g === null || g === undefined) return '—'
  return u === 'kg' ? `${fmtNum(g / 1000, 3)} kg` : `${fmtNum(g, 0)} g`
}
export const weightToInput = (g: number | null, u: Settings['weightUnit']) => (g === null ? '' : String(u === 'kg' ? round(g / 1000, 3) : g))
export const inputToGrams = (v: number, u: Settings['weightUnit']) => (u === 'kg' ? round(v * 1000, 1) : v)

export const fmtQty = (n: number | null | undefined, unit: Unit | string) => (n === null || n === undefined ? '—' : `${fmtNum(n, 3)} ${unit}`)

export const plural = (n: number, one: string, many = one + 's') => `${fmtNum(n, 0)} ${n === 1 ? one : many}`

export const fmtPct = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${fmtNum(n, 1)}%`)
