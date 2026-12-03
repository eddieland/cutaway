import assert from 'node:assert/strict'
import { test } from 'node:test'

import { isProbeManifest, parseProbeGrid, writeProbeGrid } from './probe-file.ts'
import { DEPTH_REACH, createProbeGrid } from './probe-grid.ts'
import { createRng } from './rng.ts'

test('a probe grid survives the file: light exactly, view distances to a byte', () => {
    const grid = createProbeGrid({ nx: 3, ny: 2, nz: 5, originX: -1.5, originY: 0.3, originZ: 2, spacingM: 1.5 })
    const rng = createRng(3)
    const reach = DEPTH_REACH * grid.spacingM
    for (let i = 0; i < grid.sh.length; i++) {
        grid.sh[i] = rng.range(-1, 2)
    }
    for (let i = 0; i < grid.depth.length; i += 2) {
        // Sixty-fourths, so that the squares below are exact in 32-bit floats and the test measures the file alone.
        const mean = rng.int(280) / 64
        const spread = rng.int(64) / 64
        grid.depth[i] = mean
        grid.depth[i + 1] = mean * mean + spread * spread
    }
    grid.solid[7] = 1
    const bytes = writeProbeGrid(grid)
    assert.equal(bytes.byteLength, 28 + 32 + 30 * 48 + 30 * 128)
    const back = parseProbeGrid(bytes.buffer)
    assert.deepEqual(
        [back.nx, back.ny, back.nz, back.originX, back.originY, back.originZ, back.spacingM],
        [3, 2, 5, -1.5, Math.fround(0.3), 2, 1.5],
    )
    assert.deepEqual(back.sh, grid.sh)
    assert.deepEqual(back.solid, grid.solid)
    const step = reach / 255
    for (let i = 0; i < grid.depth.length; i += 2) {
        const mean = grid.depth[i] ?? 0
        assert.ok(Math.abs((back.depth[i] ?? 0) - mean) <= step / 2 + 1e-5)
        const spread = Math.sqrt((grid.depth[i + 1] ?? 0) - mean * mean)
        const spreadBack = Math.sqrt(Math.max(0, (back.depth[i + 1] ?? 0) - (back.depth[i] ?? 0) ** 2))
        // The spread comes back as the difference of two squares, which costs a little more than the byte does.
        assert.ok(Math.abs(spreadBack - spread) <= step / 2 + 2e-3)
    }
})

test('a file that is not a probe grid, or is cut short, is refused', () => {
    assert.throws(() => parseProbeGrid(new ArrayBuffer(64)))
    const grid = createProbeGrid({ nx: 2, ny: 2, nz: 2, originX: 0, originY: 0, originZ: 0, spacingM: 1 })
    const bytes = writeProbeGrid(grid)
    assert.throws(() => parseProbeGrid(bytes.buffer.slice(0, bytes.byteLength - 1)))
})

test('a manifest is checked before it is believed', () => {
    const grid = { spacingM: 2, file: 'a.bin', bytes: 1, probes: 1, solid: 0, raysCast: 1, bakeMs: 1 }
    const manifest = {
        version: 1,
        seed: 1,
        dir: 'probes-0/',
        raysPerProbe: 192,
        passes: 2,
        albedo: [0.5],
        grids: [grid],
    }
    assert.ok(isProbeManifest(manifest))
    assert.equal(isProbeManifest({ ...manifest, grids: [{ ...grid, file: 3 }] }), false)
    assert.equal(isProbeManifest({ ...manifest, albedo: 'red' }), false)
    assert.equal(isProbeManifest(null), false)
})
