// Sanitizing of stored and imported data. Every record read from IndexedDB or a backup
// passes through here, so a damaged or hand-edited file cannot crash the app. Records
// that are unusable (no id, missing required fields, broken required links) are dropped
// and counted; optional links that point nowhere are cleared.
import { isISODate, isLocalDateTime } from './date'
import { TEXT_MAX } from './constants'
import { COLLECTIONS, type AppData, type Collection } from './types'

type Raw = Record<string, unknown>
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)

type Field = (v: unknown, ctx: Ctx) => unknown | typeof DROP
const DROP = Symbol('drop')
interface Ctx {
  ids: Record<Collection, Set<string>>
}

// ---------- field coercers ----------
const str = (max: number = TEXT_MAX.long): Field => (v) => (typeof v === 'string' ? v.slice(0, max) : '')
const reqStr = (max: number = TEXT_MAX.name): Field => (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : DROP)
const date: Field = (v) => (isISODate(v) ? v : DROP)
const dateOpt: Field = (v) => (isISODate(v) ? v : '')
const dt: Field = (v) => (isLocalDateTime(v) ? v : DROP)
const time: Field = (v) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '')
const ts: Field = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : new Date().toISOString())
const bool = (d = false): Field => (v) => (typeof v === 'boolean' ? v : d)
const num = (min: number, max: number): Field => (v) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null)
const reqNum = (min: number, max: number): Field => (v) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : DROP)
const int = (min: number, max: number, d = 0): Field => (v) => (Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? v : d)
const reqInt = (min: number, max: number): Field => (v) => (Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? v : DROP)
const oneOf = (list: readonly string[], d?: string): Field => (v) => (list.includes(v as string) ? v : d === undefined ? DROP : d)
const strList = (max = 40, each = TEXT_MAX.short): Field => (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x).slice(0, max).map((x) => (x as string).slice(0, each)) : [])
/** Optional link: cleared when the target does not exist. */
const ref = (c: Collection): Field => (v, ctx) => (typeof v === 'string' && ctx.ids[c].has(v) ? v : '')
/** Required link: the record is dropped when the target does not exist. */
const reqRef = (c: Collection): Field => (v, ctx) => (typeof v === 'string' && ctx.ids[c].has(v) ? v : DROP)
const refList = (c: Collection): Field => (v, ctx) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && ctx.ids[c].has(x)))] : [])
const freeId: Field = (v) => (typeof v === 'string' && v.length <= 64 ? v : '')

const TARGETS = ['group', 'bird', 'none']
const UNITS = ['g', 'kg', 'ml', 'L', 'pcs', 'sack', 'dose', 'pack']
const BIG = 1e12
const base = { createdAt: ts, updatedAt: ts }

