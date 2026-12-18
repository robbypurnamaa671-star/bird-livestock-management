// App state: loaded from IndexedDB once at start-up, kept in memory, and written through
// on every change. Each user action is one all-or-nothing IndexedDB transaction, so related
// records (a sale and its income, a feeding and its stock movement) never get out of step.
// Settings live in localStorage.
import { useSyncExternalStore } from 'react'
import { DEFAULT_CHECKLIST, PRESET_BREEDS, PRESET_FEEDS, PRESET_SPECIES, STORAGE_PREFIX } from './constants'
import { batch, emptyData, loadAll, replaceAll, saveSnapshot } from './db'
import { todayISO } from './date'
import { convert } from './inventory'
import { headcount } from './population'
import { nextDue, slotKey } from './schedule'
import { toast } from './toast'
import type {
  AppData, Batch, BatchLog, Bird, BirdStatus, BreedingGroup, BreedingRecord, CareLog, Collection, EggRecord, EventKind, Feeding, FeedType, Group,
  HealthRecord, Item, LifeEvent, Money, Schedule, ScheduleDone, Settings, Species, Breed, StockMove, Task, TaskLog,
} from './types'
import { sanitizeData } from './validate'
import { nowISO, uid } from './util'

const SETTINGS_KEY = `${STORAGE_PREFIX}:settings`
export const DEFAULT_SETTINGS: Settings = {
  farmName: '',
  currency: 'IDR',
  weightUnit: 'kg',
  volumeUnit: 'L',
  theme: 'system',
  checklist: DEFAULT_CHECKLIST.map((label, i) => ({ id: `c${i + 1}`, label })),
  notifications: false,
  reminderTime: '07:00',
  onboarded: false,
  seeded: false,
}

let data: AppData = emptyData()
let settings: Settings = DEFAULT_SETTINGS
let storageError = false
export let startupDropped = 0

const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function sanitizeSettings(raw: Record<string, unknown>): Settings {
  const s: Settings = { ...DEFAULT_SETTINGS, checklist: [...DEFAULT_SETTINGS.checklist] }
  if (typeof raw.farmName === 'string') s.farmName = raw.farmName.slice(0, 80)
  if (typeof raw.currency === 'string' && /^[A-Z]{3}$/.test(raw.currency)) s.currency = raw.currency
  if (raw.weightUnit === 'g' || raw.weightUnit === 'kg') s.weightUnit = raw.weightUnit
  if (raw.volumeUnit === 'ml' || raw.volumeUnit === 'L') s.volumeUnit = raw.volumeUnit
  if (raw.theme === 'light' || raw.theme === 'dark' || raw.theme === 'system') s.theme = raw.theme
  if (Array.isArray(raw.checklist)) {
    const ids = new Set<string>()
    const list = raw.checklist
      .filter((c): c is { id: string; label: string } => !!c && typeof c.id === 'string' && typeof c.label === 'string' && !!c.label.trim())
      .filter((c) => !ids.has(c.id) && ids.add(c.id))
      .slice(0, 40)
      .map((c) => ({ id: c.id.slice(0, 64), label: c.label.trim().slice(0, 80) }))
    s.checklist = list
  }
  s.notifications = raw.notifications === true
  if (typeof raw.reminderTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.reminderTime)) s.reminderTime = raw.reminderTime
  s.onboarded = raw.onboarded === true
  s.seeded = raw.seeded === true
  return s
}

