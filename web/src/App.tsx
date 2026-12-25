import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { api, message } from './api'
import { Backups, type BackupStatus } from './Backups'
import { Calendar } from './Calendar'
import { Habits } from './Habits'
import { Icon } from './Icon'
import { ProjectPage } from './ProjectPage'
import { Projects } from './Projects'
import type { ProjectSummary } from './projectTypes'
import { Tasks, VIEWS, type View } from './Tasks'

type Page = View | 'calendar' | 'habits' | 'projects' | 'backups'
/** Where the user is. At most one of `tag` and `project` is set. */
type Place = { page: Page; tag?: string; project?: string }
type Tag = { name: string; open_tasks: number }
type Counts = Record<Exclude<View, 'completed'>, number>

const TASK_PAGES: View[] = ['today', 'upcoming', 'overdue', 'all', 'completed']

export function App() {
  const [place, setPlace] = useState<Place>({ page: 'all' })
  const { page, tag, project } = place
  const [projects, setProjects] = useState<ProjectSummary[]>()
  const [projectsError, setProjectsError] = useState('')
  const [tags, setTags] = useState<Tag[]>([])
  const [counts, setCounts] = useState<Counts>()
  const [topStreak, setTopStreak] = useState(0)
  const [status, setStatus] = useState<BackupStatus>()
  const [statusError, setStatusError] = useState('')

  // The counts are a hint. If they can't load, the task list itself reports the problem.
  const loadCounts = useCallback(() => {
    api<Counts>('GET', '/tasks/counts').then(setCounts, () => setCounts(undefined))
    api<Tag[]>('GET', '/tags').then(setTags, () => setTags([]))
    api<{ streak: number }[]>('GET', '/habits').then(
      (habits) => setTopStreak(Math.max(0, ...habits.map((habit) => habit.streak))),
      () => setTopStreak(0),
    )
    api<ProjectSummary[]>('GET', '/projects').then(
      (loaded) => {
        setProjects(loaded)
        setProjectsError('')
      },
      (e: unknown) => setProjectsError(message(e)),
    )
  }, [])

  // Also after every change to a task or habit.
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

  return (
    <div className="flex h-screen bg-white text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100">
      <aside className="flex w-56 shrink-0 flex-col overflow-y-auto bg-neutral-50 p-3 text-sm dark:bg-neutral-950">
        <p className="px-2.5 pt-2 pb-4 font-semibold">PersonalOS</p>
        <nav className="flex flex-1 flex-col gap-0.5">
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
          <div className="flex flex-col gap-0.5 pt-4">
            {navItem(
              { page: 'habits' },
              'Habits',
              <Icon name="habits" className="size-4.5" />,
              topStreak > 0 && (
                <span
                  key={topStreak}
                  title="Your top streak, in days"
                  className="flex animate-pop items-center gap-0.5 text-xs font-medium text-orange-700 tabular-nums dark:text-orange-400"
                >
                  <Icon name="flame" className="size-3.5" />
                  {topStreak}
                </span>
              ),
            )}
            {navItem({ page: 'projects' }, 'Projects', <Icon name="projects" className="size-4.5" />)}
            {projects
              ?.filter(({ id, status }) => status !== 'done' || id === project)
              .map(({ id, name, icon }) =>
                navItem(
                  { page: 'projects', project: id },
                  name,
                  <span aria-hidden className="ml-3 w-4.5 text-center">
                    {icon}
                  </span>,
                ),
              )}
          </div>
          {tags.length > 0 && (
            <>
              <h2 className="px-2.5 pt-5 pb-1 text-xs font-semibold text-neutral-600 dark:text-neutral-400">Tags</h2>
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
          <div className="mt-auto pt-4">
            {navItem(
              { page: 'backups' },
              'Backups',
              <Icon name="backups" className="size-4.5" />,
              backupProblem && (
                <span className="text-xs font-medium text-amber-800 dark:text-amber-400">{backupProblem}</span>
              ),
            )}
          </div>
        </nav>
      </aside>
      <main className="relative min-w-0 flex-1 overflow-y-auto px-6 py-8 lg:px-12">
        {page === 'backups' ? (
          <Backups status={status} loadError={statusError} reload={loadStatus} />
        ) : page === 'calendar' ? (
          <Calendar
            allTags={tags.map((t) => t.name)}
            projects={projects ?? []}
            onNavigate={(next) => setPlace({ page: next })}
            onOpenProject={(id) => setPlace({ page: 'projects', project: id })}
            onLoaded={loadCounts}
          />
        ) : page === 'habits' ? (
          <Habits onChanged={loadCounts} />
        ) : page === 'projects' && project ? (
          <ProjectPage
            key={project}
            id={project}
            summary={projects?.find((p) => p.id === project)}
            allTags={tags.map((t) => t.name)}
            onChanged={loadCounts}
            onDeleted={() => setPlace({ page: 'projects' })}
          />
        ) : page === 'projects' ? (
          <Projects
            projects={projects}
            loadError={projectsError}
            reload={loadCounts}
            onOpen={(id) => setPlace({ page: 'projects', project: id })}
          />
        ) : (
          <Tasks
            view={page}
            tag={tag}
            allTags={tags.map((t) => t.name)}
            projects={projects ?? []}
            onNavigate={(next) => setPlace({ page: next })}
            onOpenProject={(id) => setPlace({ page: 'projects', project: id })}
            onLoaded={loadCounts}
          />
        )}
      </main>
    </div>
  )
}
