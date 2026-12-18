// Number parsing and formatting. Inputs accept both "7.2" and "7,2".

const fmtCache = new Map<number, Intl.NumberFormat>()
function nf(dec: number) {
  let f = fmtCache.get(dec)
  if (!f) {
    f = new Intl.NumberFormat('en-US', { maximumFractionDigits: dec, minimumFractionDigits: 0 })
    fmtCache.set(dec, f)
  }
  return f
}

/** Format with up to `dec` decimals and thousands separators. */
export function fmtNum(n: number | null | undefined, dec = 2): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—'
  return nf(dec).format(n)
}

/** Parse user input. Returns null for empty, NaN for invalid. */
export function parseNum(raw: string): number | null {
  const s = raw.trim().replace(/\s/g, '')
  if (s === '') return null
  // A single comma is a decimal separator; commas alongside a dot are thousands separators.
  const norm = s.includes('.') ? s.replace(/,/g, '') : s.replace(',', '.')
  if (!/^-?\d*\.?\d+$|^-?\d+\.$/.test(norm)) return NaN
  return Number(norm)
}

export const cToF = (c: number) => (c * 9) / 5 + 32
export const fToC = (f: number) => ((f - 32) * 5) / 9

/** Round to a fixed number of decimals without float noise (0.1+0.2 → 0.3). */
export function round(n: number, dec = 2): number {
  const p = 10 ** dec
  return Math.round((n + Number.EPSILON) * p) / p
}

export const L_PER_US_GALLON = 3.785411784
