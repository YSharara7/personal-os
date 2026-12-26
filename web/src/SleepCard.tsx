import { useCallback, useEffect, useState } from 'react'
import { api, message } from './api'
import { Icon } from './Icon'
import { card, errorText, quietText } from './ui'

type Night = {
  started_at: string
  ended_at: string
  minutes_asleep: number
  minutes_awake: number
  minutes_deep: number | null
  minutes_rem: number | null
  minutes_light: number | null
}
type Energy = { score: number; points: { at: string; level: number }[] }
type Sleep = {
  google_connected: boolean
  connected: boolean
  connecting: boolean
  sign_in_ended: boolean
  error: string | null
  night: Night | null
  week_average: number | null
  energy: Energy | null
}

const duration = (minutes: number) =>
  minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`
const clock = (at: string) => new Date(at).toLocaleTimeString(undefined, { timeStyle: 'short' })
const hour = (at: string) => new Date(at).toLocaleTimeString(undefined, { hour: 'numeric' })

function Stages({ night }: { night: Night }) {
  if (night.minutes_deep === null) return null
  const stages = [
    ['Deep', night.minutes_deep, 'bg-indigo-800 dark:bg-indigo-300'],
    ['REM', night.minutes_rem ?? 0, 'bg-indigo-500 dark:bg-indigo-500'],
    ['Light', night.minutes_light ?? 0, 'bg-indigo-300 dark:bg-indigo-700'],
    ['Awake', night.minutes_awake, 'bg-neutral-300 dark:bg-neutral-600'],
  ] as const
  return (
    <>
      <div aria-hidden className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full">
        {stages.map(([name, minutes, color]) => (
          <span key={name} style={{ flexGrow: minutes }} className={color} />
        ))}
      </div>
      <ul aria-label="Sleep stages" className={`mt-1.5 flex flex-wrap gap-x-3 text-xs ${quietText}`}>
        {stages.map(([name, minutes, color]) => (
          <li key={name} className="flex items-center gap-1">
            <span aria-hidden className={`size-2 rounded-full ${color}`} />
            {name} {duration(minutes)}
          </li>
        ))}
      </ul>
    </>
  )
}

/** The estimated energy from waking up until the evening, with a dot for now. */
function EnergyDay({ energy: { score, points } }: { energy: Energy }) {
  const start = new Date(points[0]!.at).getTime()
  const end = new Date(points.at(-1)!.at).getTime()
  const x = (time: number) => ((time - start) / (end - start)) * 100
  const y = (level: number) => 100 - level
  const now = Date.now()
  const current = points.findLast((point) => new Date(point.at).getTime() <= now)
  const highest = points.find((point) => point.level === score)
  const line = points.map((point) => `${x(new Date(point.at).getTime())},${y(point.level)}`).join(' ')
  return (
    <div className="mt-3 border-t border-neutral-200 pt-3 dark:border-neutral-700">
      <p
        className="flex items-baseline gap-2"
        title="Estimated from your sleep alone. It is not Fitbit's readiness score"
      >
        <span className="font-semibold">Energy {score}</span>
        <span className={`text-xs ${quietText}`}>estimate{highest && `, highest around ${hour(highest.at)}`}</span>
      </p>
      <div
        role="img"
        aria-label={`Estimated energy today${current && now <= end ? `, now ${current.level} of 100` : ''}`}
        className="relative mt-2 h-10"
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="size-full overflow-visible">
          <polygon points={`0,100 ${line} 100,100`} className="fill-indigo-100 dark:fill-indigo-950" />
          <polyline
            points={line}
            fill="none"
            strokeWidth="2"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            className="stroke-indigo-600 dark:stroke-indigo-400"
          />
        </svg>
        {current && now <= end && (
          <span
            style={{ left: `${x(new Date(current.at).getTime())}%`, top: `${y(current.level)}%` }}
            className="absolute size-3 -translate-1/2 rounded-full border-2 border-white bg-indigo-600 dark:border-neutral-800 dark:bg-indigo-400"
          />
        )}
      </div>
      <p aria-hidden className={`mt-1 flex justify-between text-xs ${quietText}`}>
        <span>{hour(points[0]!.at)}</span>
        <span>{hour(points.at(-1)!.at)}</span>
      </p>
    </div>
  )
}

/** Last night's sleep from the user's Fitbit, on the home page. It has no page of its own. */
export function SleepCard({ onOpenCalendar }: { onOpenCalendar: () => void }) {
  const [sleep, setSleep] = useState<Sleep>()
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      setSleep(await api<Sleep>('GET', '/sleep'))
      setError('')
    } catch (e) {
      setError(message(e))
    }
  }, [])

  // While the user signs in with the browser, ask often until that is done.
  const connecting = sleep?.connecting
  useEffect(() => {
    void load()
    const refresh = () => void load()
    const timer = setInterval(refresh, connecting ? 1500 : 60_000)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [load, connecting])

  async function connect() {
    try {
      await api('POST', '/calendar/connect?sleep=true')
      await load()
    } catch (e) {
      setError(message(e))
    }
  }

  const button = 'cursor-pointer font-medium text-blue-700 underline dark:text-blue-400'
  const problem = error || sleep?.error
  const night = sleep?.night

  return (
    <section aria-labelledby="sleep-title" className={`zoom p-5 text-sm ${card}`}>
      <div className="flex items-center gap-3">
        <span className="shrink-0 rounded-lg bg-indigo-100 p-2 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
          <Icon name="sleep" />
        </span>
        <h2 id="sleep-title" className="flex-1 text-base font-semibold">
          Sleep
        </h2>
        {sleep?.week_average != null && (
          <span className={`text-xs ${quietText}`}>Week average {duration(sleep.week_average)}</span>
        )}
      </div>
      <div className="mt-3">
        {night ? (
          <>
            <p className="flex flex-wrap items-baseline gap-x-3">
              <span className="text-lg font-semibold">{duration(night.minutes_asleep)}</span>
              <span className={quietText}>
                {clock(night.started_at)} – {clock(night.ended_at)}
              </span>
            </p>
            <Stages night={night} />
            {sleep.energy && <EnergyDay energy={sleep.energy} />}
          </>
        ) : connecting ? (
          <p className={quietText}>Finish signing in with your browser…</p>
        ) : sleep?.connected ? (
          <p className={quietText}>
            {sleep.sign_in_ended
              ? 'Sign in to Google again to see last night'
              : 'Nothing from last night yet. Your Fitbit may still have to sync with your phone.'}
          </p>
        ) : sleep?.google_connected ? (
          <button onClick={() => void connect()} className={button}>
            Connect your Fitbit
          </button>
        ) : (
          sleep && (
            <button onClick={onOpenCalendar} className={button}>
              Connect Google Calendar first, then your Fitbit
            </button>
          )
        )}
        {problem && (
          <p role="alert" className={`mt-2 ${errorText}`}>
            {problem}
          </p>
        )}
      </div>
    </section>
  )
}
