import { Bell, Bird, ClipboardList, Database, ShieldAlert, Wheat } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button, Card, Input, Label, MenuRow, Notice, Page, Section, Segmented, Select, Toggle } from '../components/ui'
import { CURRENCIES } from '../lib/constants'
import { usingFallback } from '../lib/db'
import { notificationsSupported, permission, requestPermission, type PermState } from '../lib/notifications'
import { setSettings, useData, useSettings } from '../lib/store'
import { toast } from '../lib/toast'
import type { Settings as S } from '../lib/types'

export default function Settings() {
  const s = useSettings()
  const d = useData()
  const nav = useNavigate()
  const [farm, setFarm] = useState(s.farmName)
  const [perm, setPerm] = useState<PermState>('unsupported')
  useEffect(() => {
    permission().then(setPerm)
  }, [])
  const otherCur = new Set(d.money.map((m) => m.currency).filter((c) => c !== s.currency))

  const toggleNotif = async (on: boolean) => {
    if (!on) return setSettings({ notifications: false })
    if (!notificationsSupported()) {
      setSettings({ notifications: true })
      return toast('Reminders are delivered in the Android app. Here, tasks show inside the app.')
    }
    const p = perm === 'granted' ? 'granted' : await requestPermission()
    setPerm(p)
    if (p === 'granted') {
      setSettings({ notifications: true })
      toast('Reminders turned on')
    } else {
      setSettings({ notifications: false })
      toast('Notification permission was not given. Tasks still show inside the app.', 'error')
    }
  }

  return (
    <Page title="Settings" back>
      <Section title="Farm">
        <Card>
          <Label label="Farm or business name">
            <Input value={farm} onChange={(e) => setFarm(e.target.value)} onBlur={() => setSettings({ farmName: farm.trim().slice(0, 80) })} placeholder="Shown on the dashboard and reports" maxLength={80} />
          </Label>
          <Label label="Currency" hint={otherCur.size ? `Existing records keep their own currency (${[...otherCur].join(', ')} records are shown separately). Amounts are never converted.` : 'Used for new records. Amounts are never converted.'}>
            <Select value={s.currency} onChange={(currency) => setSettings({ currency })} options={CURRENCIES.map((c) => ({ value: c.code, label: c.label }))} />
          </Label>
        </Card>
      </Section>
      <Section title="Units">
        <Card>
          <Label label="Bird weight" group>
            <Segmented<S['weightUnit']> value={s.weightUnit} onChange={(weightUnit) => setSettings({ weightUnit })} options={[{ value: 'g', label: 'Grams (g)' }, { value: 'kg', label: 'Kilograms (kg)' }]} />
          </Label>
          <Label label="Default unit for liquids" group hint="Used for new liquid supplies such as vitamins and disinfectants. Feed units are chosen per record or stock item.">
            <Segmented<S['volumeUnit']> value={s.volumeUnit} onChange={(volumeUnit) => setSettings({ volumeUnit })} options={[{ value: 'ml', label: 'Milliliters (ml)' }, { value: 'L', label: 'Liters (L)' }]} />
          </Label>
        </Card>
      </Section>
      <Section title="Lists">
        <Card className="overflow-hidden p-0">
          <MenuRow icon={<Bird size={20} />} title="Species & breeds" sub={`${d.species.length} species · ${d.breeds.length} breeds · incubation settings`} onClick={() => nav('/settings/species')} />
          <MenuRow icon={<Wheat size={20} />} title="Feed categories" sub={`${d.feedTypes.length} feed types`} onClick={() => nav('/settings/feeds')} />
          <MenuRow icon={<ClipboardList size={20} />} title="Daily care checklist" sub={`${s.checklist.length} items`} onClick={() => nav('/settings/checklist')} />
        </Card>
      </Section>
      <Section title="Reminders">
        <Card>
          <Toggle checked={s.notifications} onChange={toggleNotif} label="Task and feeding reminders" hint={notificationsSupported() ? (perm === 'denied' ? 'Notifications are blocked for this app in Android settings. Tasks still show inside the app.' : 'Local notifications on this phone. No internet needed.') : 'Available in the Android app. In a browser, tasks and feedings show inside the app.'} />
          <Label label="Reminder time for tasks without a time">
            <Input type="time" value={s.reminderTime} onChange={(e) => e.target.value && setSettings({ reminderTime: e.target.value })} />
          </Label>
          <p className="flex gap-2 text-xs text-muted"><Bell size={14} className="shrink-0" /> Reminders may arrive a few minutes late when the phone is saving battery.</p>
        </Card>
      </Section>
      <Section title="Appearance">
        <Card>
          <Segmented<S['theme']> value={s.theme} onChange={(theme) => setSettings({ theme })} options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        </Card>
      </Section>
      <Section title="Data">
        <Card className="overflow-hidden p-0">
          <MenuRow icon={<Database size={20} />} title="Backup, restore & reset" sub={`Stored on this device in ${usingFallback() ? 'browser storage (fallback)' : 'IndexedDB'}`} onClick={() => nav('/settings/data')} />
        </Card>
      </Section>
      <Section title="About">
        <Card>
          <p className="font-semibold">Bird Livestock Management 1.0</p>
          <p className="mt-1 text-sm text-muted">Offline record keeping for birds, flocks, feeding, health, breeding, eggs, inventory and finances. No account, no internet connection, no ads and no tracking.</p>
          <Button variant="ghost" className="-ml-2 mt-2" onClick={() => setSettings({ onboarded: false })}>Show welcome screen again</Button>
        </Card>
      </Section>
      <Notice tone="warn" icon={<ShieldAlert size={18} />}>
        This app keeps records and general information. It does not diagnose disease, recommend medicines or doses, or give a universal vaccination schedule. Consult a qualified veterinarian for health problems.
      </Notice>
    </Page>
  )
}
