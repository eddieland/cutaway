import assert from 'node:assert/strict'
import { test } from 'node:test'

import { begin, newWalker, step } from './walk.ts'
import type { Walker, Wish } from './walk.ts'

const DT = 1 / 60
const BOUNDS = [0, 400] as const

function live(walker: Walker, wish: Wish, steps: number): void {
    for (let i = 0; i < steps; i++) {
        step(walker, wish, DT, 0.5, BOUNDS)
    }
}

test('he runs, turns round, and stops at the end of the room', () => {
    const walker = newWalker(380)
    live(walker, { go: 1, jump: false }, 60)
    assert.ok(walker.x > 399)
    assert.equal(walker.looks, 'run')
    live(walker, { go: -1, jump: false }, 30)
    assert.ok(walker.left && walker.x < 400)
})

test('a jump comes back to the ground', () => {
    const walker = newWalker(100)
    live(walker, { go: 0, jump: true }, 1)
    live(walker, { go: 0, jump: false }, 10)
    assert.equal(walker.looks, 'jump')
    live(walker, { go: 0, jump: false }, 60)
    assert.equal(walker.up, 0)
    assert.equal(walker.looks, 'stand')
})

test('an act holds him still and then ends', () => {
    const walker = newWalker(100)
    begin(walker, 'cast')
    live(walker, { go: 1, jump: false }, 20)
    assert.ok(walker.x < 101)
    assert.equal(walker.act, 'cast')
    live(walker, { go: 1, jump: false }, 20)
    assert.equal(walker.act, null)
    assert.ok(walker.x > 100)
})
