import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createRng } from '@cutaway/core'

import { LANES, countNear, seedSwarm, speedBoundMPerS, stepSwarm } from './technique.ts'
import type { SwarmState, Target } from './technique.ts'

const DT = 1 / 60
const PULL = 24
const COUNT = 4000

function run(state: SwarmState, target: Target, ticks: number): void {
    for (let t = 0; t < ticks; t++) {
        stepSwarm(state, 0, state.capacity, target, PULL, DT)
    }
}

function maxDistance(state: SwarmState, target: Target): number {
    let worst = 0
    for (let i = 0; i < state.capacity; i++) {
        const at = i * LANES
        const d = Math.hypot(
            state.position[at]! - target.x,
            state.position[at + 1]! - target.y,
            state.position[at + 2]! - target.z,
        )
        worst = Math.max(worst, d)
    }
    return worst
}

test('the same seed gives the same swarm to the bit', () => {
    const target = { x: 3, y: 4, z: -2 }
    const a = seedSwarm(createRng(7), COUNT)
    const b = seedSwarm(createRng(7), COUNT)
    run(a, target, 300)
    run(b, target, 300)
    assert.deepEqual(a.position, b.position)
    assert.deepEqual(a.velocity, b.velocity)
    const c = seedSwarm(createRng(8), COUNT)
    assert.notDeepEqual(a.position, c.position)
})

test('no particle escapes, and speeds stay under the bound, over thousands of ticks', () => {
    const state = seedSwarm(createRng(1), COUNT)
    const target = { x: 0, y: 4, z: 0 }
    const bound = speedBoundMPerS(PULL)
    for (let t = 0; t < 3000; t++) {
        // A target that wanders, as a finger does.
        target.x = 12 * Math.sin(t * 0.01)
        target.z = 8 * Math.sin(t * 0.017)
        stepSwarm(state, 0, COUNT, target, PULL, DT)
        if (t % 250 !== 0) {
            continue
        }
        for (let i = 0; i < COUNT; i++) {
            const at = i * LANES
            const speed = Math.hypot(state.velocity[at]!, state.velocity[at + 1]!, state.velocity[at + 2]!)
            assert.ok(speed <= bound, `tick ${t}: particle ${i} at ${speed.toFixed(1)} m/s, bound ${bound}`)
            assert.ok(Number.isFinite(state.position[at]!), `tick ${t}: particle ${i} is not finite`)
        }
    }
    assert.ok(maxDistance(state, target) < 40, `farthest particle ${maxDistance(state, target).toFixed(1)} m`)
})

test('the swarm gathers round the target, and follows it when it moves', () => {
    const state = seedSwarm(createRng(3), COUNT)
    const here = { x: 0, y: 4, z: 0 }
    const before = countNear(state, COUNT, here, 10)
    run(state, here, 600)
    const gathered = countNear(state, COUNT, here, 10)
    assert.ok(gathered > COUNT * 0.9, `${gathered} of ${COUNT} within 10 m after ten seconds, from ${before}`)
    assert.ok(gathered > before * 2)

    const there = { x: 25, y: 4, z: 10 }
    assert.ok(countNear(state, COUNT, there, 10) < COUNT * 0.05)
    run(state, there, 600)
    assert.ok(countNear(state, COUNT, there, 10) > COUNT * 0.9)
})

test('stepping in slices is the same as stepping all at once', () => {
    const target = { x: 1, y: 3, z: 2 }
    const whole = seedSwarm(createRng(5), COUNT)
    const sliced = seedSwarm(createRng(5), COUNT)
    for (let t = 0; t < 60; t++) {
        stepSwarm(whole, 0, COUNT, target, PULL, DT)
        stepSwarm(sliced, 0, 1000, target, PULL, DT)
        stepSwarm(sliced, 1000, COUNT, target, PULL, DT)
    }
    assert.deepEqual(whole.position, sliced.position)
})

test('particles past the count are left alone', () => {
    const state = seedSwarm(createRng(9), COUNT)
    const untouched = state.position.slice(1000 * LANES)
    run({ ...state, capacity: 1000 }, { x: 0, y: 4, z: 0 }, 30)
    assert.deepEqual(state.position.slice(1000 * LANES), untouched)
})
