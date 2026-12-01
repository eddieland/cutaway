import assert from 'node:assert/strict'
import { test } from 'node:test'

import { BOX_INSIDE, BOX_OUTSIDE, boxInFrustum, classifyBox, extractPlanes, frustumCorners } from './frustum.ts'
import { buildBvh, buildGrid, createCullStats, createCullTrail, cullBvh, cullGrid } from './hierarchy.ts'
import { lookAt, mat4, multiply, perspective } from './mat4.ts'
import { createRng } from './rng.ts'
import { TOWN_KINDS, computeTownBounds, scatterTown } from './town.ts'

/** A camera's six planes: at (x, y, z), looking toward (tx, ty, tz), 60 degrees, 16:9. */
function planesOf(x: number, y: number, z: number, tx: number, ty: number, tz: number, far = 60): Float32Array {
    const projection = perspective(mat4(), Math.PI / 3, 16 / 9, 0.1, far, true)
    const view = lookAt(mat4(), x, y, z, tx, ty, tz)
    return extractPlanes(multiply(mat4(), projection, view), true, new Float32Array(24))
}

const CAMERAS = [
    planesOf(0, 0.5, 0, 30, 0.5, 20),
    planesOf(-40, 8, 12, -10, 0, -30),
    planesOf(55, 30, 55, 0, 0, 0, 200),
    // Standing outside the town with its back to it.
    planesOf(2000, 5, 0, 3000, 5, 10),
]

/** A town with every kind given the same box: enough for the structures, which only see boxes. */
function world(count: number) {
    const town = scatterTown(3, count)
    const boxes = TOWN_KINDS.map((_, kind) => ({ min: [-0.6, 0, -0.6], max: [0.6, 1 + (kind % 5), 0.6] }) as const)
    return computeTownBounds(town, boxes)
}

function bruteForce(planes: Float32Array, center: Float32Array, half: Float32Array, count: number): number[] {
    const seen: number[] = []
    for (let o = 0; o < count; o++) {
        const at = o * 3
        const visible = boxInFrustum(
            planes,
            center[at] ?? 0,
            center[at + 1] ?? 0,
            center[at + 2] ?? 0,
            half[at] ?? 0,
            half[at + 1] ?? 0,
            half[at + 2] ?? 0,
        )
        if (visible) {
            seen.push(o)
        }
    }
    return seen
}

const sorted = (list: Uint32Array, count: number): number[] => [...list.subarray(0, count)].toSorted((a, b) => a - b)

test('the three-way test agrees with the two-way one, and "inside" means every corner is', () => {
    const planes = CAMERAS[0] ?? new Float32Array(24)
    const rng = createRng(11)
    const seen = [0, 0, 0]
    for (let i = 0; i < 4000; i++) {
        const x = rng.range(-20, 80)
        const y = rng.range(-10, 10)
        const z = rng.range(-30, 70)
        const hx = rng.range(0.1, 6)
        const hy = rng.range(0.1, 6)
        const hz = rng.range(0.1, 6)
        const answer = classifyBox(planes, x, y, z, hx, hy, hz)
        seen[answer] = (seen[answer] ?? 0) + 1
        assert.equal(answer !== BOX_OUTSIDE, boxInFrustum(planes, x, y, z, hx, hy, hz))
        if (answer !== BOX_INSIDE) {
            continue
        }
        for (let corner = 0; corner < 8; corner++) {
            const px = x + (corner & 1 ? hx : -hx)
            const py = y + (corner & 2 ? hy : -hy)
            const pz = z + (corner & 4 ? hz : -hz)
            for (let p = 0; p < 24; p += 4) {
                const distance = (planes[p] ?? 0) * px + (planes[p + 1] ?? 0) * py + (planes[p + 2] ?? 0) * pz
                assert.ok(distance + (planes[p + 3] ?? 0) >= -1e-4, 'a corner of an "inside" box is behind a plane')
            }
        }
    }
    const [outside = 0, straddling = 0, inside = 0] = seen
    assert.ok(outside > 100 && straddling > 100 && inside > 100, seen.join(' '))
})

