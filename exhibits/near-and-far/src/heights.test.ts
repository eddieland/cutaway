import assert from 'node:assert/strict'
import { test } from 'node:test'

import { HEIGHT_STEPS, NORMAL_SCALE, NORMAL_ZERO, heightTexturePerMeter, packHeights } from './heights.ts'
import type { HeightTexels } from './heights.ts'

const SIDE = 8
const CELL_M = 0.5

/** A square grid of vertices as the bake stores an island: centered on the origin, row by row. */
function grid(height: (x: number, z: number) => number): Float32Array {
    const row = SIDE + 1
    const positions = new Float32Array(row * row * 3)
    for (let j = 0; j < row; j++) {
        for (let i = 0; i < row; i++) {
            const x = (i - SIDE / 2) * CELL_M
            const z = (j - SIDE / 2) * CELL_M
            positions.set([x, height(x, z), z], (j * row + i) * 3)
        }
    }
    return positions
}

/** A texel's four bytes, as the shader gets them after filtering: each a number from 0 to 255. */
function texel(packed: HeightTexels, i: number, j: number): [number, number, number, number] {
    const at = (j * packed.widthPx + i) * 4
    const { texels } = packed
    return [texels[at] ?? 0, texels[at + 1] ?? 0, texels[at + 2] ?? 0, texels[at + 3] ?? 0]
}

/** The shader's arithmetic for a height, from the two bytes that hold it. */
function heightM(packed: HeightTexels, high: number, low: number): number {
    return packed.lowM + ((high * 256 + low) / HEIGHT_STEPS) * packed.rangeM
}

test('level ground faces straight up, and is the lowest height there is', () => {
    const packed = packHeights(
        grid(() => 2),
        SIDE,
    )
    assert.equal(packed.widthPx, SIDE + 1)
    assert.equal(packed.texels.length, (SIDE + 1) ** 2 * 4)
    assert.equal(packed.lowM, 2)
    for (let j = 0; j <= SIDE; j++) {
        for (let i = 0; i <= SIDE; i++) {
            assert.deepEqual(texel(packed, i, j), [NORMAL_ZERO, NORMAL_ZERO, 0, 0])
        }
    }
})

test('a height is sixteen bits over two bytes, from the lowest ground to the highest', () => {
    // Rising 3 m across the island along x, from 1 m: every column has its own height.
    const packed = packHeights(
        grid((x) => 2.5 + 0.75 * x),
        SIDE,
    )
    assert.equal(packed.lowM, 1)
    assert.equal(packed.rangeM, 3)
    const stepM = packed.rangeM / HEIGHT_STEPS
    for (let i = 0; i <= SIDE; i++) {
        const [, , high, low] = texel(packed, i, 3)
        assert.ok(Math.abs(heightM(packed, high, low) - (1 + (3 * i) / SIDE)) <= stepM / 2, `column ${i}`)
    }
    assert.deepEqual(texel(packed, 0, 0).slice(2), [0, 0])
    assert.deepEqual(texel(packed, SIDE, 0).slice(2), [255, 255])
})

test('blending two texels byte by byte blends their heights, across a change of the high byte too', () => {
    // 1 m of range in 65,535 steps: these two heights are steps 255 and 257, either side of a high byte.
    const packed = packHeights(
        grid((x, z) => {
            if (z < 0) {
                return x < 0 ? 0 : 1
            }
            return x < 0 ? 255 / HEIGHT_STEPS : 257 / HEIGHT_STEPS
        }),
        SIDE,
    )
    const a = texel(packed, 0, SIDE)
    const b = texel(packed, SIDE, SIDE)
    assert.deepEqual([a[2], a[3], b[2], b[3]], [0, 255, 1, 1])
    for (const t of [0, 0.25, 0.5, 0.9, 1]) {
        const high = a[2] * (1 - t) + b[2] * t
        const low = a[3] * (1 - t) + b[3] * t
        const blended = (255 * (1 - t) + 257 * t) / HEIGHT_STEPS
        assert.ok(Math.abs(heightM(packed, high, low) - blended) < 1e-9, `at ${t}`)
    }
})

test("a slope's normal leans away from the rise, and the shore has one too", () => {
    // Rising a meter a meter along x: the ground faces (-1, 1, 0) over the square root of two.
    const alongX = packHeights(
        grid((x) => x),
        SIDE,
    )
    const lean = Math.round(Math.SQRT1_2 * NORMAL_SCALE)
    for (const [i, j] of [
        [0, 0],
        [4, 4],
        [SIDE, 2],
    ] as const) {
        assert.deepEqual(texel(alongX, i, j).slice(0, 2), [NORMAL_ZERO - lean, NORMAL_ZERO], `vertex ${i}, ${j}`)
    }
    // Falling along z, half as steep: (0, 1, 0.5) over its length.
    const alongZ = packHeights(
        grid((_x, z) => -0.5 * z),
        SIDE,
    )
    const half = Math.round((0.5 / Math.hypot(1, 0.5)) * NORMAL_SCALE)
    assert.deepEqual(texel(alongZ, 4, 4).slice(0, 2), [NORMAL_ZERO, NORMAL_ZERO + half])
    assert.deepEqual(texel(alongZ, 4, SIDE).slice(0, 2), [NORMAL_ZERO, NORMAL_ZERO + half])
})

test('a vertex is the middle of its texel: the shore is half a texel in from the edge of the picture', () => {
    const sizeM = SIDE * CELL_M
    const texels = SIDE + 1
    // The shader's own arithmetic (island.tsl.ts): the center is the picture's, and the scale is this function's.
    const across = (meters: number): number => 0.5 + meters * heightTexturePerMeter(sizeM, SIDE)
    for (let i = 0; i <= SIDE; i++) {
        // Vertex i, as `grid` places it, lands on the middle of texel i.
        assert.ok(Math.abs(across((i - SIDE / 2) * CELL_M) - (i + 0.5) / texels) < 1e-12, `vertex ${i}`)
    }
    // The two shores: half a texel from the picture's edges, not on them.
    assert.ok(Math.abs(across(-sizeM / 2) - 0.5 / texels) < 1e-12)
    assert.ok(Math.abs(across(sizeM / 2) - (1 - 0.5 / texels)) < 1e-12)
})
