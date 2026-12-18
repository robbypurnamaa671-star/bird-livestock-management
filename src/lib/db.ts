// IndexedDB persistence. One object store per collection, plus `meta` (schema info)
// and `snapshots` (safety copies taken before a restore or a full clear).
// Upgrades only ever add stores, so an app update never drops existing records.
// If IndexedDB is unavailable, a localStorage fallback keeps the app usable.
import { COLLECTIONS, type AppData, type Collection } from './types'

export const DB_NAME = 'bird-livestock'
const DB_VERSION = 1
const FALLBACK_KEY = 'bird-livestock:data'

export interface Snapshot {
  id: string
  createdAt: string
  reason: string
  counts: Record<Collection, number>
  data: AppData
}

export const emptyData = (): AppData => Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as AppData

let dbPromise: Promise<IDBDatabase> | null = null
let fallback = false

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => {
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((res, rej) => {
    tx.oncomplete = () => res()
    tx.onerror = () => rej(tx.error)
    tx.onabort = () => rej(tx.error ?? new Error('Transaction aborted'))
  })
}

export function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'))
    const r = indexedDB.open(DB_NAME, DB_VERSION)
    r.onupgradeneeded = () => {
      const db = r.result
      for (const c of COLLECTIONS) if (!db.objectStoreNames.contains(c)) db.createObjectStore(c, { keyPath: 'id' })
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' })
      if (!db.objectStoreNames.contains('snapshots')) db.createObjectStore('snapshots', { keyPath: 'id' })
    }
    r.onsuccess = () => {
      const db = r.result
      // Another tab/app version wants to upgrade: let it.
      db.onversionchange = () => db.close()
      resolve(db)
    }
    r.onerror = () => reject(r.error)
    r.onblocked = () => reject(new Error('Database upgrade blocked'))
  })
  return dbPromise
}

export function usingFallback() {
  return fallback
}

function readFallback(): AppData {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY)
    return raw ? (JSON.parse(raw) as AppData) : emptyData()
  } catch {
    return emptyData()
  }
}

let fallbackData: AppData = emptyData()
function writeFallback() {
  localStorage.setItem(FALLBACK_KEY, JSON.stringify(fallbackData))
}

/** Read every collection. Returns raw records; the caller sanitizes them. */
export async function loadAll(): Promise<AppData> {
  try {
    const db = await openDB()
    const tx = db.transaction(COLLECTIONS, 'readonly')
    const out = emptyData()
    await Promise.all(COLLECTIONS.map(async (c) => (out[c] = (await req(tx.objectStore(c).getAll())) as never)))
    const meta = db.transaction('meta', 'readwrite').objectStore('meta')
    meta.put({ key: 'schema', version: DB_VERSION, openedAt: new Date().toISOString() })
    return out
  } catch {
    fallback = true
    fallbackData = readFallback()
    return fallbackData
  }
}

export async function putRecords(c: Collection, recs: object[]): Promise<void> {
  if (!recs.length) return
  if (fallback) {
    const map = new Map((fallbackData[c] as { id: string }[]).map((r) => [r.id, r]))
    for (const r of recs as { id: string }[]) map.set(r.id, r)
    fallbackData = { ...fallbackData, [c]: [...map.values()] }
    return writeFallback()
  }
  const db = await openDB()
  const tx = db.transaction(c, 'readwrite')
  const s = tx.objectStore(c)
  for (const r of recs) s.put(r)
  return done(tx)
}

/** Several writes and deletes across collections, all-or-nothing. */
export async function batch(ops: { c: Collection; put?: object[]; del?: string[] }[]): Promise<void> {
  if (fallback) {
    for (const o of ops) {
      const map = new Map((fallbackData[o.c] as { id: string }[]).map((r) => [r.id, r]))
      for (const id of o.del ?? []) map.delete(id)
      for (const r of (o.put ?? []) as { id: string }[]) map.set(r.id, r)
      fallbackData = { ...fallbackData, [o.c]: [...map.values()] }
    }
    return writeFallback()
  }
  const db = await openDB()
  const tx = db.transaction([...new Set(ops.map((o) => o.c))], 'readwrite')
  for (const o of ops) {
    const s = tx.objectStore(o.c)
    for (const id of o.del ?? []) s.delete(id)
    for (const r of o.put ?? []) s.put(r)
  }
  return done(tx)
}

/** Replace all records in one transaction (restore / clear). */
export async function replaceAll(data: AppData): Promise<void> {
  if (fallback) {
    fallbackData = data
    return writeFallback()
  }
  const db = await openDB()
  const tx = db.transaction(COLLECTIONS, 'readwrite')
  for (const c of COLLECTIONS) {
    const s = tx.objectStore(c)
    s.clear()
    for (const r of data[c]) s.put(r)
  }
  return done(tx)
}

// ---------- safety snapshots ----------

const MAX_SNAPSHOTS = 5

export async function saveSnapshot(reason: string, data: AppData): Promise<void> {
  if (fallback) return
  const db = await openDB()
  const snap: Snapshot = {
    id: Date.now().toString(36),
    createdAt: new Date().toISOString(),
    reason,
    counts: Object.fromEntries(COLLECTIONS.map((c) => [c, data[c].length])) as Snapshot['counts'],
    data,
  }
  const tx = db.transaction('snapshots', 'readwrite')
  const s = tx.objectStore('snapshots')
  s.put(snap)
  const keys = (await req(s.getAllKeys())) as string[]
  const extra = keys.sort().slice(0, Math.max(0, keys.length - MAX_SNAPSHOTS))
  for (const k of extra) s.delete(k)
  return done(tx)
}

export async function listSnapshots(): Promise<Snapshot[]> {
  if (fallback) return []
  const db = await openDB()
  const all = (await req(db.transaction('snapshots').objectStore('snapshots').getAll())) as Snapshot[]
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function deleteSnapshot(id: string): Promise<void> {
  if (fallback) return
  const db = await openDB()
  const tx = db.transaction('snapshots', 'readwrite')
  tx.objectStore('snapshots').delete(id)
  return done(tx)
}
