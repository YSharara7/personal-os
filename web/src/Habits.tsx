import { useCallback, useEffect, useState, type CSSProperties, type SubmitEvent } from 'react'
import { api, message } from './api'
import { addDays, isoDate } from './dates'
import { Icon } from './Icon'
import { InlineText } from './inline'
import { PageHeader } from './PageHeader'
import { animate, card, errorText, field, primaryButton, quietButton, quietText } from './ui'

// Dark enough for white text on top.
const COLORS = {
  blue: '#2563eb',
  green: '#15803d',
  orange: '#c2410c',
  purple: '#9333ea',
  red: '#dc2626',
  teal: '#0f766e',
  pink: '#db2777',
}
type Color = keyof typeof COLORS

type Habit = {
  id: string
  name: string
  days: number[]
  color: Color
  streak: number
  longest_streak: number
  done_on: string[]
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const weekday = (date: Date) => (date.getDay() + 6) % 7
const longDate = (date: Date) => date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

/** The API sends this many weeks. */
const WEEKS = 26

/** One box a day: a column for each week, Monday on top. */
function History({ habit, now }: { habit: Habit; now: Date }) {
  const done = new Set(habit.done_on)
  const start = addDays(now, -weekday(now) - 7 * (WEEKS - 1))
  const days = Array.from({ length: weekday(now) + 1 + 7 * (WEEKS - 1) }, (_, index) => addDays(start, index))
  return (
    <div
      role="img"
      aria-label={`Done on ${days.filter((day) => done.has(isoDate(day))).length} days in the last ${WEEKS} weeks`}
      className="mt-4 grid grid-flow-col grid-cols-[repeat(26,minmax(0,1fr))] grid-rows-7 gap-[3px]"
    >
      {days.map((date, index) => {
        const isDone = done.has(isoDate(date))
        return (
          <span
            key={isoDate(date)}
            title={`${longDate(date)}: ${isDone ? 'done' : habit.days.includes(weekday(date)) ? 'not done' : 'not planned'}`}
            style={{
              animationDelay: `${Math.floor(index / 7) * 12}ms`,
              backgroundColor: isDone ? COLORS[habit.color] : undefined,
            }}
            className={`aspect-square animate-[appear_0.25s_both] rounded-[3px] transition-colors duration-300 ${
              isDone
                ? ''
                : habit.days.includes(weekday(date))
                  ? 'bg-neutral-200 dark:bg-neutral-700'
                  : 'bg-neutral-100 dark:bg-neutral-700/40'
            }`}
          />
        )
      })}
    </div>
  )
}

function Ring({ done, total }: { done: number; total: number }) {
  const length = 2 * Math.PI * 26
  return (
    <svg viewBox="0 0 64 64" aria-hidden className="size-16 shrink-0 -rotate-90">
      <circle
        cx="32"
        cy="32"
        r="26"
        fill="none"
        strokeWidth="8"
        className="stroke-neutral-200 dark:stroke-neutral-700"
      />
      <circle
        cx="32"
        cy="32"
        r="26"
        fill="none"
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={length}
        strokeDashoffset={length * (1 - done / total)}
        className={`transition-[stroke-dashoffset,stroke] duration-700 ${done === 0 ? 'stroke-transparent' : done === total ? 'stroke-green-600' : 'stroke-blue-600'}`}
      />
    </svg>
  )
}

function Confetti() {
  const [pieces] = useState(() =>
    Array.from({ length: 36 }, (_, index) => ({
      backgroundColor: Object.values(COLORS)[index % 7],
      '--x': `${(Math.random() - 0.3) * 32}rem`,
      '--y': `${(Math.random() - 0.4) * 16}rem`,
      '--turn': `${Math.random() * 720}deg`,
    })),
  )
  return (
    <span aria-hidden className="absolute top-1/2 left-8 z-10">
      {pieces.map((style, index) => (
        <span key={index} className="confetti" style={style as CSSProperties} />
      ))}
    </span>
  )
}

export function Habits({ onChanged }: { onChanged: () => void }) {
  const [habits, setHabits] = useState<Habit[]>()
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<string>()
  const [deleting, setDeleting] = useState<string>()
  // Counts celebrations, so that each one starts a new animation. Opening the page doesn't celebrate.
  const [ticked, setTicked] = useState<{ id: string; count: number }>()
  const [celebrations, setCelebrations] = useState(0)

  const load = useCallback(async () => {
    try {
      setHabits(await api<Habit[]>('GET', '/habits'))
      setError('')
    } catch (e) {
      setError(message(e))
    }
  }, [])

  // The day may have changed while the window was in the background.
  useEffect(() => {
    void load()
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [load])

  async function run(action: () => Promise<unknown>) {
    setError('')
    try {
      await action()
      onChanged()
      return true
    } catch (e) {
      // Shows the saved state again, because a tick is shown before it is saved.
      await load()
      setError(message(e))
      return false
    }
  }

  const now = new Date()
  const today = isoDate(now)
  const lastWeek = Array.from({ length: 7 }, (_, index) => addDays(now, index - 6))
  const planned = habits?.filter((habit) => habit.days.includes(weekday(now))) ?? []
  const left = planned.filter((habit) => !habit.done_on.includes(today))
  const best = habits?.reduce<Habit | undefined>((a, b) => (b.streak > (a?.streak ?? 0) ? b : a), undefined)

  const replace = (saved: Habit) => setHabits((current) => current?.map((h) => (h.id === saved.id ? saved : h)))

  function toggle(habit: Habit, day: string) {
    const done = habit.done_on.includes(day)
    replace({ ...habit, done_on: done ? habit.done_on.filter((d) => d !== day) : [...habit.done_on, day] })
    if (!done && day === today) {
      setTicked((current) => ({ id: habit.id, count: (current?.count ?? 0) + 1 }))
      if (left.length === 1 && left[0]!.id === habit.id) setCelebrations((count) => count + 1)
    }
    void run(async () => replace(await api<Habit>(done ? 'DELETE' : 'PUT', `/habits/${habit.id}/logs/${day}`)))
  }

  const update = (habit: Habit, fields: Partial<Habit>) =>
    void run(async () => replace(await api<Habit>('PATCH', `/habits/${habit.id}`, fields)))

  async function add(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const name = new FormData(form).get('name')
    const added = await run(async () => {
      const habit = await api<Habit>('POST', '/habits', { name })
      animate(() => setHabits((current) => [...(current ?? []), habit]))
    })
    if (added) form.reset()
  }

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Habits" />

      {error && (
        <p role="alert" className={`mt-4 ${errorText}`}>
          {error}{' '}
          <button className="underline" onClick={() => void load()}>
            Reload habits
          </button>
        </p>
      )}
      {!habits && !error && <p className={`mt-6 animate-late text-sm ${quietText}`}>Loading…</p>}

      {habits && habits.length > 0 && (
        <section
          aria-label="Overview"
          className={`relative mt-5 flex animate-rise flex-wrap items-center gap-x-10 gap-y-4 p-5 ${card}`}
        >
          {celebrations > 0 && <Confetti key={celebrations} />}
          {planned.length > 0 ? (
            <div className="flex items-center gap-4">
              <Ring done={planned.length - left.length} total={planned.length} />
              <div aria-live="polite">
                <p className="text-lg font-semibold">
                  {planned.length - left.length} of {planned.length} today
                </p>
                <p className={`text-sm ${quietText}`}>
                  {left.length === 0 ? 'All done for today. Nice work!' : `Next: ${left[0]!.name}`}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-lg font-semibold">Nothing planned today</p>
          )}
          {best && (
            <div className="flex items-center gap-3">
              <Icon name="flame" className="size-10 text-orange-600 dark:text-orange-400" />
              <div>
                <p key={best.streak} className="animate-pop text-lg font-semibold">
                  {best.streak} {best.streak === 1 ? 'day' : 'days'}
                </p>
                <p className={`text-sm ${quietText}`}>Top streak: {best.name}</p>
              </div>
            </div>
          )}
        </section>
      )}
      {habits?.length === 0 && (
        <div className={`mt-16 flex animate-rise flex-col items-center gap-3 text-sm ${quietText}`}>
          <Icon name="habits" className="size-12 text-neutral-300 dark:text-neutral-600" />
          <p>No habits yet. What do you want to do regularly?</p>
        </div>
      )}

      <form onSubmit={add} className="mt-5 flex max-w-xl gap-2">
        <input
          name="name"
          aria-label="New habit"
          placeholder="New habit, such as Read for 20 minutes"
          required
          pattern=".*\S.*"
          title="Enter a name"
          maxLength={200}
          className={`min-w-0 flex-1 ${field}`}
        />
        <button className={primaryButton}>Add habit</button>
      </form>

      <ul className="mt-5 grid items-start gap-4 lg:grid-cols-2">
        {habits?.map((habit) => {
          const done = habit.done_on.includes(today)
          const isPlanned = habit.days.includes(weekday(now))
          return (
            <li
              key={habit.id}
              style={{ '--check-color': COLORS[habit.color], viewTransitionName: `habit-${habit.id}` } as CSSProperties}
              className={`min-w-0 animate-rise p-4 transition-shadow hover:shadow-md ${card}`}
            >
              <div className="flex items-center gap-4">
                <span className="relative ml-1 size-8 shrink-0">
                  {ticked?.id === habit.id && done && <span key={ticked.count} aria-hidden className="burst" />}
                  <input
                    type="checkbox"
                    aria-label={`${habit.name} today`}
                    checked={done}
                    onChange={() => toggle(habit, today)}
                    className="round-check m-1.5 scale-160 text-(--check-color) dark:brightness-125"
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <InlineText
                    label={`Name of ${habit.name}`}
                    value={habit.name}
                    required
                    maxLength={200}
                    onSave={(name) => update(habit, { name })}
                    className="block w-full font-medium"
                  />
                  <p className={`flex flex-wrap items-center gap-x-1 px-1.5 text-xs ${quietText}`}>
                    <Icon
                      name="flame"
                      className={`size-4 ${habit.streak > 0 ? 'text-orange-600 dark:text-orange-400' : 'opacity-50'}`}
                    />
                    <span key={habit.streak} className={`animate-pop ${habit.streak > 0 ? 'font-semibold' : ''}`}>
                      {habit.streak} day streak
                    </span>
                    {habit.longest_streak > habit.streak && <span>· best {habit.longest_streak}</span>}
                    {!isPlanned && <span>· Not planned for today</span>}
                  </p>
                </div>
                <button
                  aria-expanded={editing === habit.id}
                  aria-label={`Edit ${habit.name}`}
                  onClick={() => {
                    setEditing(editing === habit.id ? undefined : habit.id)
                    setDeleting(undefined)
                  }}
                  className={`${quietButton} ${quietText}`}
                >
                  Edit
                </button>
              </div>

              <History habit={habit} now={now} />

              <div role="group" aria-label={`${habit.name}, last 7 days`} className="mt-3 flex justify-between gap-1">
                {lastWeek.map((date) => {
                  const day = isoDate(date)
                  const isDone = habit.done_on.includes(day)
                  return (
                    <button
                      key={day}
                      aria-pressed={isDone}
                      aria-label={longDate(date)}
                      title={longDate(date)}
                      onClick={() => toggle(habit, day)}
                      style={{ backgroundColor: isDone ? COLORS[habit.color] : undefined }}
                      className={`h-8 flex-1 cursor-pointer rounded-md text-xs transition active:scale-90 ${
                        isDone
                          ? 'font-medium text-white hover:brightness-110'
                          : `hover:bg-neutral-200 dark:hover:bg-neutral-600 ${quietText} ${habit.days.includes(weekday(date)) ? 'bg-neutral-100 dark:bg-neutral-700' : ''}`
                      }`}
                    >
                      {day === today ? 'Today' : date.toLocaleDateString(undefined, { weekday: 'short' })}
                    </button>
                  )
                })}
              </div>

              {editing === habit.id && (
                <div className="mt-4 flex animate-rise flex-col gap-3 border-t border-neutral-200 pt-3 text-sm dark:border-neutral-700">
                  <div role="group" aria-label="Planned days" className="flex flex-wrap items-center gap-1">
                    <span className={`w-14 ${quietText}`}>Days</span>
                    {WEEKDAYS.map((name, day) => {
                      const on = habit.days.includes(day)
                      return (
                        <button
                          key={name}
                          aria-pressed={on}
                          aria-label={name}
                          // A habit needs at least one day.
                          disabled={on && habit.days.length === 1}
                          onClick={() =>
                            update(habit, { days: on ? habit.days.filter((d) => d !== day) : [...habit.days, day] })
                          }
                          className="cursor-pointer rounded-md border border-neutral-300 px-2 py-0.5 text-xs transition-colors aria-pressed:border-blue-600 aria-pressed:bg-blue-100 aria-pressed:text-blue-800 dark:border-neutral-600 dark:aria-pressed:bg-blue-950 dark:aria-pressed:text-blue-200"
                        >
                          {name.slice(0, 3)}
                        </button>
                      )
                    })}
                  </div>
                  <div role="group" aria-label="Color" className="flex flex-wrap items-center gap-2">
                    <span className={`w-13 ${quietText}`}>Color</span>
                    {(Object.keys(COLORS) as Color[]).map((color) => (
                      <button
                        key={color}
                        aria-label={color}
                        aria-pressed={habit.color === color}
                        onClick={() => update(habit, { color })}
                        style={{ backgroundColor: COLORS[color] }}
                        className="size-6 cursor-pointer rounded-full ring-offset-2 transition hover:scale-110 aria-pressed:ring-2 aria-pressed:ring-neutral-500 dark:ring-offset-neutral-800"
                      />
                    ))}
                  </div>
                  {deleting === habit.id ? (
                    <span className="flex animate-rise flex-wrap items-center gap-1">
                      Delete it with its history?
                      <button
                        autoFocus
                        onClick={() =>
                          void run(async () => {
                            await api('DELETE', `/habits/${habit.id}`)
                            animate(() => setHabits((current) => current?.filter((h) => h.id !== habit.id)))
                          })
                        }
                        className={`${quietButton} font-medium text-red-700 dark:text-red-400`}
                      >
                        Delete habit
                      </button>
                      <button onClick={() => setDeleting(undefined)} className={quietButton}>
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      onClick={() => setDeleting(habit.id)}
                      className={`${quietButton} -ml-3 self-start text-red-700 dark:text-red-400`}
                    >
                      Delete…
                    </button>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
