import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button, Card, Input, Page, confirmDialog } from '../components/ui'
import { DEFAULT_SETTINGS, setSettings, useSettings } from '../lib/store'
import { uid } from '../lib/util'

export default function ChecklistSettings() {
  const s = useSettings()
  const [label, setLabel] = useState('')
  const list = s.checklist
  const set = (checklist: typeof list) => setSettings({ checklist })
  const add = () => {
    const l = label.trim()
    if (!l || list.length >= 40) return
    set([...list, { id: uid(), label: l.slice(0, 80) }])
    setLabel('')
  }
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir
    if (j < 0 || j >= list.length) return
    const next = [...list]
    ;[next[i], next[j]] = [next[j], next[i]]
    set(next)
  }
  return (
    <Page title="Daily care checklist" back>
      <p className="mb-4 text-sm text-muted">These items appear on the Activities → Today tab every day. Ticks are saved per day, so past days keep their record.</p>
      <Card className="p-0">
        <ul className="divide-y divide-line">
          {list.map((c, i) => (
            <li key={c.id} className="flex items-center gap-1 px-2 py-1.5">
              <Input value={c.label} aria-label={`Checklist item ${i + 1}`} onChange={(e) => set(list.map((x) => (x.id === c.id ? { ...x, label: e.target.value.slice(0, 80) } : x)))} onBlur={() => !c.label.trim() && set(list.filter((x) => x.id !== c.id))} className="h-10 border-0" />
              <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="flex h-10 w-9 items-center justify-center text-muted disabled:opacity-30"><ArrowUp size={16} /></button>
              <button type="button" aria-label="Move down" disabled={i === list.length - 1} onClick={() => move(i, 1)} className="flex h-10 w-9 items-center justify-center text-muted disabled:opacity-30"><ArrowDown size={16} /></button>
              <button type="button" aria-label={`Remove ${c.label}`} onClick={() => set(list.filter((x) => x.id !== c.id))} className="flex h-10 w-9 items-center justify-center text-muted"><Trash2 size={16} /></button>
            </li>
          ))}
        </ul>
        {!list.length && <p className="p-4 text-sm text-muted">No items.</p>}
      </Card>
      <div className="mt-4 flex gap-2">
        <Input value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="New item, e.g. Check fences" aria-label="New checklist item" maxLength={80} />
        <Button variant="primary" onClick={add}>Add</Button>
      </div>
      <Button variant="ghost" className="mt-4 w-full" onClick={async () => (await confirmDialog({ title: 'Restore the default checklist?', text: 'Your custom items are replaced.', confirm: 'Restore' })) && set(DEFAULT_SETTINGS.checklist)}>
        Restore default items
      </Button>
    </Page>
  )
}
