import assert from 'node:assert/strict'
import { test } from 'node:test'

import { buildBoxWorld, createRayHit, traceRay } from './box-tracer.ts'
import type { BoxWorld } from './box-tracer.ts'
import { createRng } from './rng.ts'
import { sphereDirections } from './sh.ts'

function world(boxes: number[][], loose: number[] = [], cellM = 2): BoxWorld {
    return buildBoxWorld({
        min: new Float32Array(boxes.flatMap((box) => box.slice(0, 3))),
        max: new Float32Array(boxes.flatMap((box) => box.slice(3, 6))),
        albedo: new Float32Array(boxes.length * 3).fill(0.5),
        groundAlbedo: [0.4, 0.4, 0.4],
        loose,
        cellM,
    })
}

const hit = createRayHit()

test('a ray meets the near face of a box, and the face looks back at it', () => {
    const w = world([[2, 0, -1, 4, 3, 1]])
    assert.ok(traceRay(w, 0, 1, 0, 1, 0, 0, Infinity, hit))
    assert.ok(Math.abs(hit.t - 2) < 1e-6)
    assert.equal(hit.box, 0)
    assert.deepEqual([hit.nx, hit.ny, hit.nz], [-1, 0, 0])
    assert.equal(hit.inside, false)
    // From above: the roof.
    assert.ok(traceRay(w, 3, 10, 0, 0, -1, 0, Infinity, hit))
    assert.ok(Math.abs(hit.t - 7) < 1e-6)
    assert.deepEqual([hit.nx, hit.ny, hit.nz], [0, 1, 0])
})

test('a ray that misses everything reaches the ground, or the sky', () => {
    const w = world([[2, 0, -1, 4, 3, 1]])
    assert.ok(traceRay(w, 0, 2, 5, 0.6, -0.8, 0, Infinity, hit))
    assert.equal(hit.box, -1)
    assert.ok(Math.abs(hit.t - 2.5) < 1e-6)
    assert.deepEqual([hit.nx, hit.ny, hit.nz], [0, 1, 0])
    assert.equal(traceRay(w, 0, 2, 5, 0, 1, 0, Infinity, hit), false)
    assert.equal(traceRay(w, 0, 5, 0, 1, 0, 0, Infinity, hit), false)
    // Nothing is found beyond the distance asked for.
    assert.equal(traceRay(w, 0, 1, 0, 1, 0, 0, 1.5, hit), false)
    assert.equal(hit.t, 1.5)
})

test('a ray that starts inside a box says so, and reports the way out', () => {
    const w = world([[2, 0, -1, 4, 3, 1]])
    assert.ok(traceRay(w, 3, 1, 0, 1, 0, 0, Infinity, hit))
    assert.equal(hit.inside, true)
    assert.ok(Math.abs(hit.t - 1) < 1e-6)
})

test('a loose box can be moved without rebuilding anything', () => {
    const w = world(
        [
            [2, 0, -1, 4, 3, 1],
            [-3, 0, -1, -2, 3, 1],
        ],
        [1],
    )
    assert.ok(traceRay(w, 0, 1, 0, -1, 0, 0, Infinity, hit))
    assert.equal(hit.box, 1)
    assert.ok(Math.abs(hit.t - 2) < 1e-6)
    w.min[3] = -9
    w.max[3] = -8
    assert.ok(traceRay(w, 0, 1, 0, -1, 0, 0, Infinity, hit))
    assert.ok(Math.abs(hit.t - 8) < 1e-6)
})

test('the grid finds what a search of every box finds: 300 boxes, 2,000 rays', () => {
    const rng = createRng(7)
    const boxes: number[][] = []
    for (let i = 0; i < 300; i++) {
        const x = rng.range(-30, 30)
        const z = rng.range(-30, 30)
        boxes.push([x, 0, z, x + rng.range(0.3, 4), rng.range(0.5, 6), z + rng.range(0.3, 4)])
    }
    const gridded = world(boxes)
    // Every box loose is a plain search of them all.
    const searched = world(
        boxes,
        boxes.map((_, i) => i),
    )
    const directions = sphereDirections(2000)
    const expected = createRayHit()
    let hits = 0
    for (let i = 0; i < 2000; i++) {
        // Origins inside the town, outside it, and above it.
        const ox = rng.range(-40, 40)
        const oy = rng.range(0.1, 8)
        const oz = rng.range(-40, 40)
        const dx = directions[i * 3] ?? 0
        const dy = directions[i * 3 + 1] ?? 0
        const dz = directions[i * 3 + 2] ?? 0
        const found = traceRay(gridded, ox, oy, oz, dx, dy, dz, Infinity, hit)
        assert.equal(found, traceRay(searched, ox, oy, oz, dx, dy, dz, Infinity, expected), `ray ${i}`)
        if (found) {
            hits += 1
            assert.ok(Math.abs(hit.t - expected.t) < 1e-4, `ray ${i}: ${hit.t} against ${expected.t}`)
            assert.equal(hit.inside, expected.inside)
        }
    }
    assert.ok(hits > 1000)
})
