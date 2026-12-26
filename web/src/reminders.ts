import type { Deadline, ProjectSummary } from './projectTypes'
import type { Task } from './Tasks'

export const EXAM_DAYS_BEFORE = 14
const EXAM_DAYS_AFTER = 1
const ASSIGNMENT_DAYS_BEFORE = 2

export type Reminder = {
  id: string
  title: string
  course: ProjectSummary
  /** Days until it is due. Negative when it was. */
  days: number
  time: string | null
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5)

/**
 * Exams (the dated entries of a class) from two weeks before until the day after, and assignments (a class's tasks)
 * from two days before until their day ends. Nearest first.
 */
export function remindersOn(today: string, deadlines: Deadline[], tasks: Task[], projects: ProjectSummary[]) {
  const courses = new Map(projects.filter((p) => p.kind === 'class' && p.status !== 'done').map((p) => [p.id, p]))
  const found: Reminder[] = []
  for (const { id, title, due_on, completed, project_id } of deadlines) {
    const course = courses.get(project_id)
    // The last day of a class has the id of the class itself. It is not an exam.
    if (!course || completed || id === project_id) continue
    const days = daysBetween(today, due_on)
    if (days <= EXAM_DAYS_BEFORE && days >= -EXAM_DAYS_AFTER) found.push({ id, title, course, days, time: null })
  }
  for (const { id, title, due_on, due_time, completed_at, project_id } of tasks) {
    const course = project_id && courses.get(project_id)
    if (!course || completed_at || !due_on) continue
    const days = daysBetween(today, due_on)
    if (days <= ASSIGNMENT_DAYS_BEFORE && days >= 0) found.push({ id, title, course, days, time: due_time })
  }
  return found.sort((a, b) => a.days - b.days || (a.time ?? '99').localeCompare(b.time ?? '99'))
}
