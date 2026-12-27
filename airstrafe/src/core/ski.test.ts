import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Terrain } from './course.ts'
import { horizontalSpeed, stepsFromRadians, vec } from './math.ts'
import { createMover, FORWARD, JET, RESPAWN, SKI } from './move.ts'
import type { Mover } from './move.ts'
import { playBot } from './play.ts'
import { createRun, createRunner, replay } from './run.ts'
import { clonePreset, steppingOf } from './settings.ts'
import type { Settings } from './settings.ts'
import { buildHills, createSkier } from './ski.ts'

/** A plane that rises by `grade` for every unit traveled toward -z, which is the way yaw 0 looks. */
const slope = (grade: number): Terrain => ({
    height: (_x, z) => -z * grade,
    normal(_x, _z, out) {
        const length = Math.sqrt(1 + grade * grade)
        Object.assign(out, vec(0, 1 / length, grade / length))
    },
})

const settings = clonePreset('ski')
const { ski } = settings
assert.ok(ski !== null)

const ride = (terrain: Terrain, speed: number, keys: number, seconds: number, yaw = 0): Mover => {
    const step = createSkier(terrain, settings, ski)
    const mover = createMover(vec(0, 0, 0))
    mover.velocity.z = -speed
    mover.onGround = true
    mover.energy = ski.energy
    const steps = (seconds * 1000) / steppingOf(settings).wallMs
    for (let i = 0; i < steps; i += 1) {
        step(mover, { yaw, keys })
    }
    return mover
}

test('on the flat, skis keep the speed that walking loses', () => {
    assert.ok(horizontalSpeed(ride(slope(0), 1000, SKI, 3).velocity) > 995)
    assert.ok(horizontalSpeed(ride(slope(0), 1000, FORWARD, 3).velocity) <= settings.engine.runSpeed + 1)
})

test('a slope turns height into speed, and speed into height', () => {
    assert.ok(horizontalSpeed(ride(slope(-0.4), 600, SKI, 2).velocity) > 900)
    assert.ok(horizontalSpeed(ride(slope(0.4), 600, SKI, 1).velocity) < 450)
})

test('carving turns you without costing speed, and turns you less the faster you go', () => {
    const quarter = stepsFromRadians(Math.PI / 2)
    const slow = ride(slope(0), 300, SKI, 0.5, quarter).velocity
    const fast = ride(slope(0), 1800, SKI, 0.5, quarter).velocity
    assert.ok(Math.abs(horizontalSpeed(slow) - 300) < 1)
    assert.ok(Math.abs(horizontalSpeed(fast) - 1800) < 1)
    assert.ok(Math.abs(slow.x) / 300 > Math.abs(fast.x) / 1800)
})

test('the jet lifts, runs dry, and fills again while it is off', () => {
    const lifted = ride(slope(0), 0, JET, 1)
    assert.ok(lifted.position.y > 50)
    assert.ok(lifted.energy < ski.energy)
    assert.ok(ride(slope(0), 0, JET, 3).energy < 15)
    const step = createSkier(slope(0), settings, ski)
    const before = lifted.energy
    for (let i = 0; i < 60; i += 1) {
        step(lifted, { yaw: 0, keys: 0 })
    }
    assert.ok(lifted.energy > before)
})

/** Speed left after falling 300 units onto a slope at 800. */
const landOn = (grade: number): number => {
    const step = createSkier(slope(grade), settings, ski)
    const mover = createMover(vec(0, 300, 0))
    mover.velocity.z = -800
    for (let i = 0; i < 1000 && !mover.onGround; i += 1) {
        step(mover, { yaw: 0, keys: SKI })
    }
    return Math.hypot(mover.velocity.x, mover.velocity.y, mover.velocity.z)
}

test('landing on a rise costs speed that landing on a fall does not', () => {
    assert.ok(landOn(-0.4) > landOn(0.4) + 200)
})

test('the bot skis the whole course, and its inputs play back to the same run', () => {
    const inputs: number[] = []
    const first = playBot('open-hills', settings, 'expert', 2, { inputs })
    assert.equal(first.phase, 'finished')
    const copy: Settings = structuredClone(settings)
    const course = buildHills()
    const again = createRun(course, copy)
    const next = replay(inputs, createRunner(course, copy), again)
    while (next()) {
        // Every recorded step.
    }
    assert.deepEqual(again.mover.position, first.mover.position)
    assert.equal(again.timeMs, first.timeMs)
})

test('going back to a checkpoint is an input, and counts as a fall', () => {
    const course = buildHills()
    const run = createRun(course, settings)
    const step = createRunner(course, settings)
    step(run, { yaw: 0, keys: RESPAWN })
    assert.equal(run.falls, 1)
    assert.equal(run.news, 'fall')
})
