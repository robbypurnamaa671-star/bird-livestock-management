import { BarChart3, BookOpen, Heart, HeartPulse, Package, Settings, Thermometer, Wallet } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Card, MenuRow, Page, Section } from '../components/ui'
import { todayISO } from '../lib/date'
import { plural } from '../lib/format'
import { stockLevel, stockMap } from '../lib/inventory'
import { fmtMoney, monthRange, summarize } from '../lib/money'
import { useData, useSettings } from '../lib/store'

export default function More() {
  const nav = useNavigate()
  const d = useData()
  const s = useSettings()
  const open = d.health.filter((h) => !h.resolved && ['watch', 'sick', 'recovering'].includes(h.status)).length
  const stock = stockMap(d.stock)
  const low = d.items.filter((i) => !i.archived && stockLevel(i, stock.get(i.id) ?? 0) !== 'ok').length
  const [f, t] = monthRange(todayISO())
  const m = summarize(d.money, s.currency, f, t)
  return (
    <Page title="More">
      <Section title="Records">
        <Card className="overflow-hidden p-0">
          <MenuRow icon={<HeartPulse size={20} />} title="Health records" sub={open ? `${plural(open, 'open case')}` : 'Observations, treatments, vaccinations'} onClick={() => nav('/health')} />
          <MenuRow icon={<Heart size={20} />} title="Breeding" sub="Breeding groups and pairing records" onClick={() => nav('/breeding')} />
          <MenuRow icon={<Thermometer size={20} />} title="Incubation" sub={`${plural(d.batches.filter((b) => b.status === 'incubating').length, 'active batch', 'active batches')}`} onClick={() => nav('/incubation')} />
        </Card>
      </Section>
      <Section title="Business">
        <Card className="overflow-hidden p-0">
          <MenuRow icon={<Package size={20} />} title="Inventory" sub={low ? `${plural(low, 'item')} low or out of stock` : 'Feed, supplies and equipment'} onClick={() => nav('/inventory')} />
          <MenuRow icon={<Wallet size={20} />} title="Finances" sub={`This month: ${fmtMoney(m.net, s.currency)} net cash flow`} onClick={() => nav('/finance')} />
          <MenuRow icon={<BarChart3 size={20} />} title="Reports" sub="Statistics, CSV export, printable summary" onClick={() => nav('/reports')} />
        </Card>
      </Section>
      <Section title="App">
        <Card className="overflow-hidden p-0">
          <MenuRow icon={<BookOpen size={20} />} title="Knowledge library" sub="Beginner guides to bird husbandry" onClick={() => nav('/library')} />
          <MenuRow icon={<Settings size={20} />} title="Settings" sub="Farm, currency, units, species, backup" onClick={() => nav('/settings')} />
        </Card>
      </Section>
      <p className="text-center text-xs text-muted">Bird Livestock Management · works offline · data stays on this device</p>
    </Page>
  )
}
