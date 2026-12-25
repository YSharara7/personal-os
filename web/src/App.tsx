import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { api, message } from './api'
import { Backups, type BackupStatus } from './Backups'
import { Icon } from './Icon'
import { Tasks, VIEWS, type View } from './Tasks'

type Page = View | 'backups'
type Tag = { name: string; open_tasks: number }
type Counts = Record<Exclude<View, 'completed'>, number>

const TASK_PAGES: View[] = ['today', 'upcoming', 'overdue', 'all', 'completed']

export function App() {
  const [page, setPage] = useState<Page>('all')
  const [tag, setTag] = useState<string>()
  const [tags, setTags] = useState<Tag[]>([])
  const [counts, setCounts] = useState<Counts>()
  const [status, setStatus] = useState<BackupStatus>()
  const [statusError, setStatusError] = useState('')

  // The counts are a hint. If they can't load, the task list itself reports the problem.
  const loadCounts = useCallback(() => {
    api<Counts>('GET', '/tasks/counts').then(setCounts, () => setCounts(undefined))
    api<Tag[]>('GET', '/tags').then(setTags, () => setTags([]))
  }, [])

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

  function open(nextPage: Page, nextTag?: string) {
    setPage(nextPage)
    setTag(nextTag)
  }

  function navItem(key: Page, label: string, extra: ReactNode, itemTag?: string) {
    return (
      <button
        key={itemTag ? `tag ${itemTag}` : key}
        aria-current={key === page && itemTag === tag ? 'page' : undefined}
        onClick={() => open(key, itemTag)}
        className="group flex w-full cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-neutral-200/60 aria-[current=page]:bg-blue-100 aria-[current=page]:font-medium aria-[current=page]:text-blue-800 dark:hover:bg-neutral-800 dark:aria-[current=page]:bg-blue-950 dark:aria-[current=page]:text-blue-200"
      >
        <Icon name={itemTag ? 'tag' : key} className="size-4.5" />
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
              key,
              VIEWS[key].label,
              count ? (
                <span
                  className={`text-xs tabular-nums ${key === 'overdue' ? 'font-medium text-red-700 dark:text-red-400' : 'text-neutral-600 dark:text-neutral-400'}`}
                >
                  {count}
                </span>
              ) : null,
            )
          })}
          {tags.length > 0 && (
            <>
              <h2 className="px-2.5 pt-5 pb-1 text-xs font-semibold text-neutral-600 dark:text-neutral-400">Tags</h2>
              {tags.map(({ name, open_tasks }) =>
                navItem(
                  'all',
                  name,
                  open_tasks > 0 && (
                    <span className="text-xs text-neutral-600 tabular-nums dark:text-neutral-400">{open_tasks}</span>
                  ),
                  name,
                ),
              )}
            </>
          )}
          <div className="mt-auto pt-4">
            {navItem(
              'backups',
              'Backups',
              backupProblem && (
                <span className="text-xs font-medium text-amber-800 dark:text-amber-400">{backupProblem}</span>
              ),
            )}
          </div>
        </nav>
      </aside>
      <main className="min-w-0 flex-1 overflow-y-auto px-6 py-8 lg:px-12">
        {page === 'backups' ? (
          <Backups status={status} loadError={statusError} reload={loadStatus} />
        ) : (
          <Tasks view={page} tag={tag} allTags={tags.map((t) => t.name)} onNavigate={open} onLoaded={loadCounts} />
        )}
      </main>
    </div>
  )
}
