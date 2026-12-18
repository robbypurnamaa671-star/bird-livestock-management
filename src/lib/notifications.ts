// Local reminders through @capacitor/local-notifications (Android app only). Everything is
// also shown inside the app, so the app works the same when permission is denied.
// Reminders are inexact (no exact-alarm permission): they may arrive a few minutes late.
import { Capacitor } from '@capacitor/core'
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications'
import { addDays, parseDateTime, todayISO } from './date'
import { occurrences } from './schedule'
import type { AppData, Settings } from './types'

export const notificationsSupported = () => Capacitor.isNativePlatform()

export type PermState = 'granted' | 'denied' | 'prompt' | 'unsupported'

export async function permission(): Promise<PermState> {
  if (!notificationsSupported()) return 'unsupported'
  try {
    const p = await LocalNotifications.checkPermissions()
    return p.display === 'granted' ? 'granted' : p.display === 'denied' ? 'denied' : 'prompt'
  } catch {
    return 'unsupported'
  }
}

export async function requestPermission(): Promise<PermState> {
  if (!notificationsSupported()) return 'unsupported'
  try {
    const p = await LocalNotifications.requestPermissions()
    return p.display === 'granted' ? 'granted' : 'denied'
  } catch {
    return 'denied'
  }
}

/** 31-bit positive id from a string. */
function hashId(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 1) || 1
}

const MAX = 60

export function buildNotifications(d: AppData, s: Settings, now = new Date()): LocalNotificationSchema[] {
  const out: LocalNotificationSchema[] = []
  const today = todayISO()
  const until = addDays(today, 30)
  // Tasks: individual occurrences in the next 30 days.
  const items: { at: Date; n: LocalNotificationSchema }[] = []
  for (const t of d.tasks) {
    if (!t.notify || t.done) continue
    for (const day of occurrences(t, today, until, 10)) {
      const at = parseDateTime(`${day}T${t.time || s.reminderTime}`)
      if (at <= now) continue
      items.push({ at, n: { id: hashId(`task|${t.id}|${day}`), title: t.title, body: t.notes ? t.notes.slice(0, 120) : 'Task due today', schedule: { at, allowWhileIdle: true }, extra: { route: '/activities?tab=tasks' }, isExactNotification: false } as LocalNotificationSchema })
    }
  }
  items.sort((a, b) => +a.at - +b.at)
  // Feeding schedules: repeating weekly or daily reminders.
  for (const sc of d.schedules) {
    if (!sc.active) continue
    for (const time of sc.times) {
      const [hour, minute] = time.split(':').map(Number)
      const days = sc.days.length === 7 ? [null] : sc.days
      for (const wd of days) {
        out.push({
          id: hashId(`feed|${sc.id}|${time}|${wd ?? 'all'}`),
          title: `Feeding: ${sc.title}`,
          body: 'Scheduled feeding time',
          schedule: { on: wd === null ? { hour, minute } : { weekday: wd + 1, hour, minute }, allowWhileIdle: true },
          extra: { route: '/activities' },
          isExactNotification: false,
        } as LocalNotificationSchema)
      }
    }
  }
  return [...out.slice(0, MAX / 2), ...items.map((x) => x.n)].slice(0, MAX)
}

let timer: ReturnType<typeof setTimeout> | undefined

/** Re-schedule every reminder (debounced). Safe to call after any change. */
export function syncNotifications(d: AppData, s: Settings) {
  if (!notificationsSupported()) return
  clearTimeout(timer)
  timer = setTimeout(async () => {
    try {
      const pending = await LocalNotifications.getPending()
      if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) })
      if (!s.notifications || (await permission()) !== 'granted') return
      const list = buildNotifications(d, s)
      if (list.length) await LocalNotifications.schedule({ notifications: list })
    } catch {
      /* reminders are best effort; the in-app lists always work */
    }
  }, 800)
}

export function onNotificationTap(go: (route: string) => void) {
  if (!notificationsSupported()) return () => {}
  const h = LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
    const r = a.notification.extra?.route
    if (typeof r === 'string') go(r)
  })
  return () => {
    h.then((x) => x.remove())
  }
}
