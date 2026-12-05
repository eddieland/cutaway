import assert from 'node:assert/strict'
import { test } from 'node:test'

import { BOUNCE_LIGHT } from './bounce-town.ts'
import { createLitPixel, sunSettings, traceLit } from './ray-light.ts'
import { WALK_HIT, buildRayTree, rayCamera, rayTown } from './ray-walk.ts'

const town = rayTown(1, 400)
const tree = buildRayTree(town.min, town.max, town.count)
const camera = rayCamera([10, 9, 12], [0, 0, 0], 0.9, 48, 27)

function dot(a: readonly number[], b: readonly number[]): number {
    return (a[0] ?? 0) * (b[0] ?? 0) + (a[1] ?? 0) * (b[1] ?? 0) + (a[2] ?? 0) * (b[2] ?? 0)
}

/** Every pixel of the small picture, summed. */
function census(change: (settings: ReturnType<typeof sunSettings>) => void) {
    const settings = sunSettings(BOUNCE_LIGHT.sun)
    change(settings)
    const pixel = createLitPixel()
    const sum = { hits: 0, lit: 0, part: 0, ranOut: 0, tests: 0, firstTests: 0 }
    for (let py = 0; py < camera.heightPx; py++) {
        for (let px = 0; px < camera.widthPx; px++) {
            traceLit(tree, camera, px, py, settings, pixel)
            sum.hits += pixel.box >= 0 ? 1 : 0
            sum.lit += pixel.lit
            sum.part += pixel.lit > 0 && pixel.lit < settings.shadowRays ? 1 : 0
            sum.ranOut += pixel.ranOut
            sum.tests += pixel.tests
            sum.firstTests += pixel.firstTests
        }
    }
    return sum
}

test('the sun and the two directions of its face are square to one another', () => {
    const { sun, across, along } = sunSettings([0.6, 0.45, 0.3])
    for (const [a, b] of [
        [sun, across],
        [sun, along],
        [across, along],
    ] as const) {
        assert.ok(Math.abs(dot(a, b)) < 1e-6)
    }
    assert.ok(Math.abs(dot(along, along) - 1) < 1e-6)
})

test('with no second ray every hit is lit, and nothing more is tested than the first walk', () => {
    const none = census((s) => {
        s.shadowRays = 0
    })
    assert.equal(none.lit, 0)
    assert.equal(none.tests, none.firstTests)
    assert.ok(none.hits > 1000)
})

test('a point sun gives every pixel all of its rays or none; a wide sun gives some pixels a part', () => {
    const point = census((s) => {
        s.shadowRays = 4
    })
    assert.equal(point.part, 0)
    assert.ok(point.lit > 0 && point.lit < point.hits * 4, 'some of the town is in shadow and some is not')
    const wide = census((s) => {
        s.shadowRays = 4
        s.sunHalfWidth = 0.08
    })
    assert.ok(wide.part > 20, `a soft edge, got ${wide.part} pixels`)
})

test('a ray to the sun that starts on the surface is stopped by that surface', () => {
    const off = census((s) => {
        s.shadowRays = 1
    })
    const on = census((s) => {
        s.shadowRays = 1
        s.offsetM = 0
    })
    assert.ok(on.lit < off.lit * 0.9, `${on.lit} lit starting on the surface, ${off.lit} starting off it`)
})

test('a walk with too few steps is cut off and counted, never left running', () => {
    const short = census((s) => {
        s.maxSteps = 8
    })
    assert.ok(short.ranOut > 100)
    assert.equal(census(() => {}).ranOut, 0)
})

test("the first ray's log ends on the box that was hit", () => {
    const settings = sunSettings(BOUNCE_LIGHT.sun)
    const pixel = createLitPixel()
    const log = new Int32Array(512)
    traceLit(tree, camera, 24, 20, settings, pixel, log)
    assert.ok(pixel.box >= 0)
    const hits: number[] = []
    for (let step = 0; step < pixel.firstTests; step++) {
        if ((log[step] ?? 0) % 4 === WALK_HIT) {
            hits.push(tree.box[(log[step] ?? 0) >> 2] ?? -1)
        }
    }
    assert.equal(hits.at(-1), pixel.box)
})
