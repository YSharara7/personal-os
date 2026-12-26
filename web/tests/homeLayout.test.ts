import assert from 'node:assert/strict'
import { test } from 'node:test'
import { complete, DEFAULT_LAYOUT, moveCard, type Layout } from '../src/homeLayout.ts'

test('a card moves within its column and to another one', () => {
  assert.deepEqual(moveCard(DEFAULT_LAYOUT, 'tasks', 0, 1)[0], ['calendar', 'tasks', 'settings'])
  const moved = moveCard(DEFAULT_LAYOUT, 'sleep', 1, 0)
  assert.deepEqual(moved, [
    ['tasks', 'calendar', 'settings'],
    ['sleep', 'projects'],
    ['habits', 'classes'],
  ])
  assert.deepEqual(DEFAULT_LAYOUT[1], ['projects'])
})

test('a card that an older layout does not know is still shown, once', () => {
  const old: Layout = [['habits'], ['tasks', 'projects'], ['calendar', 'classes', 'settings']]
  assert.deepEqual(complete(old), [['habits'], ['tasks', 'projects'], ['calendar', 'classes', 'settings', 'sleep']])
  assert.deepEqual(complete(null), DEFAULT_LAYOUT)
})
