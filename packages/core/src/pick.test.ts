import assert from 'node:assert/strict'
import { test } from 'node:test'

import { pickBlock } from './pick.ts'
import type { BlockHit } from './pick.ts'

function hit(): BlockHit {
    return { x: 0, y: 0, z: 0, beforeX: 0, beforeY: 0, beforeZ: 0 }
}

/** One column of blocks standing at x = 7, z = 0. */
const pillar = (x: number, y: number, z: number): boolean => x === 7 && z === 0 && y >= 10 && y < 30

/** Flat ground: everything below y = 10 is solid. */
const ground = (_x: number, y: number): boolean => y < 10

test('a ray straight down lands on the top block and names the air above it', () => {
    const out = hit()
    assert.ok(pickBlock(4.5, 30, -7.5, 0, -1, 0, 100, ground, out))
    assert.deepEqual(out, { x: 4, y: 9, z: -8, beforeX: 4, beforeY: 10, beforeZ: -8 })
})

test('a slanted ray hits the block under where it crosses the surface', () => {
    const out = hit()
    // From (0.5, 20, 0.5) heading +x and down at 45 degrees: it reaches y = 10 at x = 10.5.
    assert.ok(pickBlock(0.5, 20, 0.5, 1, -1, 0, 100, ground, out))
    assert.deepEqual([out.x, out.y, out.z], [10, 9, 0])
    assert.equal(out.beforeY, 10)
})

test('no block the ray touches is skipped: a one-block pillar in its path stops it', () => {
    const out = hit()
    assert.ok(pickBlock(0.5, 15.5, 0.5, 1, 0, 0, 100, pillar, out))
    assert.deepEqual([out.x, out.y, out.z, out.beforeX], [7, 15, 0, 6])
    // The same ray one block to the side sails past.
    assert.ok(!pickBlock(0.5, 15.5, 1.5, 1, 0, 0, 100, pillar, out))
})

test('nothing within reach is no hit', () => {
    assert.ok(!pickBlock(0.5, 30, 0.5, 0, -1, 0, 5, ground, hit()))
    assert.ok(!pickBlock(0.5, 30, 0.5, 0, 1, 0, 500, ground, hit()))
})