function readSettings(): Settings {
  try {
    return sanitizeSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'))
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export async function initStore() {
  settings = readSettings()
  const raw = await loadAll()
  const res = sanitizeData(raw)
  data = res.data
  startupDropped = res.dropped
  if (!settings.seeded) {
    if (!data.species.length && !data.feedTypes.length) await seedPresets()
    setSettings({ seeded: true })
  }
  navigator.storage?.persist?.().catch(() => {})
}

/** Starter species, breeds and feed types (all editable, marked as built-in). */
export function presetRecords() {
  const now = nowISO()
  const species: Species[] = []
  const breeds: Breed[] = []
  for (const p of PRESET_SPECIES) {
    const id = `sp_${p.key}`
    species.push({ id, name: p.name, incubationDays: p.incubationDays, incTempC: null, incHumidity: null, lockdownDay: null, builtin: true, notes: p.notes, createdAt: now, updatedAt: now })
    PRESET_BREEDS[p.key]?.forEach((name, i) => breeds.push({ id: `br_${p.key}_${i}`, speciesId: id, name, createdAt: now, updatedAt: now }))
  }
  const feedTypes: FeedType[] = PRESET_FEEDS.map((name, i) => ({ id: `ft_${i}`, name, builtin: true, createdAt: now, updatedAt: now }))
  return { species, breeds, feedTypes }
}

async function seedPresets() {
  const p = presetRecords()
  await commit([
    { c: 'species', put: p.species },
    { c: 'breeds', put: p.breeds },
    { c: 'feedTypes', put: p.feedTypes },
  ])
}

export const getData = () => data
export const getSettings = () => settings
export const useData = () => useSyncExternalStore(subscribe, () => data)
export const useSettings = () => useSyncExternalStore(subscribe, () => settings)
export const useStorageError = () => useSyncExternalStore(subscribe, () => storageError)

export function setSettings(patch: Partial<Settings>) {
  settings = { ...settings, ...patch }
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    /* settings are non-critical */
  }
  emit()
}

type Op = { c: Collection; put?: object[]; del?: string[] }

/** Apply ops to memory immediately, then persist them as one transaction. */
function commit(ops: Op[]): Promise<boolean> {
  ops = ops.filter((o) => o.put?.length || o.del?.length)
  if (!ops.length) return Promise.resolve(true)
  const next = { ...data }
  for (const o of ops) {
    const list = next[o.c] as { id: string }[]
    const del = new Set(o.del ?? [])
    const put = new Map(((o.put ?? []) as { id: string }[]).map((r) => [r.id, r]))
    const updated = list.filter((r) => !del.has(r.id)).map((r) => put.get(r.id) ?? r)
    const have = new Set(list.map((r) => r.id))
    for (const [id, r] of put) if (!have.has(id)) updated.push(r)
    ;(next as Record<Collection, unknown>)[o.c] = updated
  }
  data = next
  emit()
  return batch(ops).then(
    () => {
      if (storageError) {
        storageError = false
        emit()
      }
      return true
    },
    () => {
      storageError = true
      emit()
      toast('Could not save to device storage. Export a backup from Settings.', 'error')
      return false
    },
  )
}

function stamp<T extends { id: string; createdAt?: string; updatedAt?: string }>(r: T): T {
  const now = nowISO()
  return { ...r, id: r.id || uid(), createdAt: r.createdAt || now, updatedAt: now }
}

export function newEvent(p: Partial<LifeEvent> & { kind: EventKind }): LifeEvent {
  return stamp({
    id: '', date: todayISO(), birdId: '', groupId: '', otherGroupId: '', dMale: 0, dFemale: 0, dUnknown: 0, amount: null, moneyId: '', detail: '', notes: '', createdAt: '', updatedAt: '',
    ...p,
  })
}

export function newMoney(p: Partial<Money> & Pick<Money, 'type' | 'category' | 'amount'>): Money {
  return stamp({
    id: '', currency: settings.currency, date: todayISO(), description: '', qty: null, party: '', method: '', target: 'none', groupId: '', birdId: '', linkId: '', notes: '', createdAt: '', updatedAt: '',
    ...p,
  })
}

const by = <T extends { id: string }>(list: T[], id: string) => list.find((x) => x.id === id)

// ---------- species, breeds, feed types ----------

export const saveSpecies = (s: Species) => commit([{ c: 'species', put: [stamp(s)] }])
export const saveBreed = (b: Breed) => commit([{ c: 'breeds', put: [stamp(b)] }])
export const saveFeedType = (f: FeedType) => commit([{ c: 'feedTypes', put: [stamp(f)] }])

export function speciesUse(id: string) {
  return data.groups.filter((g) => g.speciesId === id).length + data.birds.filter((b) => b.speciesId === id).length + data.batches.filter((b) => b.speciesId === id).length + data.breedingGroups.filter((b) => b.speciesId === id).length
}
export function breedUse(id: string) {
  return data.groups.filter((g) => g.breedId === id).length + data.birds.filter((b) => b.breedId === id).length + data.breedingGroups.filter((b) => b.breedId === id).length
}
export function feedTypeUse(id: string) {
  return data.feedings.filter((f) => f.feedTypeId === id).length + data.schedules.filter((s) => s.feedTypeId === id).length + data.items.filter((i) => i.feedTypeId === id).length
}

/** Only unused species can be deleted; their breeds go with them. */
export function deleteSpecies(id: string) {
  if (speciesUse(id) > 0 || data.breeds.some((b) => b.speciesId === id && breedUse(b.id) > 0)) return Promise.resolve(false)
  return commit([
    { c: 'breeds', del: data.breeds.filter((b) => b.speciesId === id).map((b) => b.id) },
    { c: 'species', del: [id] },
  ])
}
export const deleteBreed = (id: string) => (breedUse(id) > 0 ? Promise.resolve(false) : commit([{ c: 'breeds', del: [id] }]))
export const deleteFeedType = (id: string) => (feedTypeUse(id) > 0 ? Promise.resolve(false) : commit([{ c: 'feedTypes', del: [id] }]))

// ---------- groups & head-count movements ----------

export function saveGroup(g: Group, initial?: { male: number; female: number; unknown: number; date: string }) {
  const rec = stamp(g)
  const ops: Op[] = [{ c: 'groups', put: [rec] }]
  if (initial && initial.male + initial.female + initial.unknown > 0)
    ops.push({ c: 'events', put: [newEvent({ kind: 'start', groupId: rec.id, date: initial.date, dMale: initial.male, dFemale: initial.female, dUnknown: initial.unknown, detail: 'Starting population' })] })
  return commit(ops).then((ok) => (ok ? rec : null))
}

export interface Movement {
  groupId: string
  kind: 'acquired' | 'hatched' | 'sold' | 'died' | 'culled' | 'transfer' | 'adjust'
  date: string
  male: number
  female: number
  unknown: number
  toGroupId?: string
  amount?: number | null
  /** Also record the sale as income. */
  income?: boolean
  incomeCategory?: string
  buyer?: string
  notes: string
}

/** Validates and records a head-count change. Returns an error message, or '' on success. */
export async function recordMovement(m: Movement): Promise<string> {
  const g = by(data.groups, m.groupId)
  if (!g) return 'Group not found.'
  const removing = ['sold', 'died', 'culled', 'transfer'].includes(m.kind)
  const n = m.male + m.female + m.unknown
  if (m.kind !== 'adjust' && n <= 0) return 'Enter how many birds.'
  if ([m.male, m.female, m.unknown].some((x) => !Number.isInteger(x) || (m.kind !== 'adjust' && x < 0))) return 'Counts must be whole numbers.'
  const head = headcount(data.events, g.id)
  const sign = removing ? -1 : 1
  if (head.male + sign * m.male < 0 || head.female + sign * m.female < 0 || head.unknown + sign * m.unknown < 0)
    return `Not enough birds counted in this group (males ${head.male}, females ${head.female}, unsexed ${head.unknown}). Birds registered individually are moved from their own profile.`
  if (m.kind === 'transfer') {
    const to = by(data.groups, m.toGroupId ?? '')
    if (!to || to.id === g.id) return 'Choose the group the birds move to.'
    const out = newEvent({ kind: 'transfer_out', groupId: g.id, otherGroupId: to.id, date: m.date, dMale: -m.male, dFemale: -m.female, dUnknown: -m.unknown, notes: m.notes })
    const inn = newEvent({ kind: 'transfer_in', groupId: to.id, otherGroupId: g.id, date: m.date, dMale: m.male, dFemale: m.female, dUnknown: m.unknown, notes: m.notes })
    return (await commit([{ c: 'events', put: [out, inn] }])) ? '' : 'Saving failed.'
  }
  const ev = newEvent({ kind: m.kind, groupId: g.id, date: m.date, dMale: sign * m.male, dFemale: sign * m.female, dUnknown: sign * m.unknown, notes: m.notes, amount: m.amount ?? null })
  const ops: Op[] = []
  if (m.kind === 'sold' && m.income && m.amount && m.amount > 0) {
    const money = newMoney({ type: 'income', category: m.incomeCategory || 'Bird sales', amount: m.amount, date: m.date, description: `${n} bird${n === 1 ? '' : 's'} from ${g.name}`, qty: n, party: m.buyer ?? '', target: 'group', groupId: g.id, linkId: ev.id })
    ev.moneyId = money.id
    ops.push({ c: 'money', put: [money] })
  }
  ops.push({ c: 'events', put: [ev] })
  return (await commit(ops)) ? '' : 'Saving failed.'
}

/**
 * Archive a group. Birds still counted in it are written off with an 'archived' event
 * (so totals stay right), and registered live birds leave the group. History stays.
 */
export function archiveGroup(id: string, date = todayISO()) {
  const g = by(data.groups, id)
  if (!g) return Promise.resolve(false)
  const head = headcount(data.events, id)
  const evs: LifeEvent[] = []
  if (head.total !== 0) evs.push(newEvent({ kind: 'archived', groupId: id, date, dMale: -head.male, dFemale: -head.female, dUnknown: -head.unknown, detail: 'Group archived: remaining count closed' }))
  else evs.push(newEvent({ kind: 'archived', groupId: id, date, detail: 'Group archived' }))
  const birds = data.birds.filter((b) => b.groupId === id && ['healthy', 'observation', 'sick', 'breeding'].includes(b.status))
  for (const b of birds) evs.push(newEvent({ kind: 'left', birdId: b.id, groupId: id, date, detail: 'Group archived' }))
  return commit([
    { c: 'events', put: evs },
    { c: 'birds', put: birds.map((b) => stamp({ ...b, groupId: '' })) },
    { c: 'groups', put: [stamp({ ...g, status: 'archived' })] },
  ])
}

export function restoreGroup(id: string) {
  const g = by(data.groups, id)
  if (!g) return Promise.resolve(false)
  return commit([
    { c: 'groups', put: [stamp({ ...g, status: 'active' })] },
    { c: 'events', put: [newEvent({ kind: 'restored', groupId: id, detail: 'Group restored (count starts at 0; record births or acquisitions to add birds)' })] },
  ])
}

/** Unlink records that point at a deleted bird or group (records themselves are kept). */
function unlink(field: 'birdId' | 'groupId', id: string): Op[] {
  const fix = <T extends { target?: string; birdId?: string; groupId?: string }>(list: T[]) =>
    list.filter((r) => r[field] === id).map((r) => stamp({ ...(r as T & { id: string; createdAt: string; updatedAt: string }), [field]: '', target: r.target && (r.target === (field === 'birdId' ? 'bird' : 'group')) ? 'none' : r.target }))
  return [
    { c: 'feedings', put: fix(data.feedings) },
    { c: 'schedules', put: fix(data.schedules) },
    { c: 'health', put: fix(data.health) },
    { c: 'eggs', put: fix(data.eggs) },
    { c: 'money', put: fix(data.money) },
    { c: 'tasks', put: data.tasks.filter((t) => t[field] === id).map((t) => stamp({ ...t, [field]: '' })) },
  ]
}

export function deleteGroup(id: string) {
  const ev = data.events.filter((e) => e.groupId === id && !e.birdId).map((e) => e.id)
  const birdEv = data.events.filter((e) => e.birdId && (e.groupId === id || e.otherGroupId === id)).map((e) => stamp({ ...e, groupId: e.groupId === id ? '' : e.groupId, otherGroupId: e.otherGroupId === id ? '' : e.otherGroupId }))
  const otherEv = data.events.filter((e) => !e.birdId && e.otherGroupId === id).map((e) => stamp({ ...e, otherGroupId: '' }))
  return commit([
    ...unlink('groupId', id),
    { c: 'birds', put: data.birds.filter((b) => b.groupId === id).map((b) => stamp({ ...b, groupId: '' })) },
    { c: 'breedingGroups', put: data.breedingGroups.filter((b) => b.groupId === id).map((b) => stamp({ ...b, groupId: '' })) },
    { c: 'batches', put: data.batches.filter((b) => b.toGroupId === id).map((b) => stamp({ ...b, toGroupId: '', eventId: '' })) },
    { c: 'events', del: ev, put: [...birdEv, ...otherEv] },
    { c: 'groups', del: [id] },
  ])
}

// ---------- birds ----------

/**
 * Save a bird profile. New birds get an 'acquired' or 'hatched' history entry. When the bird
 * was already counted in its group's head count, `fromHeadcount` moves it out of that count
 * so it is not counted twice. Group, status and weight changes are kept in the history.
 */
export function saveBird(b: Bird, opts: { fromHeadcount?: boolean; date?: string } = {}) {
  const prev = by(data.birds, b.id)
  const rec = stamp(b)
  const date = opts.date || todayISO()
  const evs: LifeEvent[] = []
  if (!prev) {
    const hatched = !!rec.hatchDate && (!rec.acquiredOn || rec.acquiredOn === rec.hatchDate) && !rec.acquiredFrom
    evs.push(newEvent({ kind: hatched ? 'hatched' : 'acquired', birdId: rec.id, groupId: rec.groupId, date: (hatched ? rec.hatchDate : rec.acquiredOn) || date, detail: rec.acquiredFrom ? `From ${rec.acquiredFrom}` : '' }))
    if (rec.groupId && opts.fromHeadcount) {
      evs.push(newEvent({ kind: 'adjust', groupId: rec.groupId, date, dMale: rec.sex === 'male' ? -1 : 0, dFemale: rec.sex === 'female' ? -1 : 0, dUnknown: rec.sex === 'unknown' ? -1 : 0, detail: `Registered individually as ${[rec.tag, rec.name].filter(Boolean).join(' · ') || 'a bird'}` }))
    }
  } else {
    if (prev.groupId !== rec.groupId) {
      if (prev.groupId) evs.push(newEvent({ kind: 'left', birdId: rec.id, groupId: prev.groupId, otherGroupId: rec.groupId, date }))
      if (rec.groupId) evs.push(newEvent({ kind: 'joined', birdId: rec.id, groupId: rec.groupId, otherGroupId: prev.groupId, date }))
    }
    if (prev.status !== rec.status) evs.push(newEvent({ kind: rec.status === 'breeding' ? 'breeding' : prev.status === 'breeding' ? 'retired' : 'status', birdId: rec.id, groupId: rec.groupId, date, detail: `${prev.status} → ${rec.status}` }))
    if (rec.weight !== null && prev.weight !== rec.weight) evs.push(newEvent({ kind: 'weight', birdId: rec.id, groupId: rec.groupId, date, detail: `${rec.weight} g` }))
  }
  return commit([
    { c: 'birds', put: [rec] },
    { c: 'events', put: evs },
  ]).then((ok) => (ok ? rec : null))
}

export function setBirdStatus(id: string, status: BirdStatus, date: string, notes = '') {
  const b = by(data.birds, id)
  if (!b || b.status === status) return Promise.resolve(false)
  const kind: EventKind = status === 'breeding' ? 'breeding' : b.status === 'breeding' ? 'retired' : 'status'
  return commit([
    { c: 'birds', put: [stamp({ ...b, status })] },
    { c: 'events', put: [newEvent({ kind, birdId: id, groupId: b.groupId, date, detail: `${b.status} → ${status}`, notes })] },
  ])
}

export function recordWeight(id: string, grams: number, date: string, notes = '') {
  const b = by(data.birds, id)
  if (!b) return Promise.resolve(false)
  return commit([
    { c: 'birds', put: [stamp({ ...b, weight: grams })] },
    { c: 'events', put: [newEvent({ kind: 'weight', birdId: id, groupId: b.groupId, date, detail: `${grams} g`, notes })] },
  ])
}

export function moveBird(id: string, toGroupId: string, date: string, notes = '') {
  const b = by(data.birds, id)
  if (!b || b.groupId === toGroupId) return Promise.resolve(false)
  const evs: LifeEvent[] = []
  if (b.groupId) evs.push(newEvent({ kind: 'left', birdId: id, groupId: b.groupId, otherGroupId: toGroupId, date, notes }))
  if (toGroupId) evs.push(newEvent({ kind: 'joined', birdId: id, groupId: toGroupId, otherGroupId: b.groupId, date, notes }))
  return commit([
    { c: 'birds', put: [stamp({ ...b, groupId: toGroupId })] },
    { c: 'events', put: evs },
  ])
}

/** A bird leaves the flock: sold, died, culled or archived. Optionally records the sale as income. */
export function birdExit(id: string, kind: 'sold' | 'died' | 'culled' | 'archived', date: string, o: { amount?: number | null; income?: boolean; buyer?: string; notes?: string } = {}) {
  const b = by(data.birds, id)
  if (!b) return Promise.resolve(false)
  const status: BirdStatus = kind === 'sold' ? 'sold' : kind === 'archived' ? 'archived' : 'deceased'
  const ev = newEvent({ kind, birdId: id, groupId: b.groupId, date, amount: o.amount ?? null, notes: o.notes ?? '', detail: kind === 'culled' ? 'Culled / slaughtered' : '' })
  const ops: Op[] = []
  if (kind === 'sold' && o.income && o.amount && o.amount > 0) {
    const m = newMoney({ type: 'income', category: 'Bird sales', amount: o.amount, date, description: `Sold ${[b.tag, b.name].filter(Boolean).join(' · ') || 'bird'}`, qty: 1, party: o.buyer ?? '', target: 'bird', birdId: id, groupId: b.groupId, linkId: ev.id })
    ev.moneyId = m.id
    ops.push({ c: 'money', put: [m] })
  }
  // Leaving the flock also ends its place in active breeding groups.
  const bgs = data.breedingGroups.filter((g) => g.active && (g.maleIds.includes(id) || g.femaleIds.includes(id))).map((g) => stamp({ ...g, maleIds: g.maleIds.filter((x) => x !== id), femaleIds: g.femaleIds.filter((x) => x !== id) }))
  ops.push({ c: 'birds', put: [stamp({ ...b, status })] }, { c: 'events', put: [ev] }, { c: 'breedingGroups', put: bgs })
  return commit(ops)
}

export function restoreBird(id: string, date = todayISO()) {
  const b = by(data.birds, id)
  if (!b) return Promise.resolve(false)
  return commit([
    { c: 'birds', put: [stamp({ ...b, status: 'healthy' })] },
    { c: 'events', put: [newEvent({ kind: 'restored', birdId: id, groupId: b.groupId, date, detail: `${b.status} → healthy` })] },
  ])
}

/** Permanently delete a bird and its own history. Other records stay but lose the link. */
export function deleteBird(id: string) {
  return commit([
    ...unlink('birdId', id),
    { c: 'events', del: data.events.filter((e) => e.birdId === id).map((e) => e.id) },
    { c: 'birds', del: [id], put: data.birds.filter((b) => b.motherId === id || b.fatherId === id).map((b) => stamp({ ...b, motherId: b.motherId === id ? '' : b.motherId, fatherId: b.fatherId === id ? '' : b.fatherId })) },
    { c: 'breedingGroups', put: data.breedingGroups.filter((g) => g.maleIds.includes(id) || g.femaleIds.includes(id)).map((g) => stamp({ ...g, maleIds: g.maleIds.filter((x) => x !== id), femaleIds: g.femaleIds.filter((x) => x !== id) })) },
    { c: 'breedingRecords', put: data.breedingRecords.filter((r) => r.fatherId === id || r.motherId === id).map((r) => stamp({ ...r, fatherId: r.fatherId === id ? '' : r.fatherId, motherId: r.motherId === id ? '' : r.motherId })) },
  ])
}

/** A free-form activity note (farm-wide, or for a bird or group). */
export const saveActivity = (e: LifeEvent) => commit([{ c: 'events', put: [stamp(e)] }])
/**
 * Delete a history entry. Transfers are removed together with their other half, and a
 * deletion that would leave a negative count is refused. Returns an error message or ''.
 */
export async function deleteEvent(id: string): Promise<string> {
  const e = by(data.events, id)
  if (!e) return 'Not found.'
  if (e.kind === 'archived' || e.kind === 'restored') return 'Archive and restore entries cannot be deleted.'
  const ids = [id]
  if (e.kind === 'transfer_in' || e.kind === 'transfer_out') {
    const pair = data.events.find((x) => x.id !== id && x.groupId === e.otherGroupId && x.otherGroupId === e.groupId && x.date === e.date && x.kind === (e.kind === 'transfer_in' ? 'transfer_out' : 'transfer_in') && x.dMale === -e.dMale && x.dFemale === -e.dFemale && x.dUnknown === -e.dUnknown)
    if (pair) ids.push(pair.id)
  }
  const rest = data.events.filter((x) => !ids.includes(x.id))
  for (const gid of new Set(data.events.filter((x) => ids.includes(x.id) && x.groupId && !x.birdId).map((x) => x.groupId))) {
    const h = headcount(rest, gid)
    if (h.male < 0 || h.female < 0 || h.unknown < 0) return 'Deleting this entry would make the group count negative. Delete the later sale, death or transfer first.'
  }
  const batches = data.batches.filter((b) => ids.includes(b.eventId)).map((b) => stamp({ ...b, eventId: '', toGroupId: '' }))
  return (await commit([
    { c: 'events', del: ids },
    { c: 'batches', put: batches },
  ])) ? '' : 'Saving failed.'
}

// ---------- feeding ----------

/** Stock movement that keeps inventory in step with a feeding linked to an item. */
function feedingStock(f: Feeding): Op[] {
  const existing = data.stock.find((s) => s.feedingId === f.id)
  const item = f.itemId ? by(data.items, f.itemId) : undefined
  if (!item) return existing ? [{ c: 'stock', del: [existing.id] }] : []
  const qty = convert(f.qty, f.unit, item.unit)
  if (qty === null) return existing ? [{ c: 'stock', del: [existing.id] }] : []
  const move: StockMove = stamp({
    id: existing?.id ?? '', itemId: item.id, date: f.at.slice(0, 10), kind: 'feeding', qty: -qty, cost: null, supplier: '', feedingId: f.id, moneyId: '', notes: 'Recorded with feeding', createdAt: existing?.createdAt ?? '', updatedAt: '',
  })
  return [{ c: 'stock', put: [move] }]
}

export function saveFeeding(f: Feeding) {
  const rec = stamp(f)
  return commit([{ c: 'feedings', put: [rec] }, ...feedingStock(rec)]).then((ok) => (ok ? rec : null))
}

export function deleteFeeding(id: string) {
  return commit([
    { c: 'stock', del: data.stock.filter((s) => s.feedingId === id).map((s) => s.id) },
    { c: 'scheduleDone', del: data.scheduleDone.filter((s) => s.feedingId === id).map((s) => s.id) },
    { c: 'feedings', del: [id] },
  ])
}

export const saveSchedule = (s: Schedule) => commit([{ c: 'schedules', put: [stamp(s)] }])
export function deleteSchedule(id: string) {
  return commit([
    { c: 'scheduleDone', del: data.scheduleDone.filter((d) => d.scheduleId === id).map((d) => d.id) },
    { c: 'feedings', put: data.feedings.filter((f) => f.scheduleId === id).map((f) => stamp({ ...f, scheduleId: '' })) },
    { c: 'schedules', del: [id] },
  ])
}

/** Mark a schedule slot done (optionally with the feeding record it produced) or skipped. */
export function markSlot(scheduleId: string, date: string, time: string, status: 'done' | 'skipped', feeding?: Feeding) {
  const ops: Op[] = []
  let feedingId = ''
  if (feeding) {
    const rec = stamp({ ...feeding, scheduleId })
    feedingId = rec.id
    ops.push({ c: 'feedings', put: [rec] }, ...feedingStock(rec))
  }
  const done: ScheduleDone = { id: slotKey(scheduleId, date, time), scheduleId, date, time, status, feedingId, at: nowISO() }
  ops.push({ c: 'scheduleDone', put: [done] })
  return commit(ops)
}

/** Undo a slot; the feeding it created (and its stock movement) is removed too. */
export function unmarkSlot(key: string) {
  const d = by(data.scheduleDone, key)
  if (!d) return Promise.resolve(false)
  const ops: Op[] = [{ c: 'scheduleDone', del: [key] }]
  if (d.feedingId) ops.push({ c: 'feedings', del: [d.feedingId] }, { c: 'stock', del: data.stock.filter((s) => s.feedingId === d.feedingId).map((s) => s.id) })
  return commit(ops)
}

export function toggleCare(date: string, itemId: string) {
  const log: CareLog = by(data.careLogs, date) ?? { id: date, date, done: [], updatedAt: '' }
  const done = log.done.includes(itemId) ? log.done.filter((x) => x !== itemId) : [...log.done, itemId]
  return commit([{ c: 'careLogs', put: [{ ...log, done, updatedAt: nowISO() }] }])
}

export function setCareAll(date: string, ids: string[]) {
  return commit([{ c: 'careLogs', put: [{ id: date, date, done: ids, updatedAt: nowISO() }] }])
}

// ---------- tasks ----------

export const saveTask = (t: Task) => commit([{ c: 'tasks', put: [stamp(t)] }])
export function deleteTask(id: string) {
  return commit([
    { c: 'taskLogs', del: data.taskLogs.filter((l) => l.taskId === id).map((l) => l.id) },
    { c: 'tasks', del: [id] },
  ])
}

/** Complete (or skip) the current occurrence. Recurring tasks move to their next due date. */
export function completeTask(id: string, status: 'done' | 'skipped' = 'done') {
  const t = by(data.tasks, id)
  if (!t || t.done) return Promise.resolve(null)
  const log: TaskLog = { id: uid(), taskId: id, due: t.due, doneAt: nowISO(), status }
  const next = t.repeat === 'none' ? { ...t, done: true } : { ...t, due: nextDue(t) }
  return commit([
    { c: 'taskLogs', put: [log] },
    { c: 'tasks', put: [stamp(next)] },
  ]).then((ok) => (ok ? { prev: t, log } : null))
}

/** Undo a completion: put the task back exactly as it was. */
export function undoTask(prev: Task, logId: string) {
  return commit([
    { c: 'taskLogs', del: [logId] },
    { c: 'tasks', put: [prev] },
  ])
}

// ---------- health ----------

/** Save a health record; when `reminder` is set, keep one linked task for its next date. */
export function saveHealth(h: HealthRecord, o: { reminder?: boolean; birdStatus?: BirdStatus | '' } = {}) {
  const rec = stamp(h)
  const ops: Op[] = [{ c: 'health', put: [rec] }]
  const linked = data.tasks.find((t) => t.sourceId === rec.id && !t.done)
  if (o.reminder && rec.nextDate) {
    const target = rec.target === 'bird' ? by(data.birds, rec.birdId) : undefined
    const g = rec.target === 'group' ? by(data.groups, rec.groupId) : undefined
    const who = target ? [target.tag, target.name].filter(Boolean).join(' · ') : g?.name ?? ''
    const title = rec.kind === 'vaccination' ? `Vaccination: ${rec.product || 'next dose'}${who ? ` (${who})` : ''}` : `Health follow-up${who ? `: ${who}` : ''}`
    ops.push({
      c: 'tasks',
      put: [stamp({
        id: linked?.id ?? '', title, kind: rec.kind === 'vaccination' ? 'vaccination' : 'health', due: rec.nextDate, time: linked?.time ?? '', repeat: 'none', every: 1, groupId: rec.groupId, birdId: rec.birdId, notify: true, done: false, notes: linked?.notes ?? '', sourceId: rec.id, createdAt: linked?.createdAt ?? '', updatedAt: '',
      } satisfies Task)],
    })
  } else if (linked && (!rec.nextDate || o.reminder === false)) {
    ops.push({ c: 'tasks', del: [linked.id] })
  }
  if (o.birdStatus && rec.target === 'bird') {
    const b = by(data.birds, rec.birdId)
    if (b && b.status !== o.birdStatus && ['healthy', 'observation', 'sick', 'breeding'].includes(b.status)) {
      ops.push({ c: 'birds', put: [stamp({ ...b, status: o.birdStatus })] }, { c: 'events', put: [newEvent({ kind: 'status', birdId: b.id, groupId: b.groupId, date: rec.date, detail: `${b.status} → ${o.birdStatus} (health record)` })] })
    }
  }
  return commit(ops).then((ok) => (ok ? rec : null))
}

export function deleteHealth(id: string) {
  return commit([
    { c: 'tasks', del: data.tasks.filter((t) => t.sourceId === id && !t.done).map((t) => t.id) },
    { c: 'health', del: [id] },
  ])
}

// ---------- breeding, eggs, incubation ----------

export const saveBreedingGroup = (g: BreedingGroup) => commit([{ c: 'breedingGroups', put: [stamp(g)] }])
export function deleteBreedingGroup(id: string) {
  return commit([
    { c: 'breedingRecords', put: data.breedingRecords.filter((r) => r.breedingGroupId === id).map((r) => stamp({ ...r, breedingGroupId: '' })) },
    { c: 'eggs', put: data.eggs.filter((e) => e.breedingGroupId === id).map((e) => stamp({ ...e, breedingGroupId: '', target: e.target === 'breeding' ? 'none' : e.target })) },
    { c: 'batches', put: data.batches.filter((b) => b.breedingGroupId === id).map((b) => stamp({ ...b, breedingGroupId: '' })) },
    { c: 'breedingGroups', del: [id] },
  ])
}
export const saveBreedingRecord = (r: BreedingRecord) => commit([{ c: 'breedingRecords', put: [stamp(r)] }])
export const deleteBreedingRecord = (id: string) => commit([{ c: 'breedingRecords', del: [id] }])

export const saveEggs = (e: EggRecord) => commit([{ c: 'eggs', put: [stamp(e)] }])
export const deleteEggs = (id: string) => commit([{ c: 'eggs', del: [id] }])

export function saveBatch(b: Batch) {
  const rec = stamp(b)
  return commit([{ c: 'batches', put: [rec] }]).then((ok) => (ok ? rec : null))
}

const sumClear = (batchId: string, logs: BatchLog[]) => logs.filter((l) => l.batchId === batchId && l.kind === 'candling').reduce((n, l) => n + (l.clear ?? 0), 0)

/** Save an incubation log entry; candling results update the batch's removed-egg count. */
export function saveBatchLog(l: BatchLog) {
  const rec = stamp(l)
  const b = by(data.batches, rec.batchId)
  if (!b) return Promise.resolve(false)
  const logs = [...data.batchLogs.filter((x) => x.id !== rec.id), rec]
  const removed = Math.min(b.eggs, sumClear(b.id, logs))
  return commit([
    { c: 'batchLogs', put: [rec] },
    { c: 'batches', put: removed !== b.removed ? [stamp({ ...b, removed, hatched: Math.min(b.hatched, b.eggs - removed) })] : [] },
  ])
}

export function deleteBatchLog(id: string) {
  const l = by(data.batchLogs, id)
  if (!l) return Promise.resolve(false)
  const b = by(data.batches, l.batchId)
  const logs = data.batchLogs.filter((x) => x.id !== id)
  const removed = b ? Math.min(b.eggs, sumClear(b.id, logs)) : 0
  return commit([
    { c: 'batchLogs', del: [id] },
    { c: 'batches', put: b && removed !== b.removed ? [stamp({ ...b, removed })] : [] },
  ])
}

/**
 * Record the hatch result. Hatchlings can be added to a group as unsexed birds; editing the
 * result later updates that same entry rather than adding birds twice.
 */
export function recordHatch(id: string, r: { date: string; hatched: number; toGroupId: string; notes: string }) {
  const b = by(data.batches, id)
  if (!b) return Promise.resolve(false)
  const hatched = Math.max(0, Math.min(r.hatched, b.eggs - b.removed))
  const ops: Op[] = []
  const prevEv = b.eventId ? by(data.events, b.eventId) : undefined
  let eventId = ''
  if (r.toGroupId && hatched > 0) {
    const ev = prevEv && prevEv.groupId === r.toGroupId
      ? stamp({ ...prevEv, date: r.date, dUnknown: hatched })
      : newEvent({ kind: 'hatched', groupId: r.toGroupId, date: r.date, dUnknown: hatched, detail: `From incubation batch ${b.name}` })
    eventId = ev.id
    ops.push({ c: 'events', put: [ev] })
    if (prevEv && prevEv.id !== ev.id) ops.push({ c: 'events', del: [prevEv.id] })
  } else if (prevEv) {
    ops.push({ c: 'events', del: [prevEv.id] })
  }
  const status = hatched > 0 ? 'hatched' : 'ended'
  ops.push({ c: 'batches', put: [stamp({ ...b, hatchDate: r.date, hatched, toGroupId: hatched > 0 ? r.toGroupId : '', eventId, status, notes: r.notes || b.notes })] })
  return commit(ops)
}

/** Reopen a finished batch (e.g. result entered too early). Hatchlings added to a group are taken back out. */
export function reopenBatch(id: string) {
  const b = by(data.batches, id)
  if (!b) return Promise.resolve(false)
  return commit([
    { c: 'events', del: b.eventId ? [b.eventId] : [] },
    { c: 'batches', put: [stamp({ ...b, status: 'incubating', hatched: 0, hatchDate: '', toGroupId: '', eventId: '' })] },
  ])
}

export function deleteBatch(id: string) {
  const b = by(data.batches, id)
  return commit([
    { c: 'batchLogs', del: data.batchLogs.filter((l) => l.batchId === id).map((l) => l.id) },
    { c: 'birds', put: data.birds.filter((x) => x.batchId === id).map((x) => stamp({ ...x, batchId: '' })) },
    // Hatchlings already added to a group stay counted; the entry just loses its batch link.
    { c: 'events', put: b?.eventId && by(data.events, b.eventId) ? [stamp({ ...by(data.events, b.eventId)!, detail: `From incubation batch ${b.name} (deleted)` })] : [] },
    { c: 'batches', del: [id] },
  ])
}

// ---------- inventory ----------

export function saveItem(i: Item, opening?: { qty: number; date: string }) {
  const rec = stamp(i)
  const ops: Op[] = [{ c: 'items', put: [rec] }]
  if (opening && opening.qty > 0)
    ops.push({ c: 'stock', put: [stamp({ id: '', itemId: rec.id, date: opening.date, kind: 'opening', qty: opening.qty, cost: null, supplier: '', feedingId: '', moneyId: '', notes: '', createdAt: '', updatedAt: '' } satisfies StockMove)] })
  return commit(ops).then((ok) => (ok ? rec : null))
}

export function deleteItem(id: string) {
  return commit([
    { c: 'stock', del: data.stock.filter((s) => s.itemId === id).map((s) => s.id) },
    { c: 'feedings', put: data.feedings.filter((f) => f.itemId === id).map((f) => stamp({ ...f, itemId: '' })) },
    { c: 'schedules', put: data.schedules.filter((f) => f.itemId === id).map((f) => stamp({ ...f, itemId: '' })) },
    { c: 'items', del: [id] },
  ])
}

/** Save a stock movement. A priced purchase can also be kept as one linked expense record. */
export function saveStock(m: StockMove, o: { expense?: boolean; method?: string } = {}) {
  const rec = stamp(m)
  const ops: Op[] = []
  const linked = rec.moneyId ? by(data.money, rec.moneyId) : undefined
  if (rec.kind === 'purchase' && o.expense && rec.cost && rec.cost > 0) {
    const item = by(data.items, rec.itemId)
    const money: Money = linked
      ? stamp({ ...linked, amount: rec.cost, date: rec.date, qty: rec.qty, party: rec.supplier })
      : newMoney({ type: 'expense', category: item?.category === 'feed' ? 'Feed' : item?.category === 'vet' ? 'Veterinary' : item?.category === 'packaging' ? 'Packaging' : 'Supplies', amount: rec.cost, date: rec.date, description: `Purchase: ${item?.name ?? 'item'}`, qty: rec.qty, party: rec.supplier, method: o.method ?? '', linkId: rec.id })
    rec.moneyId = money.id
    ops.push({ c: 'money', put: [money] })
  } else if (linked && !o.expense) {
    ops.push({ c: 'money', del: [linked.id] })
    rec.moneyId = ''
  }
  ops.push({ c: 'stock', put: [rec] })
  return commit(ops)
}

export function deleteStock(id: string, alsoExpense: boolean) {
  const s = by(data.stock, id)
  if (!s) return Promise.resolve(false)
  const ops: Op[] = [{ c: 'stock', del: [id] }]
  if (s.feedingId) {
    const f = by(data.feedings, s.feedingId)
    if (f) ops.push({ c: 'feedings', put: [stamp({ ...f, itemId: '' })] })
  }
  if (s.moneyId && alsoExpense) ops.push({ c: 'money', del: [s.moneyId] })
  return commit(ops)
}

// ---------- money ----------

export const saveMoney = (m: Money) => commit([{ c: 'money', put: [stamp(m)] }])
export function deleteMoney(id: string) {
  return commit([
    { c: 'events', put: data.events.filter((e) => e.moneyId === id).map((e) => stamp({ ...e, moneyId: '' })) },
    { c: 'stock', put: data.stock.filter((s) => s.moneyId === id).map((s) => stamp({ ...s, moneyId: '' })) },
    { c: 'money', del: [id] },
  ])
}

// ---------- whole database ----------

export async function restoreData(next: AppData, reason: string) {
  await saveSnapshot(reason, data).catch(() => {})
  const prev = data
  data = next
  emit()
  try {
    await replaceAll(next)
    return true
  } catch {
    data = prev
    emit()
    return false
  }
}

/** Clear everything, then put the starter species, breeds and feed types back. */
export async function clearAllData() {
  const p = presetRecords()
  return restoreData({ ...emptyData(), ...p }, 'Before resetting all data')
}

export const _test = { commit }
