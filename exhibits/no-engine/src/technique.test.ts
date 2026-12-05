import assert from 'node:assert/strict'
import { test } from 'node:test'

import { extractPlanes, lookAt, mat4, multiply, normalizePlanes, perspective } from '@cutaway/core'

import {
    INDIRECT_U32S,
    countCommands,
    cullTown,
    planDraws,
    totalCommands,
    writeIndirect,
    zeroCommands,
} from './technique.ts'

/** Three kinds: 10, 0 and 7 objects. */
const KIND_START = [0, 10, 10, 17]

test('one draw a kind, or pieces of so many objects; an empty kind has no draw', () => {
    const whole = planDraws(KIND_START, Infinity)
    assert.equal(whole.count, 2)
    assert.deepEqual([...whole.kind], [0, 2])
    assert.deepEqual([...whole.firstSlot], [0, 10])
    assert.deepEqual([...whole.capacity], [10, 7])
    const pieces = planDraws(KIND_START, 4)
    assert.equal(pieces.count, 3 + 2)
    assert.deepEqual([...pieces.kind], [0, 0, 0, 2, 2])
    assert.deepEqual([...pieces.firstSlot], [0, 4, 8, 10, 14])
    assert.deepEqual([...pieces.capacity], [4, 4, 2, 4, 3])
})

test("survivors are listed kind by kind, from each kind's own start", () => {
    // A camera at the origin looking down -z: objects at z = -10 are in view, objects at z = +10 are not.
    const view = lookAt(mat4(), 0, 0, 0, 0, 0, -1)
    const projection = perspective(mat4(), Math.PI / 2, 1, 1, 100, true)
    const planes = normalizePlanes(extractPlanes(multiply(mat4(), projection, view), true, new Float32Array(24)))
    const center = new Float32Array(17 * 3)
    const radius = new Float32Array(17).fill(0.5)
    const inView = new Set([1, 4, 5, 12, 16])
    for (let i = 0; i < 17; i++) {
        center[i * 3 + 2] = inView.has(i) ? -10 : 10
    }
    const slots = new Uint32Array(17)
    const visible = new Uint32Array(3)
    assert.equal(cullTown(planes, center, radius, KIND_START, slots, visible), 5)
    assert.deepEqual([...visible], [3, 0, 2])
    assert.deepEqual([...slots.subarray(0, 3)], [1, 4, 5])
    assert.deepEqual([...slots.subarray(10, 12)], [12, 16])
})

test("each draw is told how many of its kind's survivors fall to it", () => {
    const plan = planDraws(KIND_START, 4)
    const out = new Uint32Array(plan.count * INDIRECT_U32S)
    const indexCount = new Uint32Array([36, 12, 60])
    const firstIndex = new Uint32Array([0, 36, 48])
    const baseVertex = new Uint32Array([0, 24, 32])
    // Six of kind 0 in view, one of kind 2.
    const busy = writeIndirect(plan, new Uint32Array([6, 0, 1]), KIND_START, indexCount, firstIndex, baseVertex, out)
    assert.equal(busy, 3)
    const instances = [0, 1, 2, 3, 4].map((d) => out[d * INDIRECT_U32S + 1])
    assert.deepEqual(instances, [4, 2, 0, 1, 0])
    assert.deepEqual([...out.subarray(3 * INDIRECT_U32S, 4 * INDIRECT_U32S)], [60, 1, 48, 32, 0])
})

test('a frame is a handful of commands plus two a draw; a bundle makes the draws one command', () => {
    assert.equal(totalCommands(zeroCommands()), 0)
    const few = countCommands(17, false)
    assert.equal(few.draw, 18)
    assert.equal(few.setBindGroup, 19)
    assert.equal(totalCommands(few), 3 + 1 + 2 + 19 + 1 + 1 + 18 + 1)
    const many = countCommands(12_500, false)
    assert.equal(totalCommands(many) - totalCommands(few), 2 * (12_500 - 17))
    assert.equal(totalCommands(countCommands(12_500, true)), 6)
})
