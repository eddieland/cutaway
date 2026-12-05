import assert from 'node:assert/strict'
import { test } from 'node:test'

import { assignLights, cellBox, countLists, sliceOf, sliceStartM, sphereTouchesBox, tilesFor } from './technique.ts'
import type { CellCounts, ClusterGrid } from './technique.ts'

/** A 60° square view, 1 to 100 m, in 8 x 8 tiles and 12 slices. */
const fovRad = Math.PI / 3
const GRID: ClusterGrid = {
    nx: 8,
    ny: 8,
    nz: 12,
    nearM: 1,
    farM: 100,
    invFocalX: Math.tan(fovRad / 2),
    invFocalY: Math.tan(fovRad / 2),
}
const box = new Float32Array(6)
const counts = (): CellCounts => ({ cells: 0, occupied: 0, entries: 0, most: 0, overCap: 0 })

test('tiles round up, as the addon fits its grid to the drawing buffer', () => {
    assert.equal(tilesFor(960, 32), 30)
    assert.equal(tilesFor(961, 32), 31)
    assert.equal(tilesFor(10, 64), 1)
})

test('slices are exponential: each is deeper than the last by the same factor', () => {
    assert.equal(sliceStartM(0, GRID), 1)
    assert.ok(Math.abs(sliceStartM(12, GRID) - 100) < 1e-9)
    const ratio = sliceStartM(1, GRID) / sliceStartM(0, GRID)
    for (let z = 1; z < 12; z++) {
        assert.ok(Math.abs(sliceStartM(z + 1, GRID) / sliceStartM(z, GRID) - ratio) < 1e-9)
    }
    assert.equal(sliceOf(1.0001, GRID), 0)
    assert.equal(sliceOf(99.9, GRID), 11)
    assert.equal(sliceOf(sliceStartM(5, GRID) * 1.0001, GRID), 5)
    // Nearer than near and further than far are clamped to the first and last slice.
    assert.equal(sliceOf(0.5, GRID), 0)
    assert.equal(sliceOf(500, GRID), 11)
})

test('a cell box holds every point of its cell', () => {
    // A point on the view ray through the middle of tile (5, 2), halfway through slice 7.
    const depth = Math.sqrt(sliceStartM(7, GRID) * sliceStartM(8, GRID))
    const ndcX = ((5.5 * 2) / 8 - 1) * depth * GRID.invFocalX
    const ndcY = (1 - (2.5 * 2) / 8) * depth * GRID.invFocalY
    cellBox(5, 2, 7, GRID, box)
    assert.ok(sphereTouchesBox(ndcX, ndcY, -depth, 0, box))
    cellBox(4, 2, 7, GRID, box)
    assert.ok(!sphereTouchesBox(ndcX, ndcY, -depth, 0, box))
})

test('a small light in the middle of the view lands in a few cells, one beyond the far plane in none', () => {
    const perCell = new Uint16Array(8 * 8 * 12)
    const out = assignLights(new Float32Array([0, 0, -20, 1.5]), 1, GRID, 64, perCell, box, counts())
    assert.ok(out.occupied >= 1 && out.occupied <= 16, `${out.occupied} cells`)
    assert.equal(out.entries, out.occupied)
    assert.equal(out.most, 1)
    const far = assignLights(new Float32Array([0, 0, -150, 10]), 1, GRID, 64, perCell, box, counts())
    assert.equal(far.occupied, 0)
})

test('one cell for the whole view holds every light in view: the break-it switch', () => {
    const one: ClusterGrid = { ...GRID, nx: 1, ny: 1, nz: 1 }
    const lights = new Float32Array(40 * 4)
    for (let i = 0; i < 40; i++) {
        lights.set([((i % 8) - 4) * 2, (Math.floor(i / 8) - 2) * 2, -10 - i, 1], i * 4)
    }
    const perCell = new Uint16Array(1)
    const all = assignLights(lights, 40, one, 1024, perCell, box, counts())
    assert.equal(all.entries, 40)
    const finer = assignLights(lights, 40, GRID, 1024, new Uint16Array(8 * 8 * 12), box, counts())
    // Finer cells: each holds a few, on average far fewer than all 40.
    assert.ok(finer.entries / finer.occupied < 4, `${finer.entries / finer.occupied} a cell`)
    // A cap below what a cell holds drops lights there, and says so.
    const capped = assignLights(lights, 40, one, 16, perCell, box, counts())
    assert.equal(capped.entries, 16)
    assert.equal(capped.overCap, 1)
})

test('counting the addon lists: 1-based numbers, 0 ends a list, a full list counts at the cap', () => {
    // Two cells of one chunk (four slots) each.
    const lists = new Int32Array([3, 7, 0, 0, 1, 2, 4, 5])
    const out = countLists(lists, 2, 1, counts())
    assert.deepEqual(out, { cells: 2, occupied: 2, entries: 6, most: 4, overCap: 1 })
})
