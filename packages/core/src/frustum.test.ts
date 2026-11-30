import assert from 'node:assert/strict'
import { test } from 'node:test'

import { boxInFrustum, extractPlanes, sphereInFrustum } from './frustum.ts'
import { lookAt, mat4, multiply, perspective } from './mat4.ts'
import { createRng } from './rng.ts'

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
    const cx = (m[0] ?? 0) * x + (m[4] ?? 0) * y + (m[8] ?? 0) * z + (m[12] ?? 0)
    const cy = (m[1] ?? 0) * x + (m[5] ?? 0) * y + (m[9] ?? 0) * z + (m[13] ?? 0)
    const cz = (m[2] ?? 0) * x + (m[6] ?? 0) * y + (m[10] ?? 0) * z + (m[14] ?? 0)
    const cw = (m[3] ?? 0) * x + (m[7] ?? 0) * y + (m[11] ?? 0) * z + (m[15] ?? 0)
    const nearOk = zeroToOne ? cz >= 0 : cz >= -cw
    return Math.abs(cx) <= cw && Math.abs(cy) <= cw && nearOk && cz <= cw
}

for (const zeroToOne of [true, false]) {
    const name = zeroToOne ? 'WebGPU depth' : 'WebGL depth'

    test(`${name}: planes are unit length and face inward`, () => {
        const { planes } = camera(zeroToOne)
        for (let p = 0; p < 24; p += 4) {
            assert.ok(Math.abs(Math.hypot(planes[p] ?? 0, planes[p + 1] ?? 0, planes[p + 2] ?? 0) - 1) < 1e-5)
            // A point well inside the frustum is in front of every plane.
            assert.ok((planes[p + 2] ?? 0) * -50 + (planes[p + 3] ?? 0) > 0)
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
