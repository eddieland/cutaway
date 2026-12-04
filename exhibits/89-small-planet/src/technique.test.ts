import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    CELLS,
    MAP_COLUMNS,
    MAP_ROWS,
    RADIUS_M,
    TOWNS,
    buildFace,
    buildFlatMap,
    buildingFrame,
    createPlanetMesh,
    elevationAt,
    placeTowns,
    seamStepM,
} from './technique.ts'

const SEEDS = [1, 2, 3, 7, 42]

test('the cube planet has no step where faces meet, at any seed, with even cells or without', () => {
    for (const seed of SEEDS) {
        assert.equal(seamStepM(seed, true, true), 0)
        assert.equal(seamStepM(seed, true, false), 0)
    }
})

test('the flat map has a cliff down its seam or at a pole', () => {
    for (const seed of SEEDS) {
        const step = seamStepM(seed, false, true)
        assert.ok(step > 0.3, `seed ${seed}: ${step} m`)
    }
})

test('a face is two triangles a cell, and the same on the ball and unfolded', () => {
    const mesh = createPlanetMesh(CELLS * CELLS * 6)
    const spread = buildFace(4, 1, true, mesh)
    assert.equal(mesh.vertices, CELLS * CELLS * 6)
    assert.equal(spread.cells, CELLS * CELLS * 6)
    assert.ok(spread.ratio > 1.38 && spread.ratio < 1.42, `even: ${spread.ratio}`)
    assert.ok(buildFace(4, 1, false, mesh).ratio > 4.9, 'plain')
    for (let v = 0; v < mesh.vertices; v += 97) {
        // On the ball: at or above the sea. Unfolded: on or above the +Z face, facing outwards.
        const r = Math.hypot(mesh.position[v * 3] ?? 0, mesh.position[v * 3 + 1] ?? 0, mesh.position[v * 3 + 2] ?? 0)
        assert.ok(r >= RADIUS_M - 1e-3 && r < RADIUS_M * 1.25)
        assert.ok((mesh.flatPosition[v * 3 + 2] ?? 0) >= RADIUS_M - 1e-3)
        assert.ok((mesh.flatNormal[v * 3 + 2] ?? 0) > 0)
        const outwards =
            (mesh.normal[v * 3] ?? 0) * (mesh.position[v * 3] ?? 0) +
            (mesh.normal[v * 3 + 1] ?? 0) * (mesh.position[v * 3 + 1] ?? 0) +
            (mesh.normal[v * 3 + 2] ?? 0) * (mesh.position[v * 3 + 2] ?? 0)
        assert.ok(outwards > 0)
    }
})

test('the flat map has as many cells, and squeezes them far harder', () => {
    const mesh = createPlanetMesh(MAP_COLUMNS * MAP_ROWS * 6)
    const spread = buildFlatMap(1, mesh)
    assert.equal(spread.cells, CELLS * CELLS * 6)
    assert.equal(mesh.vertices, MAP_COLUMNS * MAP_ROWS * 6)
    assert.ok(spread.ratio > 44 && spread.ratio < 47, `${spread.ratio}`)
})

test('towns stand on low land, upright on the ball and upright on the unfolded face', () => {
    const frame = new Float64Array(18)
    for (const seed of SEEDS) {
        const buildings = placeTowns(seed, true)
        assert.ok(buildings.length >= TOWNS && buildings.length <= TOWNS * 5, `seed ${seed}: ${buildings.length}`)
        assert.deepEqual(placeTowns(seed, true), buildings)
        for (const building of buildings) {
            buildingFrame(seed, building, true, frame)
            const [x = 0, y = 0, z = 0, ux = 0, uy = 0, uz = 0, sx = 0, sy = 0, sz = 0] = frame
            const r = Math.hypot(x, y, z)
            // Up is straight away from the middle, sideways is square to it, and the ground there is land.
            assert.ok(Math.abs((x * ux + y * uy + z * uz) / r - 1) < 1e-9)
            assert.ok(Math.abs(ux * sx + uy * sy + uz * sz) < 1e-9)
            assert.ok(elevationAt(seed, x / r, y / r, z / r) > 0)
            assert.equal(Math.hypot(frame[12] ?? 0, frame[13] ?? 0, frame[14] ?? 0), 1)
        }
    }
})
