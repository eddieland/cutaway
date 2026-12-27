import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LEVELS } from './levels.ts'
import { newRun, play } from './sim.ts'

const orders = (pins: readonly string[]): string[][] => pins.length < 2 ? [[...pins]] : pins.flatMap((p, i) => orders(pins.filter((_, j) => j !== i)).map((rest) => [p, ...rest]))

test('pulling whatever is next is mostly a way to lose', () => {
  let hard = 0
  for (const [i, level] of LEVELS.entries()) {
    if (!i) continue
    let won = 0, tried = 0
    // (Five pins have 120 orders: one pace is enough of a sample.)
    for (const order of orders(level.pins.map((p) => p.id))) for (const gap of level.pins.length > 4 ? [1.5] : [1, 2, undefined]) {
      tried++
      if (play(newRun(level), order.map((p) => [p, gap])).phase === 'won') won++
    }
    const luck = won / tried
    assert.ok(luck <= (level.pins.length > 2 ? 0.34 : 0.5), `level ${i + 1} (${level.idea}) is won by luck ${Math.round(luck * 100)} times in 100`)
    if (luck < 0.35) hard++
  }
  assert.ok(hard >= 9, `only ${hard} levels want a thought`)
})
