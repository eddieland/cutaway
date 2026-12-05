import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    BOUNCE_LIGHT,
    buildBoxWorld,
    bakeProbes,
    createGatherRays,
    gatherProbe,
    probeIndex,
    sampleProbes,
} from '@cutaway/core'
import type { ProbeGridShape } from '@cutaway/core'

import {
    RELIGHT_PER_FRAME,
    STALE_REACH_M,
    createStaleSet,
    markAllStale,
    markStale,
    nearestStale,
    relight,
} from './technique.ts'

const SHAPE: ProbeGridShape = { nx: 11, ny: 2, nz: 9, originX: -10, originY: 0.5, originZ: -8, spacingM: 2 }
const PROBES = 11 * 2 * 9

test('a moved wall spoils the probes within reach of it, and no others', () => {
    const stale = createStaleSet(PROBES)
    // A wall 2 m long at the origin: probes within 4.5 m of the segment x in [-1, 1], z = 0.
    const marked = markStale(SHAPE, stale, -1, 0, 1, 0)
    assert.equal(marked, stale.count)
    let expected = 0
    for (let k = 0; k < SHAPE.nz; k++) {
        for (let i = 0; i < SHAPE.nx; i++) {
            const x = SHAPE.originX + i * 2
            const z = SHAPE.originZ + k * 2
            const near = Math.hypot(Math.max(Math.abs(x) - 1, 0), z) <= STALE_REACH_M
            expected += near ? SHAPE.ny : 0
            assert.equal(stale.flags[probeIndex(SHAPE, i, 0, k)], near ? 1 : 0, `probe at ${x}, ${z}`)
        }
    }
    assert.equal(marked, expected)
    assert.ok(marked > 20 && marked < PROBES / 2)
    // Marking the same place again flags nothing new.
    assert.equal(markStale(SHAPE, stale, -1, 0, 1, 0), 0)
    assert.equal(stale.count, expected)
})

test('probes are gathered again a ration at a time, the nearest first, until none is stale', () => {
    const stale = createStaleSet(PROBES)
    markStale(SHAPE, stale, -1, 0, 1, 0)
    const total = stale.count
    const order: number[] = []
    const gather = (index: number): number => {
        order.push(index)
        return 200
    }
    assert.equal(relight(SHAPE, stale, RELIGHT_PER_FRAME, 0, 0.5, 0, gather), RELIGHT_PER_FRAME * 200)
    assert.equal(stale.count, total - RELIGHT_PER_FRAME)
    // The first gathered is the probe at the origin, on the lower layer.
    assert.equal(order[0], probeIndex(SHAPE, 5, 0, 4))
    let frames = 1
    while (stale.count > 0) {
        relight(SHAPE, stale, RELIGHT_PER_FRAME, 0, 0.5, 0, gather)
        frames += 1
    }
    assert.equal(frames, Math.ceil(total / RELIGHT_PER_FRAME))
    assert.equal(order.length, total)
    assert.equal(new Set(order).size, total, 'no probe is gathered twice')
    assert.equal(nearestStale(SHAPE, stale, 0, 0, 0), -1)
    assert.equal(relight(SHAPE, stale, RELIGHT_PER_FRAME, 0, 0, 0, gather), 0)
})

test('a grid that was never baked is all stale', () => {
    const stale = createStaleSet(PROBES)
    markAllStale(stale)
    assert.equal(stale.count, PROBES)
})

test('stale probes keep the old light; relighting them moves it to where the wall is', () => {
    // A red wall, loose, on open ground, lit by the dusk sun (which stands in +z).
    const world = buildBoxWorld({
        min: new Float32Array([-3, 0, -0.06]),
        max: new Float32Array([3, 2.4, 0.06]),
        albedo: new Float32Array([0.78, 0.07, 0.05]),
        groundAlbedo: [0.42, 0.41, 0.4],
        loose: [0],
    })
    const rays = createGatherRays(192)
    const { grid } = bakeProbes(world, BOUNCE_LIGHT, rays, SHAPE, 2)
    const out = new Float32Array(3)
    const redness = (x: number): number => {
        sampleProbes(grid, x, 0, 0.8, 0, 1, 0, true, out)
        return (out[0] ?? 0) - (out[1] ?? 0)
    }
    const before = redness(0)
    assert.ok(before > 0.02, `red in front of the wall: ${before}`)
    const far = redness(-7)

    // Slide the wall 7 m along x.
    const stale = createStaleSet(grid.count)
    markStale(grid, stale, -3, -0.06, 3, 0.06)
    world.min[0] = -10
    world.max[0] = -4
    markStale(grid, stale, -10, -0.06, -4, 0.06)
    assert.equal(redness(0), before, 'stale: nothing has changed yet')

    while (stale.count > 0) {
        relight(grid, stale, RELIGHT_PER_FRAME, -7, 0, 0, (index) =>
            gatherProbe(world, BOUNCE_LIGHT, rays, grid, index, grid),
        )
    }
    assert.ok(redness(0) < before * 0.35, `where the wall was: ${redness(0)} against ${before}`)
    assert.ok(redness(-7) > Math.max(far, 0) + 0.02, `where it is now: ${redness(-7)} against ${far}`)
})
