import assert from 'node:assert/strict'
import { test } from 'node:test'

import { lookAt, mat4, multiply, perspective } from '@cutaway/core'

import {
    clearPicture,
    copySprite,
    createCorner,
    createPicture,
    createTally,
    drawLine,
    fillTriangle,
    project,
} from './technique.ts'
import type { Corner, FillOptions, Program } from './technique.ts'

const ON: FillOptions = { depthTest: true, blend: true, perspective: true }
const white: Program = (_fragment, out) => {
    out.fill(1)
}
const near: Program = (_fragment, out) => {
    out.set([1, 0, 0])
}
const far: Program = (_fragment, out) => {
    out.set([0, 0, 1])
}
const showU: Program = (fragment, out) => {
    out.fill(fragment.u)
}

function square(depth: number): [Corner, Corner, Corner] {
    return [corner(0, 0, depth), corner(0, 8, depth), corner(8, 0, depth)]
}

function corner(x: number, y: number, depth = 0.5): Corner {
    return { ...createCorner(), x, y, depth }
}

function coloredPixels(color: Float32Array): number {
    let count = 0
    for (let i = 0; i < color.length; i += 3) {
        count += color[i]! > 0 ? 1 : 0
    }
    return count
}

test('a sprite copies only the pixels it covers, and only those on the picture', () => {
    const picture = createPicture(8, 8)
    const sprite = {
        widthPx: 4,
        heightPx: 4,
        color: new Float32Array(48).fill(1),
        // A fat plus sign: every pixel but the four corners.
        cover: new Uint8Array([0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 0]),
    }
    const tally = createTally()
    copySprite(picture, sprite, 2, 2, tally)
    assert.equal(tally.colored, 12)
    assert.equal(coloredPixels(picture.color), 12)
    // Half off the left edge: only its right two columns land.
    const clipped = createTally()
    copySprite(picture, sprite, -2, 0, clipped)
    assert.equal(clipped.colored, 6)
})

test('with no depth in 2D, the last copy wins', () => {
    const picture = createPicture(2, 1)
    const red = { widthPx: 2, heightPx: 1, color: new Float32Array([1, 0, 0, 1, 0, 0]), cover: new Uint8Array([1, 1]) }
    const blue = { widthPx: 1, heightPx: 1, color: new Float32Array([0, 0, 1]), cover: new Uint8Array([1]) }
    const tally = createTally()
    copySprite(picture, blue, 0, 0, tally)
    copySprite(picture, red, 0, 0, tally)
    assert.deepEqual([...picture.color.subarray(0, 3)], [1, 0, 0])
    // Three pixels were colored to fill a picture of two: overdraw.
    assert.equal(tally.colored, 3)
})

test('a line colors one pixel per step along its longer direction', () => {
    const picture = createPicture(16, 16)
    const tally = createTally()
    drawLine(picture, 0.5, 0.5, 10.5, 4.5, 1, 1, 1, tally)
    assert.equal(tally.colored, 11)
    assert.equal(coloredPixels(picture.color), 11)
})

test('two triangles that share an edge color every pixel of their square exactly once', () => {
    const picture = createPicture(8, 8)
    const tally = createTally()
    const a = corner(0, 0)
    const b = corner(8, 0)
    const c = corner(8, 8)
    const d = corner(0, 8)
    fillTriangle(picture, a, d, c, white, ON, tally)
    fillTriangle(picture, a, c, b, white, { ...ON, depthTest: false }, tally)
    assert.equal(tally.triangles, 2)
    // 64 pixels, 64 colorings: none on the shared diagonal was colored twice or missed.
    assert.equal(tally.colored, 64)
    assert.equal(coloredPixels(picture.color), 64)
    assert.equal(tally.tested, 128)
})

test('a triangle seen from behind is skipped', () => {
    const picture = createPicture(8, 8)
    const tally = createTally()
    fillTriangle(picture, corner(0, 0), corner(8, 0), corner(8, 8), white, ON, tally)
    assert.equal(tally.triangles, 0)
    assert.equal(tally.colored, 0)
})

