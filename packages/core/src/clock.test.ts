import assert from 'node:assert/strict'
import { test } from 'node:test'

import { FixedClock } from './clock.ts'

test('runs whole steps and carries the remainder', () => {
    const clock = new FixedClock(1 / 60)
    assert.equal(clock.beginFrame(1 / 60), 1)
    assert.equal(clock.beginFrame(1 / 120), 0)
    assert.equal(clock.beginFrame(1 / 120), 1)
    assert.equal(clock.beginFrame(2 / 60), 2)
})

test('time is tick times step, with no drift', () => {
    const clock = new FixedClock(1 / 60)
    for (let i = 0; i < 6000; i++) {
        clock.step()
    }
    assert.equal(clock.tick, 6000)
    assert.equal(clock.timeS, 100)
})

test('pause stops time and single step runs exactly one', () => {
    const clock = new FixedClock()
    clock.paused = true
    assert.equal(clock.beginFrame(1), 0)
    clock.requestSingleStep()
    assert.equal(clock.beginFrame(1), 1)
    assert.equal(clock.beginFrame(1), 0)
})

test('quarter speed takes four frames per step', () => {
    const clock = new FixedClock(1 / 60)
    clock.scale = 0.25
    let steps = 0
    for (let i = 0; i < 40; i++) {
        steps += clock.beginFrame(1 / 60)
    }
    assert.equal(steps, 10)
})

test('a long stall is capped instead of replayed', () => {
    const clock = new FixedClock(1 / 60)
    assert.equal(clock.beginFrame(5), clock.maxStepsPerFrame)
    assert.equal(clock.beginFrame(1 / 60), 1)
})
