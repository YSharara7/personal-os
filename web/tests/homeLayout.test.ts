import assert from 'node:assert/strict'
import { test } from 'node:test'
import { complete, DEFAULT_LAYOUT, moveCard, type Layout } from '../src/homeLayout.ts'

test('a card moves within its column and to another one', () => {
  assert.deepEqual(moveCard(DEFAULT_LAYOUT, 'tasks', 0, 1)[0], ['calendar', 'tasks', 'backups'])
  const moved = moveCard(DEFAULT_LAYOUT, 'sleep', 1, 0)
  assert.deepEqual(moved, [
    ['tasks', 'calendar', 'backups'],
    ['sleep', 'projects'],
    ['habits', 'classes'],
  ])
  assert.deepEqual(DEFAULT_LAYOUT[1], ['projects'])
})

test('a card that an older layout does not know is still shown, once', () => {
  const old: Layout = [['habits'], ['tasks', 'projects'], ['calendar', 'classes', 'backups']]
  assert.deepEqual(complete(old), [['habits'], ['tasks', 'projects'], ['calendar', 'classes', 'backups', 'sleep']])
  assert.deepEqual(complete(null), DEFAULT_LAYOUT)
})
