import type { KeyboardEvent, SubmitEvent } from 'react'
import { card, field, primaryButton, quietButton } from './ui'

export const PRIORITIES = { 1: 'Low', 2: 'Medium', 3: 'High' } as const

export type TaskFields = { title: string; due_on: string | null; priority: keyof typeof PRIORITIES | null }

type Props = {
  label: string
  submitLabel: string
  initial?: Partial<TaskFields>
  busy: boolean
  /** False when saving failed; the form then keeps what was typed. */
  onSave: (fields: TaskFields) => Promise<boolean>
  onCancel: () => void
}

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
    if (saved) {
      form.reset()
      form.querySelector('input')?.focus()
    }
  }

  function cancelOnEscape(event: KeyboardEvent) {
    if (event.key === 'Escape') onCancel()
  }

  return (
    <form
      aria-label={label}
      onSubmit={submit}
      onKeyDown={cancelOnEscape}
      className={`w-full animate-rise p-3 shadow-sm focus-within:border-blue-500 dark:focus-within:border-blue-500 ${card}`}
    >
      <input
        name="title"
        aria-label="Title"
        placeholder="What do you need to do?"
        autoFocus
        required
        pattern=".*\S.*"
        title="Enter a title"
        maxLength={500}
        defaultValue={initial?.title}
        className="w-full bg-transparent px-1 pb-3 font-medium outline-none placeholder:font-normal placeholder:text-neutral-500 dark:placeholder:text-neutral-400"
      />
      <div className="flex flex-wrap items-center gap-2">
        <input
          name="due_on"
          type="date"
          aria-label="Due date"
          max="9999-12-31"
          defaultValue={initial?.due_on ?? ''}
          className={field}
        />
        <select name="priority" aria-label="Priority" defaultValue={initial?.priority ?? ''} className={field}>
          <option value="">No priority</option>
          {Object.entries(PRIORITIES).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
        <div className="ml-auto flex gap-1">
          <button type="button" onClick={onCancel} className={quietButton}>
            Cancel
          </button>
          <button disabled={busy} className={primaryButton}>
            {submitLabel}
          </button>
        </div>
      </div>
    </form>
  )
}
