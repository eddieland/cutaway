import assert from 'node:assert/strict'
import { test } from 'node:test'

import { rayCamera } from '@cutaway/core'

import { createRay, createRayAnswer, hitBox, normalAt, pixelRay, shade, traceRay } from './technique.ts'
import type { BoxScene } from './technique.ts'

/** A ground slab and three boxes in a row along -z, each wider than the one in front. */
const scene: BoxScene = {
    count: 4,
    min: Float32Array.from([-20, -0.5, -20, -1, 0, -3, -2, 0, -6, -3, 0, -9]),
    max: Float32Array.from([20, 0, 20, 1, 2, -2, 2, 3, -5, 3, 4, -8]),
    color: Float32Array.from([0.4, 0.4, 0.4, 1, 0, 0, 0, 1, 0, 0, 0, 1]),
}
const ray = createRay()
const answer = createRayAnswer()

function aim(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): void {
    Object.assign(ray, { ox, oy, oz, dx, dy, dz })
}

test('a ray enters a box at its nearest wall, and misses one it passes beside or leaves behind', () => {
    aim(0, 1, 0, 0, 0, -1)
    assert.equal(hitBox(scene, 1, ray), 2)
    assert.equal(hitBox(scene, 2, ray), 5)
    aim(5, 1, 0, 0, 0, -1)
    assert.equal(hitBox(scene, 1, ray), Infinity, 'beside')
    aim(0, 1, -4, 0, 0, -1)
    assert.equal(hitBox(scene, 1, ray), Infinity, 'behind the eye')
    aim(0, 1, -2.5, 0, 0, -1)
    assert.equal(hitBox(scene, 1, ray), 0, 'from inside')
    // Twice the direction, half the distance: t is in lengths of the direction.
    aim(0, 1, 0, 0, 0, -2)
    assert.equal(hitBox(scene, 1, ray), 1)
})

test('every box is asked, and the nearest wins', () => {
    aim(0, 1, 0, 0, 0, -1)
    traceRay(scene, ray, true, answer)
    assert.equal(answer.tests, 4)
    assert.equal(answer.box, 1)
    assert.equal(answer.t, 2)
    // Over the first box, into the second.
    aim(0, 2.5, 0, 0, 0, -1)
    traceRay(scene, ray, true, answer)
    assert.equal(answer.box, 2)
    // Up and away: sky.
    aim(0, 1, 0, 0, 1, 0)
    traceRay(scene, ray, true, answer)
    assert.equal(answer.box, -1)
    assert.equal(answer.tests, 4)
})

test('break it: without "nearest wins" the last box hit is shown, however far', () => {
    aim(0, 1, 0, 0, 0, -1)
    traceRay(scene, ray, false, answer)
    assert.equal(answer.box, 3)
    assert.equal(answer.t, 8)
    assert.equal(answer.tests, 4)
})

test('the same answer whatever order the boxes are in, as long as the nearest wins', () => {
    const reversed: BoxScene = {
        count: 4,
        min: Float32Array.from([-3, 0, -9, -2, 0, -6, -1, 0, -3, -20, -0.5, -20]),
        max: Float32Array.from([3, 4, -8, 2, 3, -5, 1, 2, -2, 20, 0, 20]),
        color: scene.color,
    }
    const other = createRayAnswer()
    let hits = 0
    for (let n = 0; n < 400; n++) {
        aim(0.3, 1.5, 2, ((n % 20) - 10) / 14, (Math.floor(n / 20) - 12) / 20, -1)
        traceRay(scene, ray, true, answer)
        traceRay(reversed, ray, true, other)
        assert.equal(other.t, answer.t)
        assert.equal(other.box === -1 ? -1 : 3 - other.box, answer.box)
        hits += answer.box === -1 ? 0 : 1
    }
    assert.ok(hits > 200 && hits < 400, `${hits} of 400 rays landed`)
})

test('a pixel’s ray goes through that pixel: the middle of the picture looks straight ahead', () => {
    const camera = rayCamera([0, 1, 5], [0, 1, 0], 1, 9, 5)
    pixelRay(camera, 4, 2, ray)
    assert.ok(Math.abs(ray.dx) < 1e-6 && Math.abs(ray.dy) < 1e-6)
    assert.ok(Math.abs(ray.dz + 1) < 1e-6)
    pixelRay(camera, 0, 0, ray)
    assert.ok(ray.dx < 0 && ray.dy > 0, 'pixel (0, 0) is up and to the left')
    pixelRay(camera, 8, 4, ray)
    assert.ok(ray.dx > 0 && ray.dy < 0)
    // One ray a pixel: a picture of w by h asks w times h questions, each of every box.
    let tests = 0
    for (let py = 0; py < 5; py++) {
        for (let px = 0; px < 9; px++) {
            pixelRay(camera, px, py, ray)
            traceRay(scene, ray, true, answer)
            tests += answer.tests
        }
    }
    assert.equal(tests, 9 * 5 * scene.count)
})

test('the color found: a wall facing the sun is brighter than one facing away, and a miss is sky', () => {
    const normal = new Float32Array(3)
    const color = new Float32Array(3)
    // Down onto the first box's roof.
    aim(0, 5, -2.5, 0, -1, 0)
    traceRay(scene, ray, true, answer)
    normalAt(scene, ray, answer, normal)
    assert.deepEqual([...normal], [0, 1, 0])
    shade(scene, ray, answer, color)
    const roof = color[0] ?? 0
    assert.ok(roof > 0 && roof < 1)
    assert.ok((color[1] ?? 0) < 0.01, 'a red box sends back no green')
    // Its north wall, which the southern sun never reaches.
    aim(0, 1, -4, 0, 0, 1)
    traceRay(scene, ray, true, answer)
    normalAt(scene, ray, answer, normal)
    assert.deepEqual([...normal], [0, 0, -1])
    shade(scene, ray, answer, color)
    assert.ok((color[0] ?? 0) < roof)
    aim(0, 1, 0, 0, 1, 0)
    traceRay(scene, ray, true, answer)
    shade(scene, ray, answer, color)
    assert.ok((color[2] ?? 0) > (color[0] ?? 0), 'the sky overhead is blue')
})
