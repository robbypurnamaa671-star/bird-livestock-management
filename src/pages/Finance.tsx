import { Info, Minus, Plus, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { PeriodPicker, periodFor, useTargetName, type Period } from '../components/bits'
import { BarChart, Breakdown, Legend } from '../components/charts'
import { Button, Card, Chip, Empty, Notice, Page, Section, Segmented } from '../components/ui'
import { fmtDate, parseDate } from '../lib/date'
import { byCategory, fmtMoney, monthlyCash, summarize } from '../lib/money'
import { useData, useSettings } from '../lib/store'
import { cx } from '../lib/util'

export default function Finance() {
  const d = useData()
  const s = useSettings()
  const nav = useNavigate()
  const targetName = useTargetName()
  const [period, setPeriod] = useState<Period>(() => periodFor('month'))
  const [type, setType] = useState<'all' | 'income' | 'expense'>('all')
  const [bd, setBd] = useState<'expense' | 'income'>('expense')
  const [limit, setLimit] = useState(30)
  const cur = s.currency
  const sum = summarize(d.money, cur, period.from, period.to)
  const monthly = useMemo(() => monthlyCash(d.money, cur, 12), [d.money, cur])
  const cats = byCategory(d.money, bd, cur, period.from, period.to)
  const list = d.money.filter((m) => m.date >= period.from && m.date <= period.to && (type === 'all' || m.type === type)).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  const money = (n: number) => fmtMoney(n, cur)
  return (
    <Page title="Finances" subtitle="Income, expenses and cash flow" back>
      <div className="mb-4 grid grid-cols-2 gap-2">
        <Button variant="primary" icon={<Plus size={18} />} onClick={() => nav('/finance/new?type=income')}>Income</Button>
        <Button icon={<Minus size={18} />} onClick={() => nav('/finance/new?type=expense')}>Expense</Button>
      </div>
      {!d.money.length ? (
        <Empty icon={<Wallet size={32} />} title="No income or expenses yet" text="Record feed purchases, vet costs, equipment and other expenses, and income from eggs, birds, chicks and byproducts. Purchases in Inventory and sales in Livestock can be added here automatically." />
      ) : (
        <>
          <div className="mb-4"><PeriodPicker value={period} onChange={setPeriod} /></div>
          <Card className="mb-2">
            <div className="grid grid-cols-2 gap-3">
              <div><div className="text-xs text-muted">Total income</div><div className="text-xl font-bold text-good tabular-nums">{money(sum.income)}</div></div>
              <div><div className="text-xs text-muted">Total expenses</div><div className="text-xl font-bold text-danger tabular-nums">{money(sum.expense)}</div></div>
            </div>
            <div className="mt-3 border-t border-line pt-3">
              <div className="text-xs text-muted">Net cash flow</div>
              <div className={cx('text-3xl font-bold tabular-nums', sum.net < 0 && 'text-danger')}>{money(sum.net)}</div>
            </div>
          </Card>
          <p className="mb-4 flex gap-1.5 text-xs text-muted">
            <Info size={14} className="mt-0.5 shrink-0" />
            Net cash flow = recorded income − recorded expenses. It is not full profit: it leaves out depreciation of equipment, the value of unsold birds, eggs and feed in stock, and costs you have not recorded.
          </p>
          {sum.other.length > 0 && (
            <Notice tone="warn" className="mb-4">
              {sum.other.map((o) => `${o.count} record(s) in ${o.currency} (income ${fmtMoney(o.income, o.currency)}, expenses ${fmtMoney(o.expense, o.currency)})`).join('; ')} are not included above, because they are in a different currency from {cur}. Amounts are never converted.
            </Notice>
          )}

          <Section title="Last 12 months">
            <Card>
              <BarChart data={monthly.map((m) => ({ key: m.month, label: parseDate(m.month).toLocaleDateString('en-GB', { month: 'short' }), title: parseDate(m.month).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }), a: m.income, b: m.expense }))} aLabel="Income" bLabel="Expenses" format={money} axisFormat={(n) => fmtMoney(n, cur, true)} ariaLabel="Monthly income and expenses" />
              <Legend items={[{ label: 'Income', color: 'var(--chart-line)' }, { label: 'Expenses', color: 'var(--chart-2)' }]} />
              <div className="mt-4 text-xs text-muted">Net cash flow per month</div>
              <BarChart data={monthly.map((m) => ({ key: m.month, label: parseDate(m.month).toLocaleDateString('en-GB', { month: 'short' }), title: parseDate(m.month).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }), a: m.net }))} aLabel="Net" format={money} axisFormat={(n) => fmtMoney(n, cur, true)} ariaLabel="Monthly net cash flow" height={130} signed />
            </Card>
          </Section>

          <Section title="Breakdown">
            <Card>
              <Segmented className="mb-3" value={bd} onChange={setBd} options={[{ value: 'expense', label: 'Expenses' }, { value: 'income', label: 'Income' }]} />
              <Breakdown rows={cats.map((c) => ({ key: c.category, label: c.category, value: c.amount }))} format={money} empty={`No ${bd === 'expense' ? 'expenses' : 'income'} in this period.`} />
            </Card>
          </Section>

          <Section title="Transactions">
            <div className="mb-3 flex gap-2">
              <Chip active={type === 'all'} onClick={() => setType('all')}>All</Chip>
              <Chip active={type === 'income'} onClick={() => setType('income')}>Income</Chip>
              <Chip active={type === 'expense'} onClick={() => setType('expense')}>Expenses</Chip>
            </div>
            {list.length ? (
              <Card className="p-0">
                <ul className="divide-y divide-line">
                  {list.slice(0, limit).map((m) => (
                    <li key={m.id}>
                      <button type="button" onClick={() => nav(`/finance/${m.id}/edit`)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px]">{m.description || m.category}</span>
                          <span className="block truncate text-xs text-muted">{fmtDate(m.date)} · {m.category}{m.target !== 'none' ? ` · ${targetName(m)}` : ''}</span>
                        </span>
                        <span className={cx('font-semibold tabular-nums', m.type === 'income' ? 'text-good' : 'text-danger')}>{m.type === 'income' ? '+' : '−'}{fmtMoney(m.amount, m.currency)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : (
              <p className="text-sm text-muted">No transactions in this period.</p>
            )}
            {list.length > limit && <Button className="mt-3 w-full" onClick={() => setLimit(limit + 50)}>Show more</Button>}
          </Section>
        </>
      )}
    </Page>
  )
}
