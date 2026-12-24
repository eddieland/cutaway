/** The level's promise: more than one good plan, and none of them the shortest route with waits. */
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    CREW_KINDS,
    homeFrom,
    makePlan,
    pointsAlong,
    rehearse,
    runNight,
} from '../../../apps/lab/src/a-hundred-tuesdays/heist.ts'
import { VAN } from '../../../apps/lab/src/a-hundred-tuesdays/level.ts'
import { addWait, extend, finish, fromVan, passesNear } from '../../../apps/lab/src/a-hundred-tuesdays/sketch.ts'
import { climb, judge } from './bot.ts'
import type { Idea } from './bot.ts'

const at = (x: number, y: number, safe: 'near' | 'far' | null = null): Idea['vias'][number] => ({ x, y, safe })
const NEAR = at(0.75, 7.6, 'near')
const FAR = at(12.2, 0.8, 'far')

/** Found by the search (bot.ts), one for each order of the safes. */
const PLANS: readonly { goal: readonly ('near' | 'far')[]; idea: Idea }[] = [
    {
        goal: ['far'],
        idea: {
            vias: [at(12.485, 7.691), at(11.406, 4.076), FAR, at(9.721, 4.878)],
            waits: [{ at: 0.0387, seconds: 1 }],
            crew: 1,
        },
    },
    {
        goal: ['near', 'far'],
        idea: {
            vias: [NEAR, at(5.25, 0.5), at(7, 0.5), FAR, at(11.5, 0.5)],
            waits: [
                { at: 0.1526, seconds: 2 },
                { at: 0.6717, seconds: 4 },
            ],
            crew: 2,
        },
    },
    {
        goal: ['far', 'near'],
        idea: {
            vias: [at(5.523, 11.307), at(11.539, 6.855), FAR, at(6.351, 11.574), at(4.408, 9.399), NEAR],
            waits: [{ at: 0.2637, seconds: 2 }],
            crew: 2,
        },
    },
]

test('three different plans pay within a tenth of each other', () => {
    const money = PLANS.map(({ goal, idea }) => judge(idea, goal)?.money ?? 0)
    assert.ok(Math.min(...money) >= 0.9 * Math.max(...money), `paid ${money.join(', ')}`)
})

test('the shortest route with waits pays less than half of them', () => {
    const least = Math.min(...PLANS.map(({ goal, idea }) => judge(idea, goal)?.money ?? 0))
    for (const { goal } of PLANS) {
        const short = climb(goal, 1, false, 150)
        assert.ok((short?.money ?? 0) < least / 2, `${goal.join('+')} paid ${short?.money ?? 0}`)
    }
})

test('one plan always gives one result', () => {
    const line = fromVan()
    extend(line, 6.5, 13)
    extend(line, 4, 12.6)
    extend(line, 4, 9)
    extend(line, 0.9, 8.2)
    const plan = makePlan([...line, ...homeFrom(line)])
    const [clumsy] = CREW_KINDS
    assert.ok(clumsy !== undefined)
    assert.equal(plan.take, 800)
    assert.deepEqual(runNight(plan, clumsy), runNight(plan, clumsy))
})

test('nobody is home who is inside when the alarm goes', () => {
    // Wait in the store room, where no guard looks, until it is too late.
    const line = fromVan()
    for (const [x, y] of [
        [6.5, 13],
        [4, 12.6],
        [4, 9],
        [0.8, 9],
    ] as const) {
        extend(line, x, y)
    }
    const last = line.at(-1)
    assert.ok(last !== undefined)
    last.waitS = 70
    const fate = rehearse(makePlan([...line, ...homeFrom(line)]))
    assert.equal(fate.home, false)
})

test('a finger cannot draw through a wall, but goes round a corner', () => {
    const line = fromVan()
    assert.equal(extend(line, 6, 13), true)
    // Up through the screen inside the front door: round its west end.
    assert.equal(extend(line, 5.2, 11.6), true)
    assert.ok(line.some((p) => p.x < 4.8))
    // Beside the archive's wall: the other side of it is a long walk away.
    extend(line, 4.4, 11)
    extend(line, 4.4, 7)
    const before = line.length
    assert.equal(extend(line, 5.6, 7), false)
    assert.equal(line.length, before)
})

test('a finished line ends at the van, and a redrawn piece joins the old line', () => {
    const line = fromVan()
    extend(line, 6.5, 13)
    extend(line, 4, 12.6)
    extend(line, 4, 9)
    const old = finish(line, null, 0)
    const end = old.points.at(-1)
    assert.ok(end !== undefined && Math.hypot(end.x - VAN.x, end.y - VAN.y) < 0.05)

    const from = passesNear(old.points, 4, 11.8, 0.6)[0]?.at ?? 0
    const piece = old.points.slice(0, from + 1)
    extend(piece, 2.5, 11.5)
    extend(piece, 2.5, 10.8)
    extend(piece, 4, 10.5)
    const redrawn = finish(piece, old, from)
    assert.ok(redrawn.points.some((p) => p.x < 2.8))
    assert.ok(redrawn.points.some((p) => Math.hypot(p.x - 4, p.y - 9) < 0.3))
})

test('waits beside each other add up', () => {
    const points = pointsAlong([
        { x: 1, y: 11 },
        { x: 5, y: 11 },
    ])
    const route = addWait(addWait({ points, drawn: points.length }, 6), 8)
    assert.deepEqual(
        route.points.filter((p) => p.waitS > 0).map((p) => p.waitS),
        [2],
    )
})
