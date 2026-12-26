import { lazy, Suspense, useCallback, useEffect, useState, type SubmitEvent } from 'react'
import { api, message } from './api'
import { BuildLog } from './BuildLog'
import { Icon } from './Icon'
import { DayButtons, InlineDate, InlineText, StatusSelect } from './inline'
import { Parts } from './Parts'
import { Progress } from './Progress'
import { STATUSES, type LogEntry, type Milestone, type Part, type Project, type ProjectSummary } from './projectTypes'
import { Tasks } from './Tasks'
import { animate, card, errorText, field, primaryButton, quietButton, quietText, sheet } from './ui'

// Loaded only when a project is opened, because the editor is large.
const NotesEditor = lazy(() => import('./NotesEditor'))

const ICONS = [...'🚁🤖🛠️⚙️🔧🔩🔌🔋💡📡🛰️🚀✈️🚗⛵🦾🧠🎮📷🎛️🖨️🧪🔬💻📱🌱🏠🎸📚📁'.matchAll(/\p{Emoji}\uFE0F?/gu)].map(
  ([icon]) => icon,
)

// Notes are saved one after another, and a page waits for them before it loads, so it never shows old text.
let lastSave: Promise<unknown> = Promise.resolve()

type Props = {
  id: string
  /** Task counts, kept up to date by the app. */
  summary?: ProjectSummary
  allTags: string[]
  /** Reloads what the sidebar shows. */
  onChanged: () => void
  onDeleted: () => void
}

const heading = 'mt-10 mb-2 px-1.5 text-lg font-semibold'

