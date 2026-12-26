import { useCallback, useEffect, useState, type SubmitEvent } from 'react'
import { api, message } from './api'
import { formatDate, isoDate } from './dates'
import { DeleteButton } from './DeleteButton'
import { goalText, pounds, type Exercise, type Weight, type WeightGoal, type Workout } from './healthData'
import { Icon } from './Icon'
import { PageHeader } from './PageHeader'
import { animate, errorText, field, primaryButton, quietButton, quietText, sheet } from './ui'
import { WeightChart } from './WeightChart'
import { WorkoutForm } from './WorkoutForm'

type Save = (method: 'POST' | 'PUT' | 'DELETE', path: string, body?: object) => Promise<boolean>

const poundsInput = { type: 'number', min: 40, max: 1500, step: 0.1, required: true } as const

function GoalForm({ goal, save, onClose }: { goal: WeightGoal | null; save: Save; onClose: () => void }) {
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const body = { pounds: Number(data.get('pounds')), reach_by: data.get('reach_by') || null }
    if (await save('PUT', '/weight-goal', body)) onClose()
  }
  return (
    <form
      onSubmit={(event) => void submit(event)}
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
      aria-label="Weight goal"
      className={`mt-3 flex animate-rise flex-wrap items-center gap-2 text-sm ${quietText}`}
    >
      Reach
      <input
        {...poundsInput}
        name="pounds"
        aria-label="Goal weight in pounds"
        defaultValue={goal?.pounds}
        autoFocus
        className={`w-24 ${field}`}
      />
      lb by
      <input
        type="date"
        name="reach_by"
        aria-label="Goal date, optional"
        max="9999-12-31"
        defaultValue={goal?.reach_by ?? ''}
        className={field}
      />
      <button className={primaryButton}>Save goal</button>
      <button type="button" onClick={onClose} className={quietButton}>
        Cancel
      </button>
      {goal && (
        <DeleteButton
          label="Delete goal"
          onDelete={() => void save('DELETE', '/weight-goal').then((deleted) => deleted && onClose())}
        />
      )}
    </form>
  )
}

