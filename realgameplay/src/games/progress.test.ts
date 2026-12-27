import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { GameStore } from '../shell/types.ts'
import { progress } from './progress.ts'

export function memoryStore(initial: Record<string, unknown> = {}): GameStore & { data: Record<string, unknown> } {
  const data = { ...initial }
  return {
    data,
    get: <T>(key: string, fallback: T) => (key in data ? (data[key] as T) : fallback),
    set: (key, value) => void (data[key] = value),
  }
}

test('a fresh save starts at level 1 with no best', () => {
  const p = progress(memoryStore())
  assert.equal(p.level, 1)
  assert.equal(p.best, 0)
})

test('a win saves the next level, and the best only when it is beaten', () => {
  const store = memoryStore()
  const p = progress(store)
  assert.equal(p.won(120), true)
  assert.deepEqual(store.data, { level: 2, best: 120 })
  assert.equal(p.won(80), false)
  assert.deepEqual(store.data, { level: 3, best: 120 })
  assert.equal(p.won(120), false, 'equalling the best is not a new best')
  assert.equal(p.won(121.9), true)
  assert.equal(p.best, 121, 'scores are whole')
})

test('whatever is in storage, the level is a whole number from 1 and the best is not negative', () => {
  for (const junk of ['7', null, Number.NaN, -3, 0, {}, [], Number.POSITIVE_INFINITY]) {
    const p = progress(memoryStore({ level: junk, best: junk }))
    assert.equal(p.level, 1, `level from ${String(junk)}`)
    assert.equal(p.best, 0, `best from ${String(junk)}`)
  }
  const p = progress(memoryStore({ level: 4.8, best: 99.5 }))
  assert.equal(p.level, 4)
  assert.equal(p.best, 99)
})

test('a bad score is no score, but the level still counts', () => {
  const store = memoryStore({ best: 50 })
  const p = progress(store)
  assert.equal(p.won(Number.NaN), false)
  assert.equal(p.won(-10), false)
  assert.deepEqual(store.data, { best: 50, level: 3 })
})

test('a score without a win can be the best, and leaves the level alone', () => {
  const store = memoryStore({ level: 4, best: 300 })
  const p = progress(store)
  assert.equal(p.scored(500.7), true)
  assert.equal(p.scored(200), false)
  assert.deepEqual(store.data, { level: 4, best: 500 })
})

test('setLevel goes to a level and saves it', () => {
  const store = memoryStore()
  const p = progress(store)
  p.setLevel(9)
  assert.equal(p.level, 9)
  p.setLevel(-2)
  assert.equal(store.data.level, 1)
})
