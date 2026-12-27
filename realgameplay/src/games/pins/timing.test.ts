import assert from 'node:assert/strict'
import { test } from 'node:test'
import { flip, LEVELS } from './levels.ts'
import { newRun, play } from './sim.ts'

test('every level can be solved, when still or at any pace a person has, and in a mirror', () => {
  assert.equal(LEVELS.length, 15)
  for (const [i, level] of LEVELS.entries()) for (const way of [level, flip(level)]) for (const gap of [undefined, 1.6, 2, 2.5, 3.1, 3.7, 4.4, 5.3, 6]) {
    const run = play(newRun(way), level.solve.map(([p], k) => [p, k ? gap : undefined]))
    const name = `level ${i + 1} (${level.idea}), ${gap ?? 'when still'}${way === level ? '' : ', mirrored'}: ate ${run.eaten} of ${run.need}`
    assert.equal(run.phase, 'won', name)
    // Patience is worth all three stars.
    if (gap === undefined) assert.ok(run.eaten >= level.par * 0.8, name)
  }
})
