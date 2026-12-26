import { formatTime, isoDate, weekday } from './dates'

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
  /** A class is a course: it has a schedule instead of parts and a build log. */
  kind: 'project' | 'class'
  status: keyof typeof STATUSES
  /** For a class, its last day. */
  deadline: string | null
  meeting_days: number[]
  starts_at: string | null
  ends_at: string | null
  location: string
  open_tasks: number
  done_tasks: number
  /** The open one due first. */
  next_milestone: Milestone | null
}

export type Milestone = { id: string; title: string; due_on: string | null; completed_at: string | null }

/** A dated milestone, or the last date of a project or class itself. */
export type Deadline = {
  id: string
  project_id: string
  project_name: string
  kind: 'project' | 'class'
  title: string
  due_on: string
  completed: boolean
}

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

/** The classes that meet on a day, earliest first. */
export const classesOn = (projects: ProjectSummary[], date: Date) =>
  projects
    .filter(
      ({ kind, status, meeting_days, deadline }) =>
        kind === 'class' &&
        status === 'active' &&
        meeting_days.includes(weekday(date)) &&
        (!deadline || isoDate(date) <= deadline),
    )
    .sort((a, b) => (a.starts_at ?? '').localeCompare(b.starts_at ?? ''))

/** Such as "10:00 AM – 10:50 AM · Room 101". */
export const meetingText = ({ starts_at, ends_at, location }: ProjectSummary) =>
  [
    [starts_at, ends_at]
      .filter((time) => time !== null)
      .map(formatTime)
      .join(' – '),
    location,
  ]
    .filter(Boolean)
    .join(' · ')
