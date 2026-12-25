import { useEffect, useState } from 'react'
import { api, message } from './api'
import { Icon } from './Icon'
import { PageHeader } from './PageHeader'
import { PRIORITIES, TaskForm, type TaskFields } from './TaskForm'
import { animate, errorText, quietText } from './ui'

type Task = TaskFields & { id: string; completed_at: string | null }

export const VIEWS = {
  all: { label: 'All tasks', empty: 'No tasks yet. Add your first one above.' },
  today: { label: 'Today', empty: 'Nothing due today. Enjoy it!' },
  upcoming: { label: 'Upcoming', empty: 'Nothing due after today.' },
  overdue: { label: 'Overdue', empty: 'Nothing is overdue.' },
  completed: { label: 'Completed', empty: 'No completed tasks yet.' },
}
export type View = keyof typeof VIEWS

const PRIORITY_COLORS = {
  1: 'text-blue-600 dark:text-blue-400',
  2: 'text-amber-600 dark:text-amber-400',
  3: 'text-red-600 dark:text-red-400',
}

/** How long a ticked task stays, so the tick is seen before it moves away. */
const TICK_MS = 350

/** Only the top of a list slides. Tracking hundreds of rows makes every change stutter. */
const ANIMATED_ROWS = 30

/** The local date as YYYY-MM-DD, which is how Swedish writes dates. */
const isoDate = (date: Date) => date.toLocaleDateString('sv-SE')

function viewOfDate(due: string): View {
  const today = isoDate(new Date())
  return due === today ? 'today' : due > today ? 'upcoming' : 'overdue'
}

function formatDate(due: string) {
  const date = new Date(`${due}T00:00`)
  const now = new Date()
  // Rounded, because a day is 23 or 25 hours long when the clocks change.
  const days = Math.round((date.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 864e5)
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  if (days === -1) return 'Yesterday'
  if (days > 1 && days < 7) return date.toLocaleDateString(undefined, { weekday: 'long' })
  const year = date.getFullYear() === now.getFullYear() ? undefined : 'numeric'
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year })
}

type Props = { view: View; onNavigate: (view: View) => void; onLoaded: () => void }

