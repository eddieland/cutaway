import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    BOUNCE_LIGHT,
    MAX_SHADOW_RAYS,
    buildRayTree,
    createLitPixel,
    createWalkHit,
    rayCamera,
    rayTown,
    sunSettings,
    traceLit,
    walkRay,
} from '@cutaway/core'
import type { SunSettings } from '@cutaway/core'

import { askTheSun, createLanding, createSunAnswer, land } from './technique.ts'

const town = rayTown(1, 600)
const tree = buildRayTree(town.min, town.max, town.count)
const camera = rayCamera([9, 7, 11], [0, 0, 0], 0.9, 64, 36)

/** Every pixel by this file's steps, checked against core's reference as it goes. */
function census(change: (sun: SunSettings) => void) {
    const sun = sunSettings(BOUNCE_LIGHT.sun)
    change(sun)
    const pixel = createLitPixel()
    const hit = createWalkHit()
    const landing = createLanding()
    const answer = createSunAnswer(MAX_SHADOW_RAYS)
    const sum = { hits: 0, seen: 0, asked: 0, part: 0, cutOff: 0 }
    for (let py = 0; py < camera.heightPx; py++) {
        for (let px = 0; px < camera.widthPx; px++) {
            traceLit(tree, camera, px, py, sun, pixel)
            if (pixel.box === -1) {
                continue
            }
            const [dx = 0, dy = 0, dz = 0] = pixel.direction
            walkRay(tree, camera.eye[0], camera.eye[1], camera.eye[2], dx, dy, dz, 1e9, false, sun.maxSteps, hit)
            land(tree, hit.node, camera.eye, pixel.direction, hit.t, sun.offsetM, landing)
            askTheSun(tree, landing, px, py, sun, answer)
            assert.deepEqual(landing.start, pixel.start)
            assert.equal(answer.seen, pixel.lit, `pixel ${px}, ${py}`)
            assert.equal(answer.tests, pixel.tests - pixel.firstTests)
            sum.hits += 1
            sum.seen += answer.seen
            sum.asked += answer.asked
            sum.part += answer.seen > 0 && answer.seen < answer.asked ? 1 : 0
            sum.cutOff += answer.cutOff
        }
    }
    return sum
}

test("the second ray is core's, pixel for pixel, and part of the town is in shadow", () => {
    const one = census((sun) => {
        sun.shadowRays = 1
    })
    assert.ok(one.hits > 1500)
    assert.ok(one.seen > one.asked * 0.2 && one.seen < one.asked * 0.9, `${one.seen} of ${one.asked} saw the sun`)
})

test('a point sun has no soft edge; a wide sun gives many pixels part of it', () => {
    const point = census((sun) => {
        sun.shadowRays = 4
    })
    assert.equal(point.part, 0)
    const wide = census((sun) => {
        sun.shadowRays = 4
        sun.sunHalfWidth = 0.08
    })
    assert.ok(wide.part > 40, `${wide.part} pixels see part of the sun`)
})

test('a ray that starts on the surface is stopped by it: far fewer reach the sun', () => {
    const off = census((sun) => {
        sun.shadowRays = 1
    })
    const on = census((sun) => {
        sun.shadowRays = 1
        sun.offsetM = 0
    })
    assert.ok(on.seen < off.seen * 0.9, `${on.seen} on the surface, ${off.seen} off it`)
})

test('with no second ray nothing is asked', () => {
    const none = census((sun) => {
        sun.shadowRays = 0
    })
    assert.equal(none.asked, 0)
    assert.equal(none.seen, 0)
})

test('a walk to the sun given too few steps is cut off and counted', () => {
    const sun = sunSettings(BOUNCE_LIGHT.sun)
    const pixel = createLitPixel()
    const landing = createLanding()
    const answer = createSunAnswer(MAX_SHADOW_RAYS)
    let cutOff = 0
    for (let py = 0; py < camera.heightPx; py++) {
        for (let px = 0; px < camera.widthPx; px++) {
            // The first ray with all its steps, so that there is somewhere to stand; the second with four.
            sun.maxSteps = 512
            traceLit(tree, camera, px, py, sun, pixel)
            if (pixel.box === -1) {
                continue
            }
            landing.start.set(pixel.start)
            sun.maxSteps = 4
            askTheSun(tree, landing, px, py, sun, answer)
            cutOff += answer.cutOff
        }
    }
    assert.ok(cutOff > 50, `${cutOff} cut off`)
})
