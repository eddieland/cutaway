import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    LodSelector,
    TOWN_KINDS,
    computeTownBounds,
    createLodChains,
    packLodSlots,
    pixelsPerRadian,
    scatterTown,
} from '@cutaway/core'
import type { LodChains, LodObjects, LodSettings } from '@cutaway/core'

import {
    ALLOWED_PX_STEPS,
    DISTANCE_STEPS,
    FADE_S,
    FAR_M,
    FLIGHT_S,
    HYSTERESIS,
    NEAR_M,
    applySettings,
    distanceAtStep,
    flightDistanceM,
    stepAtDistance,
    swayFactor,
    switchDistancesM,
} from './technique.ts'

/**
 * Chains like the ones the bake writes, typed in so the test runs without it: a building of 900 triangles
 * with five levels, and a small thing of 70 with three. Each kind's size is its box's diagonal.
 */
const BUILDING = [
    { errorM: 0, triangles: 900 },
    { errorM: 0.06, triangles: 450 },
    { errorM: 0.12, triangles: 225 },
    { errorM: 0.25, triangles: 110 },
    { errorM: 0.45, triangles: 10 },
]
const SMALL = [
    { errorM: 0, triangles: 70 },
    { errorM: 0.03, triangles: 35 },
    { errorM: 0.08, triangles: 10 },
]
const BUILDING_BOX = { min: [-1, 0, -0.7], max: [1, 2.2, 0.7] } as const
const SMALL_BOX = { min: [-0.15, 0, -0.15], max: [0.15, 0.4, 0.15] } as const
const BOXES = TOWN_KINDS.map((_, kind) => (kind < 8 ? BUILDING_BOX : SMALL_BOX))

function world(count: number): { objects: LodObjects; chains: LodChains; full: number } {
    const town = scatterTown(1, count)
    const bounds = computeTownBounds(town, BOXES)
    const chains = createLodChains(
        TOWN_KINDS.map((_, kind) => (kind < 8 ? BUILDING : SMALL)),
        TOWN_KINDS.map((_, kind) => (kind < 8 ? 3.1 : 0.5)),
    )
    let full = 0
    for (let i = 0; i < town.count; i++) {
        full += town.kind[i]! < 8 ? 900 : 70
    }
    return { objects: { count: town.count, center: bounds.center, scale: town.scale, kind: town.kind }, chains, full }
}

function settingsFor(overrides: Partial<Parameters<typeof applySettings>[1]> = {}): LodSettings {
    const settings: LodSettings = { allowedPx: 0, hysteresis: 0, fadeS: 0, enabled: false }
    applySettings(settings, { lod: true, hysteresis: true, crossFade: true, allowedPx: 1, ...overrides })
    return settings
}

/** Triangles the selector's current state submits, by packing it exactly as the renderer does. */
function trianglesDrawn(selector: LodSelector, objects: LodObjects, chains: LodChains): number {
    const runs = chains.errorsM.length
    const first = new Uint32Array(runs)
    const counts = new Uint32Array(runs)
    packLodSlots(selector, objects, chains, new Uint32Array(objects.count * 2), first, counts)
    let triangles = 0
    for (let run = 0; run < runs; run++) {
        triangles += counts[run]! * chains.triangles[run]!
    }
    return triangles
}

const K = pixelsPerRadian(540, Math.PI / 3)

test('each break-it switch changes exactly one setting', () => {
    const healthy = settingsFor()
    assert.deepEqual(healthy, { allowedPx: 1, hysteresis: HYSTERESIS, fadeS: FADE_S, enabled: true })
    assert.deepEqual(settingsFor({ lod: false }), { ...healthy, enabled: false })
    assert.deepEqual(settingsFor({ hysteresis: false }), { ...healthy, hysteresis: 0 })
    assert.deepEqual(settingsFor({ crossFade: false }), { ...healthy, fadeS: 0 })
    assert.equal(settingsFor({ allowedPx: 4 }).allowedPx, 4)
    assert.ok(ALLOWED_PX_STEPS.includes(1), 'the default is a position of the slider')
})

test('the distance slider runs from the near end to the far end, evenly by ratio', () => {
    assert.equal(distanceAtStep(0), NEAR_M)
    assert.ok(Math.abs(distanceAtStep(DISTANCE_STEPS) - FAR_M) < 1e-9)
    const ratio = distanceAtStep(1) / distanceAtStep(0)
    for (let step = 1; step <= DISTANCE_STEPS; step++) {
        assert.ok(Math.abs(distanceAtStep(step) / distanceAtStep(step - 1) - ratio) < 1e-9)
        assert.equal(stepAtDistance(distanceAtStep(step)), step)
    }
    assert.equal(stepAtDistance(1), 0)
    assert.equal(stepAtDistance(5000), DISTANCE_STEPS)
})

