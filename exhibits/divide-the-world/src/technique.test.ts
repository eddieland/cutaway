import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    TOWN_KINDS,
    buildBvh,
    buildGrid,
    computeTownBounds,
    createCullStats,
    cullBvh,
    cullGrid,
    extractPlanes,
    lookAt,
    mat4,
    multiply,
    perspective,
    scatterTown,
} from '@cutaway/core'

import { cellSizeFor, cullEvery, groupByKind } from './technique.ts'

/** A low flight over the town, as the exhibit's camera flies it. */
function planesAt(x: number, z: number, farM: number): Float32Array {
    const projection = perspective(mat4(), Math.PI / 3, 16 / 9, 0.1, farM, true)
    const view = lookAt(mat4(), x, 6, z, x + 30, 0, z + 20)
    return extractPlanes(multiply(mat4(), projection, view), true, new Float32Array(24))
}

const COUNT = 120_000
const town = scatterTown(1, COUNT)
const boxes = TOWN_KINDS.map((_, kind) => ({ min: [-0.6, 0, -0.6], max: [0.6, 1 + (kind % 5), 0.6] }) as const)
const bounds = computeTownBounds(town, boxes)
const { center, half } = bounds

test('brute force tests every object that exists, wherever the camera is', () => {
    const out = new Uint32Array(COUNT)
    const stats = createCullStats()
    const near = cullEvery(planesAt(0, 0, 70), center, half, COUNT, out, stats)
    assert.equal(stats.tests, COUNT)
    assert.ok(near > 1000 && near < COUNT / 10, `${near} visible`)
    cullEvery(planesAt(5000, 5000, 70), center, half, COUNT, out, stats)
    assert.equal(stats.tests, COUNT, 'even with nothing in view')
})

test('the two structures and brute force agree on what is visible, at a fraction of the tests', () => {
    const { layout } = town
    const areaM2 = layout.blocksX * layout.pitchX * layout.blocksZ * layout.pitchZ
    const bvh = buildBvh(center, half, COUNT, 32)
    const grid = buildGrid(center, half, COUNT, cellSizeFor(32, areaM2, COUNT))
    const every = new Uint32Array(COUNT)
    const out = new Uint32Array(COUNT)
    const stats = createCullStats()
    for (const planes of [planesAt(0, 0, 70), planesAt(-80, 40, 120), planesAt(140, -90, 40)]) {
        const expected = cullEvery(planes, center, half, COUNT, every, stats)
        const want = [...every.subarray(0, expected)].toSorted((a, b) => a - b)
        for (const cull of [
            () => cullBvh(bvh, planes, center, half, out, stats, null),
            () => cullGrid(grid, planes, center, half, out, stats, null),
        ]) {
            const visible = cull()
            assert.equal(visible, expected)
            assert.deepEqual(
                [...out.subarray(0, visible)].toSorted((a, b) => a - b),
                want,
            )
            assert.ok(stats.tests < COUNT / 10, `${stats.tests} tests`)
        }
    }
})

test('a leaf size means the same for the grid as for the tree: that many objects per cell', () => {
    const { layout } = town
    const areaM2 = layout.blocksX * layout.pitchX * layout.blocksZ * layout.pitchZ
    for (const leaf of [8, 64, 512]) {
        const grid = buildGrid(center, half, COUNT, cellSizeFor(leaf, areaM2, COUNT))
        const perCell = COUNT / (grid.cellsX * grid.cellsZ)
        assert.ok(perCell > leaf * 0.6 && perCell < leaf * 1.6, `${perCell.toFixed(1)} per cell for a leaf of ${leaf}`)
    }
})

test('grouping by kind keeps every visible object, once, in its own kind’s stretch', () => {
    const planes = planesAt(0, 0, 70)
    const visible = new Uint32Array(COUNT)
    const stats = createCullStats()
    const n = cullBvh(buildBvh(center, half, COUNT, 32), planes, center, half, visible, stats, null)
    const kinds = TOWN_KINDS.length
    const slots = new Uint32Array(n)
    const runFirst = new Uint32Array(kinds)
    const runCount = new Uint32Array(kinds)
    groupByKind(visible, n, town.kind, slots, runFirst, runCount, new Uint32Array(kinds))
    let total = 0
    for (let k = 0; k < kinds; k++) {
        assert.equal(runFirst[k], total, 'the stretches are packed end to end')
        for (let s = runFirst[k]!; s < runFirst[k]! + runCount[k]!; s++) {
            assert.equal(town.kind[slots[s]!], k)
        }
        total += runCount[k]!
    }
    assert.equal(total, n)
    assert.deepEqual(
        [...slots].toSorted((a, b) => a - b),
        [...visible.subarray(0, n)].toSorted((a, b) => a - b),
    )
})
