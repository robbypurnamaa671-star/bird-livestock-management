import { Bird, ClipboardList, Egg, ShieldAlert, Wallet } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { CURRENCIES } from '../lib/constants'
import { setSettings, useSettings } from '../lib/store'
import { Button, Input, Label, Select } from './ui'

const FEATURES = [
  { icon: Bird, title: 'Birds and groups', text: 'Chickens, ducks, quails, geese, turkeys, pigeons or your own species. Track individuals or whole flocks.' },
  { icon: ClipboardList, title: 'Daily care', text: 'Feeding schedules, a quick care checklist, tasks and reminders.' },
  { icon: Egg, title: 'Eggs, breeding and hatching', text: 'Egg production, breeding groups, incubation batches and hatch rates.' },
  { icon: Wallet, title: 'Stock and money', text: 'Feed and supplies inventory, expenses, income and cash flow.' },
]

export default function Onboarding() {
  const nav = useNavigate()
  const s = useSettings()
  const [farm, setFarm] = useState(s.farmName)
  const [cur, setCur] = useState(s.currency)
  const finish = (to?: string) => {
    setSettings({ onboarded: true, farmName: farm.trim().slice(0, 80), currency: cur })
    if (to) nav(to)
  }
  return (
    <div className="fixed inset-0 z-[80] overflow-y-auto bg-bg" role="dialog" aria-modal="true" aria-label="Welcome">
      <div className="pt-safe pb-safe mx-auto flex min-h-full max-w-md flex-col px-5">
        <div className="hero -mx-5 mb-5 px-6 pt-10 pb-8 text-white">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15">
            <Bird size={30} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Bird Livestock Management</h1>
          <p className="mt-1 text-[15px] text-white/85">Simple, offline record keeping for bird keepers, hobby breeders and small farms.</p>
        </div>
        <ul className="space-y-4">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-strong dark:text-accent">
                <Icon size={20} />
              </span>
              <span>
                <span className="block font-semibold">{title}</span>
                <span className="block text-sm text-muted">{text}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-6">
          <Label label="Farm or business name (optional)">
            <Input value={farm} onChange={(e) => setFarm(e.target.value)} placeholder="e.g. Sumber Rejeki Farm" maxLength={80} />
          </Label>
          <Label label="Currency">
            <Select value={cur} onChange={setCur} options={CURRENCIES.map((c) => ({ value: c.code, label: c.label }))} />
          </Label>
        </div>
        <div className="flex gap-3 rounded-2xl border border-warn/30 bg-warn/10 p-4 text-sm">
          <ShieldAlert size={20} className="mt-0.5 shrink-0 text-warn" />
          <p>This app keeps records. It does not diagnose disease or recommend medicines or doses. For sick birds, sudden deaths or suspected contagious disease, contact a veterinarian or your local animal health service.</p>
        </div>
        <p className="mt-4 text-xs text-muted">Everything stays on this device. No account, no internet connection and no tracking.</p>
        <div className="mt-auto flex flex-col gap-2 pt-6 pb-6">
          <Button variant="primary" size="lg" onClick={() => finish('/groups/new')}>
            Create my first group
          </Button>
          <Button variant="ghost" onClick={() => finish()}>
            Explore first
          </Button>
        </div>
      </div>
    </div>
  )
}