function WeightSection({ weights, goal, save }: { weights: Weight[]; goal: WeightGoal | null; save: Save }) {
  const [editingGoal, setEditingGoal] = useState(false)
  const latest = weights.at(-1)
  const today = isoDate(new Date())

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    if (await save('PUT', `/weights/${data.get('measured_on') as string}`, { pounds: Number(data.get('pounds')) }))
      form.reset()
  }

  return (
    <section aria-labelledby="weight-title" className={`mt-5 ${sheet}`}>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 id="weight-title" className="text-lg font-semibold">
          Weight
        </h2>
        {latest && <p className="text-2xl font-bold tracking-tight">{pounds(latest.pounds)}</p>}
        {goal && (
          <p className={`text-sm ${quietText}`}>
            {latest && `${goalText(weights, goal)} · `}Goal {pounds(goal.pounds)}
            {goal.reach_by && ` by ${formatDate(goal.reach_by)}`}
          </p>
        )}
        {!editingGoal && (
          <button onClick={() => setEditingGoal(true)} className={`ml-auto ${quietButton} ${quietText}`}>
            {goal ? 'Edit goal' : 'Set a goal'}
          </button>
        )}
      </div>
      {editingGoal && <GoalForm goal={goal} save={save} onClose={() => setEditingGoal(false)} />}

      <form onSubmit={(event) => void submit(event)} aria-label="Log weight" className="mt-4 flex flex-wrap gap-2">
        <input
          {...poundsInput}
          name="pounds"
          aria-label="Weight in pounds"
          placeholder="Weight in lb"
          className={`w-36 ${field}`}
        />
        <input
          type="date"
          name="measured_on"
          aria-label="Measured on"
          required
          max={today}
          defaultValue={today}
          className={field}
        />
        <button className={primaryButton}>Log weight</button>
      </form>

      {weights.length > 0 ? (
        <>
          <div className="mt-5">
            <WeightChart weights={weights} goal={goal} />
          </div>
          <details className="mt-3 text-sm">
            <summary className={`cursor-pointer rounded-md py-1 ${quietText}`}>All weights ({weights.length})</summary>
            <ul className="mt-1 max-h-72 max-w-sm overflow-y-auto">
              {[...weights].reverse().map((weight) => (
                <li key={weight.measured_on} className="flex items-center gap-3 py-0.5">
                  <span className={`flex-1 ${quietText}`}>{formatDate(weight.measured_on)}</span>
                  <span className="font-medium tabular-nums">{pounds(weight.pounds)}</span>
                  <button
                    aria-label={`Delete the weight of ${formatDate(weight.measured_on)}`}
                    onClick={() => void save('DELETE', `/weights/${weight.measured_on}`)}
                    className="cursor-pointer rounded-md p-1.5 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-red-700 dark:text-neutral-400 dark:hover:bg-neutral-700 dark:hover:text-red-400"
                  >
                    <Icon name="delete" className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          </details>
        </>
      ) : (
        <p className={`mt-4 text-sm ${quietText}`}>Log your first weight to start the chart.</p>
      )}
    </section>
  )
}

const exerciseText = ({ name, sets, reps, pounds: weight }: Exercise) =>
  `${name} ${sets} × ${reps}${weight ? ` at ${pounds(weight)}` : ''}`

function WorkoutSection({ workouts, save }: { workouts: Workout[]; save: Save }) {
  /** The id of the workout being edited, or the start of a new one. */
  const [open, setOpen] = useState<string | { start?: Workout }>()
  const names = {
    workoutNames: [...new Set(workouts.map((workout) => workout.name))],
    exerciseNames: [...new Set(workouts.flatMap((workout) => workout.exercises.map((exercise) => exercise.name)))],
  }
  const close = () => setOpen(undefined)
  const saveAndClose = async (...request: Parameters<Save>) => {
    if (await save(...request)) close()
  }

  return (
    <section aria-labelledby="workouts-title" className={`mt-5 ${sheet}`}>
      <div className="flex items-center">
        <h2 id="workouts-title" className="flex-1 text-lg font-semibold">
          Workouts
        </h2>
        {typeof open !== 'object' && (
          <button onClick={() => setOpen({})} className={primaryButton}>
            Log workout
          </button>
        )}
      </div>
      {typeof open === 'object' && (
        <div className="mt-4">
          <WorkoutForm
            // A new form when another workout is chosen while it is open.
            key={open.start?.id ?? 'new'}
            {...names}
            start={open.start}
            submitLabel="Save workout"
            onSave={(fields) => saveAndClose('POST', '/workouts', fields)}
            onClose={close}
          />
        </div>
      )}
      {workouts.length === 0 && typeof open !== 'object' && (
        <p className={`mt-4 text-sm ${quietText}`}>No workouts yet.</p>
      )}
      <ul className="mt-3 divide-y divide-neutral-200 dark:divide-neutral-700">
        {workouts.map((workout) => (
          <li key={workout.id} className="py-3">
            {open === workout.id ? (
              <WorkoutForm
                {...names}
                start={workout}
                submitLabel="Save changes"
                onSave={(fields) => saveAndClose('PUT', `/workouts/${workout.id}`, fields)}
                onDelete={() => void saveAndClose('DELETE', `/workouts/${workout.id}`)}
                onClose={close}
              />
            ) : (
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium break-words">{workout.name}</p>
                  <p className={`text-xs ${quietText}`}>
                    {formatDate(workout.done_on)}
                    {workout.minutes && ` · ${workout.minutes} min`}
                  </p>
                  {workout.exercises.length > 0 && (
                    <p className="mt-1 text-sm break-words">{workout.exercises.map(exerciseText).join(' · ')}</p>
                  )}
                </div>
                <button
                  aria-label={`Do ${workout.name} again`}
                  onClick={() => setOpen({ start: { ...workout, done_on: isoDate(new Date()) } })}
                  className={`${quietButton} ${quietText}`}
                >
                  Do again
                </button>
                <button
                  aria-label={`Edit ${workout.name}`}
                  onClick={() => setOpen(workout.id)}
                  className={`${quietButton} ${quietText}`}
                >
                  Edit
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

export function Health() {
  const [data, setData] = useState<[Weight[], WeightGoal | null, Workout[]]>()
  const [error, setError] = useState('')

  const fetchAll = () =>
    Promise.all([
      api<Weight[]>('GET', '/weights'),
      api<WeightGoal | null>('GET', '/weight-goal'),
      // shortcut: only the latest 500 workouts are listed, page through them when there are more.
      api<Workout[]>('GET', '/workouts?limit=500'),
    ])
  const load = useCallback(async () => {
    try {
      setData(await fetchAll())
      setError('')
    } catch (e) {
      setError(message(e))
    }
  }, [])
  useEffect(() => void load(), [load])

  /** Saves, then shows the result. Tells whether it worked, so that a form stays open if not. */
  const save: Save = async (method, path, body) => {
    try {
      await api(method, path, body)
      const loaded = await fetchAll()
      animate(() => {
        setData(loaded)
        setError('')
      })
      return true
    } catch (e) {
      setError(message(e))
      return false
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader area="health" title="Health" />
      {error && (
        <p role="alert" className={`mt-4 ${errorText}`}>
          {error}{' '}
          <button className="underline" onClick={() => void load()}>
            Reload health
          </button>
        </p>
      )}
      {!data && !error && <p className={`mt-6 animate-late text-sm ${quietText}`}>Loading…</p>}
      {data && (
        <>
          <WeightSection weights={data[0]} goal={data[1]} save={save} />
          <WorkoutSection workouts={data[2]} save={save} />
        </>
      )}
    </div>
  )
}