test('the flight goes out and comes back, and the sway is small', () => {
    assert.equal(flightDistanceM(0), NEAR_M)
    assert.ok(Math.abs(flightDistanceM(FLIGHT_S / 2) - FAR_M) < 1e-6)
    assert.ok(Math.abs(flightDistanceM(FLIGHT_S) - NEAR_M) < 1e-6)
    for (let t = 0.5; t < FLIGHT_S / 2; t += 0.5) {
        assert.ok(flightDistanceM(t) > flightDistanceM(t - 0.5), 'outward for the first half')
    }
    for (let t = 0; t < 20; t += 0.1) {
        assert.ok(Math.abs(swayFactor(t) - 1) <= 0.004 + 1e-12)
    }
})

test('the rings are where the rule changes its answer', () => {
    const chains = createLodChains([BUILDING])
    const out = new Float32Array(8)
    assert.equal(switchDistancesM(chains.errorsM, 0, 5, 1, K, 1, out), 4)
    for (let level = 1; level < 5; level++) {
        assert.ok(Math.abs(out[level - 1]! - BUILDING[level]!.errorM * K) < 1e-3)
    }
    switchDistancesM(chains.errorsM, 0, 5, 2, K, 4, out)
    assert.ok(Math.abs(out[0]! - (0.06 * 2 * K) / 4) < 1e-3, 'twice the size, four times the allowance')
})

test('flying out, the triangle count only falls, to under 1% of level 0 at a kilometre', () => {
    const { objects, chains, full } = world(20_000)
    const settings = settingsFor({ crossFade: false })
    const selector = new LodSelector(objects.count)
    let last = Infinity
    let far = 0
    for (let step = 0; step <= DISTANCE_STEPS; step += 4) {
        // The camera backs away from the town's edge along +z, a little above the ground.
        const d = distanceAtStep(step)
        selector.update(objects, chains, 0, 2 + d * 0.25, 60 + d, K, settings, 1 / 60)
        far = trianglesDrawn(selector, objects, chains)
        assert.ok(far <= last, `rose from ${last} to ${far} at ${Math.round(d)} m`)
        last = far
    }
    assert.ok(far > 0, 'the town is still drawn')
    assert.ok(far < full * 0.01, `${far} of ${full} triangles at ${FAR_M} m`)
})

test('with LOD off the count is the full count at any distance', () => {
    const { objects, chains, full } = world(5000)
    const selector = new LodSelector(objects.count)
    for (const d of [NEAR_M, 100, FAR_M]) {
        selector.update(objects, chains, 0, 5, 60 + d, K, settingsFor({ lod: false }), 1 / 60)
        assert.equal(trianglesDrawn(selector, objects, chains), full)
    }
})

test('the sway alone flips nothing with hysteresis on, and plenty with it off', () => {
    const { objects, chains } = world(8000)
    const switchesWhileSwaying = (hysteresis: boolean): number => {
        const settings = settingsFor({ hysteresis, crossFade: false })
        const selector = new LodSelector(objects.count)
        const d = 150
        // Let it settle: hovering out to the furthest point of the sway fixes every object's level.
        for (let frame = 0; frame < 240; frame++) {
            const at = d * swayFactor(frame / 60)
            selector.update(objects, chains, 0, 2 + at * 0.25, 60 + at, K, settings, 1 / 60)
        }
        const settled = selector.totalSwitches
        for (let frame = 240; frame < 840; frame++) {
            const at = d * swayFactor(frame / 60)
            selector.update(objects, chains, 0, 2 + at * 0.25, 60 + at, K, settings, 1 / 60)
        }
        return selector.totalSwitches - settled
    }
    assert.equal(switchesWhileSwaying(true), 0)
    assert.ok(switchesWhileSwaying(false) > 80, `${switchesWhileSwaying(false)} switches in ten seconds`)
})

test('a cross-fade draws some objects twice for a moment, and then no more', () => {
    const { objects, chains } = world(5000)
    const settings = settingsFor()
    const selector = new LodSelector(objects.count)
    selector.update(objects, chains, 0, 5, 200, K, { ...settings, fadeS: 0 }, 1 / 60)
    selector.update(objects, chains, 0, 5, 400, K, settings, 1 / 60)
    assert.ok(selector.fading > 100, 'a jump in distance starts many fades')
    for (let frame = 0; frame < FADE_S * 60 + 1; frame++) {
        selector.update(objects, chains, 0, 5, 400, K, settings, 1 / 60)
    }
    assert.equal(selector.fading, 0)
})
