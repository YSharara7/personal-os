import { useCallback, useEffect, useState, type SubmitEvent } from 'react'
import { api, message } from './api'
import { addDays, formatDate, isoDate } from './dates'
import { Confetti } from './Habits'
import { Icon } from './Icon'
import { animate, card, errorText, field, primaryButton, quietButton, quietText } from './ui'

type Goal = { id: string; title: string; due_on: string | null; completed_at: string | null }

function timeLeft(due: string) {
  // Rounded, because a day is 23 or 25 hours long when the clocks change.
  const days = Math.round((new Date(`${due}T00:00`).getTime() - addDays(new Date(), 0).getTime()) / 864e5)
  if (days < 0) return `Was due ${formatDate(due)}`
  if (days < 2) return days === 0 ? 'Due today' : 'Due tomorrow'
  return `By ${formatDate(due)} · ${days} days left`
}

type FormProps = {
  goal?: Goal
  onSave: (fields: { title: string; due_on: string | null }) => Promise<void>
  onDelete?: () => void
  onClose: () => void
}

function GoalForm({ goal, onSave, onDelete, onClose }: FormProps) {
  const [deleting, setDeleting] = useState(false)

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    void onSave({ title: data.get('title') as string, due_on: (data.get('due_on') as string) || null })
  }

  return (
    <form
      onSubmit={submit}
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
      aria-label={goal ? `Edit ${goal.title}` : 'New goal'}
      className={`flex animate-rise flex-col gap-2 p-3 ${card}`}
    >
      <input
        name="title"
        aria-label="Goal"
        placeholder="What do you want to reach?"
        defaultValue={goal?.title}
        autoFocus
        required
        pattern=".*\S.*"
        title="Enter a goal"
        maxLength={200}
        className={field}
      />
      <label className={`flex items-center gap-2 text-sm ${quietText}`}>
        By
        <input
          type="date"
          name="due_on"
          aria-label="Target date"
          max="9999-12-31"
          defaultValue={goal?.due_on ?? ''}
          className={`flex-1 ${field}`}
        />
      </label>
      <div className="flex items-center gap-1">
        <button className={primaryButton}>{goal ? 'Save' : 'Add goal'}</button>
        <button type="button" onClick={onClose} className={quietButton}>
          Cancel
        </button>
        {onDelete && (
          <button
            // A new button, so that it takes the focus.
            key={String(deleting)}
            type="button"
            autoFocus={deleting}
            onClick={(event) => {
              if (!deleting) setDeleting(true)
              // The second half of a double click on "Delete…" lands here, and must not delete.
              else if (event.detail < 2) onDelete()
            }}
            className={`${quietButton} ml-auto text-red-700 dark:text-red-400`}
          >
            {deleting ? 'Delete goal' : 'Delete…'}
          </button>
        )}
      </div>
    </form>
  )
}

/** The user's goals, on the home page under the greeting. */
export function Goals() {
  const [goals, setGoals] = useState<Goal[]>()
  const [error, setError] = useState('')
  /** The id of the goal being edited, or 'new'. */
  const [editing, setEditing] = useState<string>()
  const [celebrating, setCelebrating] = useState<string>()

  const load = useCallback(async () => {
    try {
      setGoals(await api<Goal[]>('GET', '/goals'))
      setError('')
    } catch (e) {
      setError(message(e))
    }
  }, [])
  useEffect(() => void load(), [load])

  /** Saves, then shows the goals in their new order. A form stays open if saving fails. */
  async function save(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: object) {
    try {
      await api(method, path, body)
      const loaded = await api<Goal[]>('GET', '/goals')
      animate(() => {
        setGoals(loaded)
        setEditing(undefined)
        setError('')
      })
    } catch (e) {
      setError(message(e))
    }
  }

  return (
    <section aria-label="Goals" className="flex flex-col gap-2 text-left">
      {error && (
        <p role="alert" className={`text-center ${errorText}`}>
          {error}{' '}
          <button className="underline" onClick={() => void load()}>
            Reload goals
          </button>
        </p>
      )}
      {goals?.map((goal) => {
        const done = goal.completed_at !== null
        const late = !done && goal.due_on !== null && goal.due_on < isoDate(new Date())
        if (editing === goal.id)
          return (
            <GoalForm
              key={goal.id}
              goal={goal}
              onSave={(fields) => save('PATCH', `/goals/${goal.id}`, fields)}
              onDelete={() => void save('DELETE', `/goals/${goal.id}`)}
              onClose={() => setEditing(undefined)}
            />
          )
        return (
          <div
            key={goal.id}
            style={{ viewTransitionName: `goal-${goal.id}` }}
            className={`relative flex items-start gap-3 px-4 py-3 transition hover:shadow-md ${card}`}
          >
            {done && celebrating === goal.id && <Confetti />}
            <input
              type="checkbox"
              aria-label={`Reached: ${goal.title}`}
              checked={done}
              onChange={() => {
                setCelebrating(done ? undefined : goal.id)
                void save('PATCH', `/goals/${goal.id}`, { completed: !done })
              }}
              className="round-check mt-0.5"
            />
            <button
              aria-label={`Edit ${goal.title}`}
              onClick={() => setEditing(goal.id)}
              className="min-w-0 flex-1 cursor-pointer text-left"
            >
              <span className={`block font-medium break-words ${done ? `line-through ${quietText}` : ''}`}>
                {goal.title}
              </span>
              {(done || goal.due_on) && (
                <span className={`block text-xs ${late ? 'text-red-700 dark:text-red-400' : quietText}`}>
                  {done ? 'Reached' : timeLeft(goal.due_on!)}
                </span>
              )}
            </button>
          </div>
        )
      })}
      {goals &&
        (editing === 'new' ? (
          <GoalForm onSave={(fields) => save('POST', '/goals', fields)} onClose={() => setEditing(undefined)} />
        ) : (
          <button
            onClick={() => setEditing('new')}
            className={`flex items-center gap-1.5 self-center ${quietButton} ${quietText}`}
          >
            <Icon name="add" className="size-4" />
            Add goal
          </button>
        ))}
    </section>
  )
}
