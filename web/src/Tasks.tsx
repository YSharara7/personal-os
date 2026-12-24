import { useEffect, useState, type SubmitEvent } from 'react'
import { api } from './api'

type Task = { id: string; title: string; completed_at: string | null }

export function Tasks() {
  const [tasks, setTasks] = useState<Task[]>()
  const [title, setTitle] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // shortcut: shows the newest 500 tasks, add paging or filters when the task views are built
  const load = async () => setTasks(await api<Task[]>('GET', '/tasks?limit=500'))

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await action()
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    void run(async () => {})
  }, [])

  function add(event: SubmitEvent) {
    event.preventDefault()
    if (!title.trim()) return
    void run(async () => {
      await api('POST', '/tasks', { title })
      setTitle('')
    })
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-semibold tracking-tight">Tasks</h1>

      <form onSubmit={add} className="mt-6 flex gap-2">
        <input
          aria-label="New task"
          placeholder="Add a task"
          autoFocus
          maxLength={500}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
        />
        <button
          disabled={busy || !title.trim()}
          className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          Add
        </button>
      </form>

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-400">
          {error}{' '}
          <button className="underline" onClick={() => void run(async () => {})}>
            Reload tasks
          </button>
        </p>
      )}

      {!tasks && !error && <p className="mt-6 text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>}
      {tasks?.length === 0 && (
        <p className="mt-6 text-sm text-zinc-500 dark:text-zinc-400">No tasks yet. Add your first one above.</p>
      )}

      <ul className="mt-4 divide-y divide-zinc-200 dark:divide-zinc-800">
        {tasks?.map((task) => (
          <li key={task.id} className="flex items-center gap-3 py-2.5 text-sm">
            <label className="flex min-w-0 flex-1 items-center gap-3">
              <input
                type="checkbox"
                className="size-4 shrink-0 accent-indigo-600"
                disabled={busy}
                checked={task.completed_at !== null}
                onChange={(e) => void run(() => api('PATCH', `/tasks/${task.id}`, { completed: e.target.checked }))}
              />
              <span
                className={`min-w-0 break-words ${task.completed_at ? 'text-zinc-500 line-through dark:text-zinc-400' : ''}`}
              >
                {task.title}
              </span>
            </label>
            <button
              aria-label={`Delete ${task.title}`}
              disabled={busy}
              onClick={() => void run(() => api('DELETE', `/tasks/${task.id}`))}
              className="rounded px-2 py-1 text-zinc-500 hover:text-red-700 dark:text-zinc-400 dark:hover:text-red-400"
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
