import { describe, expect, it } from 'vitest'
import { addDays, todayISO } from '../lib/date'
import { convert, onHand, stockLevel } from '../lib/inventory'
import { byCategory, findDuplicate, summarize, sumMoney } from '../lib/money'
import { headcount, populationOn } from '../lib/population'
import { eggTotals, expectedHatch, findSameDayRecord, hatchRate, productionRate, unsuccessful, usable } from '../lib/production'
import { nextDue, occurrences, slotsFor } from '../lib/schedule'
import type { AppData, EggRecord, LifeEvent, Money, Schedule, StockMove } from '../lib/types'
import { parseBackup, sanitizeData, makeBackup } from '../lib/validate'
import { emptyData } from '../lib/db'
import { toCSV } from '../lib/csv'

const ev = (p: Partial<LifeEvent>): LifeEvent => ({ id: Math.random().toString(36).slice(2), date: '2026-01-01', kind: 'adjust', birdId: '', groupId: 'g1', otherGroupId: '', dMale: 0, dFemale: 0, dUnknown: 0, amount: null, moneyId: '', detail: '', notes: '', createdAt: '', updatedAt: '', ...p })
const egg = (p: Partial<EggRecord>): EggRecord => ({ id: Math.random().toString(36).slice(2), date: '2026-03-01', target: 'group', groupId: 'g1', birdId: '', breedingGroupId: '', total: 10, broken: 0, damaged: 0, rejected: 0, selected: 0, layingFemales: null, quality: '', notes: '', createdAt: '', updatedAt: '', ...p })
const money = (p: Partial<Money>): Money => ({ id: Math.random().toString(36).slice(2), type: 'expense', category: 'Feed', amount: 0, currency: 'IDR', date: '2026-03-01', description: '', qty: null, party: '', method: '', target: 'none', groupId: '', birdId: '', linkId: '', notes: '', createdAt: '', updatedAt: '', ...p })

describe('population', () => {
  it('sums head-count events per sex and respects dates', () => {
    const events = [ev({ kind: 'start', dFemale: 20, dMale: 2 }), ev({ kind: 'sold', date: '2026-02-01', dFemale: -5 }), ev({ kind: 'died', date: '2026-02-03', dMale: -1 }), ev({ groupId: 'g2', dFemale: 99 })]
    expect(headcount(events, 'g1')).toEqual({ male: 1, female: 15, unknown: 0, total: 16 })
    expect(headcount(events, 'g1', '2026-01-31').total).toBe(22)
  })
  it('counts registered birds until they leave the flock', () => {
    const d: AppData = { ...emptyData(), groups: [{ id: 'g1' } as never] }
    d.events = [ev({ kind: 'start', dFemale: 3 })]
    d.birds = [{ id: 'b1', groupId: 'g1', status: 'sold', sex: 'female', acquiredOn: '2026-01-10', hatchDate: '', createdAt: '2026-01-10T00:00:00Z', updatedAt: '2026-03-01T00:00:00Z' } as never]
    d.events.push(ev({ kind: 'sold', birdId: 'b1', date: '2026-02-15' }))
    expect(populationOn(d, '2026-01-05')).toBe(3)
    expect(populationOn(d, '2026-02-01')).toBe(4)
    expect(populationOn(d, '2026-02-15')).toBe(3)
  })
})

describe('eggs', () => {
  it('computes usable eggs and totals', () => {
    expect(usable({ total: 30, broken: 2, damaged: 1, rejected: 3 })).toBe(24)
    const t = eggTotals([egg({ total: 30, broken: 2, damaged: 1, rejected: 3 }), egg({ date: '2026-03-02', total: 20 })], '2026-03-01', '2026-03-02')
    expect(t.total).toBe(50)
    expect(t.usable).toBe(44)
    expect(t.usablePct).toBe(88)
    expect(t.avgPerDay).toBe(25)
  })
  it('hen-day rate only uses records with a female count', () => {
    const r = productionRate([egg({ total: 8, layingFemales: 10 }), egg({ date: '2026-03-02', total: 9, layingFemales: 10 }), egg({ date: '2026-03-03', total: 50 })], '2026-03-01', '2026-03-31')
    expect(r.rate).toBe(85)
    expect(r.skipped).toBe(1)
  })
  it('detects a second record for the same source and day', () => {
    const a = egg({})
    expect(findSameDayRecord([a], egg({}))).toBe(a)
    expect(findSameDayRecord([a], egg({ groupId: 'g2' }))).toBeUndefined()
    expect(findSameDayRecord([a], { ...a })).toBeUndefined()
  })
})

describe('incubation', () => {
  it('expected hatch, rate and zero hatch', () => {
    expect(expectedHatch({ startDate: '2026-01-30', incubationDays: 21 })).toBe('2026-02-20')
    expect(hatchRate({ eggs: 40, hatched: 31 })).toBe(77.5)
    expect(hatchRate({ eggs: 12, hatched: 0 })).toBe(0)
    expect(unsuccessful({ eggs: 12, hatched: 0, status: 'ended' })).toBe(12)
  })
})

describe('inventory', () => {
  it('converts compatible units only', () => {
    expect(convert(500, 'g', 'kg')).toBe(0.5)
    expect(convert(2, 'L', 'ml')).toBe(2000)
    expect(convert(1, 'kg', 'L')).toBeNull()
  })
  it('stock level from movements', () => {
    const s = [{ itemId: 'i', id: 'a', qty: 50 }, { itemId: 'i', id: 'b', qty: -12.5 }, { itemId: 'x', id: 'c', qty: 9 }] as StockMove[]
    expect(onHand(s, 'i')).toBe(37.5)
    expect(onHand(s, 'i', 'b')).toBe(50)
    expect(stockLevel({ minStock: 40 } as never, 37.5)).toBe('low')
    expect(stockLevel({ minStock: null } as never, -1)).toBe('negative')
  })
})