export function Tasks({ view, onNavigate, onLoaded }: Props) {
  const [shownView, setShownView] = useState(view)
  const [tasks, setTasks] = useState<Task[]>()
  const [version, setVersion] = useState(0)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<string>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (view !== shownView) {
    setShownView(view)
    setTasks(undefined)
    setEditing(undefined)
    setError('')
  }

  useEffect(() => {
    let stale = false
    // shortcut: shows the first 500 tasks of a view, add paging when a view can grow past that
    api<Task[]>('GET', `/tasks?limit=500${view === 'all' ? '' : `&view=${view}`}`).then(
      (loaded) => {
        if (stale) return
        animate(() => !stale && setTasks(loaded))
        onLoaded()
      },
      (e: unknown) => !stale && setError(message(e)),
    )
    return () => {
      stale = true
    }
  }, [view, version, onLoaded])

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

  async function add(fields: TaskFields) {
    const saved = await run(() => api('POST', '/tasks', fields))
    // Never let a new task vanish because the current view doesn't include it.
    if (saved && view !== 'all' && !(fields.due_on && viewOfDate(fields.due_on) === view)) onNavigate('all')
    return saved
  }

  async function save(id: string, fields: TaskFields) {
    const saved = await run(() => api('PATCH', `/tasks/${id}`, fields))
    if (saved) setEditing(undefined)
    return saved
  }

  function toggle(task: Task, completed: boolean) {
    // Show the tick at once. The reload afterwards corrects it if saving failed.
    const completed_at = completed ? new Date().toISOString() : null
    setTasks((current) => current?.map((t) => (t.id === task.id ? { ...t, completed_at } : t)))
    void run(() =>
      Promise.all([
        api('PATCH', `/tasks/${task.id}`, { completed }),
        new Promise((resolve) => setTimeout(resolve, TICK_MS)),
      ]),
    )
  }

  function row(task: Task, index: number) {
    const done = task.completed_at !== null
    const when = !done && task.due_on ? viewOfDate(task.due_on) : undefined
    return (
      <li key={task.id} style={{ viewTransitionName: index < ANIMATED_ROWS ? `task-${task.id}` : undefined }} className="animate-rise">
        {editing === task.id ? (
          <div className="py-2">
            <TaskForm
              label={`Edit ${task.title}`}
              submitLabel="Save"
              initial={task}
              busy={busy}
              onSave={(fields) => save(task.id, fields)}
              onCancel={() => setEditing(undefined)}
            />
          </div>
        ) : (
          <div className="group flex items-start gap-3 border-b border-neutral-200 px-2 transition-colors hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-800/60">
            <input
              type="checkbox"
              aria-label={`Complete ${task.title}`}
              disabled={busy}
              checked={done}
              onChange={(e) => toggle(task, e.target.checked)}
              className={`round-check mt-3 ${task.priority ? PRIORITY_COLORS[task.priority] : 'text-neutral-500 dark:text-neutral-400'}`}
            />
            <button
              aria-label={`Edit ${task.title}`}
              disabled={busy}
              onClick={() => setEditing(task.id)}
              className="min-w-0 flex-1 cursor-pointer py-3 text-left"
            >
              <span
                className={`block text-sm break-words transition-colors ${done ? 'text-neutral-500 line-through dark:text-neutral-400' : ''}`}
              >
                {task.title}
              </span>
              {(task.due_on || task.priority) && (
                <span className={`mt-1 flex flex-wrap gap-x-3 text-xs ${quietText}`}>
                  {task.due_on && (
                    <span
                      className={`flex items-center gap-1 ${when === 'overdue' ? 'text-red-700 dark:text-red-400' : when === 'today' ? 'text-green-700 dark:text-green-400' : ''}`}
                    >
                      <Icon name="upcoming" className="size-3.5" />
                      {when === 'overdue' && 'Overdue · '}
                      {formatDate(task.due_on)}
                    </span>
                  )}
                  {task.priority && (
                    <span className="flex items-center gap-1">
                      <Icon name="flag" className={`size-3.5 ${PRIORITY_COLORS[task.priority]}`} />
                      {PRIORITIES[task.priority]}
                    </span>
                  )}
                </span>
              )}
            </button>
            <button
              aria-label={`Delete ${task.title}`}
              title="Delete"
              disabled={busy}
              onClick={() => void run(() => api('DELETE', `/tasks/${task.id}`))}
              className="mt-2 rounded-md p-1.5 text-neutral-500 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-neutral-200 hover:text-red-700 dark:text-neutral-400 dark:hover:bg-neutral-700 dark:hover:text-red-400"
            >
              <Icon name="delete" className="size-4" />
            </button>
          </div>
        )}
      </li>
    )
  }

  // A task ticked in All stays in place until the reload moves it to Completed.
  const firstDone = view === 'all' && tasks ? tasks.findLastIndex((t) => t.completed_at === null) + 1 : 0
  const open = view === 'all' ? tasks?.slice(0, firstDone) : tasks
  const done = view === 'all' ? tasks?.slice(firstDone) : undefined

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={VIEWS[view].label}
        subtitle={
          view === 'today'
            ? new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
            : undefined
        }
      />

      {view !== 'completed' && (
        <div className="mt-5">
          {adding ? (
            <TaskForm
              label="New task"
              submitLabel="Add task"
              initial={{ due_on: view === 'today' ? isoDate(new Date()) : null }}
              busy={busy}
              onSave={add}
              onCancel={() => setAdding(false)}
            />
          ) : (
            <button
              onClick={() => setAdding(true)}
              className="group flex w-full cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm text-neutral-600 transition-colors hover:text-blue-700 dark:text-neutral-400 dark:hover:text-blue-400"
            >
              <span className="rounded-full text-blue-600 transition group-hover:bg-blue-600 group-hover:text-white dark:text-blue-400">
                <Icon name="add" />
              </span>
              Add task
            </button>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className={`mt-4 ${errorText}`}>
          {error}{' '}
          <button className="underline" onClick={() => void run(async () => {})}>
            Reload tasks
          </button>
        </p>
      )}

      {!tasks && !error && <p className={`mt-6 animate-late text-sm ${quietText}`}>Loading…</p>}
      {tasks?.length === 0 && (
        <div className={`mt-16 flex animate-rise flex-col items-center gap-3 text-sm ${quietText}`}>
          <Icon name={view} className="size-12 text-neutral-300 dark:text-neutral-600" />
          <p>{VIEWS[view].empty}</p>
        </div>
      )}

      {open && open.length > 0 && <ul className="mt-3">{open.map(row)}</ul>}
      {done && done.length > 0 && (
        <>
          <h2 className="mt-8 px-2 text-sm font-semibold">Completed</h2>
          <ul className="mt-1">{done.map(row)}</ul>
        </>
      )}
    </div>
  )
}
