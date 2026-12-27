import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AD, flip, LEVELS } from './levels.ts'
import { GONE, type Level, newRun, play, pull, quiet, type Run, step } from './sim.ts'

const orders = (pins: readonly string[]): string[][] => pins.length < 2 ? [[...pins]] : pins.flatMap((p, i) => orders(pins.filter((_, j) => j !== i)).map((rest) => [p, ...rest]))
const all = (level: Level): string[][] => orders(level.pins.map((p) => p.id))

test('nothing happens until a pin is pulled', () => {
  for (const [i, level] of [AD, ...LEVELS].entries()) for (const way of [level, flip(level)]) {
    const run = newRun(way)
    for (let s = 0; s < 240; s++) assert.deepEqual(step(run), [], `level ${i} (${level.idea}): something happened by itself`)
    assert.ok(!run.kind.subarray(0, run.n).includes(GONE))
  }
})

test('the first level cannot be lost, whatever is pulled', () => {
  for (const order of all(LEVELS[0]!)) for (const gap of [0.1, 1, undefined]) {
    assert.equal(play(newRun(LEVELS[0]!), order.map((p) => [p, gap])).phase, 'won')
  }
})

test('the orders that work are the ones a level lists, and any other ends in a loss, not in silence', () => {
  for (const [i, level] of LEVELS.entries()) for (const way of [level, flip(level)]) {
    const listed = [level.solve.map(([p]) => p), ...(level.also ?? [])]
    /** Pull every pin there is from here, each in a game of its own, and let it all settle. */
    const from = (run: Run): void => {
      for (const { id, state } of run.pins) {
        if (state !== 'in') continue
        const next = structuredClone(run), name = `level ${i + 1} (${level.idea})${way === level ? '' : ', mirrored'}: ${[...run.pulled, id].join(', ')}`
        pull(next, id)
        const works = listed.some((o) => next.pulled.slice(0, o.length).every((p, k) => o[k] === p))
        for (let s = 0; s < 1500 && next.phase === 'running' && !(quiet(next) && s > 30); s++) step(next)
        if (next.phase === 'won') assert.ok(works, `${name} works, and is not listed`)
        if (next.phase !== 'running') continue
        // The rule that gives up on a hopeless run leans on the list, so the search goes on without it.
        const real = structuredClone(next)
        real.hasty = false
        if (!works) assert.equal(play(real, []).phase, 'lost', name)
        from(next)
      }
    }
    const run = newRun(way)
    run.hasty = true
    from(run)
  }
})

test('nobody wins with lava coming down on him', () => {
  // The last piece is on its way, and somebody has to know what the other pin does.
  for (const at of [0.3, 0.8, 1.2, 1.5, 1.8, 2.2]) {
    const run = play(newRun(LEVELS[1]!), [['dinner'], ['lava', at]])
    if (run.pulled.length < 2) continue
    const before = run.scalds
    for (let s = 0; s < 120; s++) step(run)
    if (run.phase === 'won') assert.equal(before, 0)
  }
  const late = newRun(LEVELS[1]!)
  pull(late, 'dinner')
  for (let s = 0; s < 90; s++) step(late)
  pull(late, 'lava')
  assert.equal(play(late, []).phase, 'lost')
})
