import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { api, message } from './api'
import { addDays, formatDate, formatDue, formatTime, isoDate, weekday } from './dates'
import { Goals } from './Goals'
import { eventsOn, startOn, type CalendarEvent, type GoogleStatus } from './GoogleCalendar'
import { COLORS, Confetti, Ring, type Habit } from './Habits'
import { ArrangeCard } from './ArrangeCard'
import { AREAS, type Area } from './areas'
import { complete, DEFAULT_LAYOUT, moveCard, type HomeCard, type Layout } from './homeLayout'
import { Icon } from './Icon'
import { AreaBadge } from './PageHeader'
import { Progress } from './Progress'
import { classesOn, type Deadline, type ProjectSummary } from './projectTypes'
import { quoteOf } from './quotes'
import { EXAM_DAYS_BEFORE, remindersOn, type Reminder } from './reminders'
import { SleepCard } from './SleepCard'
import type { Task } from './Tasks'
import { animate, card, errorText, primaryButton, quietButton, quietText } from './ui'

type AreaProps = {
  area: Area
  onOpen: (area: Area) => void
  children: ReactNode
  /** Controls, which can't be inside the button that opens the area. */
  controls?: ReactNode
}

/** One place on the map. It shares its transition name with the section's page, so that it grows into it. */
function AreaCard({ area, onOpen, children, controls }: AreaProps) {
  return (
    <div
      style={{ viewTransitionName: `area-${area}` }}
      className={`zoom group relative transition hover:-translate-y-1 hover:shadow-lg ${card}`}
    >
      <button
        aria-labelledby={`${area}-title`}
        aria-describedby={`${area}-facts`}
        onClick={() => onOpen(area)}
        className="block w-full cursor-pointer rounded-lg p-5 text-left"
      >
        <span className="flex items-center gap-3">
          <AreaBadge area={area} />
          <span id={`${area}-title`} className="flex-1 font-semibold">
            {AREAS[area].title}
          </span>
          <span aria-hidden className={`transition-transform group-hover:translate-x-1 ${quietText}`}>
            →
          </span>
        </span>
        <span id={`${area}-facts`} className="mt-4 block text-sm">
          {children}
        </span>
      </button>
      {controls}
    </div>
  )
}

const greeting = (hour: number) =>
  hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 18 ? 'Good afternoon' : 'Good evening'
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`

function dueText({ days, time }: Reminder) {
  const day = days < 0 ? 'Yesterday' : days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`
  return time ? `${day}, ${formatTime(time)}` : day
}

/** The opening animation plays once each time the app starts. */
let introPlayed = false
/** Kept while the app is open, so that coming back home doesn't move the cards. */
let savedLayout = DEFAULT_LAYOUT

type Props = {
  /** Empty when the settings could not be loaded. */
  userName: string
  projects?: ProjectSummary[]
  projectsError: string
  backupProblem: string
  showQuote: boolean
  onOpen: (area: Area) => void
  onOpenConnections: () => void
  onOpenClass: (id: string) => void
  reload: () => void
}

