import assert from 'node:assert/strict'
import { test } from 'node:test'

import { buildBoxWorld } from './box-tracer.ts'
import type { BoxWorld } from './box-tracer.ts'
import { bakeProbes, createGatherRays, gatherProbe } from './probe-gather.ts'
import type { SunAndSky } from './probe-gather.ts'
import { DEPTH_FLOATS, DEPTH_REACH, createProbeGrid, probeDepth, probeIndex, sampleProbes } from './probe-grid.ts'
import { SH_FLOATS, shIrradiance } from './sh.ts'

const rays = createGatherRays(256)

function world(boxes: number[][], colours: number[][]): BoxWorld {
    return buildBoxWorld({
        min: new Float32Array(boxes.flatMap((box) => box.slice(0, 3))),
        max: new Float32Array(boxes.flatMap((box) => box.slice(3, 6))),
        albedo: new Float32Array(colours.flat()),
        groundAlbedo: [0.5, 0.5, 0.5],
    })
}

const WHITE_SKY: SunAndSky = { sun: [0, 1, 0], sunColor: [0, 0, 0], zenith: [1, 1, 1], horizon: [1, 1, 1] }
const out = new Float32Array(3)

test('each depth texel is a weighted mean of the rays near it', () => {
    for (let t = 0; t < 64; t++) {
        let sum = 0
        for (let r = 0; r < rays.count; r++) {
            sum += rays.depthWeights[t * rays.count + r] ?? 0
        }
        assert.ok(Math.abs(sum - 1) < 1e-5)
    }
})

test('over empty ground under a white sky, a probe holds the sky above and nothing from below', () => {
    const empty = world([], [])
    const grid = createProbeGrid({ nx: 2, ny: 2, nz: 2, originX: 0, originY: 1, originZ: 0, spacingM: 2 })
    const cast = gatherProbe(empty, WHITE_SKY, rays, grid, 0, null)
    // A ray each, and a second towards the sun from each of the half that reach the ground.
    assert.equal(cast, 256 + 128)
    assert.equal(grid.solid[0], 0)
    shIrradiance(grid.sh, 0, 0, 1, 0, out)
    // The true answer is pi. Two bands, given a sky that stops dead at the horizon, come back about 4% over.
    assert.ok(Math.abs((out[0] ?? 0) - Math.PI) < 0.2, `up: ${out[0]}`)
    shIrradiance(grid.sh, 0, 0, -1, 0, out)
    assert.ok((out[0] ?? 0) < 0.1, `down: ${out[0]}`)
    // It sees the ground a metre below it, and nothing above.
    const pair = new Float32Array(2)
    probeDepth(grid, 0, 0, -1, 0, pair)
    assert.ok(Math.abs((pair[0] ?? 0) - 1) < 0.1, `down: ${pair[0]}`)
    probeDepth(grid, 0, 0, 1, 0, pair)
    assert.ok(Math.abs((pair[0] ?? 0) - DEPTH_REACH * 2) < 1e-3)
})

test('a probe inside a building is found, and holds nothing', () => {
    const town = world([[-1, 0, -1, 1, 4, 1]], [[0.8, 0.8, 0.8]])
    const grid = createProbeGrid({ nx: 3, ny: 2, nz: 2, originX: -2, originY: 1, originZ: 0, spacingM: 2 })
    for (let index = 0; index < grid.count; index++) {
        gatherProbe(town, WHITE_SKY, rays, grid, index, null)
    }
    const buried = probeIndex(grid, 1, 0, 0)
    for (let index = 0; index < grid.count; index++) {
        // Only the two probes at x = 0, z = 0 are inside the box. The pair at z = 2 stand a metre clear of it.
        const inside = index === buried || index === probeIndex(grid, 1, 1, 0)
        assert.equal(grid.solid[index], inside ? 1 : 0, `probe ${index}`)
    }
    assert.ok(grid.sh.subarray(buried * SH_FLOATS, (buried + 1) * SH_FLOATS).every((value) => value === 0))
    assert.ok(grid.depth.subarray(buried * DEPTH_FLOATS, (buried + 1) * DEPTH_FLOATS).every((value) => value === 0))
    // A probe just outside a wall is not buried: under a quarter of its rays start inside anything.
    const outside = createProbeGrid({ nx: 2, ny: 2, nz: 2, originX: 1.05, originY: 1, originZ: 0, spacingM: 2 })
    gatherProbe(town, WHITE_SKY, rays, outside, 0, null)
    assert.equal(outside.solid[0], 0)
})

