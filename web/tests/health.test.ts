import assert from 'node:assert/strict'
import { test } from 'node:test'
import { axisTicks, goalText } from '../src/healthData.ts'

const weights = (...values: number[]) =>
  values.map((pounds, index) => ({ measured_on: `2027-01-0${index + 1}`, pounds }))

test('the distance to the goal works for losing and for gaining', () => {
  const goal = { pounds: 145, reach_by: null }
  assert.equal(goalText(weights(155, 152.5), goal), '7.5 lb to go')
  assert.equal(goalText(weights(155, 144), goal), 'Goal reached')
  assert.equal(goalText(weights(130, 138), goal), '7 lb to go')
  assert.equal(goalText(weights(130, 145), goal), 'Goal reached')
  assert.equal(goalText([], goal), '')
})

test('axis ticks are round numbers around the values', () => {
  assert.deepEqual(axisTicks(145, 153.2), [145, 150, 155])
  assert.deepEqual(axisTicks(145, 152), [144, 146, 148, 150, 152])
  assert.deepEqual(axisTicks(145, 160), [145, 150, 155, 160])
  assert.deepEqual(axisTicks(150, 150), [150, 151])
})
