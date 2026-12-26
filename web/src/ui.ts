import { flushSync } from 'react-dom'

/** Class names shared by every screen, so they look like one app. */
export const card = 'rounded-lg border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-800'
/** The dotted background of the map, which every section lies on. */
export const canvas =
  'bg-neutral-50 bg-[radial-gradient(var(--color-neutral-200)_1px,transparent_1px)] bg-size-[1.5rem_1.5rem] dark:bg-neutral-900 dark:bg-[radial-gradient(var(--color-neutral-800)_1px,transparent_1px)]'
export const sheet = `p-6 ${card}`
export const field =
  'rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm transition-colors hover:border-neutral-400 dark:border-neutral-600 dark:bg-neutral-800 dark:hover:border-neutral-500'
export const primaryButton =
  'rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-blue-700 active:scale-97 disabled:opacity-50'
export const quietButton =
  'rounded-md px-3 py-1.5 text-sm transition hover:bg-neutral-100 active:scale-97 dark:hover:bg-neutral-700'
export const quietText = 'text-neutral-600 dark:text-neutral-400'
export const errorText = 'text-sm text-red-700 dark:text-red-400'

/** Applies a state change and lets the browser slide moved items and fade the rest. */
export function animate(update: () => void) {
  // Rejects when the window is hidden or another change interrupts; the update still happens.
  document.startViewTransition(() => flushSync(update)).ready.catch(() => {})
}
