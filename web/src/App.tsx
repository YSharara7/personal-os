import { useCallback, useEffect, useState } from 'react'
import { api, message } from './api'
import { Backups, type BackupStatus } from './Backups'
import { Tasks } from './Tasks'

const PAGES = { tasks: 'Tasks', backups: 'Backups' }
type Page = keyof typeof PAGES

export function App() {
  const [page, setPage] = useState<Page>('tasks')
  const [status, setStatus] = useState<BackupStatus>()
  const [statusError, setStatusError] = useState('')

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

  return (
    <div className="flex min-h-screen bg-teal-50/60 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <aside className="w-52 shrink-0 bg-linear-to-b from-teal-800 to-sky-900 p-4 text-white dark:from-teal-950 dark:to-sky-950">
        <p className="px-2 font-semibold tracking-tight">PersonalOS</p>
        <nav className="mt-6 space-y-1 text-sm">
          {(Object.keys(PAGES) as Page[]).map((key) => (
            <button
              key={key}
              aria-current={key === page ? 'page' : undefined}
              onClick={() => setPage(key)}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left transition hover:bg-white/10 aria-[current=page]:bg-white/15 aria-[current=page]:font-medium"
            >
              {PAGES[key]}
              {key === 'backups' && backupProblem && (
                <span className="rounded-full bg-amber-300 px-2 py-0.5 text-xs font-medium text-amber-950">
                  {backupProblem}
                </span>
              )}
            </button>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 px-10 py-8">
        {page === 'tasks' ? (
          <Tasks />
        ) : (
          <Backups status={status} loadError={statusError} reload={loadStatus} />
        )}
      </main>
    </div>
  )
}
