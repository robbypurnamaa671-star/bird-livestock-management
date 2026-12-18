import { Download, History, RotateCcw, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button, Card, Notice, Page, Section, Sheet, confirmDialog } from '../components/ui'
import { deleteSnapshot, listSnapshots, type Snapshot } from '../lib/db'
import { fmtDateTime } from '../lib/date'
import { exportFile, readFileText } from '../lib/share'
import { clearAllData, restoreData, sanitizeSettings, setSettings, useData, useSettings } from '../lib/store'
import { toast } from '../lib/toast'
import { COLLECTIONS, type AppData } from '../lib/types'
import { BackupError, makeBackup, parseBackup, sanitizeData } from '../lib/validate'

const LABELS: Partial<Record<keyof AppData, string>> = {
  birds: 'birds', groups: 'groups', events: 'history entries', feedings: 'feedings', health: 'health records', eggs: 'egg records', batches: 'incubation batches', items: 'inventory items', money: 'income & expense records', tasks: 'tasks',
}
const countText = (c: Partial<Record<string, number>>) =>
  Object.entries(LABELS)
    .map(([k, l]) => `${c[k] ?? 0} ${l}`)
    .join(' · ')
const localStamp = (iso: string) => {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

export default function DataSettings() {
  const d = useData()
  const s = useSettings()
  const file = useRef<HTMLInputElement>(null)
  const [snaps, setSnaps] = useState<Snapshot[]>([])
  const [preview, setPreview] = useState<{ res: ReturnType<typeof parseBackup>; name: string } | null>(null)
  const refresh = () => listSnapshots().then(setSnaps, () => setSnaps([]))
  useEffect(() => {
    refresh()
  }, [])
  const counts = Object.fromEntries(COLLECTIONS.map((c) => [c, d[c].length]))
  const total = COLLECTIONS.reduce((n, c) => n + d[c].length, 0)

  const backup = async () => {
    const stamp = new Date().toISOString().slice(0, 10)
    toast(await exportFile(`bird-livestock-backup-${stamp}.json`, makeBackup(d, s)))
  }
  const pick = async (f: File) => {
    try {
      if (f.size > 60 * 1024 * 1024) throw new BackupError('This file is too large to be a backup.')
      const res = parseBackup(await readFileText(f))
      setPreview({ res, name: f.name })
    } catch (e) {
      toast(e instanceof BackupError ? e.message : 'The file could not be read.', 'error')
    }
  }
  const doRestore = async () => {
    if (!preview) return
    const ok = await confirmDialog({ title: 'Replace all current data?', text: 'Everything in the app now is replaced by the backup. A safety copy of the current data is kept on this device first.', confirm: 'Replace', danger: true })
    if (!ok) return
    if (await restoreData(preview.res.data, `Before restoring ${preview.name}`)) {
      if (preview.res.settings) setSettings({ ...sanitizeSettings(preview.res.settings), onboarded: true, seeded: true })
      toast('Backup restored')
      setPreview(null)
      refresh()
    } else toast('Restore failed. Your data was not changed.', 'error')
  }

  return (
    <Page title="Backup & data" back>
      <Section title="On this device">
        <Card>
          <p className="text-sm">{countText(counts)}</p>
          <p className="mt-1 text-xs text-muted">{total} records in total. Nothing leaves your device unless you export it.</p>
        </Card>
      </Section>
      <Section title="Backup">
        <Card>
          <p className="mb-3 text-sm text-muted">Save a complete JSON backup (all records and settings). Keep it somewhere safe, such as Google Drive or your computer, and restore it on a new phone.</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="primary" icon={<Download size={17} />} onClick={backup}>Export backup</Button>
            <Button icon={<Upload size={17} />} onClick={() => file.current?.click()}>Restore…</Button>
          </div>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) pick(f) }} />
        </Card>
      </Section>
      <Section title="Safety copies">
        <Card>
          <p className="mb-2 text-sm text-muted">Taken automatically before a restore or reset (last 5 kept).</p>
          {snaps.length ? (
            <ul className="divide-y divide-line">
              {snaps.map((sn) => (
                <li key={sn.id} className="flex items-center gap-2 py-2">
                  <History size={17} className="shrink-0 text-muted" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{sn.reason}</span>
                    <span className="block text-xs text-muted">{fmtDateTime(localStamp(sn.createdAt))}</span>
                  </span>
                  <button type="button" aria-label="Restore this safety copy" className="flex h-9 w-9 items-center justify-center text-muted" onClick={async () => {
                    if (!(await confirmDialog({ title: 'Restore this safety copy?', text: 'Current data is replaced (and itself saved as a new safety copy).', confirm: 'Restore', danger: true }))) return
                    const res = sanitizeData(sn.data)
                    if (await restoreData(res.data, 'Before restoring a safety copy')) {
                      toast('Safety copy restored')
                      refresh()
                    }
                  }}><RotateCcw size={16} /></button>
                  <button type="button" aria-label="Delete this safety copy" className="flex h-9 w-9 items-center justify-center text-muted" onClick={async () => {
                    if (await confirmDialog({ title: 'Delete this safety copy?', confirm: 'Delete', danger: true })) {
                      await deleteSnapshot(sn.id).catch(() => {})
                      refresh()
                    }
                  }}><Trash2 size={16} /></button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">None yet.</p>
          )}
        </Card>
      </Section>
      <Section title="Reset">
        <Card>
          <p className="mb-3 text-sm text-muted">Delete every record and start again. Species, breeds and feed types go back to the starter list. Settings are kept.</p>
          <Button variant="danger" className="w-full" icon={<Trash2 size={17} />} onClick={async () => {
            if (!(await confirmDialog({ title: 'Delete all data?', text: `${total} records will be deleted. Export a backup first if you might need them.`, confirm: 'Continue', danger: true }))) return
            if (!(await confirmDialog({ title: 'Are you sure?', text: 'This is the last step. A safety copy is kept on this device.', confirm: 'Delete everything', danger: true }))) return
            if (await clearAllData()) {
              toast('All data deleted')
              refresh()
            }
          }}>Reset all data</Button>
        </Card>
      </Section>
      {preview && (
        <Sheet open onClose={() => setPreview(null)} title="Restore backup" footer={<><Button variant="ghost" className="flex-1" onClick={() => setPreview(null)}>Cancel</Button><Button variant="danger" className="flex-[2]" onClick={doRestore}>Replace my data</Button></>}>
          <p className="text-sm"><b>{preview.name}</b>{preview.res.exportedAt && ` · exported ${fmtDateTime(localStamp(preview.res.exportedAt))}`}</p>
          <p className="mt-2 text-sm">{countText(Object.fromEntries(COLLECTIONS.map((c) => [c, preview.res.data[c].length])))}</p>
          {preview.res.dropped > 0 && <Notice tone="warn" className="mt-3">{preview.res.dropped} record(s) in the file are damaged or incomplete and will be skipped.</Notice>}
          <Notice className="mt-3">Restoring replaces all {total} current records. A safety copy is taken first.</Notice>
        </Sheet>
      )}
    </Page>
  )
}
