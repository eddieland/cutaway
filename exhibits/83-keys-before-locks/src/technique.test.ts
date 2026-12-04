import assert from 'node:assert/strict'
import { test } from 'node:test'

import { generateDungeon } from '@cutaway/core'
import type { Dungeon } from '@cutaway/core'

import { Explorer, nextErrand } from './explorer.ts'
import type { Errand } from './explorer.ts'
import { ENTRANCE, designLevel, solve } from './technique.ts'
import type { Level } from './technique.ts'

// The rules' own tests are beside them in core (level-design.test.ts). These are the explorer's.
const RULES = { locks: 3, keysInOrder: true, locksOnBridges: true }

function dungeonOf(seed: number, loopChance: number): Dungeon {
    return generateDungeon({ seed, width: 48, height: 48, depth: 4, roomSize: 0.7, loopChance, connect: true })
}

/** Run the explorer's rule on the graph alone. True if it ends at the exit. */
function explore(dungeon: Dungeon, level: Level): boolean {
    const errand: Errand = { kind: 'done', index: -1 }
    const steps = new Int32Array(dungeon.rooms.length)
    const closed = new Uint8Array(dungeon.corridors.length)
    let room = ENTRANCE
    let held = 0
    let opened = 0
    for (let errands = 0; errands < 2 * level.lockCount + 2; errands++) {
        nextErrand(dungeon, level, room, held, opened, steps, closed, errand)
        if (errand.kind === 'key') {
            held |= 1 << errand.index
            room = level.keyRoom[errand.index] ?? ENTRANCE
        } else if (errand.kind === 'door') {
            opened |= 1 << errand.index
            room = dungeon.corridors[level.lockCorridor[errand.index] ?? 0]?.a ?? ENTRANCE
        } else {
            return errand.kind !== 'stuck'
        }
    }
    return false
}

test("the explorer's rule finishes exactly the dungeons the solver says can be finished", () => {
    let stuck = 0
    for (let seed = 1; seed <= 400; seed++) {
        const dungeon = dungeonOf(seed, 0.25)
        for (const keysInOrder of [true, false]) {
            const level = designLevel(dungeon, { seed, ...RULES, keysInOrder })
            const finishable = solve(dungeon, level).finishable
            assert.equal(explore(dungeon, level), finishable, `seed ${seed}`)
            stuck += finishable ? 0 : 1
        }
    }
    assert.ok(stuck > 200, `${stuck} were stuck`)
})

test('walking the tiles, the explorer fetches every key, opens every door and stands at the exit', () => {
    const explorer = new Explorer(48, 48)
    for (let seed = 1; seed <= 60; seed++) {
        const dungeon = dungeonOf(seed, 0.25)
        const level = designLevel(dungeon, { seed, ...RULES })
        explorer.enter(dungeon, level)
        for (let ticks = 0; ticks < 4000 && !explorer.resting; ticks++) {
            explorer.walk(0.35)
        }
        assert.equal(explorer.errand.kind, 'done', `seed ${seed}`)
        assert.equal(explorer.held, (1 << level.lockCount) - 1)
        assert.equal(explorer.opened, (1 << level.lockCount) - 1)
        assert.ok(explorer.walked > 10 && explorer.walked < 1200, `seed ${seed}: ${explorer.walked} tiles`)
    }
})

test('with keys anywhere the explorer stops at a door, with the exit never reached', () => {
    const explorer = new Explorer(48, 48)
    let stopped = 0
    for (let seed = 1; seed <= 60; seed++) {
        const dungeon = dungeonOf(seed, 0.25)
        const level = designLevel(dungeon, { seed, ...RULES, keysInOrder: false })
        explorer.enter(dungeon, level)
        for (let ticks = 0; ticks < 4000 && !explorer.resting; ticks++) {
            explorer.walk(0.35)
        }
        assert.equal(explorer.errand.kind === 'done', solve(dungeon, level).finishable, `seed ${seed}`)
        stopped += explorer.errand.kind === 'stuck' ? 1 : 0
    }
    assert.ok(stopped > 25, `${stopped} of 60 stopped`)
})
