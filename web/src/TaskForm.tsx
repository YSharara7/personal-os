import type { KeyboardEvent, SubmitEvent } from 'react'
import { card, field, primaryButton, quietButton } from './ui'

export const PRIORITIES = { 1: 'Low', 2: 'Medium', 3: 'High' } as const

export type TaskFields = {
  title: string
  due_on: string | null
  priority: keyof typeof PRIORITIES | null
  tags: string[]
}

type Props = {
  label: string
  submitLabel: string
  initial?: Partial<TaskFields>
  allTags: string[]
  busy: boolean
  /** False when saving failed; the form then keeps what was typed. */
  onSave: (fields: TaskFields) => Promise<boolean>
  onCancel: () => void
}

export function TaskForm({ label, submitLabel, initial, allTags, busy, onSave, onCancel }: Props) {
  const tagChoices = [...new Set([...allTags, ...(initial?.tags ?? [])])]

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const saved = await onSave({
      title: String(data.get('title')),
      due_on: String(data.get('due_on')) || null,
      priority: (Number(data.get('priority')) || null) as TaskFields['priority'],
      tags: [...data.getAll('tags'), ...String(data.get('new_tags')).split(',')]
        .map((tag) => String(tag).trim())
        .filter(Boolean),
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
      {tagChoices.length > 0 && (
        <div role="group" aria-label="Tags" className="mb-3 flex flex-wrap gap-1.5 px-1">
          {tagChoices.map((tag) => (
            <label
              key={tag}
              className="max-w-full cursor-pointer truncate rounded-full border border-neutral-300 px-2.5 py-0.5 text-xs transition-colors hover:border-neutral-400 has-checked:border-blue-600 has-checked:bg-blue-100 has-checked:text-blue-800 has-focus-visible:outline-2 has-focus-visible:outline-blue-500 dark:border-neutral-600 dark:has-checked:border-blue-500 dark:has-checked:bg-blue-950 dark:has-checked:text-blue-200"
            >
              <input
                type="checkbox"
                name="tags"
                value={tag}
                defaultChecked={initial?.tags?.includes(tag) ?? false}
                className="sr-only"
              />
              {tag}
            </label>
          ))}
        </div>
      )}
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
        <input
          name="new_tags"
          aria-label="New tags, separated by commas"
          placeholder="New tag"
          pattern="[^,]{0,50}(,[^,]{0,50})*"
          title="Up to 50 characters per tag, separated by commas"
          className={`w-28 ${field}`}
        />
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
