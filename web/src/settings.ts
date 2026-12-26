import { useSyncExternalStore } from 'react'
import { api } from './api'

export type Settings = {
  theme: 'system' | 'light' | 'dark'
  /** Empty means the name of the Windows account. */
  name: string
  show_quote: boolean
  reminders_on: boolean
  remind_at: string
  sleep_goal_minutes: number
  windows_name: string
}

const windowsIsDark = window.matchMedia('(prefers-color-scheme: dark)')
let theme: Settings['theme'] = 'system'

function paint() {
  const shown = theme === 'system' ? (windowsIsDark.matches ? 'dark' : 'light') : theme
  document.documentElement.dataset.theme = shown
  // For scroll bars, date pickers and other things the browser draws.
  document.documentElement.style.colorScheme = shown
}
paint()
windowsIsDark.addEventListener('change', paint)

export function useTheme() {
  return useSyncExternalStore(
    (changed) => {
      windowsIsDark.addEventListener('change', changed)
      return () => windowsIsDark.removeEventListener('change', changed)
    },
    () => document.documentElement.dataset.theme as 'light' | 'dark',
  )
}

function use(settings: Settings) {
  theme = settings.theme
  paint()
  return settings
}

export const loadSettings = async () => use(await api<Settings>('GET', '/settings'))
export const saveSettings = async (change: Partial<Settings>) => use(await api<Settings>('PATCH', '/settings', change))
