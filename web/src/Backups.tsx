import { useState, type SubmitEvent } from 'react'
import { api, message } from './api'
import { PageHeader } from './PageHeader'
import { card, errorText, field, primaryButton, quietText } from './ui'

export type BackupStatus = {
  password_set: boolean
  folder: string
  onedrive_signed_in: boolean
  error: string | null
  backups: { name: string; created_at: string }[]
}

type Props = { status?: BackupStatus; loadError: string; reload: () => Promise<void> }

const formatTime = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

const warning =
  'mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200'

export function Backups({ status, loadError, reload }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [restoring, setRestoring] = useState<string>()

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true)
    setError('')
    setDone('')
    try {
      await action()
      setDone(success)
      return true
    } catch (e) {
      setError(message(e))
      return false
    } finally {
      await reload()
      setBusy(false)
    }
  }

  async function savePassword(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    if (data.get('password') !== data.get('repeat')) {
      setDone('')
      setError('The two passwords are different')
      return
    }
    const saved = await run(
      () => api('PUT', '/backups/password', { password: data.get('password') }),
      'Password saved and a backup was made.',
    )
    if (saved) form.reset()
  }

  async function restore(event: SubmitEvent<HTMLFormElement>, name: string) {
    event.preventDefault()
    const password = new FormData(event.currentTarget).get('password')
    const restored = await run(
      () => api('POST', `/backups/${name}/restore`, { password }),
      'Your data was restored from the backup.',
    )
    if (restored) setRestoring(undefined)
  }

  const passwordForm = (
    <form onSubmit={savePassword} className="mt-3 flex flex-wrap gap-2">
      <input
        name="password"
        type="password"
        autoComplete="new-password"
        aria-label="Backup password"
        placeholder="Password (10 or more characters)"
        required
        minLength={10}
        maxLength={200}
        className={`min-w-56 flex-1 ${field}`}
      />
      <input
        name="repeat"
        type="password"
        autoComplete="new-password"
        aria-label="Repeat the password"
        placeholder="Repeat the password"
        required
        className={`min-w-56 flex-1 ${field}`}
      />
      <button disabled={busy} className={primaryButton}>
        {status?.password_set ? 'Change password' : 'Turn on backups'}
      </button>
    </form>
  )

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Backups" subtitle="An encrypted copy of everything, saved once a day" />

      {status && !status.onedrive_signed_in && (
        <p className={warning}>
          <strong>OneDrive is not signed in.</strong> Backups are saved on this laptop, but they are not copied to the
          cloud. Open OneDrive from the Start menu and sign in.
        </p>
      )}
      {status?.error && <p className={warning}>The last backup failed: {status.error}. PersonalOS tries again every hour.</p>}

      <div aria-live="polite">
        {busy && <p className={`mt-4 text-sm ${quietText}`}>Working…</p>}
        {done && <p className="mt-4 text-sm text-emerald-800 dark:text-emerald-300">{done}</p>}
      </div>
      {(error || loadError) && (
        <p role="alert" className={`mt-4 ${errorText}`}>
          {error || loadError}{' '}
          {loadError && (
            <button className="underline" onClick={() => void reload()}>
              Try again
            </button>
          )}
        </p>
      )}
      {!status && !loadError && <p className={`mt-6 text-sm ${quietText}`}>Loading…</p>}

      {status && (
        <>
          <section className={`mt-5 p-5 text-sm ${card}`}>
            {status.password_set ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-base font-semibold">Backups are on</h2>
                  <button
                    disabled={busy}
                    onClick={() => void run(() => api('POST', '/backups'), 'Backup made.')}
                    className={primaryButton}
                  >
                    Back up now
                  </button>
                </div>
                <p className={`mt-2 break-words ${quietText}`}>Saved in {status.folder}</p>
                <details className="mt-3">
                  <summary className="cursor-pointer">Change password</summary>
                  <p className={`mt-2 ${quietText}`}>Older backups still need the password they were made with.</p>
                  {passwordForm}
                </details>
              </>
            ) : (
              <>
                <h2 className="text-base font-semibold">Choose a backup password</h2>
                <p className={`mt-2 ${quietText}`}>
                  You need it to restore your data on a new laptop. It can't be recovered, so keep it somewhere safe
                  that isn't this laptop.
                </p>
                {passwordForm}
              </>
            )}
          </section>

          <h2 className="mt-6 text-base font-semibold">Saved backups</h2>
          {status.backups.length === 0 && <p className={`mt-2 text-sm ${quietText}`}>No backups yet.</p>}
          <ul className="mt-3 space-y-2">
            {status.backups.map((backup) => (
              <li key={backup.name} className={`px-4 py-3 text-sm ${card}`}>
                <div className="flex items-center justify-between gap-3">
                  <span>{formatTime(backup.created_at)}</span>
                  <button
                    aria-label={`Restore the backup from ${formatTime(backup.created_at)}`}
                    aria-expanded={restoring === backup.name}
                    disabled={busy}
                    onClick={() => setRestoring(restoring === backup.name ? undefined : backup.name)}
                    className={`rounded px-2 py-1 hover:text-teal-800 dark:hover:text-teal-300 ${quietText}`}
                  >
                    Restore
                  </button>
                </div>
                {restoring === backup.name && (
                  <form onSubmit={(e) => void restore(e, backup.name)} className="mt-3">
                    <p>
                      This replaces everything now in PersonalOS with this backup. A copy of the current data is kept on
                      this laptop.
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <input
                        name="password"
                        type="password"
                        autoComplete="off"
                        autoFocus
                        required
                        aria-label="Password of this backup"
                        placeholder="Password of this backup"
                        className={`min-w-48 flex-1 ${field}`}
                      />
                      <button
                        disabled={busy}
                        className="rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50"
                      >
                        Replace my data
                      </button>
                      <button type="button" onClick={() => setRestoring(undefined)} className="px-3 py-2 hover:underline">
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