/** The main screen: a map of every section, with what matters most in each. */
export function Home({
  userName,
  showQuote,
  projects,
  projectsError,
  backupProblem,
  onOpen,
  onOpenConnections,
  onOpenClass,
  reload,
}: Props) {
  const [tasks, setTasks] = useState<Task[]>()
  const [habits, setHabits] = useState<Habit[]>()
  const [deadlines, setDeadlines] = useState<Deadline[]>([])
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [googleEnded, setGoogleEnded] = useState(false)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  const [celebrations, setCelebrations] = useState(0)
  const [layout, setLayout] = useState(savedLayout)
  const [arranging, setArranging] = useState(false)
  const [moved, setMoved] = useState('')
  const [intro] = useState(!introPlayed)
  useEffect(() => {
    introPlayed = true
  }, [])

  useEffect(() => {
    api<{ columns: Layout | null }>('GET', '/home-layout').then(
      ({ columns }) => setLayout((savedLayout = complete(columns))),
      (e: unknown) => setError(message(e)),
    )
  }, [])

  // A card that changes column is a new element, so the pressed button has to get the focus back.
  const focusAfterMove = useRef('')
  useEffect(() => {
    if (focusAfterMove.current) document.getElementById(focusAfterMove.current)?.focus()
  }, [layout])

  const now = new Date()
  const today = isoDate(now)
  const week = Array.from({ length: 7 }, (_, index) => addDays(now, index))
  const weekEnd = isoDate(week[6]!)
  // Reminders look further than the week, and one day back.
  const deadlinesFrom = isoDate(addDays(now, -1))
  const deadlinesTo = isoDate(addDays(now, EXAM_DAYS_BEFORE))

  useEffect(() => {
    let stale = false
    // Open tasks come first, so the limit can only cut off completed ones.
    Promise.all([
      api<Task[]>('GET', `/tasks?limit=500&due_to=${weekEnd}`),
      api<Habit[]>('GET', '/habits'),
      api<Deadline[]>('GET', `/projects/deadlines?due_from=${deadlinesFrom}&due_to=${deadlinesTo}`),
      api<CalendarEvent[]>('GET', `/calendar/events?due_from=${today}&due_to=${weekEnd}`),
      api<GoogleStatus>('GET', '/calendar'),
    ]).then(
      ([loadedTasks, loadedHabits, loadedDeadlines, loadedEvents, google]) => {
        if (stale) return
        setTasks(loadedTasks.filter((task) => !task.completed_at))
        setHabits(loadedHabits)
        setEvents(loadedEvents)
        setGoogleEnded(google.sign_in_ended)
        setDeadlines(loadedDeadlines.filter((deadline) => !deadline.completed))
        setError('')
      },
      (e: unknown) => !stale && setError(message(e)),
    )
    return () => {
      stale = true
    }
  }, [today, weekEnd, deadlinesFrom, deadlinesTo, version])

  // The day may have changed while the window was in the background.
  useEffect(() => {
    const refresh = () => {
      setVersion((v) => v + 1)
      reload()
    }
    window.addEventListener('focus', refresh)
    // Keeps the greeting and the day right while the window stays open.
    const timer = setInterval(() => setVersion((v) => v + 1), 60_000)
    return () => {
      window.removeEventListener('focus', refresh)
      clearInterval(timer)
    }
  }, [reload])

  const overdue = tasks?.filter((task) => task.due_on! < today) ?? []
  const dueToday = tasks?.filter((task) => task.due_on === today) ?? []
  const nextTasks = [...dueToday, ...overdue].slice(0, 4)
  const planned = habits?.filter((habit) => habit.days.includes(weekday(now))) ?? []
  const habitsLeft = planned.filter((habit) => !habit.done_on.includes(today))
  const shownHabits = planned.filter((habit) => habit.on_home)
  const topStreak = Math.max(0, ...(habits ?? []).map((habit) => habit.streak))
  const building = projects?.filter(({ kind, status }) => kind === 'project' && status !== 'done') ?? []
  const classes = projects?.filter(({ kind, status }) => kind === 'class' && status !== 'done') ?? []
  // Things without a time come last, and deadlines come first among them.
  const agenda = [
    ...deadlines
      .filter((deadline) => deadline.due_on === today)
      .map(({ id, title, project_name }) => ({ id, title, time: null, place: project_name })),
    ...classesOn(projects ?? [], now).map(({ id, icon, name, starts_at, location }) => ({
      id,
      title: `${icon} ${name}`,
      time: starts_at,
      place: location,
    })),
    ...eventsOn(events, today).map((event) => ({
      id: event.id,
      title: event.title,
      time: startOn(event, today),
      place: event.location,
    })),
    ...dueToday.map(({ id, title, due_time }) => ({ id, title, time: due_time, place: '' })),
  ].sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'))
  const reminders = remindersOn(today, deadlines, tasks ?? [], projects ?? [])
  const [quote, author] = quoteOf(now)
  const problem = error || projectsError

  async function toggle(habit: Habit) {
    const done = habit.done_on.includes(today)
    const replace = (saved: Habit) => setHabits((current) => current?.map((h) => (h.id === saved.id ? saved : h)))
    // Show the tick at once, and take it back if saving fails.
    replace({ ...habit, done_on: done ? habit.done_on.filter((d) => d !== today) : [...habit.done_on, today] })
    if (!done && habitsLeft.length === 1) setCelebrations((count) => count + 1)
    try {
      replace(await api<Habit>(done ? 'DELETE' : 'PUT', `/habits/${habit.id}/logs/${today}`))
      setError('')
    } catch (e) {
      replace(habit)
      setError(message(e))
    }
  }

  async function arrange(next: Layout, text: string) {
    const before = layout
    focusAfterMove.current = document.activeElement?.id ?? ''
    const show = (shown: Layout) => animate(() => setLayout((savedLayout = shown)))
    show(next)
    setMoved(text)
    try {
      await api('PUT', '/home-layout', { columns: next })
      setError('')
    } catch (e) {
      show(before)
      setError(message(e))
    }
  }

  const cards: Record<HomeCard, ReactNode> = {
    tasks: (
      <AreaCard area="tasks" onOpen={onOpen}>
        <span className="flex flex-wrap items-baseline gap-x-3">
          <span className="text-lg font-semibold">{tasks ? `${dueToday.length} due today` : '…'}</span>
          {overdue.length > 0 && (
            <span className="font-medium text-red-700 dark:text-red-400">{overdue.length} overdue</span>
          )}
        </span>
        {nextTasks.map((task) => (
          <span key={task.id} className="mt-2 flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate">{task.title}</span>
            {(task.due_time || task.due_on !== today) && (
              <span
                className={`shrink-0 text-xs ${task.due_on === today ? quietText : 'text-red-700 dark:text-red-400'}`}
              >
                {formatDue(task.due_on!, task.due_time)}
              </span>
            )}
          </span>
        ))}
        {tasks && nextTasks.length === 0 && <span className={quietText}>Nothing waiting. Enjoy it!</span>}
      </AreaCard>
    ),
    calendar: (
      <AreaCard area="calendar" onOpen={onOpen}>
        <span className="grid grid-cols-7 text-center text-xs">
          {week.map((date) => {
            const due = tasks?.filter((task) => task.due_on === isoDate(date)).length ?? 0
            const meeting = classesOn(projects ?? [], date).length
            const ending = deadlines.filter((deadline) => deadline.due_on === isoDate(date)).length
            const googleEvents = eventsOn(events, isoDate(date)).length
            return (
              <span key={isoDate(date)} className="flex flex-col items-center gap-1">
                <span className={quietText}>{date.toLocaleDateString(undefined, { weekday: 'short' })}</span>
                <span
                  className={`grid size-7 place-items-center rounded-full tabular-nums ${isoDate(date) === today ? 'bg-blue-600 font-semibold text-white' : ''}`}
                >
                  {date.getDate()}
                </span>
                <span className="flex h-1.5 gap-0.5">
                  {ending > 0 && <span className="size-1.5 rounded-full bg-orange-600 dark:bg-orange-400" />}
                  {Array.from({ length: Math.min(due, 3) }, (_, index) => (
                    <span key={index} className="size-1.5 rounded-full bg-blue-600 dark:bg-blue-400" />
                  ))}
                  {googleEvents > 0 && <span className="size-1.5 rounded-full bg-purple-600 dark:bg-purple-400" />}
                  {meeting > 0 && <span className="size-1.5 rounded-full bg-pink-600 dark:bg-pink-400" />}
                </span>
                {due > 0 && <span className="sr-only">{plural(due, 'task')}</span>}
                {ending > 0 && <span className="sr-only">{plural(ending, 'deadline')}</span>}
                {googleEvents > 0 && <span className="sr-only">{plural(googleEvents, 'event')}</span>}
                {meeting > 0 && <span className="sr-only">{plural(meeting, 'class', 'classes')}</span>}
              </span>
            )
          })}
        </span>
        <span className="mt-3 block border-t border-neutral-200 pt-3 dark:border-neutral-700">
          <span className="block font-medium">Today</span>
          {agenda.slice(0, 4).map(({ id, title, time, place }) => (
            <span key={id} className="mt-1.5 flex items-baseline gap-2">
              <span className={`w-16 shrink-0 text-xs tabular-nums ${quietText}`}>
                {time ? formatTime(time) : 'Any time'}
              </span>
              <span className="min-w-0 flex-1 truncate">{title}</span>
              {place && <span className={`max-w-24 truncate text-xs ${quietText}`}>{place}</span>}
            </span>
          ))}
          {agenda.length > 4 && <span className={`mt-1.5 block ${quietText}`}>{agenda.length - 4} more</span>}
          {tasks && projects && agenda.length === 0 && <span className={quietText}>Nothing on today</span>}
          {googleEnded && (
            <span className="mt-2 block font-medium text-amber-800 dark:text-amber-400">
              Sign in to Google again to update your events
            </span>
          )}
        </span>
      </AreaCard>
    ),
    settings: (
      <AreaCard area="settings" onOpen={onOpen}>
        {backupProblem ? (
          <span className="font-medium text-amber-800 dark:text-amber-400">{backupProblem}</span>
        ) : (
          <span className={quietText}>Your data is backed up every day</span>
        )}
      </AreaCard>
    ),
    projects: (
      <AreaCard area="projects" onOpen={onOpen}>
        {building.slice(0, 3).map((project) => (
          <span key={project.id} className="mb-4 block last:mb-0">
            <span className="flex gap-2 font-medium">
              <span aria-hidden>{project.icon}</span>
              <span className="truncate">{project.name}</span>
            </span>
            <span className="my-1 block">
              <Progress project={project} />
            </span>
            {project.next_milestone && (
              <span className={`block truncate text-xs ${quietText}`}>
                Next: {project.next_milestone.title}
                {project.next_milestone.due_on && `, ${formatDate(project.next_milestone.due_on)}`}
              </span>
            )}
          </span>
        ))}
        {building.length > 3 && <span className={quietText}>{building.length - 3} more</span>}
        {projects && building.length === 0 && <span className={quietText}>What do you want to build?</span>}
      </AreaCard>
    ),
    sleep: <SleepCard onOpenConnections={onOpenConnections} />,
    habits: (
      <AreaCard
        area="habits"
        onOpen={onOpen}
        controls={
          <>
            {celebrations > 0 && <Confetti key={celebrations} />}
            {shownHabits.length > 0 && (
              <ul aria-label="Habits for today" className="-mt-3 px-3 pb-4 text-sm">
                {shownHabits.map((habit) => {
                  const done = habit.done_on.includes(today)
                  return (
                    <li key={habit.id}>
                      <label className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-700">
                        <input
                          type="checkbox"
                          checked={done}
                          onChange={() => void toggle(habit)}
                          style={{ '--check-color': COLORS[habit.color] } as CSSProperties}
                          className="round-check text-(--check-color) dark:brightness-125"
                        />
                        <span
                          className={`min-w-0 truncate transition-colors ${done ? `line-through ${quietText}` : ''}`}
                        >
                          {habit.name}
                        </span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            )}
          </>
        }
      >
        {planned.length > 0 && (
          <span className="mb-3 flex items-center gap-4">
            <Ring done={planned.length - habitsLeft.length} total={planned.length} />
            <span>
              <span className="block text-lg font-semibold">
                {planned.length - habitsLeft.length} of {planned.length} today
              </span>
              <span className={`flex items-center gap-1 ${quietText}`}>
                <Icon
                  name="flame"
                  className={`size-4 ${topStreak > 0 ? 'text-orange-600 dark:text-orange-400' : 'opacity-50'}`}
                />
                Top streak {plural(topStreak, 'day')}
              </span>
            </span>
          </span>
        )}
        {habits && habitsLeft.length === 0 && (
          <span className={quietText}>
            {habits.length === 0
              ? 'What do you want to do regularly?'
              : planned.length === 0
                ? 'Nothing planned today'
                : 'All done for today. Nice work!'}
          </span>
        )}
      </AreaCard>
    ),
    classes: (
      <AreaCard area="classes" onOpen={onOpen}>
        {classes.slice(0, 5).map((course) => (
          <span key={course.id} className="mb-3 block last:mb-0">
            <span className="flex items-baseline gap-2">
              <span aria-hidden>{course.icon}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{course.name}</span>
              {course.open_tasks > 0 && (
                <span className={`shrink-0 text-xs ${quietText}`}>{course.open_tasks} to do</span>
              )}
            </span>
            {course.next_milestone && (
              <span className={`block truncate text-xs ${quietText}`}>
                Next: {course.next_milestone.title}
                {course.next_milestone.due_on && `, ${formatDate(course.next_milestone.due_on)}`}
              </span>
            )}
          </span>
        ))}
        {classes.length > 5 && <span className={quietText}>{classes.length - 5} more</span>}
        {projects && classes.length === 0 && <span className={quietText}>What are you taking?</span>}
      </AreaCard>
    ),
  }
  const column = (index: number) => (
    <div
      className="flex flex-col gap-6"
      onDragOver={(event) => arranging && event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        const dragged = layout.flat().find((name) => name === event.dataTransfer.getData('text/plain'))
        if (dragged) void arrange(moveCard(layout, dragged, index, layout[index]!.length), '')
      }}
    >
      {layout[index]!.map((name) => (
        <ArrangeCard key={name} name={name} arranging={arranging} layout={layout} onMove={arrange}>
          {cards[name]}
        </ArrangeCard>
      ))}
      {arranging && (
        <p
          className={`rounded-lg border-2 border-dashed border-neutral-300 p-3 text-center text-sm dark:border-neutral-600 ${quietText}`}
        >
          Drop here
        </p>
      )}
    </div>
  )

  return (
    <div className={`relative m-auto w-full max-w-6xl ${intro ? 'intro' : ''}`}>
      {/* The paths from the greeting to the columns. They end behind the first cards. */}
      <svg
        aria-hidden
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 hidden size-full text-neutral-300 lg:block dark:text-neutral-700"
      >
        {['M50 8 Q40 6 28 14', 'M50 8 Q60 6 72 14'].map((path) => (
          <path
            key={path}
            d={path}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeDasharray="2 8"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>

      <div className="relative grid gap-6 lg:grid-cols-3 lg:gap-12">
        {column(0)}

        <div className="order-first flex flex-col gap-6 lg:order-none">
          <header className="rounded-3xl bg-neutral-50 py-3 text-center dark:bg-neutral-900">
            <h1 className="text-2xl font-bold tracking-tight">
              {greeting(now.getHours())}
              {userName && `, ${userName}`}
            </h1>
            <p className={`text-sm ${quietText}`}>
              {now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
            </p>
            {showQuote && (
              <figure className={`mt-3 text-sm ${quietText}`}>
                <blockquote className="italic">“{quote}”</blockquote>
                <figcaption className="text-xs">{author}</figcaption>
              </figure>
            )}
            {reminders.length > 0 && (
              <ul
                aria-label="Due soon"
                className="mt-4 rounded-lg border border-pink-200 bg-pink-50 p-1.5 text-left text-sm dark:border-pink-900 dark:bg-pink-950"
              >
                {reminders.map((reminder) => (
                  <li key={reminder.id}>
                    <button
                      onClick={() => onOpenClass(reminder.course.id)}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left transition-colors hover:bg-pink-100 dark:hover:bg-pink-900"
                    >
                      <Icon name="flag" className="size-4 shrink-0 text-pink-700 dark:text-pink-300" />
                      <span className="min-w-0 flex-1 truncate" title={`${reminder.title} · ${reminder.course.name}`}>
                        <span className="font-medium">{reminder.title}</span> · {reminder.course.name}
                      </span>
                      <span
                        className={`shrink-0 text-xs font-medium ${reminder.days >= 0 && reminder.days <= 2 ? 'text-red-700 dark:text-red-300' : 'text-pink-900 dark:text-pink-200'}`}
                      >
                        {dueText(reminder)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4">
              <Goals />
            </div>
          </header>
          {problem && (
            <p role="alert" className={`text-center ${errorText}`}>
              {problem}{' '}
              <button
                className="underline"
                onClick={() => {
                  setVersion((v) => v + 1)
                  reload()
                }}
              >
                Reload
              </button>
            </p>
          )}
          {column(1)}
          <div className="flex items-center justify-center gap-3">
            {arranging && <p className={`text-sm ${quietText}`}>Drag the cards, or use the arrows</p>}
            <button
              onClick={() => setArranging(!arranging)}
              className={arranging ? primaryButton : `${quietButton} ${quietText}`}
            >
              {arranging ? 'Done' : 'Arrange'}
            </button>
            <p role="status" className="sr-only">
              {moved}
            </p>
          </div>
        </div>

        {column(2)}
      </div>
    </div>
  )
}
