// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Feeding, Group, Item } from '../lib/types'

async function fresh() {
  vi.resetModules()
  const store = await import('../lib/store')
  await store.initStore()
  return store
}

const group = (id: string, name: string): Group => ({ id, name, speciesId: 'sp_chicken', breedId: '', purpose: '', location: '', startDate: '2026-01-01', status: 'active', notes: '', createdAt: '', updatedAt: '' })
const item: Item = { id: 'i1', name: 'Layer feed', category: 'feed', feedTypeId: 'ft_2', unit: 'kg', minStock: 10, supplier: '', storage: '', expiry: '', archived: false, notes: '', createdAt: '', updatedAt: '' }

describe('store + IndexedDB', () => {
  beforeEach(async () => {
    localStorage.clear()
    await new Promise<void>((r) => {
      const req = indexedDB.deleteDatabase('bird-livestock')
      req.onsuccess = req.onerror = req.onblocked = () => r()
    })
  })

  it('seeds species, breeds and feed types once and persists data across restarts', async () => {
    let s = await fresh()
    expect(s.getData().species.map((x) => x.name)).toContain('Quail')
    expect(s.getData().feedTypes.length).toBe(9)
    await s.saveGroup(group('g1', 'Layers A'), { male: 1, female: 20, unknown: 0, date: '2026-01-01' })
    s = await fresh()
    expect(s.getData().groups).toHaveLength(1)
    expect(s.getData().species).toHaveLength(6)
    const { groupPop } = await import('../lib/population')
    expect(groupPop(s.getData(), 'g1').all.total).toBe(21)
  })

  it('movements: sale with income, transfer, death, and refusing to go negative', async () => {
    const s = await fresh()
    const { headcount } = await import('../lib/population')
    await s.saveGroup(group('g1', 'A'), { male: 2, female: 20, unknown: 0, date: '2026-01-01' })
    await s.saveGroup(group('g2', 'B'))
    expect(await s.recordMovement({ groupId: 'g1', kind: 'sold', date: '2026-02-01', male: 0, female: 5, unknown: 0, amount: 250000, income: true, notes: '' })).toBe('')
    expect(s.getData().money).toHaveLength(1)
    expect(s.getData().money[0]).toMatchObject({ type: 'income', amount: 250000, category: 'Bird sales' })
    expect(await s.recordMovement({ groupId: 'g1', kind: 'transfer', toGroupId: 'g2', date: '2026-02-02', male: 1, female: 5, unknown: 0, notes: '' })).toBe('')
    expect(await s.recordMovement({ groupId: 'g1', kind: 'died', date: '2026-02-03', male: 2, female: 0, unknown: 0, notes: '' })).toMatch(/Not enough/)
    expect(headcount(s.getData().events, 'g1')).toMatchObject({ male: 1, female: 10, total: 11 })
    expect(headcount(s.getData().events, 'g2')).toMatchObject({ male: 1, female: 5, total: 6 })
    // Deleting one half of a transfer removes both halves.
    const tin = s.getData().events.find((e) => e.kind === 'transfer_in')!
    expect(await s.deleteEvent(tin.id)).toBe('')
    expect(headcount(s.getData().events, 'g1').total).toBe(17)
    expect(headcount(s.getData().events, 'g2').total).toBe(0)
    // Deleting the starting population would make the count negative after the sale.
    const start = s.getData().events.find((e) => e.kind === 'start')!
    expect(await s.deleteEvent(start.id)).toMatch(/negative/)
  })

  it('registering a bird from a group head count does not double count; sale and archive', async () => {
    const s = await fresh()
    const { groupPop, totalPopulation } = await import('../lib/population')
    await s.saveGroup(group('g1', 'A'), { male: 0, female: 10, unknown: 0, date: '2026-01-01' })
    const bird = await s.saveBird({ id: 'b1', tag: 'A-1', name: '', speciesId: 'sp_chicken', breedId: '', sex: 'female', hatchDate: '', ageEstimate: '', acquiredOn: '2026-01-01', acquiredFrom: '', weight: 1800, color: '', location: '', price: null, status: 'healthy', groupId: 'g1', motherId: '', fatherId: '', batchId: '', photo: '', notes: '', createdAt: '', updatedAt: '' }, { fromHeadcount: true })
    expect(bird).toBeTruthy()
    expect(groupPop(s.getData(), 'g1').all.total).toBe(10)
    await s.birdExit('b1', 'sold', '2026-03-01', { amount: 75000, income: true })
    expect(groupPop(s.getData(), 'g1').all.total).toBe(9)
    expect(s.getData().money.find((m) => m.linkId)).toMatchObject({ amount: 75000, birdId: 'b1' })
    expect(s.getData().events.filter((e) => e.birdId === 'b1').map((e) => e.kind)).toEqual(['acquired', 'sold'])
    // Archiving the group closes the remaining count but keeps the history.
    await s.archiveGroup('g1', '2026-04-01')
    expect(totalPopulation(s.getData()).total).toBe(0)
    expect(s.getData().events.length).toBeGreaterThan(3)
    expect(s.getData().birds[0].status).toBe('sold')
  })

  it('feeding linked to inventory keeps stock in step (edit, delete, unit conversion)', async () => {
    const s = await fresh()
    const { onHand } = await import('../lib/inventory')
    await s.saveItem(item, { qty: 50, date: '2026-01-01' })
    const f: Feeding = { id: 'f1', at: '2026-01-02T07:00', target: 'none', groupId: '', birdId: '', feedTypeId: 'ft_2', qty: 2500, unit: 'g', consumed: null, consumedKind: '', itemId: 'i1', scheduleId: '', notes: '', createdAt: '', updatedAt: '' }
    await s.saveFeeding(f)
    await s.saveFeeding({ ...f, id: 'f2', at: '2026-01-02T16:00', qty: 3, unit: 'kg' })
    expect(onHand(s.getData().stock, 'i1')).toBe(44.5)
    await s.saveFeeding({ ...f, qty: 1000 })
    expect(onHand(s.getData().stock, 'i1')).toBe(46)
    expect(s.getData().stock.filter((m) => m.feedingId === 'f1')).toHaveLength(1)
    await s.deleteFeeding('f2')
    expect(onHand(s.getData().stock, 'i1')).toBe(49)
  })

  it('purchase creates one linked expense that follows edits', async () => {
    const s = await fresh()
    await s.saveItem(item)
    await s.saveStock({ id: 'p1', itemId: 'i1', date: '2026-01-05', kind: 'purchase', qty: 50, cost: 400000, supplier: 'Toko', feedingId: '', moneyId: '', notes: '', createdAt: '', updatedAt: '' }, { expense: true })
    expect(s.getData().money).toHaveLength(1)
    const p = s.getData().stock.find((x) => x.id === 'p1')!
    await s.saveStock({ ...p, cost: 420000 }, { expense: true })
    expect(s.getData().money).toHaveLength(1)
    expect(s.getData().money[0].amount).toBe(420000)
    await s.deleteStock('p1', true)
    expect(s.getData().money).toHaveLength(0)
  })

  it('hatch result adds hatchlings once and reopening takes them back', async () => {
    const s = await fresh()
    const { headcount } = await import('../lib/population')
    await s.saveGroup(group('g1', 'Chicks'))
    await s.saveBatch({ id: 'x', name: 'B1', speciesId: 'sp_chicken', breedingGroupId: '', startDate: '2026-01-01', eggs: 24, incubationDays: 21, tempC: null, humidity: null, status: 'incubating', removed: 0, hatchDate: '', hatched: 0, toGroupId: '', eventId: '', notes: '', createdAt: '', updatedAt: '' })
    await s.saveBatchLog({ id: '', batchId: 'x', at: '2026-01-08T08:00', kind: 'candling', tempC: null, humidity: null, turns: null, clear: 4, notes: '', createdAt: '', updatedAt: '' })
    expect(s.getData().batches[0].removed).toBe(4)
    await s.recordHatch('x', { date: '2026-01-22', hatched: 18, toGroupId: 'g1', notes: '' })
    await s.recordHatch('x', { date: '2026-01-22', hatched: 17, toGroupId: 'g1', notes: '' })
    expect(headcount(s.getData().events, 'g1').unknown).toBe(17)
    expect(s.getData().batches[0]).toMatchObject({ status: 'hatched', hatched: 17 })
    await s.reopenBatch('x')
    expect(headcount(s.getData().events, 'g1').total).toBe(0)
    await s.recordHatch('x', { date: '2026-01-22', hatched: 0, toGroupId: 'g1', notes: '' })
    expect(s.getData().batches[0].status).toBe('ended')
    expect(headcount(s.getData().events, 'g1').total).toBe(0)
  })

  it('health record keeps one reminder task; recurring task completion and undo', async () => {
    const s = await fresh()
    const h = await s.saveHealth({ id: '', kind: 'vaccination', date: '2026-01-01', target: 'none', groupId: '', birdId: '', affected: null, symptoms: [], condition: '', appetite: '', activity: '', weight: null, status: 'ok', diagnosisBy: '', diagnosis: '', vetName: '', product: 'ND vaccine', dosage: '', duration: '', responsible: '', nextDate: '2027-01-01', isolated: false, isolationEnd: '', resolved: false, notes: '', createdAt: '', updatedAt: '' }, { reminder: true })
    await s.saveHealth({ ...h!, nextDate: '2027-02-01' }, { reminder: true })
    expect(s.getData().tasks).toHaveLength(1)
    expect(s.getData().tasks[0].due).toBe('2027-02-01')
    await s.deleteHealth(h!.id)
    expect(s.getData().tasks).toHaveLength(0)
    const { todayISO } = await import('../lib/date')
    await s.saveTask({ id: 't', title: 'Clean', kind: 'cleaning', due: todayISO(), time: '', repeat: 'weekly', every: 1, groupId: '', birdId: '', notify: false, done: false, notes: '', sourceId: '', createdAt: '', updatedAt: '' })
    const r = await s.completeTask('t')
    expect(s.getData().tasks[0].due > todayISO()).toBe(true)
    await s.undoTask(r!.prev, r!.log.id)
    expect(s.getData().tasks[0].due).toBe(todayISO())
    expect(s.getData().taskLogs).toHaveLength(0)
  })

  it('restore keeps a safety snapshot; reset brings presets back', async () => {
    const s = await fresh()
    const db = await import('../lib/db')
    await s.saveGroup(group('g1', 'A'))
    await s.clearAllData()
    expect(s.getData().groups).toHaveLength(0)
    expect(s.getData().species).toHaveLength(6)
    const snaps = await db.listSnapshots()
    expect(snaps[0].data.groups).toHaveLength(1)
  })
})
