import assert from 'node:assert/strict'
import { test } from 'node:test'

import { STEP_S, burst, stepField } from '../../../apps/lab/src/ten-second-hoard/field.ts'
import { BLADE, BOSSES, GRAB_S, ORB, SHIELD, fight, power } from '../../../apps/lab/src/ten-second-hoard/rules.ts'
import type { Boss } from '../../../apps/lab/src/ten-second-hoard/rules.ts'
import { createRng } from '../../../packages/core/src/rng.ts'
import { BUILDER, GREEDY, playAll } from './bot.ts'

const piece = (color: number, shape: number) => ({ color, shape, size: 2 })

const boss = (index: number): Boss => {
    const found = BOSSES[index]
    assert.ok(found !== undefined)
    return found
}

test('three of one color double each other, two do not', () => {
    const two = power([piece(0, BLADE), piece(0, SHIELD), piece(1, ORB)])
    const three = power([piece(0, BLADE), piece(0, SHIELD), piece(0, ORB)])
    assert.ok(Math.abs(two - 6) < 1e-9, `${two}`)
    assert.ok(Math.abs(three - 12) < 1e-9, `${three}`)
})

test('the same seed bursts the same way, all of it comes out, and none is left after ten seconds', () => {
    const fields = [1, 2].map(() => burst(boss(3), 390, 650, createRng(9)))
    let most = 0
    for (const field of fields) {
        while (field.nowS < GRAB_S) {
            stepField(field, STEP_S)
            most = Math.max(most, field.loot.filter((each) => each.where === 'field').length)
        }
        assert.ok(field.loot.every((each) => each.where === 'gone'))
    }
    assert.equal(most, boss(3).loot)
    assert.deepEqual(fields[0], fields[1])
})

test('the gauge tells the truth: a fight is even at the mark, and mostly settled three points away', () => {
    const wins = (points: number) => {
        // A third of the points in each shape, and three colors, so that nothing doubles.
        const held = [BLADE, SHIELD, ORB].map((shape) => ({ color: shape, shape, size: points / 3 }))
        let won = 0
        for (let seed = 0; seed < 600; seed++) {
            won += fight(held, boss(3), createRng(seed)).won ? 1 : 0
        }
        return won / 600
    }
    const need = boss(3).need
    assert.ok(Math.abs(wins(need) - 0.5) < 0.15, `at the mark ${wins(need)}`)
    assert.ok(wins(need - 3) < 0.3, `below ${wins(need - 3)}`)
    assert.ok(wins(need + 3) > 0.7, `above ${wins(need + 3)}`)
})

test('sets beat the biggest piece, but not every time', () => {
    const [builder, greedy] = [playAll(40, BUILDER), playAll(40, GREEDY)]
    const gap = builder.map((run, i) => run.wins - (greedy[i]?.wins ?? 0))
    assert.ok(gap.filter((d) => d > 0).length >= 20, gap.join(' '))
    assert.ok(
        gap.some((d) => d <= 0),
        'never even, never behind',
    )
    assert.ok(
        builder.some((run) => run.wins < 5),
        'the set builder always wins',
    )
})
