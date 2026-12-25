import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { api, message } from './api'
import { addDays, formatTime, isoDate } from './dates'
import { PageHeader } from './PageHeader'
import { classesOn, meetingText, type ProjectSummary } from './projectTypes'
import { PRIORITY_COLORS, Tasks, type Task, type View } from './Tasks'
import { card, errorText, quietButton, quietText } from './ui'

const DAYS_SHOWN = 42
const TASKS_PER_DAY = 3

const firstOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1)
const longDate = (date: Date) => date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

type Props = {
  allTags: string[]
  projects: ProjectSummary[]
  onNavigate: (view: View) => void
  onOpenProject: (id: string) => void
  onLoaded: () => void
}

/** A month of tasks on their due dates, with the chosen day's list below it. */
export function Calendar({ onLoaded, ...taskProps }: Props) {
  const now = new Date()
  const today = isoDate(now)
  const [month, setMonth] = useState(() => firstOfMonth(now))
  const [selected, setSelected] = useState(today)
  const [openTask, setOpenTask] = useState<string>()
  const [direction, setDirection] = useState(0)
  const [tasks, setTasks] = useState<Task[]>([])
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  const dayList = useRef<HTMLElement>(null)

  const start = addDays(month, -month.getDay())
  const days = Array.from({ length: DAYS_SHOWN }, (_, index) => addDays(start, index))
  const from = isoDate(start)
  const to = isoDate(days[DAYS_SHOWN - 1]!)

  useEffect(() => {
    let stale = false
    // shortcut: shows at most 500 tasks for the six weeks, add paging if a month can grow past that
    api<Task[]>('GET', `/tasks?limit=500&due_from=${from}&due_to=${to}`).then(
      (loaded) => {
        if (stale) return
        setTasks(loaded)
        setError('')
      },
      (e: unknown) => !stale && setError(message(e)),
    )
    return () => {
      stale = true
    }
  }, [from, to, version])

  // The day's list reloads after every change and when the window gets the focus, so the month follows it.
  const changed = useCallback(() => {
    setVersion((v) => v + 1)
    onLoaded()
  }, [onLoaded])

  function show(next: Date) {
    setDirection(Math.sign(next.getTime() - month.getTime()))
    setMonth(next)
  }

  function select(date: Date, task?: string) {
    setSelected(isoDate(date))
    setOpenTask(task)
    if (firstOfMonth(date).getTime() !== month.getTime()) show(firstOfMonth(date))
    // After the list has been drawn for the new day.
    if (task) requestAnimationFrame(() => dayList.current?.scrollIntoView({ block: 'nearest' }))
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <PageHeader title={month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })} />
        <div className="flex gap-1">
          <button
            aria-label="Previous month"
            onClick={() => show(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
            className={quietButton}
          >
            ‹
          </button>
          <button onClick={() => select(now)} className={quietButton}>
            Today
          </button>
          <button
            aria-label="Next month"
            onClick={() => show(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
            className={quietButton}
          >
            ›
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className={`mt-4 ${errorText}`}>
          {error}{' '}
          <button className="underline" onClick={() => setVersion((v) => v + 1)}>
            Reload calendar
          </button>
        </p>
      )}

      <div className={`mt-4 overflow-hidden ${card}`}>
        <div aria-hidden className={`grid grid-cols-7 py-1.5 text-center text-xs ${quietText}`}>
          {days.slice(0, 7).map((date) => (
            <span key={date.getDay()}>{date.toLocaleDateString(undefined, { weekday: 'short' })}</span>
          ))}
        </div>
        <div
          key={from}
          style={{ '--from': `${direction * 2}rem` } as CSSProperties}
          className="grid animate-[slide_0.25s_ease-out] grid-cols-7 gap-px bg-neutral-200 pt-px dark:bg-neutral-700"
        >
          {days.map((date) => {
            const day = isoDate(date)
            const due = tasks.filter((task) => task.due_on === day)
            const shown = due.slice(0, due.length > TASKS_PER_DAY ? TASKS_PER_DAY - 1 : TASKS_PER_DAY)
            const open = due.filter((task) => !task.completed_at).length
            return (
              <div
                key={day}
                onClick={() => select(date)}
                className={`flex h-22 min-w-0 cursor-pointer flex-col gap-0.5 p-1 transition-colors ${
                  day === selected
                    ? 'bg-blue-50 dark:bg-blue-950'
                    : 'bg-white hover:bg-neutral-50 dark:bg-neutral-800 dark:hover:bg-neutral-700'
                }`}
              >
                <button
                  aria-label={`${longDate(date)}, ${open} open ${open === 1 ? 'task' : 'tasks'}`}
                  aria-pressed={day === selected}
                  aria-current={day === today ? 'date' : undefined}
                  className={`size-6 shrink-0 cursor-pointer rounded-full text-xs tabular-nums aria-[current=date]:bg-blue-600 aria-[current=date]:font-semibold aria-[current=date]:text-white ${
                    date.getMonth() === month.getMonth() ? '' : quietText
                  }`}
                >
                  {date.getDate()}
                </button>
                {shown.map((task) => (
                  <button
                    key={task.id}
                    title={task.title}
                    onClick={(e) => {
                      e.stopPropagation()
                      select(date, task.id)
                    }}
                    className={`flex animate-rise cursor-pointer items-center gap-1 rounded px-1 text-left text-xs leading-4.5 hover:bg-neutral-200 dark:hover:bg-neutral-600 ${
                      task.completed_at
                        ? `line-through ${quietText}`
                        : day < today
                          ? 'text-red-700 dark:text-red-400'
                          : ''
                    }`}
                  >
                    <span
                      aria-hidden
                      className={`size-1.5 shrink-0 rounded-full bg-current ${task.priority ? PRIORITY_COLORS[task.priority] : 'text-neutral-400'}`}
                    />
                    <span className="truncate">
                      {task.due_time && `${formatTime(task.due_time)} `}
                      {task.title}
                    </span>
                  </button>
                ))}
                {due.length > shown.length && (
                  <span className={`px-1 text-xs ${quietText}`}>{due.length - shown.length} more</span>
                )}
              </div>
            )
          })}
        </div>
      </div>

      <section ref={dayList} aria-label="Chosen day" className="mt-6">
        <h2 className="px-2 pb-1 text-lg font-semibold">{longDate(new Date(`${selected}T00:00`))}</h2>
        {classesOn(taskProps.projects, new Date(`${selected}T00:00`)).map((course) => (
          <button
            key={course.id}
            onClick={() => taskProps.onOpenProject(course.id)}
            className="flex w-full animate-rise cursor-pointer items-baseline gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800"
          >
            <span aria-hidden>{course.icon}</span>
            <span className="truncate font-medium">{course.name}</span>
            <span className={quietText}>{meetingText(course)}</span>
          </button>
        ))}
        <Tasks
          key={`${selected} ${openTask ?? ''}`}
          {...taskProps}
          view="all"
          day={selected}
          openTask={openTask}
          onLoaded={changed}
        />
      </section>
    </div>
  )
}
