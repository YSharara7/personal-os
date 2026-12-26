import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { api, message } from './api'
import { addDays, formatTime, isoDate } from './dates'
import { eventsOn, eventText, startOn, type CalendarEvent, type GoogleStatus } from './GoogleCalendar'
import { Icon } from './Icon'
import { PageHeader } from './PageHeader'
import { classesOn, meetingText, type Deadline, type ProjectSummary } from './projectTypes'
import { Tasks, type Task, type View } from './Tasks'
import { card, errorText, quietButton, quietText, sheet } from './ui'

const DAYS_SHOWN = 42
const BLOCKS_PER_DAY = 3

/** One line high, so a time that doesn't fit wraps out of sight instead of being cut in half. */
const block =
  'flex h-4.5 shrink-0 animate-rise flex-wrap gap-x-1 overflow-hidden rounded px-1.5 text-left text-xs leading-4.5 font-medium'
/** By priority. Tasks without one look like low priority, and overdue ones like high. */
const BLOCK_COLORS = {
  1: 'bg-blue-100 text-blue-900 dark:bg-blue-900 dark:text-blue-100',
  2: 'bg-amber-100 text-amber-900 dark:bg-amber-900 dark:text-amber-100',
  3: 'bg-red-100 text-red-900 dark:bg-red-900 dark:text-red-100',
}

const firstOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1)
const longDate = (date: Date) => date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

/** Solid, because these matter most. */
const DEADLINE_COLORS = { project: 'bg-orange-700 text-white', class: 'bg-pink-700 text-white' }

type Props = {
  allTags: string[]
  projects: ProjectSummary[]
  onNavigate: (view: View) => void
  onOpenProject: (id: string) => void
  onOpenConnections: () => void
  onLoaded: () => void
}

