import { useState, type SubmitEvent } from 'react'
import { api, message } from './api'
import { formatDate, WEEKDAYS } from './dates'
import { Icon } from './Icon'
import { PageHeader } from './PageHeader'
import { Progress } from './Progress'
import { meetingText, STATUSES, type Project, type ProjectSummary } from './projectTypes'
import { card, errorText, field, primaryButton, quietText } from './ui'

const TEXTS = {
  project: {
    title: 'Projects',
    subtitle: 'Things you are building',
    placeholder: 'New project, such as Hand-controlled drone',
    empty: 'No projects yet. What do you want to build?',
  },
  class: {
    title: 'Classes',
    subtitle: 'What you are studying',
    placeholder: 'New class, such as Linear Algebra',
    empty: 'No classes yet. What are you taking?',
  },
}

type Props = {
  kind: 'project' | 'class'
  projects?: ProjectSummary[]
  loadError: string
  reload: () => void
  onOpen: (id: string) => void
}

export function Projects({ kind, projects, loadError, reload, onOpen }: Props) {
  const texts = TEXTS[kind]
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function create(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = new FormData(event.currentTarget).get('name')
    setBusy(true)
    setError('')
    try {
      const project = await api<Project>('POST', '/projects', kind === 'class' ? { name, kind, icon: '📚' } : { name })
      reload()
      onOpen(project.id)
    } catch (e) {
      setError(message(e))
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader area={kind === 'class' ? 'classes' : 'projects'} title={texts.title} subtitle={texts.subtitle} />

      <form onSubmit={create} className="mt-5 flex max-w-xl gap-2">
        <input
          name="name"
          aria-label={`Name of the new ${kind}`}
          placeholder={texts.placeholder}
          required
          pattern=".*\S.*"
          title="Enter a name"
          maxLength={200}
          className={`min-w-0 flex-1 ${field}`}
        />
        <button disabled={busy} className={primaryButton}>
          Create
        </button>
      </form>

      {(error || loadError) && (
        <p role="alert" className={`mt-4 ${errorText}`}>
          {error || loadError}{' '}
          <button className="underline" onClick={reload}>
            Reload
          </button>
        </p>
      )}
      {!projects && !loadError && <p className={`mt-6 animate-late text-sm ${quietText}`}>Loading…</p>}
      {projects?.length === 0 && (
        <div className={`mt-16 flex animate-rise flex-col items-center gap-3 text-sm ${quietText}`}>
          <Icon
            name={kind === 'class' ? 'classes' : 'projects'}
            className="size-12 text-neutral-300 dark:text-neutral-600"
          />
          <p>{texts.empty}</p>
        </div>
      )}

      <ul className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-4">
        {projects?.map((project) => (
          <li key={project.id} className="animate-rise">
            <button
              onClick={() => onOpen(project.id)}
              className={`flex h-full w-full cursor-pointer flex-col p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md ${card}`}
            >
              <span aria-hidden className="text-3xl">
                {project.icon}
              </span>
              <span className="mt-2 w-full font-semibold break-words">{project.name}</span>
              {project.summary && (
                <span className={`mt-1 line-clamp-2 w-full text-sm break-words ${quietText}`}>{project.summary}</span>
              )}
              <span className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <span className={`rounded px-1.5 py-0.5 font-medium ${STATUSES[project.status].color}`}>
                  {STATUSES[project.status].label}
                </span>
                {kind === 'project' && project.deadline && (
                  <span className={quietText}>Due {formatDate(project.deadline)}</span>
                )}
                {project.meeting_days.length > 0 && (
                  <span className={quietText}>
                    {project.meeting_days.map((day) => WEEKDAYS[day]!.slice(0, 3)).join(', ')} {meetingText(project)}
                  </span>
                )}
              </span>
              <span className="mt-auto w-full pt-3">
                <Progress project={project} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