test('the eight corners each lie on three planes, and inside the other three', () => {
    for (const planes of CAMERAS) {
        const corners = frustumCorners(planes, new Float32Array(24))
        for (let c = 0; c < 24; c += 3) {
            let onPlane = 0
            for (let p = 0; p < 24; p += 4) {
                const distance =
                    (planes[p] ?? 0) * (corners[c] ?? 0) +
                    (planes[p + 1] ?? 0) * (corners[c + 1] ?? 0) +
                    (planes[p + 2] ?? 0) * (corners[c + 2] ?? 0) +
                    (planes[p + 3] ?? 0)
                assert.ok(distance > -0.01, 'a corner is never behind a plane')
                onPlane += Math.abs(distance) < 0.01 ? 1 : 0
            }
            assert.equal(onPlane, 3)
        }
    }
})

test('a grid puts every object in exactly one cell, inside that cell’s box', () => {
    const { center, half, count } = world(20_000)
    const grid = buildGrid(center, half, count, 9)
    assert.deepEqual(
        sorted(grid.order, count),
        Array.from({ length: count }, (_, o) => o),
    )
    for (let cell = 0; cell < grid.cellsX * grid.cellsZ; cell++) {
        for (let i = grid.cellStart[cell] ?? 0; i < (grid.cellStart[cell + 1] ?? 0); i++) {
            const o = grid.order[i] ?? 0
            const cx = Math.floor(((center[o * 3] ?? 0) - grid.minX) / grid.cellSizeM)
            const cz = Math.floor(((center[o * 3 + 2] ?? 0) - grid.minZ) / grid.cellSizeM)
            assert.equal(cz * grid.cellsX + cx, cell)
            for (let axis = 0; axis < 3; axis++) {
                const c = center[o * 3 + axis] ?? 0
                const h = half[o * 3 + axis] ?? 0
                assert.ok(c - h >= (grid.bounds[cell * 6 + axis] ?? 0) - 1e-4)
                assert.ok(c + h <= (grid.bounds[cell * 6 + 3 + axis] ?? 0) + 1e-4)
            }
        }
    }
})

test('a hierarchy is a tree: children split their parent, leaves are small, boxes hold their objects', () => {
    const { center, half, count } = world(20_000)
    for (const leafSize of [1, 8, 64, 500]) {
        const bvh = buildBvh(center, half, count, leafSize)
        assert.deepEqual(
            sorted(bvh.order, count),
            Array.from({ length: count }, (_, o) => o),
        )
        assert.equal(bvh.count[0], count)
        let leaves = 0
        let inLeaves = 0
        for (let node = 0; node < bvh.nodeCount; node++) {
            const first = bvh.first[node] ?? 0
            const n = bvh.count[node] ?? 0
            const child = bvh.left[node] ?? -1
            if (child === -1) {
                leaves += 1
                inLeaves += n
                assert.ok(n <= leafSize && n > 0)
            } else {
                assert.equal(bvh.first[child], first)
                assert.equal((bvh.first[child] ?? 0) + (bvh.count[child] ?? 0), bvh.first[child + 1])
                assert.equal((bvh.count[child] ?? 0) + (bvh.count[child + 1] ?? 0), n)
                assert.ok(Math.abs((bvh.count[child] ?? 0) - (bvh.count[child + 1] ?? 0)) <= 1, 'balanced')
            }
            for (let i = first; i < first + n; i += Math.max(1, n >> 4)) {
                const o = bvh.order[i] ?? 0
                for (let axis = 0; axis < 3; axis++) {
                    const c = center[o * 3 + axis] ?? 0
                    const h = half[o * 3 + axis] ?? 0
                    assert.ok(c - h >= (bvh.bounds[node * 6 + axis] ?? 0) - 1e-4)
                    assert.ok(c + h <= (bvh.bounds[node * 6 + 3 + axis] ?? 0) + 1e-4)
                }
            }
        }
        assert.equal(inLeaves, count, 'every object is in exactly one leaf')
        assert.equal(bvh.nodeCount, leaves * 2 - 1)
    }
})