test('the depth test keeps the nearest, whatever the order; without it the last drawn wins', () => {
    for (const depthTest of [true, false]) {
        const picture = createPicture(8, 8)
        clearPicture(picture, 0, 0, 0)
        const tally = createTally()
        // Near first, then far: the wrong order for a painter.
        fillTriangle(picture, ...square(0.2), near, { ...ON, depthTest }, tally)
        fillTriangle(picture, ...square(0.8), far, { ...ON, depthTest }, tally)
        const red = picture.color[0]!
        assert.equal(red, depthTest ? 1 : 0)
        // 28 pixels have their middles inside the triangle. Tested, the far one colors none; untested, all 28 again.
        assert.equal(tally.colored, depthTest ? 28 : 56)
    }
})

test('blending hands each pixel its share of the corners; switched off, corner a alone', () => {
    const picture = createPicture(8, 8)
    const a = { ...corner(0, 0), r: 1, g: 0, b: 0 }
    const b = { ...corner(8, 0), r: 0, g: 1, b: 0 }
    const c = { ...corner(0, 8), r: 0, g: 0, b: 1 }
    let sum = 0
    const show: Program = (fragment, out) => {
        sum = fragment.wa + fragment.wb + fragment.wc
        out.set([fragment.r, fragment.g, fragment.b])
    }
    fillTriangle(picture, a, c, b, show, ON, createTally())
    assert.ok(Math.abs(sum - 1) < 1e-6)
    // The pixel nearest corner b is mostly green; the one nearest a mostly red.
    assert.ok(picture.color[6 * 3 + 1]! > 0.8)
    assert.ok(picture.color[0]! > 0.8)
    fillTriangle(picture, a, c, b, show, { ...ON, depthTest: false, blend: false }, createTally())
    assert.deepEqual([...picture.color.subarray(6 * 3, 6 * 3 + 3)], [1, 0, 0])
})

test('a triangle that leans away blends differently with perspective than without', () => {
    // Corner c is ten times farther than a and b, so halfway down the picture is far less than halfway to c.
    const a = { ...corner(0, 0), invW: 1, u: 0 }
    const b = { ...corner(16, 0), invW: 1, u: 0 }
    const c = { ...corner(0, 16), invW: 0.1, u: 1 }
    const read = (perspectiveOn: boolean): number => {
        const picture = createPicture(16, 16)
        fillTriangle(picture, a, c, b, showU, { ...ON, perspective: perspectiveOn }, createTally())
        return picture.color[(8 * 16 + 1) * 3]!
    }
    assert.ok(Math.abs(read(false) - 0.53) < 0.02)
    assert.ok(read(true) < 0.12)
})

test('project puts the point the eye looks at in the middle, and far things nearer the middle', () => {
    const view = lookAt(mat4(), 0, 0, 5, 0, 0, 0)
    const camera = multiply(mat4(), perspective(mat4(), 1, 1, 0.1, 100, true), view)
    const picture = createPicture(100, 100)
    const out = createCorner()
    assert.ok(project(camera, 0, 0, 0, picture, out))
    assert.ok(Math.abs(out.x - 50) < 1e-4 && Math.abs(out.y - 50) < 1e-4)
    assert.ok(project(camera, 1, 1, 0, picture, out))
    const nearX = out.x
    // Up in the world is towards row 0.
    assert.ok(out.y < 50)
    assert.ok(project(camera, 1, 1, -20, picture, out))
    assert.ok(out.x > 50 && out.x < nearX)
    // Behind the eye there is nowhere to land.
    assert.ok(!project(camera, 0, 0, 9, picture, out))
})

test('a triangle wound counterclockwise in the world faces the eye that looks at its front', () => {
    const view = lookAt(mat4(), 0, 0, 5, 0, 0, 0)
    const camera = multiply(mat4(), perspective(mat4(), 1, 1, 0.1, 100, true), view)
    const picture = createPicture(32, 32)
    const [a, b, c] = [createCorner(), createCorner(), createCorner()]
    project(camera, -1, -1, 0, picture, a)
    project(camera, 1, -1, 0, picture, b)
    project(camera, 0, 1, 0, picture, c)
    const tally = createTally()
    fillTriangle(picture, a, b, c, white, ON, tally)
    assert.equal(tally.triangles, 1)
    assert.ok(tally.colored > 50)
})
