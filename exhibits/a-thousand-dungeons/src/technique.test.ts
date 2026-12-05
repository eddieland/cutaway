import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Dungeon } from '@cutaway/core'

import {
    BINS_ACROSS,
    BINS_UP,
    Floor,
    MAX_TRIES,
    PLANS,
    binAcross,
    binUp,
    farthestOfBin,
    measure,
    seedOf,
    sortIntoBins,
} from './technique.ts'
import type { FloorSettings, Measures } from './technique.ts'

const DEFAULTS: FloorSettings = { depth: 4, roomSize: 0.7, loopChance: 0.25, minFarthest: 6, test: true }

/** A dungeon that is only a graph: `rooms` rooms, and a corridor for each pair; `loop` marks the extra ones. */
function graph(rooms: number, pairs: readonly (readonly [a: number, b: number, loop?: boolean])[]): Dungeon {
    const rect = { x0: 0, z0: 0, x1: 1, z1: 1 }
    return {
        width: 1,
        height: 1,
        nodes: [],
        rooms: Array.from({ length: rooms }, (_room, node) => ({
            ...rect,
            node,
            needX0: 0,
            needX1: 0,
            needZ0: 0,
            needZ1: 0,
        })),
        corridors: pairs.map(([a, b, loop]) => ({ ...rect, a, b, tree: loop !== true, alongX: true })),
        tiles: new Uint8Array(1),
    }
}

function measured(dungeon: Dungeon): Measures {
    const out = { deadEnds: 0, farthest: 0, loops: 0, locks: 0 }
    return measure(dungeon, 1, new Int32Array(64), new Uint8Array(256), out)
}

const sum = (values: Uint8Array): number => values.reduce((total, value) => total + value, 0)

/** The value that comes up most often. */
function most(values: Uint8Array): number {
    const counts = new Uint16Array(16)
    for (const value of values) {
        counts[value] = (counts[value] ?? 0) + 1
    }
    return counts.indexOf(Math.max(...counts))
}

function build(settings: FloorSettings, slice: number): Floor {
    const floor = new Floor()
    floor.begin(settings)
    while (!floor.done) {
        floor.step(slice, () => {})
    }
    return floor
}

test('the measures, on hand-made layouts', () => {
    // A line of four rooms: two dead ends, the far room three corridors away, every corridor a bridge.
    const line = graph(4, [
        [0, 1],
        [1, 2],
        [2, 3],
    ])
    assert.deepEqual(measured(line), { deadEnds: 2, farthest: 3, loops: 0, locks: 3 })
    // Close it into a ring: no dead ends, the far room two away either way, one loop, and nowhere for a lock.
    const ring = graph(4, [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 0, true],
    ])
    assert.deepEqual(measured(ring), { deadEnds: 0, farthest: 2, loops: 1, locks: 0 })
    // A star: three dead ends, each one corridor from the middle, where the entrance is.
    const star = graph(4, [
        [0, 1],
        [0, 2],
        [0, 3],
    ])
    assert.deepEqual(measured(star), { deadEnds: 3, farthest: 1, loops: 0, locks: 1 })
})

test('at the defaults 70 of 1,024 fail the test, and the spread is what D74 found', () => {
    const floor = build({ ...DEFAULTS, test: false }, PLANS)
    assert.equal(floor.unfitCount, 70)
    assert.equal(floor.madeAgain, 0)
    assert.deepEqual([Math.min(...floor.deadEnds), Math.max(...floor.deadEnds)], [0, 8])
    assert.deepEqual([Math.min(...floor.farthest), Math.max(...floor.farthest)], [4, 12])
    assert.equal(floor.deadEnds.filter((count) => count === 0).length, 20)
    // The most common: three dead ends, and a farthest room six corridors away.
    assert.deepEqual([most(floor.deadEnds), most(floor.farthest)], [3, 6])
})

test('with the test on, every unfit plan is replaced, within three tries', () => {
    const floor = build(DEFAULTS, PLANS)
    assert.equal(floor.unfitCount, 0)
    assert.equal(floor.failedFirst, 70)
    assert.ok(floor.madeAgain >= 70 && floor.madeAgain < 100, `${floor.madeAgain} made again`)
    assert.ok(Math.max(...floor.tries) <= 3)
    assert.ok(Math.min(...floor.farthest) >= DEFAULTS.minFarthest)
    assert.equal(floor.tries.filter((tries) => tries > 0).length, 70)
})

test('a test too strict to pass is given up on after a bounded number of tries', () => {
    const floor = build({ ...DEFAULTS, minFarthest: 11 }, PLANS)
    assert.ok(floor.unfitCount > 300, `${floor.unfitCount} never passed`)
    assert.equal(Math.max(...floor.tries), MAX_TRIES)
    assert.ok(floor.madeAgain <= PLANS * MAX_TRIES)
})

test('the same settings give the same floor, however it is sliced', () => {
    const once = build(DEFAULTS, PLANS)
    const sliced = build(DEFAULTS, 100)
    for (const key of ['deadEnds', 'farthest', 'loops', 'locks', 'tries', 'unfit'] as const) {
        assert.deepEqual(sliced[key], once[key])
    }
    assert.equal(sliced.madeAgain, once.madeAgain)
    // And a slider moves the cloud: every loop possible leaves far fewer dead ends.
    const looped = build({ ...DEFAULTS, loopChance: 1, test: false }, PLANS)
    assert.ok(sum(looped.deadEnds) < sum(once.deadEnds) / 4)
})

test('each plan handed over is the one whose numbers were kept', () => {
    const floor = new Floor()
    floor.begin(DEFAULTS)
    const out = { deadEnds: 0, farthest: 0, loops: 0, locks: 0 }
    let handed = 0
    floor.step(200, (index, dungeon) => {
        measure(dungeon, seedOf(index, floor.tries[index] ?? 0), new Int32Array(64), new Uint8Array(256), out)
        assert.equal(out.farthest, floor.farthest[index])
        assert.equal(out.deadEnds, floor.deadEnds[index])
        handed += 1
    })
    assert.equal(handed, 200)
})

test('sorting gives every plan its own place in a bin', () => {
    const floor = build(DEFAULTS, PLANS)
    const counts = new Uint16Array(BINS_ACROSS * BINS_UP)
    const places = new Uint16Array(PLANS * 3)
    const tallest = sortIntoBins(floor, counts, places)
    assert.equal(
        counts.reduce((total, count) => total + count, 0),
        PLANS,
    )
    assert.equal(tallest, Math.max(...counts))
    const seen = new Set<string>()
    for (let index = 0; index < PLANS; index++) {
        const [across = 0, up = 0, place = 0] = places.subarray(index * 3, index * 3 + 3)
        assert.equal(across, binAcross(floor.deadEnds[index] ?? 0))
        assert.equal(farthestOfBin(up), floor.farthest[index])
        assert.equal(up, binUp(floor.farthest[index] ?? 0))
        seen.add(`${across}/${up}/${place}`)
    }
    assert.equal(seen.size, PLANS)
})
