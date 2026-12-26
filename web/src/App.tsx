import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { api, message } from './api'
import { Backups, type BackupStatus } from './Backups'
import { Calendar } from './Calendar'
import { Habits } from './Habits'
import { Home, type Area } from './Home'
import { Icon } from './Icon'
import { ProjectPage } from './ProjectPage'
import { Projects } from './Projects'
import type { ProjectSummary } from './projectTypes'
import { Tasks, VIEWS, type View } from './Tasks'
import { animate } from './ui'

type Page = 'home' | View | 'calendar' | 'habits' | 'projects' | 'classes' | 'backups'
/** Where the user is. At most one of `tag` and `project` is set. */
type Place = { page: Page; tag?: string; project?: string }
type Tag = { name: string; open_tasks: number }
type Counts = Record<Exclude<View, 'completed'>, number>

const TASK_PAGES: View[] = ['today', 'upcoming', 'overdue', 'all', 'completed']

export function App() {
  const [place, setPlace] = useState<Place>({ page: 'home' })
  const { page, tag, project } = place
  const [projects, setProjects] = useState<ProjectSummary[]>()
  const [projectsError, setProjectsError] = useState('')
  const [tags, setTags] = useState<Tag[]>([])
  const [counts, setCounts] = useState<Counts>()
  const [status, setStatus] = useState<BackupStatus>()
  const [statusError, setStatusError] = useState('')

  const [userName, setUserName] = useState('')

  // Without a name the greeting still works, so a failure needs no message.
  useEffect(() => {
    api<{ name: string }>('GET', '/user').then(
      ({ name }) => setUserName(name),
      () => {},
    )
  }, [])

  // The counts are a hint. If they can't load, the task list itself reports the problem.
  const loadCounts = useCallback(() => {
    api<Counts>('GET', '/tasks/counts').then(setCounts, () => setCounts(undefined))
    api<Tag[]>('GET', '/tags').then(setTags, () => setTags([]))
    api<ProjectSummary[]>('GET', '/projects').then(
      (loaded) => {
        setProjects(loaded)
        setProjectsError('')
      },
      (e: unknown) => setProjectsError(message(e)),
    )
  }, [])

  // Also after every task change, through onLoaded.
  useEffect(loadCounts, [loadCounts, page])

  const loadStatus = useCallback(async () => {
    try {
      setStatus(await api<BackupStatus>('GET', '/backups'))
      setStatusError('')
    } catch (e) {
      setStatusError(message(e))
    }
  }, [])

  // Automatic backups run in the background, so check again whenever the user returns.
  useEffect(() => {
    void loadStatus()
    window.addEventListener('focus', loadStatus)
    return () => window.removeEventListener('focus', loadStatus)
  }, [loadStatus, page])

  const backupProblem =
    statusError || status?.error
      ? 'Failed'
      : status && !status.password_set
        ? 'Off'
        : status && !status.onedrive_signed_in
          ? 'Not in cloud'
          : ''

  function navItem(to: Place, label: string, icon: ReactNode, extra?: ReactNode) {
    return (
      <button
        key={`${to.page} ${to.project ?? to.tag ?? ''}`}
        aria-current={to.page === page && to.tag === tag && to.project === project ? 'page' : undefined}
        onClick={() => setPlace(to)}
        className="group flex w-full cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-neutral-200/60 aria-[current=page]:bg-blue-100 aria-[current=page]:font-medium aria-[current=page]:text-blue-800 dark:hover:bg-neutral-800 dark:aria-[current=page]:bg-blue-950 dark:aria-[current=page]:text-blue-200"
      >
        {icon}
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {extra}
      </button>
    )
  }

  if (page === 'home') {
    return (
      <main className="flex h-screen overflow-y-auto bg-neutral-50 bg-[radial-gradient(var(--color-neutral-200)_1px,transparent_1px)] bg-size-[1.5rem_1.5rem] p-6 text-neutral-900 lg:p-10 dark:bg-neutral-900 dark:bg-[radial-gradient(var(--color-neutral-800)_1px,transparent_1px)] dark:text-neutral-100">
        <Home
          userName={userName}
          projects={projects}
          projectsError={projectsError}
          backupProblem={backupProblem}
          onOpen={(area) => animate(() => setPlace({ page: area === 'tasks' ? 'today' : area }))}
          reload={loadCounts}
        />
      </main>
    )
  }

  const openProject = (id: string) =>
    setPlace({ page: projects?.find((p) => p.id === id)?.kind === 'class' ? 'classes' : 'projects', project: id })
  const area: Area =
    page === 'calendar' || page === 'classes' || page === 'projects' || page === 'habits' || page === 'backups'
      ? page
      : 'tasks'

  return (
    <div className="flex h-screen bg-white text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100">
      <aside className="flex w-56 shrink-0 flex-col overflow-y-auto bg-neutral-50 p-3 text-sm dark:bg-neutral-950">
        <nav className="flex flex-col gap-0.5">
          <button
            onClick={() => animate(() => setPlace({ page: 'home' }))}
            className="mb-3 flex w-full cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 text-left font-semibold transition-colors hover:bg-neutral-200/60 dark:hover:bg-neutral-800"
          >
            <Icon name="home" className="size-4.5" />
            Home
          </button>
          {(area === 'tasks' || area === 'calendar') && (
            <>
              {TASK_PAGES.map((key) => {
                const count = key === 'completed' ? 0 : counts?.[key]
                return navItem(
                  { page: key },
                  VIEWS[key].label,
                  <Icon name={key} className="size-4.5" />,
                  count ? (
                    <span
                      className={`text-xs tabular-nums ${key === 'overdue' ? 'font-medium text-red-700 dark:text-red-400' : 'text-neutral-600 dark:text-neutral-400'}`}
                    >
                      {count}
                    </span>
                  ) : null,
                )
              })}
              {navItem({ page: 'calendar' }, 'Calendar', <Icon name="calendar" className="size-4.5" />)}
              {tags.length > 0 && (
                <h2 className="px-2.5 pt-5 pb-1 text-xs font-semibold text-neutral-600 dark:text-neutral-400">Tags</h2>
              )}
              {tags.map(({ name, open_tasks }) =>
                navItem(
                  { page: 'all', tag: name },
                  name,
                  <Icon name="tag" className="size-4.5" />,
                  open_tasks > 0 && (
                    <span className="text-xs text-neutral-600 tabular-nums dark:text-neutral-400">{open_tasks}</span>
                  ),
                ),
              )}
            </>
          )}
          {(area === 'projects' || area === 'classes') && (
            <>
              {navItem(
                { page: area },
                area === 'classes' ? 'Classes' : 'Projects',
                <Icon name={area} className="size-4.5" />,
              )}
              {projects
                ?.filter(({ kind }) => kind === (area === 'classes' ? 'class' : 'project'))
                .filter(({ id, status }) => status !== 'done' || id === project)
                .map(({ id, name, icon }) =>
                  navItem(
                    { page: area, project: id },
                    name,
                    <span aria-hidden className="ml-3 w-4.5 text-center">
                      {icon}
                    </span>,
                  ),
                )}
            </>
          )}
          {area === 'habits' && navItem({ page: 'habits' }, 'Habits', <Icon name="habits" className="size-4.5" />)}
          {area === 'backups' && navItem({ page: 'backups' }, 'Backups', <Icon name="backups" className="size-4.5" />)}
        </nav>
      </aside>
      <main
        style={{ viewTransitionName: `area-${area}` }}
        className="zoom relative min-w-0 flex-1 bg-white dark:bg-neutral-900 overflow-y-auto px-6 py-8 lg:px-12"
      >
        {page === 'backups' ? (
          <Backups status={status} loadError={statusError} reload={loadStatus} />
        ) : page === 'calendar' ? (
          <Calendar
            allTags={tags.map((t) => t.name)}
            projects={projects ?? []}
            onNavigate={(next) => setPlace({ page: next })}
            onOpenProject={openProject}
            onLoaded={loadCounts}
          />
        ) : page === 'habits' ? (
          <Habits />
        ) : (page === 'projects' || page === 'classes') && project ? (
          <ProjectPage
            key={project}
            id={project}
            summary={projects?.find((p) => p.id === project)}
            allTags={tags.map((t) => t.name)}
            onChanged={loadCounts}
            onDeleted={() => setPlace({ page })}
          />
        ) : page === 'projects' || page === 'classes' ? (
          <Projects
            key={page}
            kind={page === 'classes' ? 'class' : 'project'}
            projects={projects?.filter(({ kind }) => kind === (page === 'classes' ? 'class' : 'project'))}
            loadError={projectsError}
            reload={loadCounts}
            onOpen={(id) => setPlace({ page, project: id })}
          />
        ) : (
          <Tasks
            view={page}
            tag={tag}
            allTags={tags.map((t) => t.name)}
            projects={projects ?? []}
            onNavigate={(next) => setPlace({ page: next })}
            onOpenProject={openProject}
            onLoaded={loadCounts}
          />
        )}
      </main>
    </div>
  )
}