export function ProjectPage({ id, summary, allTags, onChanged, onDeleted }: Props) {
  const [project, setProject] = useState<Project>()
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    try {
      await lastSave
      const loaded = await api<Project>('GET', `/projects/${id}`)
      setProject(loaded)
      setError('')
    } catch (e) {
      setError(message(e))
    }
  }, [id])

  useEffect(() => {
    void load()
  }, [load])

  async function run(action: () => Promise<unknown>) {
    setError('')
    try {
      await action()
      onChanged()
      return true
    } catch (e) {
      setError(message(e))
      return false
    }
  }

  const update = (fields: Partial<Project>) =>
    run(async () => setProject(await api<Project>('PATCH', `/projects/${id}`, fields)))

  const saveNotes = useCallback(
    (notes: object[]) => {
      const saving = lastSave.then(() => api('PATCH', `/projects/${id}`, { notes }))
      lastSave = saving.catch(() => {})
      return saving
    },
    [id],
  )

  const changeMilestones = (change: (current: Milestone[]) => Milestone[]) =>
    animate(() => setProject((current) => current && { ...current, milestones: change(current.milestones) }))
  const changeParts = (change: (current: Part[]) => Part[]) =>
    setProject((current) => current && { ...current, parts: change(current.parts) })
  const changeLog = (change: (current: LogEntry[]) => LogEntry[]) =>
    setProject((current) => current && { ...current, log_entries: change(current.log_entries) })

  function updateMilestone(milestone: Milestone, fields: object) {
    return run(async () => {
      const saved = await api<Milestone>('PATCH', `/milestones/${milestone.id}`, fields)
      changeMilestones((current) => current.map((m) => (m.id === saved.id ? saved : m)))
    })
  }

  async function addMilestone(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const title = new FormData(form).get('title')
    const added = await run(async () => {
      const milestone = await api<Milestone>('POST', `/projects/${id}/milestones`, { title })
      changeMilestones((current) => [...current, milestone])
    })
    if (added) form.reset()
  }

  const problem = error && (
    <p role="alert" className={`mt-4 ${errorText}`}>
      {error}{' '}
      <button className="underline" onClick={() => void load()}>
        Reload page
      </button>
    </p>
  )
  const isClass = project?.kind === 'class'
  if (!project) return problem || <p className={`animate-late text-sm ${quietText}`}>Loading…</p>

  return (
    <div className={`mx-auto max-w-4xl animate-rise lg:px-12 ${sheet}`}>
      <details name="menu" className="relative w-fit">
        <summary
          aria-label="Change icon"
          title="Change icon"
          className="cursor-pointer list-none rounded-lg p-1 text-6xl leading-none transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-700/60"
        >
          {project.icon}
        </summary>
        <div className={`absolute z-10 mt-1 grid w-72 animate-rise grid-cols-8 gap-1 p-2 shadow-lg ${card}`}>
          {ICONS.map((icon) => (
            <button
              key={icon}
              aria-label={`Use ${icon}`}
              onClick={(e) => {
                e.currentTarget.closest('details')!.open = false
                void update({ icon })
              }}
              className="cursor-pointer rounded p-1 text-xl hover:bg-neutral-100 dark:hover:bg-neutral-700"
            >
              {icon}
            </button>
          ))}
        </div>
      </details>

      <h1 className="mt-3">
        <InlineText
          label={isClass ? 'Class name' : 'Project name'}
          value={project.name}
          required
          maxLength={200}
          onSave={(name) => void update({ name })}
          className="w-full py-1 text-4xl font-bold tracking-tight"
        />
      </h1>
      <InlineText
        label="Short description"
        value={project.summary}
        placeholder={isClass ? 'Course code, teacher, office hours…' : 'What are you building, and why?'}
        maxLength={500}
        onSave={(text) => void update({ summary: text })}
        className={`mt-1 w-full py-1 ${quietText}`}
      />
      {problem}

      <dl className="mt-4 grid grid-cols-[7rem_1fr] items-center gap-y-1.5 border-b border-neutral-200 px-1.5 pb-5 text-sm dark:border-neutral-700">
        <dt className={quietText}>Status</dt>
        <dd>
          <StatusSelect
            label="Status"
            value={project.status}
            options={STATUSES}
            onChange={(status) => void update({ status })}
          />
        </dd>
        {isClass && (
          <>
            <dt className={quietText}>Meets on</dt>
            <dd role="group" aria-label="Meeting days" className="flex flex-wrap gap-1">
              <DayButtons days={project.meeting_days} onChange={(meeting_days) => void update({ meeting_days })} />
            </dd>
            <dt className={quietText}>Time</dt>
            <dd className="-ml-1.5 flex items-center gap-1">
              {(['starts_at', 'ends_at'] as const).map((field) => (
                <input
                  key={`${field} ${project[field]}`}
                  type="time"
                  aria-label={field === 'starts_at' ? 'Starts at' : 'Ends at'}
                  defaultValue={project[field]?.slice(0, 5) ?? ''}
                  onBlur={(e) => {
                    const time = e.target.value || null
                    if (time !== (project[field]?.slice(0, 5) ?? null)) void update({ [field]: time })
                  }}
                  className="rounded-md bg-transparent px-1.5 py-0.5 transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-700/60"
                />
              ))}
            </dd>
            <dt className={quietText}>Location</dt>
            <dd className="-ml-1.5">
              <InlineText
                label="Location"
                value={project.location}
                placeholder="Building and room"
                maxLength={200}
                onSave={(location) => void update({ location })}
                className="w-full py-0.5"
              />
            </dd>
          </>
        )}
        <dt className={quietText}>{isClass ? 'Last day' : 'Deadline'}</dt>
        <dd className="-ml-1.5">
          <InlineDate
            label={isClass ? 'Last day' : 'Deadline'}
            value={project.deadline}
            onSave={(deadline) => void update({ deadline })}
          />
        </dd>
        <dt className={quietText}>Progress</dt>
        <dd className="max-w-64">
          <Progress project={summary ?? project} />
        </dd>
      </dl>

      <h2 className={heading}>{isClass ? 'Exams and deadlines' : 'Milestones'}</h2>
      <ul>
        {project.milestones.map((milestone) => (
          <li
            key={milestone.id}
            className="group flex animate-rise items-start gap-2 rounded-md px-1.5 py-1 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-700/60"
          >
            <input
              type="checkbox"
              aria-label={`Reached ${milestone.title}`}
              checked={milestone.completed_at !== null}
              onChange={(e) => void updateMilestone(milestone, { completed: e.target.checked })}
              className="round-check mt-1 text-neutral-500 dark:text-neutral-400"
            />
            <InlineText
              label={`Milestone ${milestone.title}`}
              value={milestone.title}
              required
              maxLength={200}
              onSave={(title) => void updateMilestone(milestone, { title })}
              className={`flex-1 py-1 text-sm ${milestone.completed_at ? 'text-neutral-500 line-through dark:text-neutral-400' : ''}`}
            />
            <InlineDate
              label={`Date for ${milestone.title}`}
              value={milestone.due_on}
              onSave={(due_on) => void updateMilestone(milestone, { due_on })}
              className={
                milestone.due_on ? quietText : 'opacity-0 group-focus-within:opacity-100 group-hover:opacity-100'
              }
            />
            <button
              aria-label={`Delete milestone ${milestone.title}`}
              title="Delete. Its tasks stay in the project."
              onClick={() =>
                void run(async () => {
                  await api('DELETE', `/milestones/${milestone.id}`)
                  changeMilestones((current) => current.filter((m) => m.id !== milestone.id))
                })
              }
              className="rounded-md p-1.5 text-neutral-500 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-neutral-200 hover:text-red-700 dark:text-neutral-400 dark:hover:bg-neutral-700 dark:hover:text-red-400"
            >
              <Icon name="delete" className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={addMilestone} className="mt-1 flex gap-2 px-1.5">
        <input
          name="title"
          aria-label={isClass ? 'New exam or deadline' : 'New milestone'}
          placeholder={
            isClass ? 'Add an exam or deadline, such as Midterm' : 'Add a milestone, such as First stable hover'
          }
          required
          pattern=".*\S.*"
          title="Enter a title"
          maxLength={200}
          className={`min-w-0 flex-1 ${field}`}
        />
        <button className={quietButton}>Add</button>
      </form>

      <h2 className={heading}>{isClass ? 'Assignments and tasks' : 'Tasks'}</h2>
      <Tasks
        view="all"
        project={project}
        projects={[]}
        allTags={allTags}
        onNavigate={() => {}}
        onOpenProject={() => {}}
        onLoaded={onChanged}
      />

      {!isClass && (
        <>
          <h2 className={heading}>Parts</h2>
          <Parts projectId={id} parts={project.parts} run={run} onChange={changeParts} />
        </>
      )}

      <h2 className={heading}>Notes</h2>
      <Suspense fallback={<p className={`px-1.5 text-sm ${quietText}`}>Loading…</p>}>
        <NotesEditor initial={project.notes} onSave={saveNotes} />
      </Suspense>

      {!isClass && (
        <>
          <h2 className={heading}>Build log</h2>
          <BuildLog projectId={id} entries={project.log_entries} run={run} onChange={changeLog} />
        </>
      )}

      <div className="mt-16 border-t border-neutral-200 pt-4 text-sm dark:border-neutral-700">
        {deleting ? (
          <div className="flex animate-rise flex-wrap items-center gap-2">
            <p>
              {isClass
                ? 'Delete this class, with its deadlines and notes?'
                : 'Delete this project, with its milestones, parts, notes and build log?'}{' '}
              Its tasks stay in All tasks.
            </p>
            <button
              autoFocus
              onClick={() => void run(() => api('DELETE', `/projects/${id}`)).then((deleted) => deleted && onDeleted())}
              className={`${primaryButton} bg-red-700 hover:bg-red-800`}
            >
              Delete {project.kind}
            </button>
            <button onClick={() => setDeleting(false)} className={quietButton}>
              Cancel
            </button>
          </div>
        ) : (
          <button onClick={() => setDeleting(true)} className={`${quietButton} ${quietText}`}>
            Delete {project.kind}…
          </button>
        )}
      </div>
    </div>
  )
}
