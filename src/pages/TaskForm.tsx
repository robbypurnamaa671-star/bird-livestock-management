import { Check, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { BirdSelect, DateField, FormButtons, GroupSelect, useDraft } from '../components/bits'
import { Button, Empty, FieldError, Input, Label, NumberInput, Notice, Page, Select, TextArea, Toggle, confirmDialog } from '../components/ui'
import { REPEATS, TASK_KINDS } from '../lib/constants'
import { fmtDate, fmtShort, toISODate, todayISO } from '../lib/date'
import { notificationsSupported } from '../lib/notifications'
import { completeTask, deleteTask, saveTask, undoTask, useData, useSettings } from '../lib/store'
import { toast } from '../lib/toast'
import type { Task, TaskKind } from '../lib/types'

export default function TaskForm() {
  const { id } = useParams()
  const [sp] = useSearchParams()
  const d = useData()
  const s = useSettings()
  const nav = useNavigate()
  const existing = id ? d.tasks.find((t) => t.id === id) : undefined
  const [v, set] = useDraft<Task>(
    () =>
      existing ?? { id: '', title: '', kind: (sp.get('kind') as TaskKind) || 'other', due: sp.get('date') || todayISO(), time: '', repeat: 'none', every: 1, groupId: sp.get('groupId') ?? '', birdId: '', notify: s.notifications, done: false, notes: '', sourceId: '', createdAt: '', updatedAt: '' },
  )
  const [every, setEvery] = useState(String(existing?.every ?? 1))
  const [errs, setErrs] = useState<Record<string, string>>({})
  if (id && !existing) return <Page title="Task" back><Empty title="Task not found" /></Page>
  const logs = existing ? d.taskLogs.filter((l) => l.taskId === existing.id).sort((a, b) => b.doneAt.localeCompare(a.doneAt)) : []
  const source = existing?.sourceId ? d.health.find((h) => h.id === existing.sourceId) : undefined

  const save = async () => {
    const e: Record<string, string> = {}
    if (!v.title.trim()) e.title = 'Enter a task name.'
    if (!v.due) e.due = 'Choose a date.'
    const n = parseInt(every, 10)
    if (v.repeat !== 'none' && (!Number.isInteger(n) || n < 1 || n > 365)) e.every = 'Enter a number from 1 to 365.'
    setErrs(e)
    if (Object.keys(e).length) return
    if (await saveTask({ ...v, title: v.title.trim(), every: v.repeat === 'none' ? 1 : n })) {
      toast(existing ? 'Task updated' : 'Task added')
      nav(-1)
    }
  }
  const del = async () => {
    const ok = await confirmDialog({ title: 'Delete this task?', text: v.repeat !== 'none' ? 'All future repeats and the completion history are deleted.' : undefined, confirm: 'Delete', danger: true })
    if (ok && (await deleteTask(existing!.id))) {
      toast('Task deleted')
      nav(-1)
    }
  }

  return (
    <Page title={existing ? 'Task' : 'New task'} back>
      {existing && !existing.done && (
        <Button
          variant="primary"
          className="mb-5 w-full"
          icon={<Check size={18} />}
          onClick={async () => {
            const r = await completeTask(existing.id)
            if (r) {
              toast('Task completed', 'ok', { label: 'Undo', run: () => undoTask(r.prev, r.log.id) })
              nav(-1)
            }
          }}
        >
          Mark {existing.due < todayISO() ? `overdue (${fmtShort(existing.due)})` : existing.due === todayISO() ? "today's" : fmtShort(existing.due)} as done
        </Button>
      )}
      {existing?.done && <Notice className="mb-4">This task is completed.</Notice>}
      {source && (
        <Notice className="mb-4">
          Created from a {source.kind} record on {fmtDate(source.date)}.{' '}
          <button type="button" className="font-semibold underline" onClick={() => nav(`/health/${source.id}`)}>Open record</button>
        </Notice>
      )}
      <Label label="Task">
        <Input value={v.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Clean coop 2" maxLength={80} />
        <FieldError msg={errs.title} />
      </Label>
      <Label label="Type">
        <Select value={v.kind} onChange={(kind) => set({ kind })} options={TASK_KINDS} />
      </Label>
      <div className="grid grid-cols-2 gap-2">
        <DateField label={v.repeat === 'none' ? 'Date' : 'Next date'} value={v.due} onChange={(due) => set({ due })} error={errs.due} />
        <Label label="Time (optional)">
          <Input type="time" value={v.time} onChange={(e) => set({ time: e.target.value })} />
        </Label>
      </div>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Label label="Repeat">
          <Select value={v.repeat} onChange={(repeat) => set({ repeat })} options={REPEATS} />
        </Label>
        {v.repeat !== 'none' && (
          <Label label="Every">
            <div className="w-28">
              <NumberInput value={every} onChange={setEvery} decimal={false} unit={v.repeat === 'daily' ? 'days' : v.repeat === 'weekly' ? 'wks' : 'mo'} invalid={!!errs.every} />
            </div>
          </Label>
        )}
      </div>
      <FieldError msg={errs.every} />
      <Label label="Group (optional)">
        <GroupSelect value={v.groupId} onChange={(groupId) => set({ groupId })} />
      </Label>
      <Label label="Bird (optional)">
        <BirdSelect value={v.birdId} onChange={(birdId) => set({ birdId })} empty="No specific bird" />
      </Label>
      <Toggle
        checked={v.notify}
        onChange={(notify) => set({ notify })}
        label="Reminder notification"
        hint={!notificationsSupported() ? 'Notifications work in the Android app. Tasks always show inside the app.' : !s.notifications ? 'Turn on notifications in Settings to receive reminders.' : `At ${v.time || s.reminderTime} on the due date.`}
      />
      <Label label="Notes">
        <TextArea value={v.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={2000} />
      </Label>
      <FormButtons onSave={save} onCancel={() => nav(-1)} label={existing ? 'Save changes' : 'Add task'} />
      {existing && (
        <Button variant="danger" className="mt-3 w-full" icon={<Trash2 size={17} />} onClick={del}>
          Delete task
        </Button>
      )}
      {logs.length > 0 && (
        <div className="mt-6">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">History</h2>
          <ul className="text-sm text-muted">
            {logs.slice(0, 20).map((l) => (
              <li key={l.id} className="py-1">
                {l.status === 'done' ? 'Done' : 'Skipped'} · due {fmtDate(l.due)} · ticked {fmtDate(toISODate(new Date(l.doneAt)))}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Page>
  )
}
