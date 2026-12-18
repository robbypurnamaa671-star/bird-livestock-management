import { App as CapApp } from '@capacitor/app'
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { Bird, ClipboardList, Egg, LayoutDashboard, LayoutGrid } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef } from 'react'
import { HashRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import Onboarding from './components/Onboarding'
import QuickSheets from './components/QuickSheets'
import { ConfirmHost, Toasts } from './components/ui'
import { popBackHandler } from './lib/back'
import { onNotificationTap, syncNotifications } from './lib/notifications'
import { startupDropped, useData, useSettings, useStorageError } from './lib/store'
import { toast } from './lib/toast'
import { cx } from './lib/util'
import Dashboard from './pages/Dashboard'
import Livestock from './pages/Livestock'
import Activities from './pages/Activities'
import Production from './pages/Production'
import More from './pages/More'

// Lazy screens. All chunks are fetched once the app is idle, so every screen opens instantly
// and also works with no connection when the app runs in a normal browser.
const loaders = {
  GroupForm: () => import('./pages/GroupForm'),
  GroupDetail: () => import('./pages/GroupDetail'),
  BirdForm: () => import('./pages/BirdForm'),
  BirdDetail: () => import('./pages/BirdDetail'),
  FeedingForm: () => import('./pages/FeedingForm'),
  ScheduleForm: () => import('./pages/ScheduleForm'),
  TaskForm: () => import('./pages/TaskForm'),
  EggForm: () => import('./pages/EggForm'),
  Health: () => import('./pages/Health'),
  HealthForm: () => import('./pages/HealthForm'),
  HealthDetail: () => import('./pages/HealthDetail'),
  Breeding: () => import('./pages/Breeding'),
  BreedingGroupForm: () => import('./pages/BreedingGroupForm'),
  BreedingGroupDetail: () => import('./pages/BreedingGroupDetail'),
  BreedingRecordForm: () => import('./pages/BreedingRecordForm'),
  Incubation: () => import('./pages/Incubation'),
  BatchForm: () => import('./pages/BatchForm'),
  BatchDetail: () => import('./pages/BatchDetail'),
  Inventory: () => import('./pages/Inventory'),
  ItemForm: () => import('./pages/ItemForm'),
  ItemDetail: () => import('./pages/ItemDetail'),
  Finance: () => import('./pages/Finance'),
  MoneyForm: () => import('./pages/MoneyForm'),
  Reports: () => import('./pages/Reports'),
  Library: () => import('./pages/Library'),
  Article: () => import('./pages/Article'),
  Settings: () => import('./pages/Settings'),
  SpeciesSettings: () => import('./pages/SpeciesSettings'),
  FeedTypeSettings: () => import('./pages/FeedTypeSettings'),
  ChecklistSettings: () => import('./pages/ChecklistSettings'),
  DataSettings: () => import('./pages/DataSettings'),
}
const L = Object.fromEntries(Object.entries(loaders).map(([k, v]) => [k, lazy(v)])) as unknown as { [K in keyof typeof loaders]: ReturnType<typeof lazy> }

function usePreloadScreens() {
  useEffect(() => {
    const t = setTimeout(() => Object.values(loaders).forEach((l) => l().catch(() => {})), 1200)
    return () => clearTimeout(t)
  }, [])
}

const MORE_ROUTES = ['/more', '/health', '/breeding', '/incubation', '/inventory', '/finance', '/reports', '/library', '/settings']
const TABS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, match: (p: string) => p === '/' },
  { to: '/livestock', label: 'Livestock', icon: Bird, match: (p: string) => p.startsWith('/livestock') || p.startsWith('/groups') || p.startsWith('/birds') },
  { to: '/activities', label: 'Activities', icon: ClipboardList, match: (p: string) => p.startsWith('/activities') || p.startsWith('/feeding') || p.startsWith('/schedules') || p.startsWith('/tasks') },
  { to: '/production', label: 'Production', icon: Egg, match: (p: string) => p.startsWith('/production') || p.startsWith('/eggs') },
  { to: '/more', label: 'More', icon: LayoutGrid, match: (p: string) => MORE_ROUTES.some((r) => p.startsWith(r)) },
]
const ROOTS = new Set(TABS.map((t) => t.to))

function useTheme() {
  const { theme } = useSettings()
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches)
      document.documentElement.classList.toggle('dark', dark)
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0c130e' : '#f5f7f2')
      if (Capacitor.isNativePlatform()) SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {})
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
}

function useAndroidBack() {
  const nav = useNavigate()
  const loc = useLocation()
  const path = useRef(loc.pathname)
  useEffect(() => {
    path.current = loc.pathname
  }, [loc.pathname])
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    const sub = CapApp.addListener('backButton', ({ canGoBack }) => {
      if (popBackHandler()) return
      const p = path.current
      if (p === '/') CapApp.exitApp()
      else if (ROOTS.has(p) || !canGoBack) nav('/', { replace: true })
      else nav(-1)
    })
    return () => {
      sub.then((s) => s.remove())
    }
  }, [nav])
}

