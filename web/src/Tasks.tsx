import { useEffect, useState } from 'react'
import { api } from './api'
import { PRIORITIES, TaskForm, type TaskFields } from './TaskForm'

type Task = TaskFields & { id: string; completed_at: string | null }

const VIEWS = {
  all: { label: 'All', empty: 'No tasks yet. Add your first one above.' },
  today: { label: 'Today', empty: 'Nothing due today.' },
  upcoming: { label: 'Upcoming', empty: 'Nothing due after today.' },
  overdue: { label: 'Overdue', empty: 'Nothing is overdue.' },
  completed: { label: 'Completed', empty: 'No completed tasks yet.' },
}
type View = keyof typeof VIEWS

/** The local date as YYYY-MM-DD, which is how Swedish writes dates. */
const localToday = () => new Date().toLocaleDateString('sv-SE')

function viewOfDate(due: string): View {
  const today = localToday()
  return due === today ? 'today' : due > today ? 'upcoming' : 'overdue'
}

const formatDate = (due: string) => new Date(`${due}T00:00`).toLocaleDateString(undefined, { dateStyle: 'medium' })

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong')

const rowButton = 'rounded px-2 py-1 text-zinc-500 dark:text-zinc-400'

export function Tasks() {
  const [view, setView] = useState<View>('all')
  const [tasks, setTasks] = useState<Task[]>()
  const [version, setVersion] = useState(0)
  const [editing, setEditing] = useState<string>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let stale = false
    // shortcut: shows the first 500 tasks of a view, add paging when a view can grow past that
    api<Task[]>('GET', `/tasks?limit=500${view === 'all' ? '' : `&view=${view}`}`).then(
      (loaded) => !stale && setTasks(loaded),
      (e: unknown) => !stale && setError(message(e)),
    )
    return () => {
      stale = true
    }
  }, [view, version])

  // The date may have changed, or another window may have edited tasks, while this one was in the background.
  useEffect(() => {
    const reload = () => setVersion((v) => v + 1)
    window.addEventListener('focus', reload)
    return () => window.removeEventListener('focus', reload)
  }, [])

  /** Runs a change, then reloads the list. Returns whether the change succeeded. */
  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await action()
      return true
    } catch (e) {
      setError(message(e))
      return false
    } finally {
      setBusy(false)
      setVersion((v) => v + 1)
    }
  }

  function show(next: View) {
    if (next === view) return
    setView(next)
    setTasks(undefined)
    setEditing(undefined)
    setError('')
  }

  async function add(fields: TaskFields) {
    const saved = await run(() => api('POST', '/tasks', fields))
    // Never let a new task vanish because the current view doesn't include it.
    if (saved && view !== 'all' && !(fields.due_on && viewOfDate(fields.due_on) === view)) show('all')
    return saved
  }

  async function save(id: string, fields: TaskFields) {
    const saved = await run(() => api('PATCH', `/tasks/${id}`, fields))
    if (saved) setEditing(undefined)
    return saved
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-semibold tracking-tight">Tasks</h1>

      <div className="mt-6 flex">
        <TaskForm
          label="New task"
          submitLabel="Add"
          initial={{ due_on: view === 'today' ? localToday() : null }}
          busy={busy}
          onSave={add}
        />
      </div>

      <div role="group" aria-label="View" className="mt-6 flex flex-wrap gap-1 text-sm">
        {(Object.keys(VIEWS) as View[]).map((key) => (
          <button
            key={key}
            aria-pressed={key === view}
            onClick={() => show(key)}
            className="rounded-md px-3 py-1.5 aria-pressed:bg-zinc-100 aria-pressed:font-medium dark:aria-pressed:bg-zinc-800"
          >
            {VIEWS[key].label}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-400">
          {error}{' '}
          <button className="underline" onClick={() => void run(async () => {})}>
            Reload tasks
          </button>
        </p>
      )}

      {!tasks && !error && <p className="mt-6 text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>}
      {tasks?.length === 0 && <p className="mt-6 text-sm text-zinc-500 dark:text-zinc-400">{VIEWS[view].empty}</p>}

      <ul className="mt-4 divide-y divide-zinc-200 dark:divide-zinc-800">
        {tasks?.map((task) => {
          const overdue = !task.completed_at && task.due_on !== null && viewOfDate(task.due_on) === 'overdue'
          return (
            <li key={task.id} className="flex items-center gap-3 py-2.5 text-sm">
              {editing === task.id ? (
                <TaskForm
                  label={`Edit ${task.title}`}
                  submitLabel="Save"
                  initial={task}
                  busy={busy}
                  onSave={(fields) => save(task.id, fields)}
                  onCancel={() => setEditing(undefined)}
                />
              ) : (
                <>
                  <label className="flex min-w-0 flex-1 items-center gap-3">
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-indigo-600"
                      disabled={busy}
                      checked={task.completed_at !== null}
                      onChange={(e) =>
                        void run(() => api('PATCH', `/tasks/${task.id}`, { completed: e.target.checked }))
                      }
                    />
                    <span className="min-w-0">
                      <span
                        className={`block break-words ${task.completed_at ? 'text-zinc-500 line-through dark:text-zinc-400' : ''}`}
                      >
                        {task.title}
                      </span>
                      {(task.due_on || task.priority) && (
                        <span className="flex flex-wrap gap-x-3 text-xs text-zinc-500 dark:text-zinc-400">
                          {task.due_on && (
                            <span className={overdue ? 'text-red-700 dark:text-red-400' : ''}>
                              {overdue ? 'Overdue' : 'Due'} {formatDate(task.due_on)}
                            </span>
                          )}
                          {task.priority && <span>{PRIORITIES[task.priority]} priority</span>}
                        </span>
                      )}
                    </span>
                  </label>
                  <button
                    aria-label={`Edit ${task.title}`}
                    disabled={busy}
                    onClick={() => setEditing(task.id)}
                    className={`${rowButton} hover:text-zinc-900 dark:hover:text-zinc-100`}
                  >
                    Edit
                  </button>
                  <button
                    aria-label={`Delete ${task.title}`}
                    disabled={busy}
                    onClick={() => void run(() => api('DELETE', `/tasks/${task.id}`))}
                    className={`${rowButton} hover:text-red-700 dark:hover:text-red-400`}
                  >
                    Delete
                  </button>
                </>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