/** A red wall facing +x, lit by a low sun in the +x sky, with open ground in front of it. */
function redWall(): { town: BoxWorld; dusk: SunAndSky } {
    const town = world([[-0.2, 0, -4, 0, 3, 4]], [[0.8, 0.1, 0.05]])
    const sun = Math.hypot(0.9, 0.35)
    const dusk: SunAndSky = {
        sun: [0.9 / sun, 0.35 / sun, 0],
        sunColor: [3, 2, 1],
        zenith: [0, 0, 0],
        horizon: [0, 0, 0],
    }
    return { town, dusk }
}

test('a sunlit red wall bleeds red onto the ground in front of it, and not behind', () => {
    const { town, dusk } = redWall()
    const shape = { nx: 5, ny: 3, nz: 3, originX: -5.5, originY: 0.5, originZ: -2, spacingM: 2 }
    const { grid, rays: cast, solid } = bakeProbes(town, dusk, rays, shape, 1)
    assert.equal(solid, 0)
    // Every probe casts its rays, and a shadow ray for each surface that faces the sun.
    assert.ok(cast > grid.count * 256 && cast <= grid.count * 512)

    // The ground a metre in front of the wall: light from the side, and it is red.
    sampleProbes(grid, 1, 0, 0, 0, 1, 0, true, out)
    const [r, g, b] = out
    assert.ok((r ?? 0) > 0.05, `red in front: ${r}`)
    assert.ok((r ?? 0) > (g ?? 0) * 3 && (g ?? 0) > (b ?? 0), `colour in front: ${r}, ${g}, ${b}`)
    // Behind the wall the only light is what the sunlit ground beyond the wall's shadow sends back: grey, not red.
    sampleProbes(grid, -1, 0, 0, 0, 1, 0, true, out)
    assert.ok((out[0] ?? 0) < (r ?? 0) * 0.5, `red behind: ${out[0]} against ${r} in front`)
    assert.ok((out[0] ?? 0) < (out[1] ?? 0) * 2.2, `colour behind: ${out[0]}, ${out[1]}`)
    // Without the visibility test, the red comes through the wall.
    sampleProbes(grid, -0.4, 0, 0, 0, 1, 0, true, out)
    const kept = out[0] ?? 0
    sampleProbes(grid, -0.4, 0, 0, 0, 1, 0, false, out)
    assert.ok((out[0] ?? 0) > kept * 1.5, `leak: ${out[0]} against ${kept}`)
})

test('a second pass adds a second bounce, and a bake is repeatable', () => {
    const { town, dusk } = redWall()
    const shape = { nx: 5, ny: 3, nz: 3, originX: -5.5, originY: 0.5, originZ: -2, spacingM: 2 }
    const once = bakeProbes(town, dusk, rays, shape, 1).grid
    const twice = bakeProbes(town, dusk, rays, shape, 2).grid
    const again = bakeProbes(town, dusk, rays, shape, 2).grid
    assert.deepEqual(twice.sh, again.sh)
    assert.deepEqual(twice.depth, again.depth)
    let first = 0
    let second = 0
    for (let index = 0; index < once.count; index++) {
        first += once.sh[index * SH_FLOATS] ?? 0
        second += twice.sh[index * SH_FLOATS] ?? 0
    }
    // More light, but not much more: each bounce is dimmer than the last.
    assert.ok(second > first * 1.02 && second < first * 1.6, `${first} then ${second}`)
})

test('moving the wall and gathering again moves the light', () => {
    const { dusk } = redWall()
    const town = buildBoxWorld({
        min: new Float32Array([-0.2, 0, -4]),
        max: new Float32Array([0, 3, 4]),
        albedo: new Float32Array([0.8, 0.1, 0.05]),
        groundAlbedo: [0.5, 0.5, 0.5],
        loose: [0],
    })
    const shape = { nx: 5, ny: 3, nz: 3, originX: -5.5, originY: 0.5, originZ: -2, spacingM: 2 }
    const { grid } = bakeProbes(town, dusk, rays, shape, 1)
    sampleProbes(grid, 1, 0, 0, 0, 1, 0, true, out)
    const [before = 0] = out
    // Push the wall far away along z, out of sight of this spot.
    town.min[2] = 40
    town.max[2] = 48
    sampleProbes(grid, 1, 0, 0, 0, 1, 0, true, out)
    assert.equal(out[0], before, 'stale: the probes still hold the old light')
    for (let index = 0; index < grid.count; index++) {
        gatherProbe(town, dusk, rays, grid, index, null)
    }
    sampleProbes(grid, 1, 0, 0, 0, 1, 0, true, out)
    const [after = 0] = out
    assert.ok(after < before * 0.75, `after: ${after} against ${before}`)
})
