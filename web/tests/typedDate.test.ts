import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readTypedDate } from '../src/typedDate.ts'

const NOW = new Date(2026, 11, 24, 15, 0) // Thursday, 3 pm

function read(text: string, chosen = '') {
  const found = readTypedDate(text, chosen, NOW)
  return found && [found.title, found.due_on, found.due_time]
}

const cases: [string, string, string, string | null][] = [
  ['Do this task today at 6pm', 'Do this task', '2026-12-24', '18:00'],
  ['Call mum tomorrow', 'Call mum', '2026-12-25', null],
  ['Call mum tomorrow at 9', 'Call mum', '2026-12-25', '09:00'],
  ['tomorrow 9:30 am call mum', 'call mum', '2026-12-25', '09:30'],
  ['Gym at 6 today', 'Gym', '2026-12-24', '18:00'],
  ['Film tonight at 8', 'Film', '2026-12-24', '20:00'],
  ['Essay due by Friday', 'Essay', '2026-12-25', null],
  ['Shop on Thursday', 'Shop', '2026-12-31', null],
  ['Shop next Friday', 'Shop', '2027-01-01', null],
  ['Shop next Sunday', 'Shop', '2027-01-03', null],
  ['Run on sat 07:15', 'Run', '2026-12-26', '07:15'],
  ['Pay rent in 3 days', 'Pay rent', '2026-12-27', null],
  ['Dentist in a week at noon', 'Dentist', '2026-12-31', '12:00'],
  ['Flight Dec 29th, 18:40', 'Flight', '2026-12-29', '18:40'],
  ['Taxes 5 March 2028 at 9am', 'Taxes', '2028-03-05', '09:00'],
  ['Trip Dec 29, 2027', 'Trip', '2027-12-29', null],
  ['Taxes 5 March', 'Taxes', '2027-03-05', null],
  ['Party 12am tomorrow', 'Party', '2026-12-25', '00:00'],
  ['Leap Feb 29', 'Leap', '2028-02-29', null],
  ['Review Monday notes by Friday', 'Review Monday notes', '2026-12-25', null],
  ['Call at 6pm', 'Call', '2026-12-24', '18:00'],
  ['Call at 2pm', 'Call', '2026-12-25', '14:00'],
]
for (const [text, ...expected] of cases) {
  test(text, () => assert.deepEqual(read(text), expected))
}

test('a time alone uses the date already chosen', () => {
  assert.deepEqual(read('Call at 2pm', '2026-12-30'), ['Call', '2026-12-30', '14:00'])
})

const repeats: [string, string, string, string | null, string][] = [
  ['Trash every Monday at 8pm', 'Trash', '2026-12-28', '20:00', 'weekly'],
  ['Gym every Thursday', 'Gym', '2026-12-24', null, 'weekly'],
  ['Gym every thu at 2pm', 'Gym', '2026-12-31', '14:00', 'weekly'],
  ['Stretch every day', 'Stretch', '2026-12-24', null, 'daily'],
  ['Stretch every day at 7:30am', 'Stretch', '2026-12-25', '07:30', 'daily'],
  ['Standup every weekday 9am', 'Standup', '2026-12-25', '09:00', 'weekdays'],
  ['Pay rent every month', 'Pay rent', '2026-12-24', null, 'monthly'],
]
for (const [text, ...expected] of repeats) {
  test(text, () => {
    const found = readTypedDate(text, '', NOW)
    assert.deepEqual(found && [found.title, found.due_on, found.due_time, found.repeat], expected)
  })
}

test('a repeat starts on the date already chosen', () => {
  assert.equal(readTypedDate('Pay rent every month', '2027-01-01', NOW)?.due_on, '2027-01-01')
})

for (const text of [
  'Check every room',
  'Every day',
  "Read today's news",
  'The cat sat in the sun',
  'Meet at 5 Main Street',
  'Buy 12 eggs',
  'Maybe march on',
  'Feb 30 thing',
  'Lunch 25:00',
  'Todayish plan',
  'tomorrow',
  '',
]) {
  test(`no date in "${text}"`, () => assert.equal(read(text), undefined))
}
