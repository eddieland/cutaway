import assert from 'node:assert/strict'
import { test } from 'node:test'

import { record } from './home.ts'

test('a card says nothing about a game you have not played', () => {
  assert.equal(record({ level: 1, best: 0 }), '')
})

test('a card shows the best score and the level reached, whichever there are', () => {
  assert.equal(record({ level: 4, best: 12340 }), 'Best 12,340 · Level 4')
  assert.equal(record({ level: 1, best: 80 }), 'Best 80')
  assert.equal(record({ level: 3, best: 0 }), 'Level 3')
})
