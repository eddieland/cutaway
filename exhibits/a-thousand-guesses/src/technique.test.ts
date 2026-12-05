import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    BOUNCE_LIGHT,
    GUESS_SIDE,
    PATH_MAX_BOUNCES,
    buildRayTree,
    createGuesses,
    createTracedPath,
    rayCamera,
    rayTown,
    shownBrightness,
    sunSettings,
    tracePath,
} from '@cutaway/core'

import { createGuess, fold, followPath, guessDirection, noiseBetween } from './technique.ts'

const town = rayTown(1, 600)
const tree = buildRayTree(town.min, town.max, town.count)
/** Every box a mid gray, but a few red ones, so that color has somewhere to come from. */
const albedo = new Float32Array(town.count * 3).fill(0.5)
for (let box = 0; box < town.count; box += 7) {
    albedo.set([0.9, 0.1, 0.1], box * 3)
}
const camera = rayCamera([9, 7, 11], [0, 0, 0], 0.9, 32, 18)
const sun = sunSettings(BOUNCE_LIGHT.sun)
sun.sunHalfWidth = 0.03
const guesses = createGuesses()

test("the table is this file's formula, worked out for 64 by 64 pairs", () => {
    const direction = new Float32Array(3)
    for (let n = 0; n < GUESS_SIDE * GUESS_SIDE; n += 37) {
        guessDirection(
            ((n % GUESS_SIDE) + 0.5) / GUESS_SIDE,
            (Math.floor(n / GUESS_SIDE) + 0.5) / GUESS_SIDE,
            direction,
        )
        assert.deepEqual([...direction], [...guesses.subarray(n * 4, n * 4 + 3)])
    }
})

test("a path here is core's path: the same boxes, the same answers from the sun, the same light", () => {
    const mine = createGuess(PATH_MAX_BOUNCES)
    const reference = createTracedPath()
    let landings = 0
    let bounced = 0
    for (let py = 0; py < camera.heightPx; py++) {
        for (let px = 0; px < camera.widthPx; px++) {
            for (const [sample, bounces] of [
                [0, 0],
                [3, 1],
                [9, 4],
            ] as const) {
                followPath(tree, albedo, camera, px, py, sample, bounces, sun, guesses, mine)
                tracePath(tree, albedo, camera, px, py, sample, bounces, sun, guesses, reference)
                assert.equal(mine.hits, reference.hits, `pixel ${px}, ${py}`)
                assert.deepEqual([...mine.box.subarray(0, mine.hits)], [...reference.box.subarray(0, mine.hits)])
                assert.deepEqual([...mine.sawSun.subarray(0, mine.hits)], [...reference.lit.subarray(0, mine.hits)])
                assert.deepEqual([...mine.light], [...reference.light])
                landings += mine.hits
                bounced += mine.hits > 1 ? 1 : 0
            }
        }
    }
    assert.ok(landings > 1500 && bounced > 300, `${landings} landings, ${bounced} paths that landed twice`)
})

/** The picture after `samples` guesses a pixel, as its two averages. */
function picture(samples: number, bounces: number): { even: Float32Array; odd: Float32Array } {
    const pixels = camera.widthPx * camera.heightPx
    const even = new Float32Array(pixels * 3)
    const odd = new Float32Array(pixels * 3)
    const guess = createGuess(PATH_MAX_BOUNCES)
    for (let n = 0; n < pixels; n++) {
        for (let sample = 0; sample < samples; sample++) {
            followPath(
                tree,
                albedo,
                camera,
                n % camera.widthPx,
                Math.floor(n / camera.widthPx),
                sample,
                bounces,
                sun,
                guesses,
                guess,
            )
            fold(sample % 2 === 0 ? even : odd, n * 3, sample >> 1, guess.light)
        }
    }
    return { even, odd }
}

test('folding guesses in one at a time gives their mean', () => {
    const average = new Float32Array(3)
    const lights = [
        [1, 0, 4],
        [3, 2, 0],
        [2, 4, 2],
        [2, 2, 2],
    ]
    lights.forEach((light, count) => {
        fold(average, 0, count, Float32Array.from(light))
    })
    assert.deepEqual([...average], [2, 2, 2])
})

test('four times the guesses, half the noise: 16 to 64, and 64 to 256', () => {
    const noise = [16, 64, 256].map((samples) => {
        const { even, odd } = picture(samples, 1)
        return noiseBetween(even, odd, shownBrightness)
    })
    const [at16 = 0, at64 = 0, at256 = 0] = noise
    assert.ok(at16 / at64 > 1.6 && at16 / at64 < 2.5, `16 to 64: ${at16} to ${at64}`)
    assert.ok(at64 / at256 > 1.6 && at64 / at256 < 2.5, `64 to 256: ${at64} to ${at256}`)
})

/** Pixels with no light at all after two guesses. */
function blackPixels(bounces: number): number {
    const { even } = picture(2, bounces)
    let black = 0
    for (let at = 0; at < even.length; at += 3) {
        black += shownBrightness(even, at) === 0 ? 1 : 0
    }
    return black
}

test('with no bounces every shadow is black; one bounce puts light in them', () => {
    const none = blackPixels(0)
    const one = blackPixels(1)
    assert.ok(none > 40 && one < none / 2, `${none} black pixels with no bounce, ${one} with one`)
})
