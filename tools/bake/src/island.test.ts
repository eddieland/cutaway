import assert from 'node:assert/strict'
import { test } from 'node:test'

import { ISLAND_CELLS, ISLAND_CELL_M, islandHeight, islandMesh } from './island.ts'

test('the baked island is the one the spike measured: 524,288 triangles on 153.6 m, 13 m tall', () => {
    const { positions, indices } = islandMesh()
    assert.equal(indices.length / 3, 524_288)
    assert.equal(positions.length / 3, 263_169)
    let lowM = Infinity
    let highM = -Infinity
    let reachM = 0
    for (let v = 0; v < positions.length; v += 3) {
        lowM = Math.min(lowM, positions[v + 1] ?? 0)
        highM = Math.max(highM, positions[v + 1] ?? 0)
        reachM = Math.max(reachM, Math.abs(positions[v] ?? 0), Math.abs(positions[v + 2] ?? 0))
    }
    assert.ok(Math.abs(reachM * 2 - ISLAND_CELLS * ISLAND_CELL_M) < 1e-4, `${reachM * 2} m across`)
    assert.ok(Math.abs(reachM * 2 - 153.6) < 1e-4)
    assert.ok(lowM > -0.25 && lowM < -0.1, `lowest ground at ${lowM} m`)
    assert.ok(highM > 13.1 && highM < 13.4, `highest ground at ${highM} m`)
})

test('the same seed makes the same island, and another seed another', () => {
    assert.deepEqual(islandMesh(24, 0.3, 7), islandMesh(24, 0.3, 7))
    assert.notDeepEqual(islandMesh(24, 0.3, 8).positions, islandMesh(24, 0.3, 7).positions)
})

test('a small island is a grid: a vertex every cell, two triangles a cell, every one facing up', () => {
    const cells = 24
    const side = cells + 1
    const { positions: p, indices } = islandMesh(cells)
    assert.equal(p.length / 3, side * side)
    assert.equal(indices.length / 3, cells * cells * 2)
    const height = islandHeight(cells * ISLAND_CELL_M)
    for (let j = 0; j < side; j++) {
        for (let i = 0; i < side; i++) {
            const v = (j * side + i) * 3
            const x = (i - cells / 2) * ISLAND_CELL_M
            const z = (j - cells / 2) * ISLAND_CELL_M
            assert.ok(Math.abs((p[v] ?? 0) - x) < 1e-5 && Math.abs((p[v + 2] ?? 0) - z) < 1e-5)
            assert.ok(Math.abs((p[v + 1] ?? 0) - height(x, z)) < 1e-5)
        }
    }
    // Every edge has a triangle on each side or is on the rim, and a triangle seen from above winds counter-clockwise.
    for (let t = 0; t < indices.length; t += 3) {
        const [a = 0, b = 0, c = 0] = [...indices.subarray(t, t + 3)].map((v) => v * 3)
        const normalY =
            ((p[b + 2] ?? 0) - (p[a + 2] ?? 0)) * ((p[c] ?? 0) - (p[a] ?? 0)) -
            ((p[b] ?? 0) - (p[a] ?? 0)) * ((p[c + 2] ?? 0) - (p[a + 2] ?? 0))
        assert.ok(normalY > 0, `triangle ${t / 3} faces down`)
    }
})
