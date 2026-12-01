import assert from 'node:assert/strict'
import { test } from 'node:test'

import { ResolutionGovernor } from './governor.ts'

function run(governor: ResolutionGovernor, frameMs: number, frames: number): number {
    let changes = 0
    for (let i = 0; i < frames; i++) {
        if (governor.update(frameMs)) {
            changes += 1
        }
    }
    return changes
}

test('holds the cap while frames are on budget', () => {
    const governor = new ResolutionGovernor(2)
    assert.equal(run(governor, 16.7, 1000), 0)
    assert.equal(governor.ratio, 2)
})

test('steps down under sustained load, never below the floor', () => {
    const governor = new ResolutionGovernor(2)
    run(governor, 30, 20)
    assert.equal(governor.ratio, 1.75)
    run(governor, 30, 1000)
    assert.equal(governor.ratio, 1)
})

test('a single hitch does not change resolution', () => {
    const governor = new ResolutionGovernor(2)
    governor.update(200)
    assert.equal(run(governor, 16, 100), 0)
    assert.equal(governor.ratio, 2)
})

test('recovers when frames are comfortable again', () => {
    const governor = new ResolutionGovernor(2)
    run(governor, 30, 20)
    run(governor, 16, 180)
    assert.equal(governor.ratio, 2)
})

test('backs off after a raise that did not stick', () => {
    const governor = new ResolutionGovernor(2)
    // Down to 1.75, back up to 2, and straight down again.
    run(governor, 30, 20)
    run(governor, 16, 180)
    run(governor, 30, 20)
    assert.equal(governor.ratio, 1.75)
    run(governor, 16, 180)
    assert.equal(governor.ratio, 1.75, 'waits longer before the second attempt')
    run(governor, 16, 180)
    assert.equal(governor.ratio, 2)
})

test('disabled means fixed', () => {
    const governor = new ResolutionGovernor(2)
    governor.enabled = false
    assert.equal(run(governor, 100, 500), 0)
})