// Order matters: a collection may only reference collections listed before it
// (birds reference themselves for parents, handled in a second pass).
const SPECS: { c: Collection; f: Record<string, Field> }[] = [
  { c: 'species', f: { ...base, name: reqStr(), incubationDays: int(0, 120), incTempC: num(20, 45), incHumidity: num(0, 100), lockdownDay: num(1, 120), builtin: bool(), notes: str() } },
  { c: 'breeds', f: { ...base, speciesId: reqRef('species'), name: reqStr() } },
  { c: 'groups', f: { ...base, name: reqStr(), speciesId: ref('species'), breedId: ref('breeds'), purpose: str(TEXT_MAX.name), location: str(TEXT_MAX.short), startDate: dateOpt, status: oneOf(['active', 'archived'], 'active'), notes: str() } },
  { c: 'batches', f: { ...base, name: reqStr(), speciesId: ref('species'), breedingGroupId: freeId, startDate: date, eggs: reqInt(1, 100000), incubationDays: int(1, 120, 21), tempC: num(20, 45), humidity: num(0, 100), status: oneOf(['incubating', 'hatched', 'ended'], 'incubating'), removed: int(0, 100000), hatchDate: dateOpt, hatched: int(0, 100000), toGroupId: ref('groups'), eventId: freeId, notes: str() } },
  { c: 'birds', f: { ...base, tag: str(TEXT_MAX.name), name: str(TEXT_MAX.name), speciesId: ref('species'), breedId: ref('breeds'), sex: oneOf(['male', 'female', 'unknown'], 'unknown'), hatchDate: dateOpt, ageEstimate: str(TEXT_MAX.name), acquiredOn: dateOpt, acquiredFrom: str(TEXT_MAX.short), weight: num(0, 100000), color: str(TEXT_MAX.short), location: str(TEXT_MAX.short), price: num(0, BIG), status: oneOf(['healthy', 'observation', 'sick', 'breeding', 'sold', 'deceased', 'archived'], 'healthy'), groupId: ref('groups'), motherId: freeId, fatherId: freeId, batchId: ref('batches'), photo: (v) => (typeof v === 'string' && v.startsWith('data:image/') && v.length < 3_000_000 ? v : ''), notes: str() } },
  { c: 'feedTypes', f: { ...base, name: reqStr(), builtin: bool() } },
  { c: 'items', f: { ...base, name: reqStr(), category: oneOf(['feed', 'supplement', 'cleaning', 'incubation', 'feeding_eq', 'drinking_eq', 'vet', 'packaging', 'other'], 'other'), feedTypeId: ref('feedTypes'), unit: oneOf(UNITS, 'pcs'), minStock: num(0, BIG), supplier: str(TEXT_MAX.short), storage: str(TEXT_MAX.short), expiry: dateOpt, archived: bool(), notes: str() } },
  { c: 'money', f: { ...base, type: oneOf(['income', 'expense']), category: reqStr(), amount: reqNum(0, BIG), currency: (v) => (typeof v === 'string' && /^[A-Z]{3}$/.test(v) ? v : 'IDR'), date, description: str(TEXT_MAX.short), qty: num(0, BIG), party: str(TEXT_MAX.short), method: str(TEXT_MAX.name), target: oneOf(TARGETS, 'none'), groupId: ref('groups'), birdId: ref('birds'), linkId: freeId, notes: str() } },
  { c: 'events', f: { ...base, date, kind: oneOf(['start', 'hatched', 'acquired', 'transfer_in', 'transfer_out', 'sold', 'died', 'culled', 'adjust', 'breeding', 'retired', 'status', 'weight', 'joined', 'left', 'note', 'archived', 'restored']), birdId: ref('birds'), groupId: ref('groups'), otherGroupId: ref('groups'), dMale: int(-1e6, 1e6), dFemale: int(-1e6, 1e6), dUnknown: int(-1e6, 1e6), amount: num(0, BIG), moneyId: ref('money'), detail: str(TEXT_MAX.short), notes: str() } },
  { c: 'schedules', f: { ...base, title: reqStr(), target: oneOf(TARGETS, 'none'), groupId: ref('groups'), birdId: ref('birds'), feedTypeId: ref('feedTypes'), qty: num(0, BIG), unit: oneOf(UNITS, 'g'), itemId: ref('items'), times: (v) => { const t = (Array.isArray(v) ? v : []).filter((x) => time(x, null as never) !== ''); return t.length ? [...new Set(t as string[])].sort().slice(0, 12) : DROP }, days: (v) => { const d = (Array.isArray(v) ? v : []).filter((x) => Number.isInteger(x) && x >= 0 && x <= 6); return d.length ? [...new Set(d as number[])].sort() : [0, 1, 2, 3, 4, 5, 6] }, startDate: date, active: bool(true), notes: str() } },
  { c: 'feedings', f: { ...base, at: dt, target: oneOf(TARGETS, 'none'), groupId: ref('groups'), birdId: ref('birds'), feedTypeId: ref('feedTypes'), qty: reqNum(0, BIG), unit: oneOf(UNITS, 'g'), consumed: num(0, BIG), consumedKind: oneOf(['estimated', 'actual', ''], ''), itemId: ref('items'), scheduleId: ref('schedules'), notes: str() } },
  { c: 'stock', f: { ...base, itemId: reqRef('items'), date, kind: oneOf(['opening', 'purchase', 'usage', 'feeding', 'adjust'], 'adjust'), qty: reqNum(-BIG, BIG), cost: num(0, BIG), supplier: str(TEXT_MAX.short), feedingId: ref('feedings'), moneyId: ref('money'), notes: str() } },
  { c: 'scheduleDone', f: { scheduleId: reqRef('schedules'), date, time: (v) => time(v, null as never) || DROP, status: oneOf(['done', 'skipped'], 'done'), feedingId: ref('feedings'), at: ts } },
  { c: 'careLogs', f: { date, done: strList(60, 64), updatedAt: ts } },
  { c: 'health', f: { ...base, kind: oneOf(['observation', 'treatment', 'vaccination', 'isolation'], 'observation'), date, target: oneOf(TARGETS, 'none'), groupId: ref('groups'), birdId: ref('birds'), affected: num(0, 1e6), symptoms: strList(), condition: str(TEXT_MAX.short), appetite: oneOf(['', 'normal', 'reduced', 'poor', 'none', 'increased'], ''), activity: oneOf(['', 'normal', 'reduced', 'poor', 'none', 'increased'], ''), weight: num(0, 100000), status: oneOf(['ok', 'watch', 'sick', 'recovering', 'recovered', 'died'], 'watch'), diagnosisBy: oneOf(['', 'own', 'vet'], ''), diagnosis: str(TEXT_MAX.short), vetName: str(TEXT_MAX.name), product: str(TEXT_MAX.short), dosage: str(TEXT_MAX.short), duration: str(TEXT_MAX.name), responsible: str(TEXT_MAX.name), nextDate: dateOpt, isolated: bool(), isolationEnd: dateOpt, resolved: bool(), notes: str() } },
  { c: 'tasks', f: { ...base, title: reqStr(), kind: oneOf(['feeding', 'cleaning', 'vaccination', 'health', 'eggs', 'incubation', 'maintenance', 'inventory', 'other'], 'other'), due: date, time, repeat: oneOf(['none', 'daily', 'weekly', 'monthly'], 'none'), every: int(1, 365, 1), groupId: ref('groups'), birdId: ref('birds'), notify: bool(), done: bool(), notes: str(), sourceId: freeId } },
  { c: 'taskLogs', f: { taskId: reqRef('tasks'), due: date, doneAt: ts, status: oneOf(['done', 'skipped'], 'done') } },
  { c: 'breedingGroups', f: { ...base, name: reqStr(), speciesId: ref('species'), breedId: ref('breeds'), maleIds: refList('birds'), femaleIds: refList('birds'), extraMales: int(0, 1e6), extraFemales: int(0, 1e6), groupId: ref('groups'), startDate: date, endDate: dateOpt, purpose: str(TEXT_MAX.short), active: bool(true), notes: str() } },
  { c: 'breedingRecords', f: { ...base, date, breedingGroupId: ref('breedingGroups'), fatherId: ref('birds'), motherId: ref('birds'), pairing: str(TEXT_MAX.short), observations: str(), layFrom: dateOpt, layTo: dateOpt, result: str(TEXT_MAX.short), notes: str() } },
  { c: 'eggs', f: { ...base, date, target: oneOf(['group', 'bird', 'none', 'breeding'], 'none'), groupId: ref('groups'), birdId: ref('birds'), breedingGroupId: ref('breedingGroups'), total: reqInt(0, 1e6), broken: int(0, 1e6), damaged: int(0, 1e6), rejected: int(0, 1e6), selected: int(0, 1e6), layingFemales: num(1, 1e6), quality: str(TEXT_MAX.short), notes: str() } },
  { c: 'batchLogs', f: { ...base, batchId: reqRef('batches'), at: dt, kind: oneOf(['reading', 'turning', 'candling', 'note'], 'note'), tempC: num(0, 60), humidity: num(0, 100), turns: num(0, 1000), clear: num(0, 1e5), notes: str() } },
]

