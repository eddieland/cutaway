import assert from 'node:assert/strict'
import { test } from 'node:test'

import { generateDungeon } from './dungeon.ts'
import type { Dungeon } from './dungeon.ts'
import {
    ENTRANCE,
    bridgesTo,
    designLevel,
    exitOf,
    locksBefore,
    locksWalkedRound,
    routeTo,
    solve,
    walk,
} from './level-design.ts'
import type { Level, LevelSettings } from './level-design.ts'

const RULES = { locks: 3, keysInOrder: true, locksOnBridges: true }

function dungeonOf(seed: number, loopChance: number): Dungeon {
    return generateDungeon({ seed, width: 48, height: 48, depth: 4, roomSize: 0.7, loopChance, connect: true })
}

/** A dungeon that is only a graph: `rooms` rooms, and a corridor for each pair. */
function graph(rooms: number, pairs: readonly (readonly [number, number])[]): Dungeon {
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
        corridors: pairs.map(([a, b]) => ({ ...rect, a, b, tree: true, alongX: true })),
        tiles: new Uint8Array(1),
    }
}

/** Count over seeds 1 to 1,000: finished, locks placed, and dungeons with a lock that can be walked round. */
function census(
    loopChance: number,
    rules: Omit<LevelSettings, 'seed'>,
): [finished: number, locks: number, round: number] {
    let finished = 0
    let locks = 0
    let round = 0
    for (let seed = 1; seed <= 1000; seed++) {
        const dungeon = dungeonOf(seed, loopChance)
        const level = designLevel(dungeon, { seed, ...rules })
        finished += solve(dungeon, level).finishable ? 1 : 0
        locks += level.lockCount
        round += locksWalkedRound(dungeon, level) > 0 ? 1 : 0
    }
    return [finished, locks, round]
}

test('a thousand dungeons can all be finished, at every loop chance', () => {
    // Locks that found a bridge, of 3,000 asked for: the price of loops (D74).
    for (const [loopChance, placed] of [
        [0, 3000],
        [0.25, 2400],
        [0.5, 1350],
        [1, 10],
    ] as const) {
        const [finished, locks, round] = census(loopChance, RULES)
        assert.equal(finished, 1000, `loop chance ${loopChance}`)
        assert.ok(Math.abs(locks - placed) <= 60, `loop chance ${loopChance}: ${locks} locks placed`)
        assert.equal(round, 0)
    }
})

test('with keys anywhere, two thirds of them cannot', () => {
    const [finished] = census(0.25, { ...RULES, keysInOrder: false })
    assert.ok(finished > 260 && finished < 400, `${finished} of 1,000 can be finished`)
    const [withoutLoops] = census(0, { ...RULES, keysInOrder: false })
    assert.ok(withoutLoops < finished, 'loops forgive: without them fewer still can be finished')
})

test('with locks on any corridor of the route, most dungeons have one that can be walked round', () => {
    const [finished, locks, round] = census(0.25, { ...RULES, locksOnBridges: false })
    assert.equal(finished, 1000)
    assert.equal(locks, 3000)
    assert.ok(round > 650 && round < 900, `${round} of 1,000 have a lock that orders nothing`)
})

test('each key can be reached before its lock is opened, and the bands nest', () => {
    for (let seed = 1; seed <= 200; seed++) {
        const dungeon = dungeonOf(seed, 0.25)
        const level = designLevel(dungeon, { seed, ...RULES })
        const closed = new Uint8Array(dungeon.corridors.length)
        const steps = new Int32Array(dungeon.rooms.length)
        const bands = new Int32Array(dungeon.rooms.length)
        locksBefore(dungeon, level, bands)
        assert.equal(bands[level.exit], level.lockCount, `seed ${seed}: every lock stands before the exit`)
        for (let k = 0; k < level.lockCount; k++) {
            closed.fill(0)
            for (let later = k; later < level.lockCount; later++) {
                closed[level.lockCorridor[later] ?? 0] = 1
            }
            walk(dungeon, ENTRANCE, closed, steps)
            assert.notEqual(steps[level.keyRoom[k] ?? 0], -1, `seed ${seed}: key ${k}`)
            // Key k lies behind exactly the k doors before its own: among the rooms the last key opened.
            assert.equal(bands[level.keyRoom[k] ?? 0], k)
        }
    }
})

test('on a hand-made graph the bridges are the corridors with no way round', () => {
    // 0 - 1 - 2 = 3 - 4, with two corridors between 2 and 3, and a dead end 5 off room 1.
    const dungeon = graph(6, [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 2],
        [3, 4],
        [1, 5],
    ])
    assert.equal(exitOf(dungeon), 4)
    assert.deepEqual(bridgesTo(dungeon, 4), [0, 1, 4])
    assert.deepEqual(routeTo(dungeon, 4), [0, 1, 2, 4])
    const level = designLevel(dungeon, { seed: 1, ...RULES })
    assert.deepEqual([...level.lockCorridor], [0, 1, 4])
    assert.equal(level.keyRoom[0], 0)
    assert.ok([1, 5].includes(level.keyRoom[1] ?? -1))
    assert.ok([2, 3].includes(level.keyRoom[2] ?? -1))
    const solution = solve(dungeon, level)
    assert.ok(solution.finishable)
    // A key behind its own door: put key 0 in the exit room.
    const broken: Level = { ...level, keyRoom: Int32Array.of(4, 1, 2) }
    const stuck = solve(dungeon, broken)
    assert.equal(stuck.finishable, false)
    assert.deepEqual([...stuck.reachable], [1, 0, 0, 0, 0, 0])
})
