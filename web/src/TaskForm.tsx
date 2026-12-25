import { useState, type KeyboardEvent, type SubmitEvent } from 'react'
import { formatDue, isoDate, REPEATS, type Repeat } from './dates'
import type { Project, ProjectSummary } from './projectTypes'
import { nextDateFor, readTypedDate } from './typedDate'
import { Icon } from './Icon'
import { card, field, primaryButton, quietButton } from './ui'

export const PRIORITIES = { 1: 'Low', 2: 'Medium', 3: 'High' } as const

export type TaskFields = {
  title: string
  due_on: string | null
  due_time: string | null
  priority: keyof typeof PRIORITIES | null
  repeat: Repeat | null
  tags: string[]
  project_id: string | null
  /** Only sent from a project's page. Elsewhere it keeps its value. */
  milestone_id?: string | null
}

type Props = {
  label: string
  submitLabel: string
  initial?: Partial<TaskFields>
  allTags: string[]
  projects: ProjectSummary[]
  /** Given on a project's page: tasks then stay in that project. */
  project?: Pick<Project, 'id' | 'kind' | 'milestones'>
  busy: boolean
  /** False when saving failed; the form then keeps what was typed. */
  onSave: (fields: TaskFields) => Promise<boolean>
  onCancel: () => void
}

export function TaskForm({ label, submitLabel, initial, allTags, projects, project, busy, onSave, onCancel }: Props) {
  const tagChoices = [...new Set([...allTags, ...(initial?.tags ?? [])])]

  const [title, setTitle] = useState(initial?.title ?? '')
  const [chosenDate, setChosenDate] = useState(initial?.due_on ?? '')
  // A phrase the user wants kept as plain text. Also any date-like words an existing task already has.
  const [ignored, setIgnored] = useState(() => initial?.title && readTypedDate(initial.title, '', new Date())?.phrase)

  function readTitle(text: string, date: string) {
    const typed = readTypedDate(text, date, new Date())
    return typed?.phrase === ignored ? undefined : typed
  }
  const typed = readTitle(title, chosenDate)

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const date = String(data.get('due_on'))
    const time = String(data.get('due_time'))
    const found = readTitle(String(data.get('title')), date)
    const due_time = found?.due_time ?? (time || null)
    const repeat = found?.repeat ?? ((String(data.get('repeat')) || null) as Repeat | null)
    const saved = await onSave({
      title: found?.title ?? String(data.get('title')),
      due_on: found?.due_on ?? (date || (due_time ? nextDateFor(due_time, new Date()) : repeat && isoDate(new Date()))),
      due_time,
      repeat,
      priority: (Number(data.get('priority')) || null) as TaskFields['priority'],
      tags: [...data.getAll('tags'), ...String(data.get('new_tags')).split(',')]
        .map((tag) => String(tag).trim())
        .filter(Boolean),
      ...(project
        ? { project_id: project.id, milestone_id: String(data.get('milestone_id') ?? '') || null }
        : { project_id: String(data.get('project_id') ?? '') || null }),
    })
    if (saved) {
      form.reset()
      setTitle('')
      setChosenDate('')
      setIgnored(undefined)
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
        placeholder="Try: Call mum tomorrow at 6pm"
        onChange={(e) => setTitle(e.target.value)}
        autoFocus
        required
        pattern=".*\S.*"
        title="Enter a title"
        maxLength={500}
        defaultValue={initial?.title}
        className="w-full bg-transparent px-1 pb-3 font-medium outline-none placeholder:font-normal placeholder:text-neutral-500 dark:placeholder:text-neutral-400"
      />
      <div aria-live="polite">
        {typed && (
          <p className="mb-3 ml-1 flex w-fit animate-rise items-center gap-1.5 rounded-md bg-blue-100 py-1 pr-1 pl-2 text-xs text-blue-800 dark:bg-blue-950 dark:text-blue-200">
            <Icon name="upcoming" className="size-3.5" />
            Due {formatDue(typed.due_on, typed.due_time)}
            {typed.repeat && ` · ${REPEATS[typed.repeat]}`}
            <button
              type="button"
              aria-label={`Keep "${typed.phrase}" as text`}
              title={`Keep "${typed.phrase}" as text`}
              onClick={() => setIgnored(typed.phrase)}
              className="cursor-pointer rounded p-0.5 hover:bg-blue-200 dark:hover:bg-blue-900"
            >
              <Icon name="close" className="size-3.5" />
            </button>
          </p>
        )}
      </div>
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
          onChange={(e) => setChosenDate(e.target.value)}
          className={field}
        />
        <input
          name="due_time"
          type="time"
          aria-label="Due time"
          defaultValue={initial?.due_time?.slice(0, 5) ?? ''}
          className={field}
        />
        <select name="repeat" aria-label="Repeat" defaultValue={initial?.repeat ?? ''} className={field}>
          <option value="">Doesn't repeat</option>
          {Object.entries(REPEATS).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
        <select name="priority" aria-label="Priority" defaultValue={initial?.priority ?? ''} className={field}>
          <option value="">No priority</option>
          {Object.entries(PRIORITIES).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
        {!project && projects.length > 0 && (
          <select
            name="project_id"
            aria-label="Project or class"
            defaultValue={initial?.project_id ?? ''}
            className={`max-w-48 ${field}`}
          >
            <option value="">No project or class</option>
            {projects.map(({ id, icon, name }) => (
              <option key={id} value={id}>
                {icon} {name}
              </option>
            ))}
          </select>
        )}
        {project && project.milestones.length > 0 && (
          <select
            name="milestone_id"
            aria-label={project.kind === 'class' ? 'Exam or deadline' : 'Milestone'}
            defaultValue={initial?.milestone_id ?? ''}
            className={`max-w-48 ${field}`}
          >
            <option value="">{project.kind === 'class' ? 'No exam or deadline' : 'No milestone'}</option>
            {project.milestones.map(({ id, title }) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        )}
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
