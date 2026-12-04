import assert from 'node:assert/strict'
import { test } from 'node:test'

import { cubeCellAreas, cubeSpherePoint, gridLine, latLongCellAreas, latLongPoint } from './cube-sphere.ts'

const N = 48

/** Every grid point on the border of a face, as text keyed by its exact coordinates. */
function borderPoints(face: number, n: number, even: boolean): Set<string> {
    const point = new Float64Array(3)
    const keys = new Set<string>()
    for (let k = 0; k <= n; k++) {
        for (const [i, j] of [
            [k, 0],
            [k, n],
            [0, k],
            [n, k],
        ] as const) {
            cubeSpherePoint(face, i, j, n, even, point, 0)
            keys.add(point.join(','))
        }
    }
    return keys
}

for (const even of [false, true]) {
    const name = even ? 'lines spaced by angle' : 'lines spaced by distance'

    test(`${name}: every point is on the unit sphere, and the six faces cover it once`, () => {
        const point = new Float64Array(3)
        const seen = new Set<string>()
        for (let face = 0; face < 6; face++) {
            for (let j = 0; j <= N; j++) {
                for (let i = 0; i <= N; i++) {
                    cubeSpherePoint(face, i, j, N, even, point, 0)
                    assert.ok(Math.abs(Math.hypot(...point) - 1) < 1e-12)
                    seen.add(point.join(','))
                }
            }
        }
        // 6 faces of 49 by 49 points, less what they share: 12 edges of 47 inner points, counted twice, and
        // 8 corners, counted three times. What is left is a closed surface's count: 6 n squared plus 2.
        assert.equal(seen.size, 6 * N * N + 2)
    })

    test(`${name}: no seam, because a point on an edge is the same point from both faces, to the bit`, () => {
        // Every border point of every face is on the border of exactly one other face (two, at a corner).
        const borders = [0, 1, 2, 3, 4, 5].map((face) => borderPoints(face, N, even))
        for (const [face, border] of borders.entries()) {
            for (const key of border) {
                const others = borders.filter((other, index) => index !== face && other.has(key)).length
                assert.ok(others === 1 || others === 2, `face ${face}: ${key} is on ${others} other faces`)
            }
        }
    })
}

test('grid lines: the ends are exact either way, and the even spacing is by angle', () => {
    assert.equal(gridLine(1, true), 1)
    assert.equal(gridLine(-1, true), -1)
    assert.equal(gridLine(0, true), 0)
    assert.equal(gridLine(0.5, false), 0.5)
    // Half way along by angle is 22.5 degrees from the middle of the face.
    assert.ok(Math.abs(Math.atan(gridLine(0.5, true)) - Math.PI / 8) < 1e-12)
    assert.equal(gridLine(-0.5, true), -gridLine(0.5, true))
})

test('the area measure: each mapping stays inside the bound measured for it', () => {
    const areas = new Float32Array(N * N)
    const plain = cubeCellAreas(N, false, areas)
    // Lines spaced by distance: the middle cell is about five times a corner cell. The limit for a fine grid is
    // the cube root of 27, squared and rooted: 3 times the square root of 3, 5.196.
    assert.ok(plain.ratio > 4.9 && plain.ratio < 5.2, `plain ${plain.ratio}`)
    const even = cubeCellAreas(N, true, areas)
    // Lines spaced by angle: the square root of 2 in the limit.
    assert.ok(even.ratio > 1.38 && even.ratio < 1.42, `even ${even.ratio}`)
    // Either way the cells add up to the sphere: 4 pi, less the little that flat cells cut off a curved surface.
    let sum = 0
    for (const area of areas) {
        sum += area
    }
    assert.ok(Math.abs(sum * 6 - 4 * Math.PI) < 0.01, `total ${sum * 6}`)
    assert.equal(even.cells, 6 * N * N)

    // The flat map, with exactly as many cells (192 by 72 is 6 times 48 squared): a row at a pole against a row
    // at the equator. It grows with the number of rows, without limit; the cube's two ratios do not.
    const rows = new Float32Array(72)
    const flat = latLongCellAreas(192, 72, rows)
    assert.equal(flat.cells, even.cells)
    assert.ok(flat.ratio > 44 && flat.ratio < 47, `lat-long ${flat.ratio}`)
    assert.ok(latLongCellAreas(192, 144, new Float32Array(144)).ratio > flat.ratio * 1.9)
})

/** How far apart two points are. */
function apart(a: Float64Array, b: Float64Array): number {
    const [ax = 0, ay = 0, az = 0] = a
    const [bx = 0, by = 0, bz = 0] = b
    return Math.hypot(ax - bx, ay - by, az - bz)
}

test('the flat map: its two edges are one meridian, and a pole is one point for a whole row', () => {
    const a = new Float64Array(3)
    const b = new Float64Array(3)
    latLongPoint(0, 20, 192, 96, a, 0)
    latLongPoint(192, 20, 192, 96, b, 0)
    assert.ok(apart(a, b) < 1e-12)
    latLongPoint(17, 96, 192, 96, a, 0)
    latLongPoint(101, 96, 192, 96, b, 0)
    assert.ok(apart(a, b) < 1e-12)
    assert.ok(Math.abs((a[1] ?? 0) - 1) < 1e-12)
})
