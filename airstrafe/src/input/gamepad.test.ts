import assert from 'node:assert/strict'
import { test } from 'node:test'

import { FORWARD, JET, JUMP, LEFT, RIGHT, SKI } from '../core/move.ts'
import { createControllerReader, findController } from './gamepad.ts'
import type { Controller } from './gamepad.ts'

const made = (axes: number[] = [0, 0, 0, 0], down: number[] = [], rest: Partial<Controller> = {}): Controller => ({
    index: 0,
    connected: true,
    mapping: 'standard',
    axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })),
    ...rest,
})

test('the sticks steer and look, and a stick at rest does neither', () => {
    const read = createControllerReader()
    assert.equal(read(made([0.05, -0.1, 0.1, 0.1]), false).used, false)
    assert.equal(read(made([-0.9, 0, 0, 0]), false).keys, LEFT)
    assert.equal(read(made([0.9, -0.9, 0, 0]), false).keys, RIGHT | FORWARD)
    const half = read(made([0, 0, 0.5, 0]), false).look.x
    const full = read(made([0, 0, 1, -1]), false).look
    assert.ok(half > 0 && half < 0.25, 'fine in the middle')
    assert.deepEqual(full, { x: 1, y: -1 })
})

test('buttons jump on the ramps, and ski and jet on the hills', () => {
    const read = createControllerReader()
    read(made(), false)
    assert.equal(read(made(undefined, [0]), false).keys, JUMP)
    assert.equal(read(made(undefined, [6]), true).keys, SKI)
    assert.equal(read(made(undefined, [7]), true).keys, SKI | JET)
})

test('restart and menu act once a press, and not for the press that connected the controller', () => {
    const read = createControllerReader()
    assert.deepEqual(read(made(undefined, [3]), false).actions, [])
    read(made(), false)
    assert.deepEqual(read(made(undefined, [3]), false).actions, ['restart'])
    assert.deepEqual(read(made(undefined, [3]), false).actions, [])
    assert.deepEqual(read(made(undefined, [9]), false).actions, ['menu'])
})

test('a fingerprint reader that says it is a gamepad is not one', () => {
    const reader = made([], [], { mapping: '', buttons: [{ pressed: false, value: 0 }] })
    assert.equal(findController([null, reader]), null)
    assert.equal(findController([made(undefined, [], { connected: false })]), null)
    const wheel = made([-1, -1, -1, -1], [], { mapping: '' })
    assert.equal(findController([wheel]), null)
    const real = made()
    assert.equal(findController([null, reader, real]), real)
})

test('the press that leaves a menu does not hop, and a stick held through it counts at once', () => {
    const read = createControllerReader()
    read(made(), false, true)
    assert.ok(read(made([-1, 0, 0, 0], [0]), false, true).actions.includes('confirm'))
    assert.equal(read(made([-1, 0, 0, 0], [0]), false).keys, LEFT)
    assert.equal(read(made([-1, 0, 0, 0]), false).keys, LEFT)
    assert.equal(read(made([-1, 0, 0, 0], [0]), false).keys, LEFT | JUMP)
})

test('a button held from before a pause still counts after it', () => {
    const read = createControllerReader()
    read(made(), true)
    assert.equal(read(made(undefined, [0]), true).keys, SKI)
    read(made(undefined, [0, 9]), true, true)
    read(made(undefined, [0]), true, true)
    assert.equal(read(made(undefined, [0, 9]), true).keys, SKI)
})

test('in a menu the stick and the cross step once for each push', () => {
    const read = createControllerReader()
    read(made(), false, true)
    assert.deepEqual(read(made([0.9, 0, 0, 0]), false, true).actions, ['right'])
    assert.deepEqual(read(made([1, 0.2, 0, 0]), false, true).actions, [])
    assert.deepEqual(read(made([0.3, 0, 0, 0]), false, true).actions, [])
    assert.deepEqual(read(made([0.9, 0, 0, 0]), false, true).actions, ['right'])
    read(made(), false, true)
    assert.deepEqual(read(made(undefined, [13]), false, true).actions, ['down'])
    assert.deepEqual(read(made(undefined, [1]), false, true).actions, ['back'])
})
