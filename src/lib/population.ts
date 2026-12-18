// Population counting. A group's population = its head count (birds kept as numbers, from
// the sum of its lifecycle event deltas) + individually registered live birds in it.
// Nothing here is stored: counts are always derived from records, so they cannot drift.
import { isActiveBird } from './constants'
import type { AppData, Bird, Group, LifeEvent } from './types'

export interface Counts {
  male: number
  female: number
  unknown: number
  total: number
}
const zero = (): Counts => ({ male: 0, female: 0, unknown: 0, total: 0 })
const add = (a: Counts, b: Counts): Counts => ({ male: a.male + b.male, female: a.female + b.female, unknown: a.unknown + b.unknown, total: a.total + b.total })

export function headcount(events: LifeEvent[], groupId: string, upTo?: string): Counts {
  const c = zero()
  for (const e of events) {
    if (e.groupId !== groupId || e.birdId) continue
    if (upTo && e.date > upTo) continue
    c.male += e.dMale
    c.female += e.dFemale
    c.unknown += e.dUnknown
  }
  c.total = c.male + c.female + c.unknown
  return c
}

export function registered(birds: Bird[], groupId: string): Counts {
  const c = zero()
  for (const b of birds) {
    if (b.groupId !== groupId || !isActiveBird(b.status)) continue
    c[b.sex]++
    c.total++
  }
  return c
}

export interface GroupPop {
  head: Counts
  reg: Counts
  all: Counts
}

export function groupPop(d: Pick<AppData, 'events' | 'birds'>, groupId: string): GroupPop {
  const head = headcount(d.events, groupId)
  const reg = registered(d.birds, groupId)
  return { head, reg, all: add(head, reg) }
}

/** Every live bird: all group head counts + every live registered bird (in a group or not). */
export function totalPopulation(d: AppData): Counts {
  let c = zero()
  for (const g of d.groups) c = add(c, headcount(d.events, g.id))
  for (const b of d.birds) {
    if (!isActiveBird(b.status)) continue
    c[b.sex]++
    c.total++
  }
  return c
}

export function bySpecies(d: AppData): { id: string; name: string; count: number }[] {
  const m = new Map<string, number>()
  for (const g of d.groups) m.set(g.speciesId, (m.get(g.speciesId) ?? 0) + headcount(d.events, g.id).total)
  for (const b of d.birds) if (isActiveBird(b.status)) m.set(b.speciesId, (m.get(b.speciesId) ?? 0) + 1)
  const names = new Map(d.species.map((s) => [s.id, s.name]))
  return [...m]
    .filter(([, n]) => n > 0)
    .map(([id, count]) => ({ id, name: names.get(id) ?? 'Unspecified', count }))
    .sort((a, b) => b.count - a.count)
}

export function byBreed(d: AppData): { id: string; name: string; count: number }[] {
  const m = new Map<string, number>()
  for (const g of d.groups) m.set(g.breedId, (m.get(g.breedId) ?? 0) + headcount(d.events, g.id).total)
  for (const b of d.birds) if (isActiveBird(b.status)) m.set(b.breedId, (m.get(b.breedId) ?? 0) + 1)
  const names = new Map(d.breeds.map((s) => [s.id, s.name]))
  return [...m]
    .filter(([, n]) => n > 0)
    .map(([id, count]) => ({ id, name: names.get(id) ?? 'Unspecified breed', count }))
    .sort((a, b) => b.count - a.count)
}

/** Date a registered bird entered the flock. */
export const birdInDate = (b: Bird) => b.acquiredOn || b.hatchDate || b.createdAt.slice(0, 10)

/** Date a registered bird left the flock (sale, death, archive), from its history. */
export function birdOutDate(b: Bird, events: LifeEvent[]): string {
  if (isActiveBird(b.status)) return ''
  const ev = events.filter((e) => e.birdId === b.id && ['sold', 'died', 'culled', 'archived'].includes(e.kind)).sort((a, z) => z.date.localeCompare(a.date))[0]
  return ev?.date ?? b.updatedAt.slice(0, 10)
}

/** Population at the end of a given day, optionally for one group. */
export function populationOn(d: AppData, day: string, groupId = ''): number {
  let n = 0
  for (const g of d.groups) if (!groupId || g.id === groupId) n += headcount(d.events, g.id, day).total
  for (const b of d.birds) {
    if (groupId && b.groupId !== groupId) continue
    const inD = birdInDate(b)
    const out = birdOutDate(b, d.events)
    if (inD <= day && (!out || out > day)) n++
  }
  return n
}

/** Head-count changes in a date range, by kind (for reports). */
export function movements(d: AppData, from: string, to: string, groupId = '') {
  const res = { added: 0, hatched: 0, sold: 0, died: 0, culled: 0, transferredIn: 0, transferredOut: 0, adjusted: 0 }
  const inRange = (e: LifeEvent) => e.date >= from && e.date <= to && (!groupId || e.groupId === groupId)
  for (const e of d.events) {
    if (!inRange(e)) continue
    const n = Math.abs(e.dMale + e.dFemale + e.dUnknown)
    const one = e.birdId ? 1 : n
    switch (e.kind) {
      case 'start':
      case 'acquired':
        res.added += one
        break
      case 'hatched':
        res.hatched += one
        break
      case 'sold':
        res.sold += one
        break
      case 'died':
        res.died += one
        break
      case 'culled':
        res.culled += one
        break
      case 'transfer_in':
        if (groupId) res.transferredIn += one
        break
      case 'transfer_out':
        if (groupId) res.transferredOut += one
        break
      case 'adjust':
        res.adjusted += e.dMale + e.dFemale + e.dUnknown
        break
    }
  }
  // Registered birds added in range (their "in" date), counted once.
  for (const b of d.birds) {
    if (groupId && b.groupId !== groupId) continue
    const inD = birdInDate(b)
    if (inD >= from && inD <= to && !d.events.some((e) => e.birdId === b.id && (e.kind === 'acquired' || e.kind === 'hatched'))) {
      if (b.hatchDate && b.hatchDate === inD) res.hatched++
      else res.added++
    }
  }
  return res
}

export const birdLabel = (b: Pick<Bird, 'tag' | 'name'> | undefined) => (b ? [b.tag, b.name].filter(Boolean).join(' · ') || 'Unnamed bird' : 'Removed bird')

export const groupLabel = (g: Group | undefined) => g?.name ?? 'Removed group'
