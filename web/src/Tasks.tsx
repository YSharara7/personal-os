import { useEffect, useRef, useState } from 'react'
import { api, message } from './api'
import { formatDue, isoDate, REPEATS } from './dates'
import { Icon } from './Icon'
import { PageHeader } from './PageHeader'
import { SubtaskInput } from './SubtaskInput'
import type { Project, ProjectSummary } from './projectTypes'
import { PRIORITIES, TaskForm, type TaskFields } from './TaskForm'
import { animate, errorText, quietText, sheet as sheetClass } from './ui'

type Subtask = { id: string; title: string; completed_at: string | null }
export type Task = TaskFields & Subtask & { subtasks: Subtask[] }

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

function viewOfDate(due: string): View {
  const today = isoDate(new Date())
  return due === today ? 'today' : due > today ? 'upcoming' : 'overdue'
}

type Props = {
  /** Lies on its own card, as a page. */
  sheet?: boolean
  view: View
  /** Shows only tasks with this tag. */
  tag?: string
  allTags: string[]
  projects: ProjectSummary[]
  /** Shows only this project's tasks, by milestone, as a part of its page. */
  project?: Pick<Project, 'id' | 'kind' | 'milestones'>
  /** Shows only tasks due on this date, as a part of the calendar. */
  day?: string
  /** The task whose form is open at first. */
  openTask?: string
  onNavigate: (view: View) => void
  onOpenProject: (id: string) => void
  onLoaded: () => void
}

const rowAction =
  'mt-2 rounded-md p-1.5 text-neutral-500 opacity-0 transition hover:bg-neutral-200 dark:text-neutral-400 dark:hover:bg-neutral-700'
const deleteColor = 'hover:text-red-700 dark:hover:text-red-400'
const doneText = 'text-neutral-500 line-through dark:text-neutral-400'