describe('money', () => {
  it('adds decimals exactly and keeps currencies apart', () => {
    expect(sumMoney([0.1, 0.2])).toBe(0.3)
    const list = [money({ type: 'income', amount: 150000 }), money({ amount: 49999.99, currency: 'IDR' }), money({ type: 'income', amount: 10.5, currency: 'USD' })]
    const s = summarize(list, 'IDR')
    expect(s.income).toBe(150000)
    expect(s.expense).toBe(49999.99)
    expect(s.net).toBe(100000.01)
    expect(s.other).toEqual([{ currency: 'USD', income: 10.5, expense: 0, count: 1 }])
    expect(byCategory(list, 'expense', 'IDR')[0]).toMatchObject({ category: 'Feed', amount: 49999.99, share: 1 })
  })
  it('finds likely duplicates', () => {
    const a = money({ amount: 100, description: 'Layer feed' })
    expect(findDuplicate([a], money({ amount: 100, description: 'layer feed ' }))).toBe(a)
    expect(findDuplicate([a], money({ amount: 101, description: 'Layer feed' }))).toBeUndefined()
  })
})

describe('tasks and schedules', () => {
  it('recurring tasks skip missed past occurrences', () => {
    const today = todayISO()
    expect(nextDue({ due: addDays(today, -10), repeat: 'daily', every: 1 }, today)).toBe(today)
    expect(nextDue({ due: '2026-01-31', repeat: 'monthly', every: 1 }, '2026-01-01')).toBe('2026-02-28')
    expect(occurrences({ due: '2026-01-01', repeat: 'weekly', every: 2, done: false } as never, '2026-01-01', '2026-02-01')).toEqual(['2026-01-01', '2026-01-15', '2026-01-29'])
  })
  it('feeding slots and their state', () => {
    const today = todayISO()
    const s: Schedule = { id: 's', title: 'A', target: 'none', groupId: '', birdId: '', feedTypeId: '', qty: null, unit: 'kg', itemId: '', times: ['06:00', '23:59'], days: [0, 1, 2, 3, 4, 5, 6], startDate: addDays(today, -3), active: true, notes: '', createdAt: '', updatedAt: '' }
    const now = new Date()
    now.setHours(12, 0)
    const slots = slotsFor({ schedules: [s], scheduleDone: [{ id: `s|${today}|06:00`, scheduleId: 's', date: today, time: '06:00', status: 'done', feedingId: '', at: '' }] }, today, now)
    expect(slots.map((x) => x.state)).toEqual(['done', 'pending'])
    expect(slotsFor({ schedules: [s], scheduleDone: [] }, addDays(today, -1)).every((x) => x.state === 'missed')).toBe(true)
    expect(slotsFor({ schedules: [s], scheduleDone: [] }, addDays(today, -5))).toHaveLength(0)
  })
})

describe('validation and backup', () => {
  it('drops broken records and clears dangling links', () => {
    const raw = {
      groups: [{ id: 'g1', name: 'Layers' }, { id: 'g1', name: 'dup' }, { name: 'no id' }],
      birds: [{ id: 'b1', tag: 'A1', groupId: 'nope', motherId: 'b1', status: 'weird' }],
      eggs: [{ id: 'e1', date: '2026-01-01', total: 5, broken: 9, target: 'group', groupId: 'g1' }, { id: 'e2', date: 'bad', total: 1 }],
      money: [{ id: 'm1', type: 'income', category: 'Egg sales', amount: -5, date: '2026-01-01' }],
    }
    const { data, dropped } = sanitizeData(raw)
    expect(data.groups).toHaveLength(1)
    expect(data.birds[0]).toMatchObject({ groupId: '', motherId: '', status: 'healthy' })
    expect(data.eggs).toHaveLength(1)
    expect(data.eggs[0].broken).toBe(5)
    expect(data.money).toHaveLength(0)
    expect(dropped).toBe(4)
  })
  it('round-trips a backup and rejects bad files', () => {
    const d = { ...emptyData(), groups: [{ id: 'g1', name: 'Layers', speciesId: '', breedId: '', purpose: '', location: '', startDate: '2026-01-01', status: 'active', notes: '', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' }] } as AppData
    const r = parseBackup(makeBackup(d, { currency: 'USD' }))
    expect(r.data.groups).toEqual(d.groups)
    expect(r.settings).toEqual({ currency: 'USD' })
    expect(() => parseBackup('not json')).toThrow('not valid JSON')
    expect(() => parseBackup(JSON.stringify({ app: 'other', data: {} }))).toThrow('not a Bird Livestock')
    expect(() => parseBackup(JSON.stringify({ app: 'bird-livestock-management', version: 99, data: {} }))).toThrow('newer version')
    expect(() => parseBackup(JSON.stringify({ app: 'bird-livestock-management', version: 1, data: { groups: [{ id: 'x' }] } }))).toThrow('None of the records')
  })
  it('CSV escapes and guards formulas', () => {
    expect(toCSV([['a,b', '=SUM(A1)', 3, null]])).toBe('\uFEFF"a,b",\'=SUM(A1),3,\r\n')
  })
})