/** A month of deadlines, tasks, classes and Google events, with the chosen day's list below it. */
export function Calendar({ onLoaded, onOpenConnections, ...taskProps }: Props) {
  const now = new Date()
  const today = isoDate(now)
  const [month, setMonth] = useState(() => firstOfMonth(now))
  const [selected, setSelected] = useState(today)
  const [openTask, setOpenTask] = useState<string>()
  const [direction, setDirection] = useState(0)
  const [tasks, setTasks] = useState<Task[]>([])
  const [deadlines, setDeadlines] = useState<Deadline[]>([])
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [google, setGoogle] = useState<GoogleStatus>()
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
    Promise.all([
      api<Task[]>('GET', `/tasks?limit=500&due_from=${from}&due_to=${to}`),
      api<Deadline[]>('GET', `/projects/deadlines?due_from=${from}&due_to=${to}`),
      api<CalendarEvent[]>('GET', `/calendar/events?due_from=${from}&due_to=${to}`),
      api<GoogleStatus>('GET', '/calendar'),
    ]).then(
      ([loadedTasks, loadedDeadlines, loadedEvents, loadedGoogle]) => {
        if (stale) return
        setTasks(loadedTasks)
        setDeadlines(loadedDeadlines)
        setEvents(loadedEvents)
        setGoogle(loadedGoogle)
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
        <PageHeader area="calendar" title={month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })} />
        <div className="flex items-center gap-1">
          <button
            aria-label="Previous month"
            onClick={() => show(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
            className={quietButton}
          >
            <Icon name="back" />
          </button>
          <button onClick={() => select(now)} className={quietButton}>
            Today
          </button>
          <button
            aria-label="Next month"
            onClick={() => show(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
            className={quietButton}
          >
            <Icon name="next" />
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
            const classes = classesOn(taskProps.projects, date)
            const ending = deadlines.filter((deadline) => deadline.due_on === day)
            const googleEvents = eventsOn(events, day)
            const total = ending.length + due.length + googleEvents.length + classes.length
            const room = total > BLOCKS_PER_DAY ? BLOCKS_PER_DAY - 1 : BLOCKS_PER_DAY
            const shownDeadlines = ending.slice(0, room)
            const shownTasks = due.slice(0, room - shownDeadlines.length)
            const shownEvents = googleEvents.slice(0, room - shownDeadlines.length - shownTasks.length)
            const shownClasses = classes.slice(0, room - shownDeadlines.length - shownTasks.length - shownEvents.length)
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
                  aria-label={`${longDate(date)}${ending.length > 0 ? `, ${ending.length} ${ending.length === 1 ? 'deadline' : 'deadlines'}` : ''}, ${open} open ${open === 1 ? 'task' : 'tasks'}${classes.length > 0 ? `, ${classes.length} ${classes.length === 1 ? 'class' : 'classes'}` : ''}${googleEvents.length > 0 ? `, ${googleEvents.length} ${googleEvents.length === 1 ? 'event' : 'events'}` : ''}`}
                  aria-pressed={day === selected}
                  aria-current={day === today ? 'date' : undefined}
                  className={`size-6 shrink-0 cursor-pointer rounded-full text-xs tabular-nums aria-[current=date]:bg-blue-600 aria-[current=date]:font-semibold aria-[current=date]:text-white ${
                    date.getMonth() === month.getMonth() ? '' : quietText
                  }`}
                >
                  {date.getDate()}
                </button>
                {shownDeadlines.map((deadline) => (
                  <span
                    key={deadline.id}
                    title={`${deadline.project_name}: ${deadline.title}`}
                    className={`${block} ${
                      deadline.completed
                        ? `bg-neutral-100 line-through dark:bg-neutral-700 ${quietText}`
                        : DEADLINE_COLORS[deadline.kind]
                    }`}
                  >
                    <span className="max-w-full truncate">
                      {deadline.title} · {deadline.project_name}
                    </span>
                  </span>
                ))}
                {shownTasks.map((task) => (
                  <button
                    key={task.id}
                    title={task.due_time ? `${task.title} ${formatTime(task.due_time)}` : task.title}
                    onClick={(e) => {
                      e.stopPropagation()
                      select(date, task.id)
                    }}
                    className={`cursor-pointer hover:brightness-95 dark:hover:brightness-125 ${block} ${
                      task.completed_at
                        ? `bg-neutral-100 line-through dark:bg-neutral-700 ${quietText}`
                        : day < today
                          ? BLOCK_COLORS[3]
                          : BLOCK_COLORS[task.priority ?? 1]
                    }`}
                  >
                    <span className="max-w-full truncate">{task.title}</span>
                    {task.due_time && <span> {formatTime(task.due_time)}</span>}
                  </button>
                ))}
                {shownEvents.map((event) => {
                  const start = startOn(event, day)
                  return (
                    <span
                      key={event.id}
                      title={`${event.title} ${eventText(event)}`}
                      className={`${block} bg-purple-100 text-purple-900 dark:bg-purple-900 dark:text-purple-100`}
                    >
                      <span className="max-w-full truncate">{event.title}</span>
                      {start && <span> {formatTime(start)}</span>}
                    </span>
                  )
                })}
                {shownClasses.map((course) => (
                  <span
                    key={course.id}
                    title={`${course.name} ${meetingText(course)}`}
                    className={`${block} bg-pink-100 text-pink-900 dark:bg-pink-950 dark:text-pink-200`}
                  >
                    <span className="max-w-full truncate">{course.name}</span>
                    {course.starts_at && <span> {formatTime(course.starts_at)}</span>}
                  </span>
                ))}
                {total > room && <span className={`px-1 text-xs ${quietText}`}>{total - room} more</span>}
              </div>
            )
          })}
        </div>
      </div>

      <section ref={dayList} aria-label="Chosen day" className={`mt-6 ${sheet}`}>
        <h2 className="px-2 pb-1 text-lg font-semibold">{longDate(new Date(`${selected}T00:00`))}</h2>
        {deadlines
          .filter((deadline) => deadline.due_on === selected)
          .map((deadline) => (
            <button
              key={deadline.id}
              onClick={() => taskProps.onOpenProject(deadline.project_id)}
              className="flex w-full animate-rise cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-700/60"
            >
              <Icon
                name="flag"
                className={`size-4 ${deadline.kind === 'class' ? 'text-pink-700 dark:text-pink-400' : 'text-orange-700 dark:text-orange-400'}`}
              />
              <span className={`truncate font-medium ${deadline.completed ? 'line-through' : ''}`}>
                {deadline.title}
              </span>
              <span className={quietText}>{deadline.project_name}</span>
            </button>
          ))}
        {eventsOn(events, selected).map((event) => (
          <div key={event.id} className="flex animate-rise items-baseline gap-2 px-2 py-1.5 text-sm">
            <Icon name="calendar" className="size-4 shrink-0 self-center text-purple-700 dark:text-purple-300" />
            <span className="truncate font-medium">{event.title}</span>
            <span className={`truncate ${quietText}`}>{eventText(event)}</span>
            {event.link && (
              <a
                href={event.link}
                target="_blank"
                rel="noreferrer"
                aria-label={`Open ${event.title} in Google Calendar`}
                className={`shrink-0 self-center ${quietText}`}
              >
                <Icon name="open" className="size-4" />
              </a>
            )}
          </div>
        ))}
        {classesOn(taskProps.projects, new Date(`${selected}T00:00`)).map((course) => (
          <button
            key={course.id}
            onClick={() => taskProps.onOpenProject(course.id)}
            className="flex w-full animate-rise cursor-pointer items-baseline gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-700/60"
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

      {google && (!google.connected || google.sign_in_ended) && (
        <button onClick={onOpenConnections} className={`mt-4 ${quietButton} ${quietText}`}>
          {google.connected ? 'Sign in to Google again to update your events' : 'Connect Google Calendar'} →
        </button>
      )}
    </div>
  )
}
