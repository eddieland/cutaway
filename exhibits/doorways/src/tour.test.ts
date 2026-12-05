import assert from 'node:assert/strict'
import { test } from 'node:test'

import { SOLID, createRng, generateDungeon } from '@cutaway/core'

import { TourWalker, planTour } from './tour.ts'

const dungeon = generateDungeon({
    seed: 1,
    width: 80,
    height: 80,
    depth: 6,
    roomSize: 0.7,
    loopChance: 0.6,
    connect: true,
})

function onFloor(x: number, z: number): boolean {
    const tileX = Math.floor(x + dungeon.width / 2)
    const tileZ = Math.floor(z + dungeon.height / 2)
    return dungeon.tiles[tileZ * dungeon.width + tileX] !== SOLID
}

test('the tour is the same for the same seed and visits most of the dungeon', () => {
    const a = planTour(dungeon, createRng(1), 300)
    const b = planTour(dungeon, createRng(1), 300)
    assert.deepEqual(a.x, b.x)
    assert.equal(a.count, 1 + 300 * 3)
    const seen = new Set<string>()
    for (let i = 0; i < a.count; i += 3) {
        seen.add(`${a.x[i]},${a.z[i]}`)
    }
    assert.ok(seen.size > dungeon.rooms.length * 0.9, `${seen.size} of ${dungeon.rooms.length} rooms`)
})

test('a walker following the tour never leaves the floor', () => {
    const walker = new TourWalker(planTour(dungeon, createRng(1), 120))
    let moved = 0
    for (let tick = 0; tick < 40_000; tick++) {
        const beforeX = walker.x
        const beforeZ = walker.z
        walker.step(1 / 60)
        moved += Math.hypot(walker.x - beforeX, walker.z - beforeZ)
        assert.ok(onFloor(walker.x, walker.z), `tick ${tick}: (${walker.x}, ${walker.z}) is in a wall`)
        // And keeps a body's width from the walls: the legs run down the middle of doorways and corridors.
        assert.ok(onFloor(walker.x + 0.2, walker.z) && onFloor(walker.x - 0.2, walker.z))
        assert.ok(onFloor(walker.x, walker.z + 0.2) && onFloor(walker.x, walker.z - 0.2))
    }
    assert.ok(moved > 600, `walked ${moved} m in eleven minutes`)
})
