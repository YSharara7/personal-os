import { useCallback, useEffect, useState, type ChangeEvent, type SubmitEvent } from 'react'
import { api, message } from './api'
import { formatTime } from './dates'
import { errorText, field, primaryButton, quietButton, quietText, sheet } from './ui'

/** An event copied from Google Calendar. One that lasts whole days has no times. */
export type CalendarEvent = {
  id: string
  title: string
  location: string
  link: string | null
  starts_on: string
  ends_on: string
  starts_at: string | null
  ends_at: string | null
}

export type GoogleStatus = {
  connected: boolean
  can_send: boolean
  can_read_sleep: boolean
  connecting: boolean
  synced_at: string | null
  error: string | null
  sleep_error: string | null
  sign_in_ended: boolean
}

export const eventsOn = (events: CalendarEvent[], day: string) =>
  events.filter((event) => event.starts_on <= day && event.ends_on >= day)

/** Only its first day has the starting time. */
export const startOn = (event: CalendarEvent, day: string) => (event.starts_on === day ? event.starts_at : null)

export function eventText(event: CalendarEvent) {
  const time = event.starts_at && event.ends_at && `${formatTime(event.starts_at)} – ${formatTime(event.ends_at)}`
  return [time || 'All day', event.location].filter(Boolean).join(' · ')
}

/** Connects to Google Calendar, and shows how the connection is doing. */
export function GoogleCalendar() {
  const [status, setStatus] = useState<GoogleStatus>()
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [client, setClient] = useState({ client_id: '', client_secret: '' })

  const run = useCallback(async (action: () => Promise<GoogleStatus>) => {
    setBusy(true)
    try {
      setStatus(await action())
      setError('')
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => void run(() => api<GoogleStatus>('GET', '/calendar')), [run])

  // The user signs in with the browser, so ask until that is done.
  const connecting = status?.connecting
  useEffect(() => {
    if (!connecting) return
    const timer = setInterval(() => void run(() => api<GoogleStatus>('GET', '/calendar')), 1500)
    return () => clearInterval(timer)
  }, [connecting, run])

  const syncedAt = status?.synced_at
  useEffect(() => {
    if (!syncedAt) return
    setOpen(false)
    setClient({ client_id: '', client_secret: '' })
  }, [syncedAt])

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const { installed } = JSON.parse(await file.text())
      setClient({ client_id: installed.client_id, client_secret: installed.client_secret })
      setError('')
    } catch {
      setError('That is not the file of a client of the type Desktop app')
    }
  }

  function connect(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    void run(() => api<GoogleStatus>('POST', '/calendar/connect', client))
  }

  const disconnect = () =>
    void run(async () => {
      await api('DELETE', '/calendar/connection')
      return api<GoogleStatus>('GET', '/calendar')
    })

  const problem = error || status?.error || status?.sleep_error

  return (
    <section aria-label="Google Calendar" className={`mt-6 text-sm ${sheet}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="text-base font-semibold">Google Calendar</h2>
        <p aria-live="polite" className={`flex-1 ${quietText}`}>
          {status?.connecting
            ? 'Finish signing in with your browser…'
            : status?.connected
              ? syncedAt
                ? `Updated at ${new Date(syncedAt).toLocaleTimeString(undefined, { timeStyle: 'short' })}`
                : 'Connected'
              : status && 'Shows your Google events in PersonalOS, and your tasks, classes and deadlines in Google.'}
        </p>
        {status?.sign_in_ended && !status.connecting && (
          <button
            disabled={busy}
            onClick={() => void run(() => api<GoogleStatus>('POST', '/calendar/connect'))}
            className={primaryButton}
          >
            Sign in again
          </button>
        )}
        {status?.connected && !status.sign_in_ended && !status.connecting && (
          <button
            disabled={busy}
            onClick={() => void run(() => api<GoogleStatus>('POST', '/calendar/sync'))}
            className={quietButton}
          >
            Sync now
          </button>
        )}
        {(status?.connected || status?.connecting) && (
          <button onClick={disconnect} className={`${quietButton} ${quietText}`}>
            {status.connecting ? 'Cancel' : 'Disconnect'}
          </button>
        )}
        {status && !status.connected && !status.connecting && !open && (
          <button onClick={() => setOpen(true)} className={primaryButton}>
            Connect
          </button>
        )}
      </div>

      {status?.connected && !status.can_send && !status.sign_in_ended && !status.connecting && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <p className={`min-w-60 flex-1 ${quietText}`}>
            PersonalOS can also put your dated tasks, classes and deadlines in Google, in a calendar of its own. It
            can't change your other calendars. Sign in once more to allow it.
          </p>
          <button
            disabled={busy}
            onClick={() => void run(() => api<GoogleStatus>('POST', '/calendar/connect'))}
            className={primaryButton}
          >
            Send to Google too
          </button>
        </div>
      )}

      {status?.connected && !status.sign_in_ended && !status.connecting && (
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-neutral-200 pt-4 dark:border-neutral-700">
          <h2 className="text-base font-semibold">Fitbit</h2>
          <p className={`min-w-60 flex-1 ${quietText}`}>
            {status.can_read_sleep
              ? 'Connected. Your sleep shows on the home page.'
              : 'Shows your sleep on the home page. Set your Fitbit up in the Google Health app on your phone first.'}
          </p>
          {!status.can_read_sleep && (
            <button
              disabled={busy}
              onClick={() => void run(() => api<GoogleStatus>('POST', '/calendar/connect?sleep=true'))}
              className={primaryButton}
            >
              Connect your Fitbit
            </button>
          )}
        </div>
      )}

      {problem && (
        <p role="alert" className={`mt-2 ${errorText}`}>
          {problem}
        </p>
      )}

      {open && status && !status.connected && !status.connecting && (
        <form onSubmit={connect} aria-label="Connect Google Calendar" className="mt-4 flex animate-rise flex-col gap-3">
          <label className="flex flex-col items-start gap-1">
            Choose the file you downloaded from Google, or fill in the two fields
            <input type="file" accept=".json,application/json" onChange={(e) => void readFile(e)} className={field} />
          </label>
          <input
            aria-label="Client ID"
            placeholder="Client ID"
            value={client.client_id}
            onChange={(e) => setClient({ ...client, client_id: e.target.value })}
            required
            pattern="\s*[\w\-]+\.apps\.googleusercontent\.com\s*"
            title="It ends with .apps.googleusercontent.com"
            autoComplete="off"
            className={field}
          />
          <input
            type="password"
            aria-label="Client secret"
            placeholder="Client secret"
            value={client.client_secret}
            onChange={(e) => setClient({ ...client, client_secret: e.target.value })}
            required
            autoComplete="off"
            className={field}
          />
          <p className={quietText}>
            Your browser opens so you can sign in. Google warns that it hasn't verified the app, because the app is your
            own.
          </p>
          <div className="flex gap-1">
            <button disabled={busy} className={primaryButton}>
              Sign in with Google
            </button>
            <button type="button" onClick={() => setOpen(false)} className={quietButton}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