function useReminders() {
  const d = useData()
  const s = useSettings()
  const nav = useNavigate()
  useEffect(() => {
    syncNotifications(d, s)
  }, [d.tasks, d.schedules, s.notifications, s.reminderTime]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => onNotificationTap((r) => nav(r)), [nav])
}

function BottomNav() {
  const { pathname } = useLocation()
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur" aria-label="Main navigation">
      <div className="mx-auto flex max-w-3xl">
        {TABS.map(({ to, label, icon: Icon, match }) => {
          const active = match(pathname)
          return (
            <Link
              key={to}
              to={to}
              replace={ROOTS.has(pathname)}
              aria-current={active ? 'page' : undefined}
              className={cx('flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium', active ? 'text-accent-strong dark:text-accent' : 'text-muted')}
            >
              <span className={cx('flex h-7 w-14 items-center justify-center rounded-full transition', active && 'bg-accent-soft')}>
                <Icon size={20} strokeWidth={active ? 2.4 : 2} />
              </span>
              <span className="max-w-full truncate px-0.5">{label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}

function Shell() {
  useTheme()
  useAndroidBack()
  usePreloadScreens()
  useReminders()
  const settings = useSettings()
  const storageError = useStorageError()
  const loc = useLocation()
  useEffect(() => {
    if (startupDropped > 0) toast(`${startupDropped} damaged record(s) could not be loaded and were skipped.`, 'error')
  }, [])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [loc.pathname])
  return (
    <div className="px-safe min-h-full">
      {storageError && (
        <div className="pt-safe fixed inset-x-0 top-0 z-40 bg-danger px-4 py-2 text-center text-sm text-white">
          Saving to device storage failed. Free up space and export a backup from Settings.
        </div>
      )}
      <Suspense fallback={<div className="p-8 text-center text-muted">Loading…</div>}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/livestock" element={<Livestock />} />
          <Route path="/groups/new" element={<L.GroupForm />} />
          <Route path="/groups/:id" element={<L.GroupDetail />} />
          <Route path="/groups/:id/edit" element={<L.GroupForm />} />
          <Route path="/birds/new" element={<L.BirdForm />} />
          <Route path="/birds/:id" element={<L.BirdDetail />} />
          <Route path="/birds/:id/edit" element={<L.BirdForm />} />
          <Route path="/activities" element={<Activities />} />
          <Route path="/feeding/new" element={<L.FeedingForm />} />
          <Route path="/feeding/:id/edit" element={<L.FeedingForm />} />
          <Route path="/schedules/new" element={<L.ScheduleForm />} />
          <Route path="/schedules/:id/edit" element={<L.ScheduleForm />} />
          <Route path="/tasks/new" element={<L.TaskForm />} />
          <Route path="/tasks/:id/edit" element={<L.TaskForm />} />
          <Route path="/production" element={<Production />} />
          <Route path="/eggs/new" element={<L.EggForm />} />
          <Route path="/eggs/:id/edit" element={<L.EggForm />} />
          <Route path="/more" element={<More />} />
          <Route path="/health" element={<L.Health />} />
          <Route path="/health/new" element={<L.HealthForm />} />
          <Route path="/health/:id" element={<L.HealthDetail />} />
          <Route path="/health/:id/edit" element={<L.HealthForm />} />
          <Route path="/breeding" element={<L.Breeding />} />
          <Route path="/breeding/groups/new" element={<L.BreedingGroupForm />} />
          <Route path="/breeding/groups/:id" element={<L.BreedingGroupDetail />} />
          <Route path="/breeding/groups/:id/edit" element={<L.BreedingGroupForm />} />
          <Route path="/breeding/records/new" element={<L.BreedingRecordForm />} />
          <Route path="/breeding/records/:id/edit" element={<L.BreedingRecordForm />} />
          <Route path="/incubation" element={<L.Incubation />} />
          <Route path="/incubation/new" element={<L.BatchForm />} />
          <Route path="/incubation/:id" element={<L.BatchDetail />} />
          <Route path="/incubation/:id/edit" element={<L.BatchForm />} />
          <Route path="/inventory" element={<L.Inventory />} />
          <Route path="/inventory/new" element={<L.ItemForm />} />
          <Route path="/inventory/:id" element={<L.ItemDetail />} />
          <Route path="/inventory/:id/edit" element={<L.ItemForm />} />
          <Route path="/finance" element={<L.Finance />} />
          <Route path="/finance/new" element={<L.MoneyForm />} />
          <Route path="/finance/:id/edit" element={<L.MoneyForm />} />
          <Route path="/reports" element={<L.Reports />} />
          <Route path="/library" element={<L.Library />} />
          <Route path="/library/:id" element={<L.Article />} />
          <Route path="/settings" element={<L.Settings />} />
          <Route path="/settings/species" element={<L.SpeciesSettings />} />
          <Route path="/settings/feeds" element={<L.FeedTypeSettings />} />
          <Route path="/settings/checklist" element={<L.ChecklistSettings />} />
          <Route path="/settings/data" element={<L.DataSettings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <BottomNav />
      <QuickSheets />
      <ConfirmHost />
      <Toasts />
      {!settings.onboarded && <Onboarding />}
    </div>
  )
}

export default function App() {
  return (
    <HashRouter>
      <Shell />
    </HashRouter>
  )
}
