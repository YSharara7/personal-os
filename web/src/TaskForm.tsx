import type { SubmitEvent } from 'react'

export const PRIORITIES = { 1: 'Low', 2: 'Medium', 3: 'High' } as const

export type TaskFields = { title: string; due_on: string | null; priority: keyof typeof PRIORITIES | null }

type Props = {
  label: string
  submitLabel: string
  initial?: Partial<TaskFields>
  busy: boolean
  /** False when saving failed; the form then keeps what was typed. */
  onSave: (fields: TaskFields) => Promise<boolean>
  onCancel?: () => void
}

const field = 'rounded-md border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700'

export function TaskForm({ label, submitLabel, initial, busy, onSave, onCancel }: Props) {
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const saved = await onSave({
      title: String(data.get('title')),
      due_on: String(data.get('due_on')) || null,
      priority: (Number(data.get('priority')) || null) as TaskFields['priority'],
    })
    if (saved) form.reset()
  }

  return (
    <form aria-label={label} onSubmit={submit} className="flex flex-1 flex-wrap gap-2">
      <input
        name="title"
        aria-label="Title"
        placeholder="Add a task"
        autoFocus
        required
        pattern=".*\S.*"
        title="Enter a title"
        maxLength={500}
        defaultValue={initial?.title}
        className={`min-w-48 flex-1 ${field}`}
      />
      <input
        name="due_on"
        type="date"
        aria-label="Due date"
        max="9999-12-31"
        defaultValue={initial?.due_on ?? ''}
        className={field}
      />
      <select name="priority" aria-label="Priority" defaultValue={initial?.priority ?? ''} className={`${field} dark:bg-zinc-950`}>
        <option value="">No priority</option>
        {Object.entries(PRIORITIES).map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
      <button
        disabled={busy}
        className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
      >
        {submitLabel}
      </button>
      {onCancel && (
        <button type="button" onClick={onCancel} className="rounded-md px-3 py-2 text-sm hover:underline">
          Cancel
        </button>
      )}
    </form>
  )
}