test('both structures find exactly what testing every object finds, with a fraction of the tests', () => {
    const { center, half, count } = world(60_000)
    const grid = buildGrid(center, half, count, 9)
    const bvh = buildBvh(center, half, count, 32)
    const out = new Uint32Array(count)
    const stats = createCullStats()
    for (const planes of CAMERAS) {
        const expected = bruteForce(planes, center, half, count)
        for (const [name, cull] of [
            ['grid', () => cullGrid(grid, planes, center, half, out, stats, null)],
            ['hierarchy', () => cullBvh(bvh, planes, center, half, out, stats, null)],
        ] as const) {
            const visible = cull()
            // The count first: comparing two long lists that differ is slow to report.
            assert.equal(visible, expected.length, `${name}: as many as testing every object finds`)
            assert.deepEqual(sorted(out, visible), expected, `${name}: the same objects, each once`)
            assert.equal(stats.overflowed, false)
            assert.ok(stats.untested <= visible)
            assert.ok(stats.tests < count / 4, `${name}: ${stats.tests} tests for ${count} objects`)
        }
    }
})

test('the cost follows what is visible, not what exists', () => {
    const planes = CAMERAS[0] ?? new Float32Array(24)
    const stats = createCullStats()
    const testsFor = (count: number): { tree: number; cells: number; visible: number } => {
        const { center, half } = world(count)
        const out = new Uint32Array(count)
        const visible = cullBvh(buildBvh(center, half, count, 32), planes, center, half, out, stats, null)
        const tree = stats.tests
        cullGrid(buildGrid(center, half, count, 9), planes, center, half, out, stats, null)
        return { tree, cells: stats.tests, visible }
    }
    const small = testsFor(40_000)
    const large = testsFor(160_000)
    // Four times the town. The same wedge of it is in view, give or take where the blocks fall.
    assert.ok(large.visible < small.visible * 1.5 && large.visible > small.visible / 1.5)
    assert.ok(large.tree < small.tree * 1.6, `hierarchy: ${small.tree} tests, then ${large.tree}`)
    assert.ok(large.cells < small.cells * 1.6, `grid: ${small.cells} tests, then ${large.cells}`)
})

test('a camera that sees nothing costs one test with a hierarchy and none with a grid', () => {
    const { center, half, count } = world(20_000)
    const planes = CAMERAS[3] ?? new Float32Array(24)
    const out = new Uint32Array(count)
    const stats = createCullStats()
    assert.equal(cullBvh(buildBvh(center, half, count, 32), planes, center, half, out, stats, null), 0)
    assert.equal(stats.tests, 1)
    assert.equal(stats.wholeOut, 1)
    const gridStats = createCullStats()
    assert.equal(cullGrid(buildGrid(center, half, count, 9), planes, center, half, out, gridStats, null), 0)
    assert.equal(gridStats.tests, 0, 'no cell lies under the frustum, so none is tested')
})

test('a camera that sees everything takes it all untested', () => {
    const { center, half, count } = world(5000)
    const planes = planesOf(0, 900, 1, 0, 0, 0, 5000)
    const out = new Uint32Array(count)
    const stats = createCullStats()
    assert.equal(cullBvh(buildBvh(center, half, count, 32), planes, center, half, out, stats, null), count)
    assert.equal(stats.tests, 1)
    assert.equal(stats.untested, count)
})

test('the trail records one decision per group looked at', () => {
    const { center, half, count } = world(20_000)
    const planes = CAMERAS[1] ?? new Float32Array(24)
    const bvh = buildBvh(center, half, count, 32)
    const out = new Uint32Array(count)
    const stats = createCullStats()
    const trail = createCullTrail(4096)
    cullBvh(bvh, planes, center, half, out, stats, trail)
    assert.equal(trail.length, stats.wholeOut + stats.wholeIn + stats.split)
    let outside = 0
    for (let i = 0; i < trail.length; i++) {
        const entry = trail.entries[i] ?? 0
        assert.ok(entry >> 2 < bvh.nodeCount)
        outside += (entry & 3) === BOX_OUTSIDE ? 1 : 0
    }
    assert.equal(outside, stats.wholeOut)
})

test('a full output list stops the cull and says so', () => {
    const { center, half, count } = world(20_000)
    const planes = CAMERAS[2] ?? new Float32Array(24)
    const out = new Uint32Array(100)
    const stats = createCullStats()
    assert.equal(cullBvh(buildBvh(center, half, count, 32), planes, center, half, out, stats, null), 100)
    assert.equal(stats.overflowed, true)
    const gridStats = createCullStats()
    assert.equal(cullGrid(buildGrid(center, half, count, 9), planes, center, half, out, gridStats, null), 100)
    assert.equal(gridStats.overflowed, true)
})
