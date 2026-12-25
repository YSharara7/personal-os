import { useEffect, useState } from 'react'
import { api, message } from './api'
import { PageHeader } from './PageHeader'
import { PRIORITIES, TaskForm, type TaskFields } from './TaskForm'
import { card, errorText, quietText } from './ui'

type Task = TaskFields & { id: string; completed_at: string | null }

const pressedTeal = 'aria-pressed:bg-teal-700 aria-pressed:text-white'

const VIEWS = {
  all: { label: 'All', empty: 'No tasks yet. Add your first one above.', color: pressedTeal },
  today: { label: 'Today', empty: 'Nothing due today.', color: 'aria-pressed:bg-emerald-700 aria-pressed:text-white' },
  upcoming: { label: 'Upcoming', empty: 'Nothing due after today.', color: 'aria-pressed:bg-sky-700 aria-pressed:text-white' },
  overdue: { label: 'Overdue', empty: 'Nothing is overdue.', color: 'aria-pressed:bg-red-700 aria-pressed:text-white' },
  completed: { label: 'Completed', empty: 'No completed tasks yet.', color: 'aria-pressed:bg-slate-600 aria-pressed:text-white' },
}
type View = keyof typeof VIEWS

/** The local date as YYYY-MM-DD, which is how Swedish writes dates. */
const localToday = () => new Date().toLocaleDateString('sv-SE')

function viewOfDate(due: string): View {
  const today = localToday()
  return due === today ? 'today' : due > today ? 'upcoming' : 'overdue'
}

const formatDate = (due: string) => new Date(`${due}T00:00`).toLocaleDateString(undefined, { dateStyle: 'medium' })

const pill = 'rounded-full px-2 py-0.5 text-xs font-medium'

const PRIORITY_COLORS = {
  1: { pill: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300', edge: 'border-l-sky-500 dark:border-l-sky-500' },
  2: { pill: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300', edge: 'border-l-amber-500 dark:border-l-amber-500' },
  3: { pill: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300', edge: 'border-l-red-500 dark:border-l-red-500' },
}

const DATE_COLORS = {
  overdue: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
  today: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300',
  other: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
}

const rowButton = `rounded px-2 py-1 ${quietText}`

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
      <PageHeader
        title="Tasks"
        subtitle={new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
      />

      <div className={`mt-5 flex p-3 ${card}`}>
        <TaskForm
          label="New task"
          submitLabel="Add"
          initial={{ due_on: view === 'today' ? localToday() : null }}
          busy={busy}
          onSave={add}
        />
      </div>

      <div role="group" aria-label="View" className="mt-5 flex flex-wrap gap-1 text-sm">
        {(Object.keys(VIEWS) as View[]).map((key) => (
          <button
            key={key}
            aria-pressed={key === view}
            onClick={() => show(key)}
            className={`rounded-full px-3 py-1.5 transition not-aria-pressed:hover:bg-teal-100 aria-pressed:font-medium dark:not-aria-pressed:hover:bg-slate-800 ${VIEWS[key].color}`}
          >
            {VIEWS[key].label}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className={`mt-4 ${errorText}`}>
          {error}{' '}
          <button className="underline" onClick={() => void run(async () => {})}>
            Reload tasks
          </button>
        </p>
      )}

      {!tasks && !error && <p className={`mt-6 text-sm ${quietText}`}>Loading…</p>}
      {tasks?.length === 0 && (
        <div className={`mt-4 px-6 py-10 text-center text-sm ${card} ${quietText}`}>
          <span
            aria-hidden
            className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-teal-100 text-2xl text-teal-700 dark:bg-teal-950 dark:text-teal-300"
          >
            ✓
          </span>
          <p>{VIEWS[view].empty}</p>
        </div>
      )}

      <ul className="mt-4 space-y-2">
        {tasks?.map((task) => {
          const when = !task.completed_at && task.due_on ? viewOfDate(task.due_on) : undefined
          const dateColor = when === 'overdue' || when === 'today' ? when : 'other'
          const edge = task.priority && !task.completed_at ? PRIORITY_COLORS[task.priority].edge : 'border-l-transparent'
          return (
            <li
              key={task.id}
              className={`flex items-center gap-3 px-3 py-2.5 text-sm transition-shadow hover:shadow-md ${card} border-l-4 ${edge}`}
            >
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
                      className="size-4 shrink-0 accent-teal-600"
                      disabled={busy}
                      checked={task.completed_at !== null}
                      onChange={(e) =>
                        void run(() => api('PATCH', `/tasks/${task.id}`, { completed: e.target.checked }))
                      }
                    />
                    <span className="min-w-0">
                      <span
                        className={`block break-words ${task.completed_at ? `line-through ${quietText}` : ''}`}
                      >
                        {task.title}
                      </span>
                      {(task.due_on || task.priority) && (
                        <span className="mt-1 flex flex-wrap gap-1.5">
                          {task.due_on && (
                            <span className={`${pill} ${DATE_COLORS[dateColor]}`}>
                              {when === 'overdue' ? 'Overdue' : 'Due'} {formatDate(task.due_on)}
                            </span>
                          )}
                          {task.priority && (
                            <span className={`${pill} ${PRIORITY_COLORS[task.priority].pill}`}>
                              {PRIORITIES[task.priority]} priority
                            </span>
                          )}
                        </span>
                      )}
                    </span>
                  </label>
                  <button
                    aria-label={`Edit ${task.title}`}
                    disabled={busy}
                    onClick={() => setEditing(task.id)}
                    className={`${rowButton} hover:text-teal-800 dark:hover:text-teal-300`}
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
