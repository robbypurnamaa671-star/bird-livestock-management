// Global "quick add" sheet bus: lets the dashboard and other screens open shared forms.
import { useSyncExternalStore } from 'react'

export type QuickKind = 'activity' | 'movement' | 'weight' | 'birdExit' | 'birdMove' | 'birdStatus'
export interface QuickSheet {
  kind: QuickKind
  params: Record<string, string>
  key: number
}

let cur: QuickSheet | null = null
let n = 0
const ls = new Set<() => void>()
const emit = () => ls.forEach((l) => l())

export function openSheet(kind: QuickKind, params: Record<string, string> = {}) {
  cur = { kind, params, key: ++n }
  emit()
}
export function closeSheet() {
  cur = null
  emit()
}
export function useQuickSheet() {
  return useSyncExternalStore(
    (l) => {
      ls.add(l)
      return () => ls.delete(l)
    },
    () => cur,
  )
}
