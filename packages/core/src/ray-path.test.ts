import assert from 'node:assert/strict'
import { test } from 'node:test'

import { BOUNCE_LIGHT } from './bounce-town.ts'
import { sunSettings } from './ray-light.ts'
import { GUESS_SIDE, createGuesses, createTracedPath, shownBrightness, tracePath } from './ray-path.ts'
import { buildRayTree, rayCamera } from './ray-walk.ts'

/** A floor, a red wall the sun shines on, and a roof that shades the floor in front of the wall. */
const min = new Float32Array([-20, -1, -20, -3, 0, 2, -3, 2.6, -3])
const max = new Float32Array([20, 0, 20, 3, 3, 2.3, 3, 2.9, 2])
const albedo = new Float32Array([0.5, 0.5, 0.5, 0.9, 0.1, 0.1, 0.5, 0.5, 0.5])
const tree = buildRayTree(min, max, 3)
const camera = rayCamera([0, 1.6, -7], [0, 0.8, 1], 0.9, 24, 16)
const settings = sunSettings(BOUNCE_LIGHT.sun)
settings.sunHalfWidth = 0.03
const guesses = createGuesses()
const path = createTracedPath()

test('the table of directions is unit length, above the surface, and weighted towards straight up', () => {
    let height = 0
    for (let n = 0; n < GUESS_SIDE * GUESS_SIDE; n++) {
        const [x = 0, y = 0, z = 0] = guesses.subarray(n * 4, n * 4 + 3)
        assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-6)
        assert.ok(z > 0 && x !== 0 && y !== 0)
        height += z
    }
    // Evenly over the dome the mean height would be 1/2; weighted by the angle it is 2/3.
    assert.ok(Math.abs(height / GUESS_SIDE ** 2 - 2 / 3) < 0.01)
})

test('the same pixel and sample give the same path; another sample gives another', () => {
    tracePath(tree, albedo, camera, 12, 12, 5, 2, settings, guesses, path)
    const first = [...path.points.subarray(0, path.hits * 3), ...path.light]
    tracePath(tree, albedo, camera, 12, 12, 5, 2, settings, guesses, path)
    assert.deepEqual([...path.points.subarray(0, path.hits * 3), ...path.light], first)
    tracePath(tree, albedo, camera, 12, 12, 6, 2, settings, guesses, path)
    assert.notDeepEqual([...path.points.subarray(0, path.hits * 3), ...path.light], first)
})

test('with no bounces a path lands once, and what the sun does not reach is black', () => {
    let dark = 0
    for (let py = 0; py < camera.heightPx; py++) {
        for (let px = 0; px < camera.widthPx; px++) {
            tracePath(tree, albedo, camera, px, py, 0, 0, settings, guesses, path)
            assert.ok(path.hits <= 1)
            if (path.hits === 1 && path.lit[0] === 0) {
                dark += 1
                assert.equal(shownBrightness(path.light), 0)
            }
        }
    }
    assert.ok(dark > 20, `${dark} pixels in shadow`)
})

/** The picture after `samples` paths a pixel, as two: the even-numbered paths' average and the odd ones'. */
function halves(samples: number, bounces: number): { noise: number; red: number } {
    const pixels = camera.widthPx * camera.heightPx
    const even = new Float64Array(pixels * 3)
    const odd = new Float64Array(pixels * 3)
    for (let n = 0; n < pixels; n++) {
        const px = n % camera.widthPx
        const py = Math.floor(n / camera.widthPx)
        for (let sample = 0; sample < samples; sample++) {
            tracePath(tree, albedo, camera, px, py, sample, bounces, settings, guesses, path)
            const sum = sample % 2 === 0 ? even : odd
            for (let c = 0; c < 3; c++) {
                sum[n * 3 + c] = (sum[n * 3 + c] ?? 0) + (path.light[c] ?? 0) / (samples / 2)
            }
        }
    }
    let noise = 0
    let red = 0
    for (let n = 0; n < pixels; n++) {
        noise += Math.abs(shownBrightness(even, n * 3) - shownBrightness(odd, n * 3)) / pixels
        red += ((even[n * 3] ?? 0) + (odd[n * 3] ?? 0) - (even[n * 3 + 1] ?? 0) - (odd[n * 3 + 1] ?? 0)) / pixels
    }
    return { noise, red }
}

test('the noise halves each time the samples quadruple', () => {
    const at16 = halves(16, 1).noise
    const at64 = halves(64, 1).noise
    const at256 = halves(256, 1).noise
    assert.ok(at16 / at64 > 1.6 && at16 / at64 < 2.5, `16 to 64: ${at16} to ${at64}`)
    assert.ok(at64 / at256 > 1.6 && at64 / at256 < 2.5, `64 to 256: ${at64} to ${at256}`)
})

test('a bounce brings the red wall onto the floor', () => {
    const none = halves(32, 0)
    const one = halves(32, 1)
    assert.ok(one.red > none.red * 1.2, `red with a bounce ${one.red}, without ${none.red}`)
})
