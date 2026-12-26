/** The local date as YYYY-MM-DD, which is how Swedish writes dates. */
export const isoDate = (date: Date) => date.toLocaleDateString('sv-SE')

export const REPEATS = {
  daily: 'Every day',
  weekdays: 'Every weekday',
  weekly: 'Every week',
  monthly: 'Every month',
  yearly: 'Every year',
}
export type Repeat = keyof typeof REPEATS

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
/** From 0 (Monday) to 6 (Sunday), like the API. */
export const weekday = (date: Date) => (date.getDay() + 6) % 7

export const formatTime = (time: string) =>
  new Date(`2000-01-01T${time}`).toLocaleTimeString(undefined, { timeStyle: 'short' })

export function addDays(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

export function formatDate(due: string) {
  const date = new Date(`${due}T00:00`)
  const now = new Date()
  // Rounded, because a day is 23 or 25 hours long when the clocks change.
  const days = Math.round((date.getTime() - addDays(now, 0).getTime()) / 864e5)
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  if (days === -1) return 'Yesterday'
  if (days > 1 && days < 7) return date.toLocaleDateString(undefined, { weekday: 'long' })
  const year = date.getFullYear() === now.getFullYear() || Math.abs(days) < 180 ? undefined : 'numeric'
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year })
}

export function formatDue(due: string, time: string | null) {
  if (!time) return formatDate(due)
  return `${formatDate(due)}, ${formatTime(time)}`
}
