import { useState, type SubmitEvent } from 'react'
import { isoDate } from './dates'
import { DeleteButton } from './DeleteButton'
import type { Exercise, Workout } from './healthData'
import { Icon } from './Icon'
import { field, primaryButton, quietButton, quietText } from './ui'

export type WorkoutFields = Omit<Workout, 'id'>

type Props = {
  /** What the form starts with: the workout to edit, or an earlier one to do again. */
  start?: WorkoutFields
  submitLabel: string
  /** Names used before, as suggestions. */
  workoutNames: string[]
  exerciseNames: string[]
  onSave: (fields: WorkoutFields) => Promise<void>
  onDelete?: () => void
  onClose: () => void
}

const numberOrNull = (value: FormDataEntryValue | undefined) => (value ? Number(value) : null)

export function WorkoutForm({ start, submitLabel, workoutNames, exerciseNames, onSave, onDelete, onClose }: Props) {
  const [rows, setRows] = useState<{ key: number; exercise?: Exercise }[]>(
    () => start?.exercises.map((exercise, key) => ({ key, exercise })) ?? [],
  )
  const [saving, setSaving] = useState(false)

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const column = (name: string) => data.getAll(name)
    const [sets, reps, weight] = [column('sets'), column('reps'), column('pounds')]
    setSaving(true)
    await onSave({
      name: data.get('name') as string,
      done_on: data.get('done_on') as string,
      minutes: numberOrNull(data.get('minutes') ?? undefined),
      exercises: column('exercise').map((name, index) => ({
        name: name as string,
        sets: Number(sets[index]),
        reps: Number(reps[index]),
        pounds: numberOrNull(weight[index]),
      })),
    })
    setSaving(false)
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
      aria-label={submitLabel}
      className="flex animate-rise flex-col gap-3 rounded-lg border border-blue-300 p-4 dark:border-blue-800"
    >
      <div className="flex flex-wrap gap-2">
        <input
          name="name"
          aria-label="Workout"
          placeholder="Workout, such as Legs or Run"
          list="workout-names"
          defaultValue={start?.name}
          autoFocus
          required
          pattern=".*\S.*"
          title="Enter a name"
          maxLength={200}
          className={`min-w-40 flex-1 ${field}`}
        />
        <input
          type="date"
          name="done_on"
          aria-label="Date"
          required
          max={isoDate(new Date())}
          defaultValue={start?.done_on ?? isoDate(new Date())}
          className={field}
        />
        <label className={`flex items-center gap-2 text-sm ${quietText}`}>
          <input
            type="number"
            name="minutes"
            aria-label="Minutes"
            min={1}
            max={1440}
            defaultValue={start?.minutes ?? ''}
            className={`w-20 ${field}`}
          />
          minutes
        </label>
      </div>
      <datalist id="workout-names">
        {workoutNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <datalist id="exercise-names">
        {exerciseNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {rows.map(({ key, exercise }) => (
        <div
          key={key}
          role="group"
          aria-label={exercise?.name ?? 'New exercise'}
          className={`flex flex-wrap items-center gap-2 text-sm ${quietText}`}
        >
          <input
            name="exercise"
            aria-label="Exercise"
            placeholder="Exercise, such as Squats"
            list="exercise-names"
            defaultValue={exercise?.name}
            autoFocus={!exercise}
            required
            pattern=".*\S.*"
            title="Enter a name"
            maxLength={200}
            className={`min-w-40 flex-1 text-neutral-900 dark:text-neutral-100 ${field}`}
          />
          <input
            type="number"
            name="sets"
            aria-label="Sets"
            required
            min={1}
            max={100}
            defaultValue={exercise?.sets ?? 3}
            className={`w-17 ${field}`}
          />
          sets of
          <input
            type="number"
            name="reps"
            aria-label="Reps"
            required
            min={1}
            max={1000}
            defaultValue={exercise?.reps ?? 10}
            className={`w-17 ${field}`}
          />
          at
          <input
            type="number"
            name="pounds"
            aria-label="Weight in pounds, empty for none"
            placeholder="none"
            min={0.5}
            max={2000}
            step={0.5}
            defaultValue={exercise?.pounds ?? ''}
            className={`w-22 ${field}`}
          />
          lb
          <button
            type="button"
            aria-label={`Remove ${exercise?.name ?? 'exercise'}`}
            onClick={() => setRows((current) => current.filter((row) => row.key !== key))}
            className="cursor-pointer rounded-md p-1.5 transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-700"
          >
            <Icon name="close" className="size-4" />
          </button>
        </div>
      ))}
      <button
        type="button"
        disabled={rows.length >= 50}
        onClick={() => setRows((current) => [...current, { key: Math.max(-1, ...current.map((row) => row.key)) + 1 }])}
        className={`flex items-center gap-1.5 self-start ${quietButton} ${quietText}`}
      >
        <Icon name="add" className="size-4" />
        Add exercise
      </button>

      <div className="flex items-center gap-1">
        <button disabled={saving} className={primaryButton}>
          {submitLabel}
        </button>
        <button type="button" onClick={onClose} className={quietButton}>
          Cancel
        </button>
        {onDelete && <DeleteButton label="Delete workout" onDelete={onDelete} />}
      </div>
    </form>
  )
}
