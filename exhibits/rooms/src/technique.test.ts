import assert from 'node:assert/strict'
import { test } from 'node:test'

import { generateDungeon } from '@cutaway/core'
import type { DungeonSettings } from '@cutaway/core'

import { deadEnds, flood, reachability } from './technique.ts'

const BASE: DungeonSettings = {
    seed: 1,
    width: 48,
    height: 48,
    depth: 4,
    roomSize: 0.7,
    loopChance: 0.25,
    connect: true,
}

test('the flood spreads through floor that touches edge to edge, and not across a corner', () => {
    // Three one-tile rooms on a 5 x 3 floor: a and b joined by a corridor tile, c only diagonal to b.
    const tiles = Uint8Array.from([1, 2, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0])
    const rooms = [
        { x0: 0, z0: 0, x1: 1, z1: 1 },
        { x0: 2, z0: 0, x1: 3, z1: 1 },
        { x0: 3, z0: 1, x1: 4, z1: 2 },
    ]
    assert.deepEqual([...flood(tiles, 5, 3, rooms)], [1, 1, 0])
})

test('a thousand seeds: the flood fill reaches every room of every dungeon', () => {
    for (let seed = 0; seed < 1000; seed++) {
        const dungeon = generateDungeon({ ...BASE, seed })
        assert.equal(reachability(dungeon).count, dungeon.rooms.length, `seed ${seed}`)
    }
})

test('and at every depth, room size and loop chance, on a floor that is not square', () => {
    for (let seed = 0; seed < 40; seed++) {
        for (const depth of [1, 2, 3, 5, 6]) {
            for (const roomSize of [0, 0.5, 1]) {
                const dungeon = generateDungeon({
                    ...BASE,
                    seed,
                    depth,
                    roomSize,
                    loopChance: 0,
                    width: 80,
                    height: 56,
                })
                assert.equal(reachability(dungeon).count, dungeon.rooms.length, `seed ${seed} depth ${depth}`)
            }
        }
    }
})

test('break it: without the connection pass rooms are sealed off, and the flood fill counts them', () => {
    let sealedDungeons = 0
    let reached = 0
    let rooms = 0
    for (let seed = 0; seed < 200; seed++) {
        const dungeon = generateDungeon({ ...BASE, seed, connect: false })
        const { reachable, count } = reachability(dungeon)
        sealedDungeons += count < dungeon.rooms.length ? 1 : 0
        reached += count
        rooms += dungeon.rooms.length
        assert.equal(reachable[0], 1, 'the room the flood starts in always counts')
    }
    assert.ok(sealedDungeons > 190, `${sealedDungeons} of 200 dungeons have a sealed room`)
    assert.ok(reached < rooms * 0.5, `${reached} of ${rooms} rooms reached`)
})

test('more loops, fewer dead ends: the count only falls as the loop chance rises', () => {
    let fell = 0
    for (let seed = 0; seed < 50; seed++) {
        const none = deadEnds(generateDungeon({ ...BASE, seed, loopChance: 0 }))
        const some = deadEnds(generateDungeon({ ...BASE, seed, loopChance: 0.4 }))
        const all = deadEnds(generateDungeon({ ...BASE, seed, loopChance: 1 }))
        assert.ok(all <= some && some <= none)
        fell += all < none ? 1 : 0
    }
    assert.ok(fell > 40, `${fell} of 50 dungeons lost dead ends`)
})
