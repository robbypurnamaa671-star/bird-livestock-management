import { Check, Pencil, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { Button, Card, Input, Page, confirmDialog } from '../components/ui'
import { deleteFeedType, feedTypeUse, saveFeedType, useData } from '../lib/store'
import { toast } from '../lib/toast'

export default function FeedTypeSettings() {
  const d = useData()
  const [name, setName] = useState('')
  const [edit, setEdit] = useState<{ id: string; name: string } | null>(null)
  const exists = (n: string, id = '') => d.feedTypes.some((f) => f.id !== id && f.name.toLowerCase() === n.trim().toLowerCase())
  const add = async () => {
    if (!name.trim()) return
    if (exists(name)) return toast('This feed type already exists.', 'error')
    if (await saveFeedType({ id: '', name: name.trim().slice(0, 80), builtin: false, createdAt: '', updatedAt: '' })) setName('')
  }
  return (
    <Page title="Feed categories" back>
      <p className="mb-4 text-sm text-muted">Used in feeding records, schedules and inventory. Rename any of them; types that are in use cannot be deleted.</p>
      <Card className="p-0">
        <ul className="divide-y divide-line">
          {d.feedTypes.map((f) => (
            <li key={f.id} className="flex items-center gap-2 px-4 py-2">
              {edit?.id === f.id ? (
                <>
                  <Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} aria-label="Feed type name" className="h-10" maxLength={80} autoFocus />
                  <button type="button" aria-label="Save" className="flex h-10 w-10 items-center justify-center text-accent" onClick={async () => {
                    if (!edit.name.trim()) return
                    if (exists(edit.name, f.id)) return toast('This feed type already exists.', 'error')
                    await saveFeedType({ ...f, name: edit.name.trim() })
                    setEdit(null)
                  }}><Check size={18} /></button>
                  <button type="button" aria-label="Cancel" className="flex h-10 w-10 items-center justify-center text-muted" onClick={() => setEdit(null)}><X size={18} /></button>
                </>
              ) : (
                <>
                  <span className="flex-1 py-1.5 text-[15px]">{f.name}</span>
                  <span className="text-xs text-muted">{feedTypeUse(f.id) || ''}</span>
                  <button type="button" aria-label={`Rename ${f.name}`} className="flex h-10 w-10 items-center justify-center text-muted" onClick={() => setEdit({ id: f.id, name: f.name })}><Pencil size={16} /></button>
                  <button type="button" aria-label={`Delete ${f.name}`} className="flex h-10 w-10 items-center justify-center text-muted" onClick={async () => {
                    if (feedTypeUse(f.id)) return toast(`${f.name} is used by records and cannot be deleted. Rename it instead.`, 'error')
                    if (await confirmDialog({ title: `Delete “${f.name}”?`, confirm: 'Delete', danger: true })) await deleteFeedType(f.id)
                  }}><Trash2 size={16} /></button>
                </>
              )}
            </li>
          ))}
        </ul>
      </Card>
      <div className="mt-4 flex gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="New feed type, e.g. Fermented feed" aria-label="New feed type" maxLength={80} />
        <Button variant="primary" onClick={add}>Add</Button>
      </div>
    </Page>
  )
}
