export const STATUSES = {
  planning: { label: 'Planning', color: 'bg-neutral-200 text-neutral-800 dark:bg-neutral-700 dark:text-neutral-200' },
  active: { label: 'In progress', color: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200' },
  paused: { label: 'Paused', color: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200' },
  done: { label: 'Done', color: 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200' },
}

export type ProjectSummary = {
  id: string
  name: string
  icon: string
  summary: string
  status: keyof typeof STATUSES
  deadline: string | null
  open_tasks: number
  done_tasks: number
  /** The open one due first. */
  next_milestone: Milestone | null
}

export type Milestone = { id: string; title: string; due_on: string | null; completed_at: string | null }

export type Part = {
  id: string
  name: string
  quantity: number
  unit_price_cents: number | null
  currency: string
  link: string
  status: 'needed' | 'ordered' | 'here'
}

/** `photos` holds photo ids. */
export type LogEntry = { id: string; text: string; happened_on: string; photos: string[] }

export type Project = ProjectSummary & {
  notes: object[]
  milestones: Milestone[]
  parts: Part[]
  log_entries: LogEntry[]
}
