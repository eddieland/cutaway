import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Cell, Did, Key, Power, TILE, createBody, stepBody } from './motion.ts'
import type { Body, Grid } from './motion.ts'

/** A floor on row 8 that ends at column 10, in a wide open place. */
function floor(): Grid {
    const w = 30
    const h = 16
    const cells = new Uint8Array(w * h)
    cells.fill(Cell.solid, 8 * w, 8 * w + 10)
    return { w, h, cells }
}

const FLOOR = 8 * TILE

function standing(x: number): Body {
    const body = createBody(x, FLOOR)
    body.ground = true
    return body
}

/** The highest the feet get above the floor when jump is held for this many frames. */
function height(held: number): number {
    const grid = floor()
    const body = standing(60)
    let top = body.y
    for (let i = 0; i < 60; i++) {
        stepBody(body, i < held ? Key.jump : 0, grid, 0)
        top = Math.min(top, body.y)
    }
    return FLOOR - top
}

test('a jump is as high as the key is held, and never too small to be a jump', () => {
    assert.ok(height(30) > 3 * TILE && height(30) < 4 * TILE, `${height(30)}`)
    assert.ok(height(1) > TILE && height(1) < height(30) * 0.65, `${height(1)}`)
    assert.ok(height(10) > height(1) && height(10) < height(30))
})

/** Whether a jump works this many frames after the edge. */
function jumpsAfter(late: number): boolean {
    const grid = floor()
    const body = standing(10 * TILE - 8)
    while (body.ground) {
        stepBody(body, Key.right, grid, 0)
    }
    for (let i = 0; i < late; i++) {
        stepBody(body, Key.right, grid, 0)
    }
    return (stepBody(body, Key.right | Key.jump, grid, 0) & Did.jump) !== 0
}

test('a jump still counts a little after the edge, and not long after', () => {
    assert.ok(jumpsAfter(5))
    assert.ok(!jumpsAfter(9))
})

test('a jump pressed a little before the ground happens on the ground', () => {
    const grid = floor()
    const body = createBody(60, FLOOR - 16)
    body.vy = 3
    let did = stepBody(body, Key.jump, grid, 0)
    for (let i = 0; i < 8; i++) {
        did |= stepBody(body, Key.jump, grid, 0)
    }
    assert.ok((did & Did.jump) !== 0)
})

test('a dash leaves a cast where it began, and the flame leaps back into it with a hop', () => {
    const grid = floor()
    const body = standing(60)
    for (let i = 0; i < 14; i++) {
        stepBody(body, Key.jump, grid, Power.back)
    }
    const { x } = body
    stepBody(body, Key.right | Key.dash, grid, Power.back)
    const { castX, castY } = body
    assert.ok(Math.abs(castX - x) < 3)
    for (let i = 0; i < 12; i++) {
        stepBody(body, Key.right, grid, Power.back)
    }
    assert.ok(body.x > castX + 40)
    let did = 0
    for (let i = 0; i < 6 && (did & Did.arrive) === 0; i++) {
        did |= stepBody(body, Key.dash, grid, Power.back)
    }
    assert.deepEqual([body.x, body.y], [castX, castY])
    assert.ok((did & Did.hop) !== 0 && body.vy < 0)
})
