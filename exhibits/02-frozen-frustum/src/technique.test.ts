import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createRng, lookAt, mat4, multiply, perspective } from '@cutaway/core'

import {
    FLAG_FALSE_POSITIVE,
    SLOT_INDEX_MASK,
    boxInFrustum,
    cullRange,
    extractPlanes,
    flagFalsePositives,
    sphereInFrustum,
} from './technique.ts'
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

/** The reference answer: transform a point and apply the clip-space rule directly. */
function pointInClip(m: Float32Array, x: number, y: number, z: number, zeroToOne: boolean): boolean {
    const cx = m[0]! * x + m[4]! * y + m[8]! * z + m[12]!
    const cy = m[1]! * x + m[5]! * y + m[9]! * z + m[13]!
    const cz = m[2]! * x + m[6]! * y + m[10]! * z + m[14]!
    const cw = m[3]! * x + m[7]! * y + m[11]! * z + m[15]!
    const nearOk = zeroToOne ? cz >= 0 : cz >= -cw
    return Math.abs(cx) <= cw && Math.abs(cy) <= cw && nearOk && cz <= cw
}

for (const zeroToOne of [true, false]) {
    const name = zeroToOne ? 'WebGPU depth' : 'WebGL depth'

    test(`${name}: planes are unit length and face inward`, () => {
        const { planes } = camera(zeroToOne)
        for (let p = 0; p < 24; p += 4) {
            assert.ok(Math.abs(Math.hypot(planes[p]!, planes[p + 1]!, planes[p + 2]!) - 1) < 1e-5)
            // A point well inside the frustum is in front of every plane.
            assert.ok(planes[p + 2]! * -50 + planes[p + 3]! > 0)
        }
    })

    test(`${name}: near and far planes sit where the camera says`, () => {
        const { planes } = camera(zeroToOne)
        assert.ok(sphereInFrustum(planes, 0, 0, -1.01, 0))
        assert.ok(!sphereInFrustum(planes, 0, 0, -0.99, 0))
        assert.ok(sphereInFrustum(planes, 0, 0, -99.9, 0))
        assert.ok(!sphereInFrustum(planes, 0, 0, -100.1, 0))
    })

    test(`${name}: a point test agrees with clip space on 20,000 random points`, () => {
        const { planes, viewProjection } = camera(zeroToOne)
        const rng = createRng(11)
        let inside = 0
        for (let i = 0; i < 20_000; i++) {
            const x = rng.range(-150, 150)
            const y = rng.range(-150, 150)
            const z = rng.range(-150, 50)
            const expected = pointInClip(viewProjection, x, y, z, zeroToOne)
            assert.equal(sphereInFrustum(planes, x, y, z, 0), expected, `point ${x}, ${y}, ${z}`)
            assert.equal(boxInFrustum(planes, x, y, z, 0, 0, 0), expected)
            if (expected) {
                inside += 1
            }
        }
        assert.ok(inside > 500, 'the sample actually exercises the inside')
    })
}

test('a sphere is kept while any of it crosses a plane', () => {
    const { planes } = camera(true)
    // At z = -10 the 90 degree frustum's right edge is at x = 10.
    assert.ok(sphereInFrustum(planes, 11, 0, -10, 1))
    assert.ok(!sphereInFrustum(planes, 12, 0, -10, 1))
    assert.ok(sphereInFrustum(planes, 12, 0, -10, 1.5))
})

test('conservative: nothing with its centre in view is ever rejected', () => {
    const { planes, viewProjection } = camera(true)
    const rng = createRng(5)
    for (let i = 0; i < 5000; i++) {
        const x = rng.range(-60, 60)
        const y = rng.range(-60, 60)
        const z = rng.range(-110, 5)
        if (!pointInClip(viewProjection, x, y, z, true)) {
            continue
        }
        assert.ok(sphereInFrustum(planes, x, y, z, rng.range(0, 5)))
        assert.ok(boxInFrustum(planes, x, y, z, rng.range(0, 5), rng.range(0, 5), rng.range(0, 5)))
    }
})

test('a box is never looser than the sphere around it', () => {
    const { planes } = camera(true)
    const rng = createRng(8)
    let tighter = 0
    for (let i = 0; i < 20_000; i++) {
        const x = rng.range(-80, 80)
        const y = rng.range(-80, 80)
        const z = rng.range(-120, 20)
        const hx = rng.range(0.2, 4)
        const hy = rng.range(0.2, 4)
        const hz = rng.range(0.2, 4)
        const box = boxInFrustum(planes, x, y, z, hx, hy, hz)
        const sphere = sphereInFrustum(planes, x, y, z, Math.hypot(hx, hy, hz))
        if (box) {
            assert.ok(sphere, 'box visible implies its bounding sphere is visible')
        }
        if (sphere && !box) {
            tighter += 1
        }
    }
    assert.ok(tighter > 0, 'and the box rejects some that the sphere kept')
})

/** A 21 x 21 grid of unit boxes on the plane y = 0, spaced 10 apart, centred on the origin. */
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
    // as it is deep, so row k holds the 2k + 1 centres with |x| <= 10k; the next box out is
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
