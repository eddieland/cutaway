import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    DEPTH_FLOATS,
    DEPTH_REACH,
    DEPTH_SIDE,
    DEPTH_TEXELS,
    NORMAL_BIAS,
    chanceSeen,
    createProbeBlend,
    createProbeGrid,
    octDecode,
    octEncode,
    octWrap,
    probeDepth,
    probeIndex,
    probePosition,
    sampleProbes,
} from './probe-grid.ts'
import type { ProbeGrid } from './probe-grid.ts'
import { SH_FLOATS, SH_Y0, sphereDirections } from './sh.ts'

/** A grid whose probes all see to the horizon. */
function openGrid(nx: number, ny: number, nz: number, spacingM = 2): ProbeGrid {
    const grid = createProbeGrid({ nx, ny, nz, originX: 0, originY: 0, originZ: 0, spacingM })
    const far = DEPTH_REACH * spacingM
    for (let i = 0; i < grid.count * DEPTH_TEXELS; i++) {
        grid.depth[i * 2] = far
        grid.depth[i * 2 + 1] = far * far
    }
    return grid
}

/** Give a probe even light from every side, so that it lights any normal by `irradiance`. */
function setEven(grid: ProbeGrid, index: number, irradiance: number): void {
    const coefficient = irradiance / (Math.PI * SH_Y0)
    grid.sh.fill(coefficient, index * SH_FLOATS, index * SH_FLOATS + 3)
}

const out = new Float32Array(3)

test('probes are numbered along x, then y, then z, and stand a spacing apart', () => {
    const grid = createProbeGrid({ nx: 3, ny: 4, nz: 5, originX: 1, originY: 2, originZ: 3, spacingM: 0.5 })
    assert.equal(grid.count, 60)
    assert.equal(probeIndex(grid, 2, 3, 4), 59)
    const at = new Float32Array(3)
    probePosition(grid, probeIndex(grid, 2, 1, 3), at)
    assert.deepEqual([...at], [2, 2.5, 4.5])
})

test('a direction survives a trip through the octahedral square', () => {
    const directions = sphereDirections(500)
    const uv = new Float32Array(2)
    const back = new Float32Array(3)
    for (let i = 0; i < 500; i++) {
        const x = directions[i * 3] ?? 0
        const y = directions[i * 3 + 1] ?? 0
        const z = directions[i * 3 + 2] ?? 0
        octEncode(x, y, z, uv)
        assert.ok((uv[0] ?? -1) >= 0 && (uv[0] ?? 2) <= 1 && (uv[1] ?? -1) >= 0 && (uv[1] ?? 2) <= 1)
        octDecode(uv[0] ?? 0, uv[1] ?? 0, back)
        assert.ok(Math.hypot((back[0] ?? 0) - x, (back[1] ?? 0) - y, (back[2] ?? 0) - z) < 1e-5)
    }
})

test('across an edge of the square lies the same edge, mirrored', () => {
    const last = DEPTH_SIDE - 1
    assert.equal(octWrap(3, 4), 4 * DEPTH_SIDE + 3)
    assert.equal(octWrap(-1, 2), (last - 2) * DEPTH_SIDE)
    assert.equal(octWrap(5, DEPTH_SIDE), last * DEPTH_SIDE + (last - 5))
    assert.equal(octWrap(-1, -1), last * DEPTH_SIDE + last)
    // The texel across an edge really is the nearest direction on the other side of the fold.
    const inside = new Float32Array(3)
    const across = new Float32Array(3)
    for (let y = 0; y < DEPTH_SIDE; y++) {
        octDecode(0.5 / DEPTH_SIDE, (y + 0.5) / DEPTH_SIDE, inside)
        const wrapped = octWrap(-1, y)
        octDecode(
            ((wrapped % DEPTH_SIDE) + 0.5) / DEPTH_SIDE,
            (Math.floor(wrapped / DEPTH_SIDE) + 0.5) / DEPTH_SIDE,
            across,
        )
        const cosine =
            (inside[0] ?? 0) * (across[0] ?? 0) +
            (inside[1] ?? 0) * (across[1] ?? 0) +
            (inside[2] ?? 0) * (across[2] ?? 0)
        assert.ok(cosine > 0.7, `row ${y}: ${cosine}`)
    }
})

test('between probes that agree, every point gets what they hold', () => {
    const grid = openGrid(3, 3, 3)
    for (let i = 0; i < grid.count; i++) {
        setEven(grid, i, 0.8)
    }
    for (const visibility of [false, true]) {
        for (const [x, y, z] of [
            [0.1, 0.2, 0.3],
            [2, 2, 2],
            [3.7, 1.1, 0.4],
            // Outside the grid the nearest cell answers.
            [-5, 9, 2],
        ]) {
            sampleProbes(grid, x ?? 0, y ?? 0, z ?? 0, 0, 1, 0, visibility, out)
            assert.ok(Math.abs((out[0] ?? 0) - 0.8) < 1e-5)
        }
    }
})