export function Tasks({
  sheet,
  view,
  tag,
  allTags,
  projects,
  project,
  day,
  openTask,
  onNavigate,
  onOpenProject,
  onLoaded,
}: Props) {
  const list = `limit=500${view === 'all' ? '' : `&view=${view}`}${tag ? `&tag=${encodeURIComponent(tag)}` : ''}${project ? `&project_id=${project.id}` : ''}${day ? `&due_from=${day}&due_to=${day}` : ''}`
  const [shownList, setShownList] = useState(list)
  const [tasks, setTasks] = useState<Task[]>()
  const [version, setVersion] = useState(0)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(openTask)
  const [addingTo, setAddingTo] = useState<string>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const loadedList = useRef<string>(undefined)

  if (list !== shownList) {
    setShownList(list)
    setAddingTo(undefined)
    setTasks(undefined)
    setEditing(undefined)
    setError('')
  }

  useEffect(() => {
    let stale = false
    // shortcut: shows the first 500 tasks of a view, add paging when a view can grow past that
    api<Task[]>('GET', `/tasks?${list}`).then(
      (loaded) => {
        if (stale) return
        // Only changes to a list slide. Starting a transition for its first load would cut off the zoom from the home page.
        if (loadedList.current === list) animate(() => !stale && setTasks(loaded))
        else setTasks(loaded)
        loadedList.current = list
        onLoaded()
      },
      (e: unknown) => !stale && setError(message(e)),
    )
    return () => {
      stale = true
    }
  }, [list, version, onLoaded])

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
    const inView = day ? fields.due_on === day : view === 'all' || (fields.due_on && viewOfDate(fields.due_on) === view)
    const inTag = !tag || fields.tags.some((name) => name.toLowerCase() === tag.toLowerCase())
    if (saved && !(inView && inTag)) onNavigate('all')
    return saved
  }

  async function save(id: string, fields: Partial<TaskFields>) {
    const saved = await run(() => api('PATCH', `/tasks/${id}`, fields))
    if (saved) setEditing(undefined)
    return saved
  }

  function toggle(id: string, completed: boolean) {
    // Show the tick at once. The reload afterwards corrects it if saving failed.
    const completed_at = completed ? new Date().toISOString() : null
    const tick = <T extends Subtask>(item: T): T => (item.id === id ? { ...item, completed_at } : item)
    setTasks((current) => current?.map((task) => ({ ...tick(task), subtasks: task.subtasks.map(tick) })))
    void run(() =>
      Promise.all([
        api('PATCH', `/tasks/${id}`, { completed }),
        new Promise((resolve) => setTimeout(resolve, TICK_MS)),
      ]),
    )
  }

  const grouped = project !== undefined || (view === 'all' && !tag && !day)

  function subtaskRow(subtask: Subtask) {
    const done = subtask.completed_at !== null
    if (editing === subtask.id) {
      return (
        <li key={subtask.id}>
          <SubtaskInput
            label={`Edit ${subtask.title}`}
            submitLabel="Save"
            initial={subtask.title}
            busy={busy}
            onSave={(title) => save(subtask.id, { title })}
            onCancel={() => setEditing(undefined)}
          />
        </li>
      )
    }
    return (
      <li key={subtask.id} className="group/step flex animate-rise items-start gap-2.5">
        <input
          type="checkbox"
          aria-label={`Complete ${subtask.title}`}
          disabled={busy}
          checked={done}
          onChange={(e) => toggle(subtask.id, e.target.checked)}
          className="round-check mt-2 scale-85 text-neutral-500 dark:text-neutral-400"
        />
        <button
          aria-label={`Edit ${subtask.title}`}
          disabled={busy}
          onClick={() => setEditing(subtask.id)}
          className={`min-w-0 flex-1 cursor-pointer py-2 text-left text-sm break-words ${done ? doneText : ''}`}
        >
          {subtask.title}
        </button>
        <button
          aria-label={`Delete ${subtask.title}`}
          title="Delete"
          disabled={busy}
          onClick={() => void run(() => api('DELETE', `/tasks/${subtask.id}`))}
          className={`mr-2 group-focus-within/step:opacity-100 group-hover/step:opacity-100 ${rowAction} ${deleteColor}`}
        >
          <Icon name="delete" className="size-4" />
        </button>
      </li>
    )
  }

  function row(task: Task, index: number) {
    const done = task.completed_at !== null
    const inProject = grouped ? undefined : projects.find((p) => p.id === task.project_id)
    const when = !done && task.due_on ? viewOfDate(task.due_on) : undefined
    return (
      <li
        key={task.id}
        style={{ viewTransitionName: index < ANIMATED_ROWS ? `task-${task.id}` : undefined }}
        className="animate-rise"
      >
        {editing === task.id ? (
          <div className="py-2">
            <TaskForm
              label={`Edit ${task.title}`}
              submitLabel="Save"
              initial={task}
              allTags={allTags}
              projects={projects}
              project={project}
              busy={busy}
              onSave={(fields) => save(task.id, fields)}
              onCancel={() => setEditing(undefined)}
            />
          </div>
        ) : (
          <div className="border-b border-neutral-200 dark:border-neutral-700">
            <div className="group flex items-start gap-3 px-2 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-700/60">
              <input
                type="checkbox"
                aria-label={`Complete ${task.title}`}
                disabled={busy}
                checked={done}
                onChange={(e) => toggle(task.id, e.target.checked)}
                className={`round-check mt-3 ${task.priority ? PRIORITY_COLORS[task.priority] : 'text-neutral-500 dark:text-neutral-400'}`}
              />
              <button
                aria-label={`Edit ${task.title}`}
                disabled={busy}
                onClick={() => setEditing(task.id)}
                className="min-w-0 flex-1 cursor-pointer py-3 text-left"
              >
                <span className={`block text-sm break-words transition-colors ${done ? doneText : ''}`}>
                  {task.title}
                </span>
                {(task.due_on || task.priority || task.tags.length > 0 || task.subtasks.length > 0 || inProject) && (
                  <span className={`mt-1 flex flex-wrap gap-x-3 text-xs ${quietText}`}>
                    {task.due_on && (
                      <span
                        className={`flex items-center gap-1 ${when === 'overdue' ? 'text-red-700 dark:text-red-400' : when === 'today' ? 'text-green-700 dark:text-green-400' : ''}`}
                      >
                        <Icon name="upcoming" className="size-3.5" />
                        {when === 'overdue' && 'Overdue · '}
                        {formatDue(task.due_on, task.due_time)}
                      </span>
                    )}
                    {task.repeat && (
                      <span className="flex items-center gap-1">
                        <Icon name="repeat" className="size-3.5" />
                        {REPEATS[task.repeat]}
                      </span>
                    )}
                    {task.priority && (
                      <span className="flex items-center gap-1">
                        <Icon name="flag" className={`size-3.5 ${PRIORITY_COLORS[task.priority]}`} />
                        {PRIORITIES[task.priority]}
                      </span>
                    )}
                    {task.subtasks.length > 0 && (
                      <span className="flex items-center gap-1">
                        <Icon name="subtasks" className="size-3.5" />
                        {task.subtasks.filter((s) => s.completed_at).length}/{task.subtasks.length}
                      </span>
                    )}
                    {inProject && (
                      <span className="flex min-w-0 items-center gap-1">
                        <span aria-hidden>{inProject.icon}</span>
                        <span className="truncate">{inProject.name}</span>
                      </span>
                    )}
                    {task.tags.map((name) => (
                      <span key={name} className="flex min-w-0 items-center gap-1">
                        <Icon name="tag" className="size-3.5" />
                        <span className="truncate">{name}</span>
                      </span>
                    ))}
                  </span>
                )}
              </button>
              {!done && (
                <button
                  aria-label={`Add a subtask to ${task.title}`}
                  title="Add a subtask"
                  disabled={busy}
                  onClick={() => setAddingTo(task.id)}
                  className={`group-focus-within:opacity-100 group-hover:opacity-100 ${rowAction}`}
                >
                  <Icon name="subtasks" className="size-4" />
                </button>
              )}
              <button
                aria-label={`Delete ${task.title}`}
                title="Delete"
                disabled={busy}
                onClick={() => void run(() => api('DELETE', `/tasks/${task.id}`))}
                className={`group-focus-within:opacity-100 group-hover:opacity-100 ${rowAction} ${deleteColor}`}
              >
                <Icon name="delete" className="size-4" />
              </button>
            </div>
            {!done && (task.subtasks.length > 0 || addingTo === task.id) && (
              <div className="pb-2 pl-10">
                <ul aria-label={`Subtasks of ${task.title}`}>{task.subtasks.map(subtaskRow)}</ul>
                {addingTo === task.id && (
                  <SubtaskInput
                    label={`New subtask of ${task.title}`}
                    submitLabel="Add"
                    busy={busy}
                    onSave={(title) => run(() => api('POST', `/tasks/${task.id}/subtasks`, { title }))}
                    onCancel={() => setAddingTo(undefined)}
                  />
                )}
              </div>
            )}
          </div>
        )}
      </li>
    )
  }

  // A task ticked in All stays in place until the reload moves it to Completed.
  const firstDone = view === 'all' && tasks ? tasks.findLastIndex((t) => t.completed_at === null) + 1 : 0
  const open = view === 'all' ? tasks?.slice(0, firstDone) : tasks
  const done = view === 'all' ? tasks?.slice(firstDone) : undefined

  // Everything that fits no section comes first, so a task can never be missing.
  const sections = !grouped
    ? []
    : project
      ? project.milestones.map(({ id, title }) => ({ id, title, has: (task: Task) => task.milestone_id === id }))
      : projects.map(({ id, icon, name }) => ({
          id,
          title: `${icon} ${name}`,
          has: (task: Task) => task.project_id === id,
        }))
  const rows = open?.map((task, index) => ({ task, index })) ?? []
  const unsorted = rows.filter(({ task }) => !sections.some((section) => section.has(task)))

  return (
    <div className={sheet ? `mx-auto max-w-3xl ${sheetClass}` : ''}>
      {!project && !day && (
        <PageHeader
          area="tasks"
          title={tag ?? VIEWS[view].label}
          subtitle={
            view === 'today'
              ? new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
              : undefined
          }
        />
      )}

      {view !== 'completed' && (
        <div className={project || day ? '' : 'mt-5'}>
          {adding ? (
            <TaskForm
              label="New task"
              submitLabel="Add task"
              initial={{ due_on: day ?? (view === 'today' ? isoDate(new Date()) : null), tags: tag ? [tag] : [] }}
              allTags={allTags}
              projects={projects}
              project={project}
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
      {tasks?.length === 0 && !project && !day && (
        <div className={`mt-16 flex animate-rise flex-col items-center gap-3 text-sm ${quietText}`}>
          <Icon name={tag ? 'tag' : view} className="size-12 text-neutral-300 dark:text-neutral-600" />
          <p>{tag ? 'No tasks have this tag any more.' : VIEWS[view].empty}</p>
        </div>
      )}

      {unsorted.length > 0 && <ul className="mt-3">{unsorted.map(({ task, index }) => row(task, index))}</ul>}
      {sections.map((section) => {
        const inSection = rows.filter(({ task }) => section.has(task))
        if (inSection.length === 0) return null
        return (
          <section key={section.id} aria-label={section.title}>
            <h3 className="mt-6 px-2 text-sm font-semibold">
              {project ? (
                section.title
              ) : (
                <button onClick={() => onOpenProject(section.id)} className="cursor-pointer text-left hover:underline">
                  {section.title}
                </button>
              )}
            </h3>
            <ul className="mt-1">{inSection.map(({ task, index }) => row(task, index))}</ul>
          </section>
        )
      })}
      {done && done.length > 0 && (
        <>
          <h3 className="mt-8 px-2 text-sm font-semibold">Completed</h3>
          <ul className="mt-1">{done.map(row)}</ul>
        </>
      )}
    </div>
  )
}
