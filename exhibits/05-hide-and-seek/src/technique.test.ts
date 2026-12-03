import assert from 'node:assert/strict'
import { test } from 'node:test'

import { buildPyramid, lookAt, mat4, multiply, perspective } from '@cutaway/core'

import {
    BLOCK_M,
    BLOCKS_PER_SIDE,
    BUILDING_M,
    LANES,
    cityLayout,
    isOccluded,
    levelsFor,
    projectSphere,
    pyramidLevelFor,
    scatterCity,
} from './technique.ts'
import type { ScreenRect } from './technique.ts'

const W = 320
const H = 180
const NEAR = 0.5
const FAR = 200

/** A camera at the origin looking down -z. */
function viewProjection(): Float32Array {
    const projection = perspective(mat4(), Math.PI / 3, W / H, NEAR, FAR, true)
    const view = lookAt(mat4(), 0, 0, 0, 0, 0, -1)
    return multiply(mat4(), projection, view)
}

/** WebGPU depth of a point straight ahead at distance d. */
function depthAt(d: number): number {
    return (FAR * (d - NEAR)) / (d * (FAR - NEAR))
}

/** A depth image: a wall 20 m away over the left half of the screen, nothing on the right. */
function wallOnTheLeft(): Float32Array {
    const image = new Float32Array(W * H)
    for (let i = 0; i < image.length; i++) {
        image[i] = i % W < W / 2 ? depthAt(20) : 1
    }
    return image
}

const rect: ScreenRect = { minX: 0, minY: 0, maxX: 0, maxY: 0, nearest: 0 }

function hidden(x: number, y: number, z: number, r: number): boolean {
    const m = viewProjection()
    const pyramid = buildPyramid(wallOnTheLeft(), W, H)
    if (!projectSphere(m, x, y, z, r, W, H, rect)) {
        return false
    }
    return isOccluded(pyramid, levelsFor(W, H), rect)
}

test('a sphere behind the wall is hidden, and one in front of it is not', () => {
    // 50 m away, well inside the left half.
    assert.equal(hidden(-20, 0, -50, 1), true)
    // 10 m away, in front of the wall.
    assert.equal(hidden(-4, 0, -10, 1), false)
})

test('a sphere that pokes past the edge of the wall is not hidden', () => {
    // Behind the wall's depth, but straddling the middle of the screen, where nothing was drawn.
    assert.equal(hidden(0, 0, -50, 2), false)
    // On the right, where the screen is empty, at any distance.
    assert.equal(hidden(20, 0, -50, 1), false)
})

test('a sphere that crosses the near plane is never hidden', () => {
    const m = viewProjection()
    assert.equal(projectSphere(m, -1, 0, -0.3, 1, W, H, rect), false)
    assert.equal(hidden(-1, 0, -0.3, 1), false)
})

test('the chosen level covers the rectangle in at most two texels each way', () => {
    const levels = levelsFor(W, H)
    for (const span of [0.5, 1, 3, 4, 5, 17, 64, 100, 319]) {
        for (const start of [0, 1, 7, 31.5]) {
            const r: ScreenRect = { minX: start, minY: 0, maxX: Math.min(W - 1, start + span), maxY: 0, nearest: 0 }
            const k = pyramidLevelFor(r, levels.length)
            const size = 2 ** (k + 1)
            const touched = Math.floor(r.maxX / size) - Math.floor(r.minX / size) + 1
            assert.ok(touched <= 2, `span ${span} from ${start}: level ${k} touches ${touched} texels`)
        }
    }
})

test('the city is the same for the same seed, and no prop stands in a building', () => {
    const { total, buildings, halfM } = cityLayout()
    const props = [
        { centerY: 0.09, radius: 0.15, scale: 8 },
        { centerY: 0.19, radius: 0.22, scale: 8 },
    ]
    const make = (seed: number) => {
        const spheres = new Float32Array(total * LANES)
        const transforms = new Float32Array(total * LANES)
        scatterCity(seed, props, spheres, transforms)
        return transforms
    }
    const a = make(1)
    assert.deepEqual(make(1), a)
    assert.notDeepEqual(make(2), a)
    for (let i = buildings; i < total; i++) {
        const x = a[i * LANES]! + halfM
        const z = a[i * LANES + 1]! + halfM
        const u = (x % BLOCK_M) - BLOCK_M / 2
        const v = (z % BLOCK_M) - BLOCK_M / 2
        const inside = Math.abs(u) < BUILDING_M / 2 && Math.abs(v) < BUILDING_M / 2
        assert.ok(!inside, `prop ${i} at ${u.toFixed(2)}, ${v.toFixed(2)} in its block is inside the building`)
        // The middle two meters either side of every street's center line stay clear.
        const toStreet = Math.min(BLOCK_M / 2 - Math.abs(u), BLOCK_M / 2 - Math.abs(v))
        assert.ok(toStreet >= 2, `prop ${i} stands ${toStreet.toFixed(2)} m from the middle of the street`)
        assert.ok(x >= 0 && x <= BLOCKS_PER_SIDE * BLOCK_M && z >= 0 && z <= BLOCKS_PER_SIDE * BLOCK_M)
    }
})