test('the plain blend is trilinear: shares follow nearness and sum to 1', () => {
    const grid = openGrid(2, 2, 2)
    // Light that grows along x: 0 at one face of the cell, 1 at the other.
    for (let k = 0; k < 2; k++) {
        for (let j = 0; j < 2; j++) {
            setEven(grid, probeIndex(grid, 1, j, k), 1)
        }
    }
    const blend = createProbeBlend()
    // The normal points along y, so the point asks from a little above itself; x and z are untouched.
    const y = 1 - NORMAL_BIAS * grid.spacingM
    sampleProbes(grid, 0.5, y, 1.5, 0, 1, 0, false, out, blend)
    assert.ok(Math.abs((out[0] ?? 0) - 0.25) < 1e-6)
    assert.equal(blend.base, 0)
    // Corner by corner: a quarter of the way along x, half way up, three quarters along z.
    const expected = [0, 1, 2, 3, 4, 5, 6, 7].map(
        (corner) => (corner % 2 === 1 ? 0.25 : 0.75) * 0.5 * (corner >= 4 ? 0.75 : 0.25),
    )
    let sum = 0
    for (let corner = 0; corner < 8; corner++) {
        assert.ok(Math.abs((blend.weights[corner] ?? 0) - (expected[corner] ?? 0)) < 1e-6, `corner ${corner}`)
        sum += blend.weights[corner] ?? 0
    }
    assert.ok(Math.abs(sum - 1) < 1e-6)
})

test('a probe sees as far as its picture says, blended between texels', () => {
    const grid = openGrid(2, 2, 2)
    grid.depth.fill(5, 0, DEPTH_FLOATS)
    const pair = new Float32Array(2)
    probeDepth(grid, 0, 0.3, 0.9, -0.3, pair)
    assert.ok(Math.abs((pair[0] ?? 0) - 5) < 1e-5)
    assert.equal(chanceSeen(5, 26, 4, 2), 1)
    assert.ok(chanceSeen(5, 26, 6, 2) > 0.1)
    assert.ok(chanceSeen(5, 25, 8, 2) < 0.001)
})

/**
 * The thin wall. One cell; the probes on the low-x face stand in bright light, and a wall crosses the cell a
 * quarter of the way along x. The four bright probes see only as far as the wall in the +x directions.
 */
function wallCell(): ProbeGrid {
    const grid = openGrid(2, 2, 2)
    const direction = new Float32Array(3)
    const position = new Float32Array(3)
    for (let k = 0; k < 2; k++) {
        for (let j = 0; j < 2; j++) {
            const bright = probeIndex(grid, 0, j, k)
            setEven(grid, bright, 1)
            probePosition(grid, bright, position)
            for (let t = 0; t < DEPTH_TEXELS; t++) {
                octDecode(
                    ((t % DEPTH_SIDE) + 0.5) / DEPTH_SIDE,
                    (Math.floor(t / DEPTH_SIDE) + 0.5) / DEPTH_SIDE,
                    direction,
                )
                const dx = direction[0] ?? 0
                if (dx > 0.05) {
                    // The wall is the plane x = 0.5.
                    const distance = Math.min(DEPTH_REACH * grid.spacingM, (0.5 - (position[0] ?? 0)) / dx)
                    grid.depth[(bright * DEPTH_TEXELS + t) * 2] = distance
                    grid.depth[(bright * DEPTH_TEXELS + t) * 2 + 1] = distance * distance
                }
            }
        }
    }
    return grid
}

test('light leaks through a thin wall with the plain blend, and the visibility test stops it', () => {
    const grid = wallCell()
    // A point on the floor behind the wall, in the dark.
    sampleProbes(grid, 1.2, 0.6, 1, 0, 1, 0, false, out)
    const leaked = out[0] ?? 0
    assert.ok(leaked > 0.35, `plain blend: ${leaked}`)
    sampleProbes(grid, 1.2, 0.6, 1, 0, 1, 0, true, out)
    const stopped = out[0] ?? 0
    assert.ok(stopped < 0.03, `with visibility: ${stopped}`)
    // In front of the wall the bright probes still light the floor.
    sampleProbes(grid, 0.3, 0.6, 1, 0, 1, 0, true, out)
    assert.ok((out[0] ?? 0) > 0.8, `in front: ${out[0]}`)
})

test('a probe that sees nothing, as one inside a wall does, has no say', () => {
    const grid = openGrid(2, 2, 2)
    for (let i = 0; i < grid.count; i++) {
        setEven(grid, i, 1)
    }
    // Bury one corner: no light, no view.
    grid.sh.fill(0, 0, SH_FLOATS)
    grid.depth.fill(0, 0, DEPTH_FLOATS)
    sampleProbes(grid, 0.5, 0.5, 0.5, 0, 1, 0, false, out)
    assert.ok((out[0] ?? 0) < 0.8, 'the plain blend is darkened by the buried probe')
    sampleProbes(grid, 0.5, 0.5, 0.5, 0, 1, 0, true, out)
    assert.ok((out[0] ?? 0) > 0.995, `with visibility: ${out[0]}`)
})

test('a point no probe can see still gets an answer', () => {
    const grid = openGrid(2, 2, 2)
    for (let i = 0; i < grid.count; i++) {
        setEven(grid, i, 0.5)
    }
    grid.depth.fill(0)
    sampleProbes(grid, 1, 1, 1, 0, 1, 0, true, out)
    assert.ok(Math.abs((out[0] ?? 0) - 0.5) < 1e-4)
})
