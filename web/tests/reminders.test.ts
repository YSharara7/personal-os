import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Deadline, ProjectSummary } from '../src/projectTypes.ts'
import { remindersOn } from '../src/reminders.ts'
import type { Task } from '../src/Tasks.tsx'

const projects = [
  { id: 'math', kind: 'class', status: 'active' },
  { id: 'old', kind: 'class', status: 'done' },
  { id: 'drone', kind: 'project', status: 'active' },
] as ProjectSummary[]

const exam = (fields: Partial<Deadline> = {}) =>
  ({ id: 'e', title: 'Midterm', project_id: 'math', due_on: '2027-03-15', completed: false, ...fields }) as Deadline
const assignment = (fields: Partial<Task> = {}) =>
  ({
    id: 'a',
    title: 'Essay',
    project_id: 'math',
    due_on: '2027-03-15',
    due_time: null,
    completed_at: null,
    ...fields,
  }) as Task

const daysShown = (today: string, exams: Deadline[], tasks: Task[]) =>
  remindersOn(today, exams, tasks, projects).map(({ days }) => days)

test('an exam shows from two weeks before until the day after', () => {
  // The clocks change on March 14, 2027 in the US.
  for (const [today, expected] of [
    ['2027-02-28', []],
    ['2027-03-01', [14]],
    ['2027-03-15', [0]],
    ['2027-03-16', [-1]],
    ['2027-03-17', []],
  ] as const)
    assert.deepEqual(daysShown(today, [exam()], []), expected, today)
})

test('an assignment shows from two days before until its day ends', () => {
  for (const [today, expected] of [
    ['2027-03-12', []],
    ['2027-03-13', [2]],
    ['2027-03-15', [0]],
    ['2027-03-16', []],
  ] as const)
    assert.deepEqual(daysShown(today, [], [assignment()]), expected, today)
})

test('only open work of current classes counts, nearest first', () => {
  const exams = [
    exam({ due_on: '2027-03-20' }),
    exam({ completed: true }),
    exam({ project_id: 'drone' }),
    exam({ project_id: 'old' }),
    exam({ id: 'math' }), // the last day of the class
  ]
  const tasks = [
    assignment({ id: 'later', due_time: '18:00' }),
    assignment({ id: 'sooner', due_time: '09:00' }),
    assignment({ completed_at: '2027-03-14T10:00:00Z' }),
    assignment({ project_id: null }),
  ]
  assert.deepEqual(
    remindersOn('2027-03-14', exams, tasks, projects).map(({ id }) => id),
    ['sooner', 'later', 'e'],
  )
})
