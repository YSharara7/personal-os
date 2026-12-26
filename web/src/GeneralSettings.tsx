import { useState, type ReactNode } from 'react'
import { message } from './api'
import { PageHeader } from './PageHeader'
import { saveSettings, type Settings } from './settings'
import { card, errorText, field, quietText } from './ui'

const THEMES = [
  ['system', 'Same as Windows'],
  ['light', 'Light'],
  ['dark', 'Dark'],
] as const
/** Every half hour from 6 to 10 hours. */
const SLEEP_GOALS = Array.from({ length: 9 }, (_, index) => 360 + index * 30)

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className={`mt-4 p-5 text-sm ${card}`}>
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
  )
}

const row = 'mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2'

type Props = { settings?: Settings; onChange: (settings: Settings) => void; reload: () => Promise<void> }

/** Every change is saved at once. */
export function GeneralSettings({ settings, onChange, reload }: Props) {
  const [error, setError] = useState('')

  async function save(change: Partial<Settings>) {
    // Show the change at once, and take it back if saving fails.
    const before = settings!
    onChange({ ...before, ...change })
    try {
      onChange(await saveSettings(change))
      setError('')
    } catch (e) {
      onChange(before)
      setError(message(e))
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader area="settings" title="Settings" subtitle="Changes are saved right away" />
      {error && (
        <p role="alert" className={`mt-4 ${errorText}`}>
          Not saved: {error}
        </p>
      )}
      {!settings && (
        <p role="alert" className={`mt-4 ${errorText}`}>
          Your settings could not be loaded.{' '}
          <button className="underline" onClick={() => void reload()}>
            Try again
          </button>
        </p>
      )}
      {settings && (
        <>
          <Section title="Appearance">
            <div role="radiogroup" aria-label="Theme" className="mt-3 flex flex-wrap gap-2">
              {THEMES.map(([value, label]) => (
                <label
                  key={value}
                  className="cursor-pointer rounded-md border border-neutral-300 px-4 py-1.5 transition-colors hover:border-neutral-400 has-checked:border-blue-600 has-checked:bg-blue-100 has-checked:font-medium has-checked:text-blue-800 has-focus-visible:outline-2 has-focus-visible:outline-blue-500 dark:border-neutral-600 dark:has-checked:border-blue-500 dark:has-checked:bg-blue-950 dark:has-checked:text-blue-200"
                >
                  <input
                    type="radio"
                    name="theme"
                    checked={settings.theme === value}
                    onChange={() => void save({ theme: value })}
                    className="sr-only"
                  />
                  {label}
                </label>
              ))}
            </div>
          </Section>

          <Section title="Greeting">
            <label className={row}>
              Your name
              <input
                key={settings.name}
                defaultValue={settings.name}
                placeholder={settings.windows_name}
                maxLength={50}
                onBlur={(e) => e.target.value.trim() !== settings.name && void save({ name: e.target.value.trim() })}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                className={`w-56 ${field}`}
              />
            </label>
            <label className={`cursor-pointer ${row}`}>
              Show a quote every day
              <input
                type="checkbox"
                checked={settings.show_quote}
                onChange={(e) => void save({ show_quote: e.target.checked })}
                className="round-check text-neutral-500"
              />
            </label>
          </Section>

          <Section title="Reminders">
            <label className={`cursor-pointer ${row}`}>
              Remind me with Windows notifications
              <input
                type="checkbox"
                checked={settings.reminders_on}
                onChange={(e) => void save({ reminders_on: e.target.checked })}
                className="round-check text-neutral-500"
              />
            </label>
            <label className={row}>
              Morning reminders at
              <input
                type="time"
                defaultValue={settings.remind_at.slice(0, 5)}
                disabled={!settings.reminders_on}
                onChange={(e) => e.target.value && void save({ remind_at: e.target.value })}
                className={`disabled:opacity-50 ${field}`}
              />
            </label>
            <p className={`mt-3 ${quietText}`}>
              Exams come up a week before, the day before and on the day. Assignments come up the day before and on the
              day. A task with a time reminds you at that time.
            </p>
          </Section>

          <Section title="Sleep">
            <label className={row}>
              Sleep I aim for
              <select
                value={settings.sleep_goal_minutes}
                onChange={(e) => void save({ sleep_goal_minutes: Number(e.target.value) })}
                className={field}
              >
                {SLEEP_GOALS.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes / 60} hours
                  </option>
                ))}
              </select>
            </label>
            <p className={`mt-3 ${quietText}`}>
              Your energy estimate compares your nights with this. Most adults need 7 to 9 hours.
            </p>
          </Section>
        </>
      )}
    </div>
  )
}
