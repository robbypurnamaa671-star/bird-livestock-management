// CSV exports. Every export takes the full data and an optional date range / group filter.
import { BIRD_STATUSES, EVENT_LABELS, healthKind, healthStatus, itemCategory, STOCK_KINDS, taskKind } from './constants'
import { usable, hatchRate } from './production'
import { onHand } from './inventory'
import type { AppData } from './types'

type Cell = string | number | boolean | null | undefined

function cell(v: Cell): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'boolean') return v ? 'yes' : 'no'
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : ''
  let s = v
  // Spreadsheet formula injection guard.
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCSV(rows: Cell[][]): string {
  return '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

export interface Filter {
  from: string
  to: string
  groupId: string
}

const inRange = (d: string, f: Filter) => d >= f.from && d <= f.to

function names(d: AppData) {
  const sp = new Map(d.species.map((x) => [x.id, x.name]))
  const br = new Map(d.breeds.map((x) => [x.id, x.name]))
  const gr = new Map(d.groups.map((x) => [x.id, x.name]))
  const bi = new Map(d.birds.map((x) => [x.id, [x.tag, x.name].filter(Boolean).join(' · ') || 'Bird']))
  const ft = new Map(d.feedTypes.map((x) => [x.id, x.name]))
  const it = new Map(d.items.map((x) => [x.id, x.name]))
  const bg = new Map(d.breedingGroups.map((x) => [x.id, x.name]))
  return { sp, br, gr, bi, ft, it, bg }
}

const target = (n: ReturnType<typeof names>, r: { target: string; groupId: string; birdId: string; breedingGroupId?: string }) =>
  r.target === 'group' ? (n.gr.get(r.groupId) ?? '') : r.target === 'bird' ? (n.bi.get(r.birdId) ?? '') : r.target === 'breeding' ? (n.bg.get(r.breedingGroupId ?? '') ?? '') : ''

const groupMatch = (d: AppData, f: Filter, r: { groupId?: string; birdId?: string }) => {
  if (!f.groupId) return true
  if (r.groupId === f.groupId) return true
  const b = r.birdId ? d.birds.find((x) => x.id === r.birdId) : undefined
  return b?.groupId === f.groupId
}

export function birdsCSV(d: AppData, f: Filter): string {
  const n = names(d)
  return toCSV([
    ['ID / tag', 'Name', 'Species', 'Breed', 'Sex', 'Hatch date', 'Age estimate', 'Acquired on', 'Source', 'Weight (g)', 'Color / description', 'Location', 'Purchase price', 'Status', 'Group', 'Notes'],
    ...d.birds.filter((b) => !f.groupId || b.groupId === f.groupId).map((b) => [b.tag, b.name, n.sp.get(b.speciesId), n.br.get(b.breedId), b.sex, b.hatchDate, b.ageEstimate, b.acquiredOn, b.acquiredFrom, b.weight, b.color, b.location, b.price, BIRD_STATUSES.find((s) => s.value === b.status)?.label, n.gr.get(b.groupId), b.notes]),
  ])
}

export function eventsCSV(d: AppData, f: Filter): string {
  const n = names(d)
  return toCSV([
    ['Date', 'Event', 'Group', 'Bird', 'Other group', 'Males', 'Females', 'Unsexed', 'Amount', 'Detail', 'Notes'],
    ...d.events
      .filter((e) => inRange(e.date, f) && (!f.groupId || e.groupId === f.groupId))
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((e) => [e.date, EVENT_LABELS[e.kind], n.gr.get(e.groupId), n.bi.get(e.birdId), n.gr.get(e.otherGroupId), e.dMale || null, e.dFemale || null, e.dUnknown || null, e.amount, e.detail, e.notes]),
  ])
}

export function feedingsCSV(d: AppData, f: Filter): string {
  const n = names(d)
  return toCSV([
    ['Date', 'Time', 'Fed to', 'Feed', 'Quantity', 'Unit', 'Consumed', 'Consumed is', 'Inventory item', 'Notes'],
    ...d.feedings
      .filter((x) => inRange(x.at.slice(0, 10), f) && groupMatch(d, f, x))
      .sort((a, b) => a.at.localeCompare(b.at))
      .map((x) => [x.at.slice(0, 10), x.at.slice(11), target(n, x), n.ft.get(x.feedTypeId), x.qty, x.unit, x.consumed, x.consumedKind, n.it.get(x.itemId), x.notes]),
  ])
}

export function healthCSV(d: AppData, f: Filter): string {
  const n = names(d)
  return toCSV([
    ['Date', 'Type', 'Bird / group', 'Birds affected', 'Symptoms', 'Condition', 'Appetite', 'Activity', 'Weight (g)', 'Status', 'Diagnosis', 'Diagnosis by', 'Veterinarian', 'Product / vaccine', 'Dosage (as prescribed)', 'Duration', 'Responsible', 'Next date', 'Isolated', 'Resolved', 'Notes'],
    ...d.health
      .filter((x) => inRange(x.date, f) && groupMatch(d, f, x))
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((h) => [h.date, healthKind(h.kind), target(n, h), h.affected, h.symptoms.join('; '), h.condition, h.appetite, h.activity, h.weight, healthStatus(h.status).label, h.diagnosis, h.diagnosisBy === 'vet' ? 'Veterinarian' : h.diagnosisBy === 'own' ? 'Own observation' : '', h.vetName, h.product, h.dosage, h.duration, h.responsible, h.nextDate, h.isolated, h.resolved, h.notes]),
  ])
}

export function eggsCSV(d: AppData, f: Filter): string {
  const n = names(d)
  return toCSV([
    ['Date', 'Source', 'Total eggs', 'Broken', 'Damaged', 'Rejected', 'Usable', 'Selected for hatching', 'Laying females', 'Quality', 'Notes'],
    ...d.eggs
      .filter((x) => inRange(x.date, f) && groupMatch(d, f, x))
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((e) => [e.date, target(n, e), e.total, e.broken, e.damaged, e.rejected, usable(e), e.selected, e.layingFemales, e.quality, e.notes]),
  ])
}

export function batchesCSV(d: AppData, f: Filter): string {
  const n = names(d)
  return toCSV([
    ['Batch', 'Species', 'Start date', 'Eggs set', 'Incubation days', 'Status', 'Removed at candling', 'Hatch date', 'Hatched', 'Unsuccessful', 'Hatch success %', 'Added to group', 'Notes'],
    ...d.batches
      .filter((b) => inRange(b.startDate, f))
      .map((b) => [b.name, n.sp.get(b.speciesId), b.startDate, b.eggs, b.incubationDays, b.status, b.removed, b.hatchDate, b.status === 'incubating' ? null : b.hatched, b.status === 'incubating' ? null : b.eggs - b.hatched, b.status === 'incubating' ? null : hatchRate(b), n.gr.get(b.toGroupId), b.notes]),
  ])
}

export function inventoryCSV(d: AppData): string {
  const n = names(d)
  return toCSV([
    ['Item', 'Category', 'Feed type', 'On hand', 'Unit', 'Minimum stock', 'Supplier', 'Storage', 'Expiry', 'Archived', 'Notes'],
    ...d.items.map((i) => [i.name, itemCategory(i.category), n.ft.get(i.feedTypeId), onHand(d.stock, i.id), i.unit, i.minStock, i.supplier, i.storage, i.expiry, i.archived, i.notes]),
  ])
}

export function stockCSV(d: AppData, f: Filter): string {
  const n = names(d)
  const unit = new Map(d.items.map((i) => [i.id, i.unit]))
  return toCSV([
    ['Date', 'Item', 'Movement', 'Quantity', 'Unit', 'Cost', 'Supplier', 'Notes'],
    ...d.stock
      .filter((s) => inRange(s.date, f))
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((s) => [s.date, n.it.get(s.itemId), STOCK_KINDS[s.kind], s.qty, unit.get(s.itemId), s.cost, s.supplier, s.notes]),
  ])
}

export function moneyCSV(d: AppData, f: Filter): string {
  const n = names(d)
  return toCSV([
    ['Date', 'Type', 'Category', 'Amount', 'Currency', 'Description', 'Quantity', 'Buyer / supplier', 'Payment method', 'Bird / group', 'Notes'],
    ...d.money
      .filter((m) => inRange(m.date, f) && groupMatch(d, f, m))
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((m) => [m.date, m.type, m.category, m.amount, m.currency, m.description, m.qty, m.party, m.method, target(n, m), m.notes]),
  ])
}

export function tasksCSV(d: AppData): string {
  const n = names(d)
  return toCSV([
    ['Task', 'Type', 'Next due', 'Time', 'Repeats', 'Every', 'Group', 'Bird', 'Reminder', 'Done', 'Times completed', 'Notes'],
    ...d.tasks.map((t) => [t.title, taskKind(t.kind), t.due, t.time, t.repeat, t.every, n.gr.get(t.groupId), n.bi.get(t.birdId), t.notify, t.done, d.taskLogs.filter((l) => l.taskId === t.id && l.status === 'done').length, t.notes]),
  ])
}

export const CSV_EXPORTS = [
  { key: 'birds', label: 'Birds', fn: birdsCSV },
  { key: 'events', label: 'Lifecycle & population events', fn: eventsCSV },
  { key: 'feedings', label: 'Feeding records', fn: feedingsCSV },
  { key: 'health', label: 'Health records', fn: healthCSV },
  { key: 'eggs', label: 'Egg production', fn: eggsCSV },
  { key: 'incubation', label: 'Incubation batches', fn: batchesCSV },
  { key: 'inventory', label: 'Inventory (current stock)', fn: (d: AppData) => inventoryCSV(d) },
  { key: 'stock', label: 'Stock movements', fn: stockCSV },
  { key: 'finance', label: 'Income & expenses', fn: moneyCSV },
  { key: 'tasks', label: 'Tasks', fn: (d: AppData) => tasksCSV(d) },
] as const