export interface SanitizeResult {
  data: AppData
  dropped: number
}

export function sanitizeData(raw: unknown): SanitizeResult {
  const src: Raw = isObj(raw) ? raw : {}
  const ctx: Ctx = { ids: Object.fromEntries(COLLECTIONS.map((c) => [c, new Set<string>()])) as Ctx['ids'] }
  const out = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Record<Collection, Raw[]>
  let dropped = 0

  // Pre-register ids of every collection so forward references (e.g. events -> money,
  // batches -> breedingGroups) resolve; ids of records dropped later are removed below.
  const seen = new Set<string>()
  const raws: Record<string, Raw[]> = {}
  for (const { c } of SPECS) {
    raws[c] = []
    for (const r of Array.isArray(src[c]) ? (src[c] as unknown[]) : []) {
      if (!isObj(r) || typeof r.id !== 'string' || !r.id || r.id.length > 80 || seen.has(`${c}:${r.id}`)) {
        dropped++
        continue
      }
      seen.add(`${c}:${r.id}`)
      raws[c].push(r)
      ctx.ids[c].add(r.id)
    }
  }

  for (const { c, f } of SPECS) {
    const kept = new Set<string>()
    for (const r of raws[c]) {
      const rec: Raw = { id: r.id }
      let bad = false
      for (const [k, fn] of Object.entries(f)) {
        const v = fn(r[k], ctx)
        if (v === DROP) {
          bad = true
          break
        }
        rec[k] = v
      }
      if (bad) {
        dropped++
        continue
      }
      out[c].push(rec)
      kept.add(r.id as string)
    }
    ctx.ids[c] = kept
  }

  // Second pass for links to records that were dropped, and cross-record rules.
  const birdIds = ctx.ids.birds
  for (const b of out.birds) {
    if (!birdIds.has(b.motherId as string) || b.motherId === b.id) b.motherId = ''
    if (!birdIds.has(b.fatherId as string) || b.fatherId === b.id) b.fatherId = ''
  }
  for (const b of out.batches) if (!ctx.ids.breedingGroups.has(b.breedingGroupId as string)) b.breedingGroupId = ''
  for (const e of out.events) if (e.moneyId && !ctx.ids.money.has(e.moneyId as string)) e.moneyId = ''
  for (const s of out.stock) if (s.moneyId && !ctx.ids.money.has(s.moneyId as string)) s.moneyId = ''
  for (const e of out.eggs) {
    // Usable eggs can never be negative: clamp the loss columns to the total.
    let left = e.total as number
    for (const k of ['broken', 'damaged', 'rejected'] as const) {
      e[k] = Math.min(e[k] as number, left)
      left -= e[k] as number
    }
    e.selected = Math.min(e.selected as number, left)
  }
  for (const b of out.batches) {
    b.removed = Math.min(b.removed as number, b.eggs as number)
    b.hatched = Math.min(b.hatched as number, (b.eggs as number) - (b.removed as number))
  }
  // Records keyed by content get canonical ids.
  for (const d of out.scheduleDone) d.id = `${d.scheduleId}|${d.date}|${d.time}`
  for (const l of out.careLogs) l.id = l.date as string
  const dedupe = (list: Raw[]) => {
    const m = new Map<string, Raw>()
    for (const x of list) m.set(x.id as string, x)
    dropped += list.length - m.size
    return [...m.values()]
  }
  out.scheduleDone = dedupe(out.scheduleDone)
  out.careLogs = dedupe(out.careLogs)

  return { data: out as unknown as AppData, dropped }
}

// ---------- backup file ----------

export const BACKUP_APP = 'bird-livestock-management'
export const BACKUP_VERSION = 1

export function makeBackup(data: AppData, settings: object) {
  return JSON.stringify({ app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), settings, data }, null, 2)
}

export class BackupError extends Error {}

export function parseBackup(text: string): SanitizeResult & { exportedAt: string; settings: Raw | null; total: number } {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new BackupError('This file is not valid JSON.')
  }
  if (!isObj(raw) || raw.app !== BACKUP_APP || !isObj(raw.data)) throw new BackupError('This is not a Bird Livestock Management backup file.')
  if (typeof raw.version !== 'number' || raw.version > BACKUP_VERSION) throw new BackupError('This backup was made by a newer version of the app. Update the app first.')
  const res = sanitizeData(raw.data)
  const total = COLLECTIONS.reduce((n, c) => n + res.data[c].length, 0)
  if (total === 0 && res.dropped > 0) throw new BackupError('None of the records in this backup could be read.')
  return { ...res, total, exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : '', settings: isObj(raw.settings) ? raw.settings : null }
}
