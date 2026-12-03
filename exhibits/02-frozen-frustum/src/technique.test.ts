import assert from 'node:assert/strict'
import { test } from 'node:test'

import { extractPlanes, lookAt, mat4, multiply, perspective } from '@cutaway/core'

import { FLAG_FALSE_POSITIVE, SLOT_INDEX_MASK, cullRange, flagFalsePositives } from './technique.ts'
import type { CullBounds } from './technique.ts'

/** A camera at the origin looking down -Z: 90 degree field of view, square, near 1, far 100. */
function camera(clipZeroToOne: boolean): { planes: Float32Array; viewProjection: Float32Array } {
    const projection = perspective(mat4(), Math.PI / 2, 1, 1, 100, clipZeroToOne)
    const view = lookAt(mat4(), 0, 0, 0, 0, 0, -1)
    const viewProjection = multiply(mat4(), projection, view)
    return {
        planes: extractPlanes(viewProjection, clipZeroToOne, new Float32Array(24)),
        viewProjection,
    }
}

/** A 21 x 21 grid of unit boxes on the plane y = 0, spaced 10 apart, centered on the origin. */
function gridBounds(): CullBounds & { count: number } {
    const side = 21
    const count = side * side
    const center = new Float32Array(count * 3)
    const radius = new Float32Array(count).fill(Math.hypot(1, 1, 1))
    const half = new Float32Array(count * 3).fill(1)
    for (let i = 0; i < count; i++) {
        center[i * 3] = ((i % side) - 10) * 10
        center[i * 3 + 2] = (Math.floor(i / side) - 10) * 10
    }
    return { count, center, radius, half }
}

test('the loop partitions every index into kept or rejected', () => {
    const bounds = gridBounds()
    const { planes } = camera(true)
    const slots = new Uint32Array(bounds.count)
    const kept = cullRange(planes, bounds, false, 0, bounds.count, slots, 0, bounds.count)
    assert.ok(kept > 0 && kept < bounds.count)
    const seen = new Set(slots)
    assert.equal(seen.size, bounds.count, 'every object appears exactly once')
    // Survivors are in front of the camera (negative z), give or take a radius.
    for (let s = 0; s < kept; s++) {
        assert.ok(bounds.center[slots[s]! * 3 + 2]! < 2)
    }
})

test('looking down -Z over the grid keeps the expected wedge', () => {
    const bounds = gridBounds()
    const { planes } = camera(true)
    const slots = new Uint32Array(bounds.count)
    // Rows z = -10k for k = 1..10 lie between near and far. A 90 degree frustum is as wide
    // as it is deep, so row k holds the 2k + 1 centers with |x| <= 10k; the next box out is
    // 10 further and a unit box cannot reach back. That is 120. One more: the box at the
    // origin, whose front face reaches z = -1 and so just touches the near plane.
    const expected = 121
    assert.equal(cullRange(planes, bounds, true, 0, bounds.count, slots, 0, bounds.count), expected)
})

test('ranges write where they are told and return their own count', () => {
    const bounds = gridBounds()
    const { planes } = camera(true)
    const slots = new Uint32Array(bounds.count).fill(0xffffffff)
    const half = Math.floor(bounds.count / 2)
    const a = cullRange(planes, bounds, true, 0, half, slots, 0, bounds.count)
    const b = cullRange(planes, bounds, true, half, bounds.count, slots, a, bounds.count - (half - a))
    assert.equal(a + b, 121)
    assert.equal(new Set(slots).size, bounds.count)
})

test('false positives are flagged, counted, and still name their object', () => {
    const bounds = gridBounds()
    // Fat spheres, thin boxes: plenty of sphere-only survivors.
    bounds.radius.fill(8)
    const { planes } = camera(true)
    const slots = new Uint32Array(bounds.count)
    const kept = cullRange(planes, bounds, false, 0, bounds.count, slots, 0, bounds.count)
    const byBox = cullRange(planes, bounds, true, 0, bounds.count, new Uint32Array(bounds.count), 0, bounds.count)
    const flagged = flagFalsePositives(planes, bounds, slots, 0, kept)
    assert.equal(flagged, kept - byBox)
    assert.ok(flagged > 0)
    let seenFlags = 0
    for (let s = 0; s < kept; s++) {
        if ((slots[s]! & FLAG_FALSE_POSITIVE) !== 0) {
            seenFlags += 1
        }
        assert.ok((slots[s]! & SLOT_INDEX_MASK) < bounds.count)
    }
    assert.equal(seenFlags, flagged)
})
