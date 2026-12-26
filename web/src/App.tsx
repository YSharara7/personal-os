import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { api, message } from './api'
import { Backups, type BackupStatus } from './Backups'
import { Calendar } from './Calendar'
import { GeneralSettings } from './GeneralSettings'
import { GoogleCalendar } from './GoogleCalendar'
import { Habits } from './Habits'
import { PageHeader } from './PageHeader'
import { loadSettings, type Settings } from './settings'
import type { Area } from './areas'
import { Home } from './Home'
import { Icon } from './Icon'
import { ProjectPage } from './ProjectPage'
import { Projects } from './Projects'
import type { ProjectSummary } from './projectTypes'
import { Tasks, VIEWS, type View } from './Tasks'
import { animate, canvas } from './ui'

type Page = 'home' | View | 'calendar' | 'habits' | 'projects' | 'classes' | 'settings' | 'connections' | 'backups'
/** Where the user is. At most one of `tag` and `project` is set. */
type Place = { page: Page; tag?: string; project?: string }
type Tag = { name: string; open_tasks: number }
type Counts = Record<Exclude<View, 'completed'>, number>

const TASK_PAGES: View[] = ['today', 'upcoming', 'overdue', 'all', 'completed']

const SETTINGS_PAGES = [
  ['settings', 'General'],
  ['connections', 'Connections'],
  ['backups', 'Backups'],
] as const

export function App({ initialSettings }: { initialSettings?: Settings }) {
  const [place, setPlace] = useState<Place>({ page: 'home' })
  const { page, tag, project } = place
  const [projects, setProjects] = useState<ProjectSummary[]>()
  const [projectsError, setProjectsError] = useState('')
  const [tags, setTags] = useState<Tag[]>([])
  const [counts, setCounts] = useState<Counts>()
  const [status, setStatus] = useState<BackupStatus>()
  const [statusError, setStatusError] = useState('')

  const [settings, setSettings] = useState(initialSettings)

  const reloadSettings = useCallback(async () => {
    try {
      setSettings(await loadSettings())
    } catch {
      // The settings page says so, because it has nothing to show.
    }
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
      ? 'The last backup failed'
      : status && !status.password_set
        ? 'Backups are off. Choose a password to turn them on.'
        : status && !status.onedrive_signed_in
          ? 'Backups are not in the cloud yet'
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
      <main
        className={`flex h-screen overflow-y-auto p-6 text-neutral-900 lg:px-10 lg:py-8 dark:text-neutral-100 ${canvas}`}
      >
        <Home
          userName={settings ? settings.name || settings.windows_name : ''}
          showQuote={settings?.show_quote ?? true}
          projects={projects}
          projectsError={projectsError}
          backupProblem={backupProblem}
          onOpen={(area) => animate(() => setPlace({ page: area === 'tasks' ? 'today' : area }))}
          onOpenConnections={() => animate(() => setPlace({ page: 'connections' }))}
          onOpenClass={(id) => animate(() => setPlace({ page: 'classes', project: id }))}
          reload={loadCounts}
        />
      </main>
    )
  }

  const openProject = (id: string) =>
    setPlace({ page: projects?.find((p) => p.id === id)?.kind === 'class' ? 'classes' : 'projects', project: id })
  const area: Area =
    page === 'calendar' || page === 'classes' || page === 'projects' || page === 'habits' || page === 'settings'
      ? page
      : page === 'connections' || page === 'backups'
        ? 'settings'
        : 'tasks'

  return (
    <div className={`flex h-screen text-neutral-900 dark:text-neutral-100 ${canvas}`}>
      <aside className="flex w-60 shrink-0 flex-col overflow-y-auto p-3 text-sm">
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
          {area === 'settings' &&
            SETTINGS_PAGES.map(([key, label]) =>
              navItem(
                { page: key },
                label,
                <Icon name={key} className="size-4.5" />,
                key === 'backups' && backupProblem && (
                  <span title={backupProblem} className="size-2 rounded-full bg-amber-600 dark:bg-amber-400">
                    <span className="sr-only">{backupProblem}</span>
                  </span>
                ),
              ),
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
        </nav>
      </aside>
      <main
        style={{ viewTransitionName: `area-${area}` }}
        className={`zoom relative min-w-0 flex-1 overflow-y-auto px-6 py-8 lg:px-12 ${canvas}`}
      >
        {page === 'backups' ? (
          <Backups
            status={status}
            loadError={statusError}
            // A restored backup brings its own settings.
            reload={async () => {
              await loadStatus()
              await reloadSettings()
            }}
          />
        ) : page === 'settings' ? (
          <GeneralSettings settings={settings} onChange={setSettings} reload={reloadSettings} />
        ) : page === 'connections' ? (
          <div className="mx-auto max-w-2xl">
            <PageHeader area="settings" title="Connections" subtitle="Your Google account" />
            <GoogleCalendar />
          </div>
        ) : page === 'calendar' ? (
          <Calendar
            allTags={tags.map((t) => t.name)}
            projects={projects ?? []}
            onNavigate={(next) => setPlace({ page: next })}
            onOpenProject={openProject}
            onOpenConnections={() => setPlace({ page: 'connections' })}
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
            sheet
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
