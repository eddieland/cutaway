import assert from 'node:assert/strict'
import { test } from 'node:test'

import { ResolutionGovernor, RingBuffer } from '@cutaway/core'

import {
    CYCLE_S,
    DEFAULT_FLOOR,
    FLOOR_STEPS,
    LoadPilot,
    MAX_LAYERS,
    applySettings,
    overBudgetShare,
    pixelsDrawn,
} from './technique.ts'

const BUDGET_MS = 1000 / 60

/**
 * A device whose frame costs a fixed amount plus so much for every million pixels of every layer of fog: the
 * fill-bound GPU the exhibit is about. `msPerLayerMegapixel` says how fast it is.
 */
function deviceFrameMs(layers: number, ratio: number, msPerLayerMegapixel: number): number {
    return 4 + (layers * pixelsDrawn(390, 844, ratio) * msPerLayerMegapixel) / 1e6
}

/** Run the fog's autopilot on a modelled phone for `seconds`. Returns what the governor and the frames did. */
function run(seconds: number, governed: boolean, msPerLayerMegapixel: number) {
    const governor = new ResolutionGovernor(2, BUDGET_MS)
    const pilot = new LoadPilot()
    const frames = new RingBuffer(seconds * 60)
    let changes = 0
    let lowest = governor.ratio
    for (let frame = 0; frame < seconds * 60; frame++) {
        applySettings(governor, { governed, floorRatio: DEFAULT_FLOOR })
        pilot.step(1 / 60, governor.ratio, governor.minRatio, governor.maxRatio, governed)
        const ms = deviceFrameMs(pilot.layers, governor.ratio, msPerLayerMegapixel)
        frames.push(ms)
        changes += governor.update(ms) ? 1 : 0
        lowest = Math.min(lowest, governor.ratio)
    }
    const over = overBudgetShare((age) => frames.recent(age), frames.length, BUDGET_MS)
    return { changes, lowest, over, final: governor.ratio, peak: pilot.peak }
}

test('pixels are the buffer the canvas really has', () => {
    assert.equal(pixelsDrawn(390, 844, 2), 780 * 1688)
    assert.equal(pixelsDrawn(390, 844, 1), 390 * 844)
    assert.equal(pixelsDrawn(960, 540, 0.5), 480 * 270)
    assert.equal(pixelsDrawn(390, 844, 1.25), 487 * 1055, 'a part pixel is not drawn')
})

test('the break-it switch locks the resolution at native; the floor bounds the governor', () => {
    const governor = new ResolutionGovernor(2, BUDGET_MS)
    applySettings(governor, { governed: true, floorRatio: 0.5 })
    assert.deepEqual([governor.enabled, governor.minRatio, governor.ratio], [true, 0.5, 2])
    for (let frame = 0; frame < 2000; frame++) {
        governor.update(40)
    }
    assert.equal(governor.ratio, 0.5, 'slow frames take it to the floor and no further')
    applySettings(governor, { governed: true, floorRatio: 1 })
    assert.equal(governor.ratio, 1, 'a raised floor lifts it at once')
    applySettings(governor, { governed: false, floorRatio: 1 })
    assert.deepEqual([governor.enabled, governor.ratio], [false, 2])
    assert.equal(governor.update(40), false, 'locked: frame times are ignored')
    assert.ok(FLOOR_STEPS.includes(DEFAULT_FLOOR))
    // A screen with a pixel ratio of 1 has nothing above its floor unless the floor is lowered.
    const plain = new ResolutionGovernor(1, BUDGET_MS)
    applySettings(plain, { governed: true, floorRatio: 2 })
    assert.equal(plain.minRatio, 1)
})

test('the fog rolls in and clears once a cycle, and never quite goes', () => {
    const pilot = new LoadPilot()
    let most = 0
    let least = Infinity
    for (let frame = 0; frame < CYCLE_S * 60; frame++) {
        pilot.step(1 / 60, 1, 0.5, 2)
        most = Math.max(most, pilot.layers)
        least = Math.min(least, pilot.layers)
    }
    assert.equal(most, 12)
    assert.equal(least, 2)
})

test('the autopilot finds the edge of whatever device it is on', () => {
    // A device that never slows: the governor never acts, so each cycle brings twice the fog, up to the most.
    const idle = new LoadPilot()
    for (let frame = 0; frame < CYCLE_S * 60 * 5; frame++) {
        idle.step(1 / 60, 2, 0.5, 2)
    }
    assert.equal(idle.peak, MAX_LAYERS)
    // A device pinned to its floor: each cycle brings less.
    const swamped = new LoadPilot()
    for (let frame = 0; frame < CYCLE_S * 60 * 3; frame++) {
        swamped.step(1 / 60, 0.5, 0.5, 2)
    }
    assert.ok(swamped.peak < 12 * 0.6, `peak ${swamped.peak}`)
    // A screen with no room to scale is not "on its floor": there is nothing to learn from it.
    const fixed = new LoadPilot()
    for (let frame = 0; frame < CYCLE_S * 60 * 2; frame++) {
        fixed.step(1 / 60, 1, 1, 1)
    }
    assert.ok(fixed.peak >= 12)
})

test('on a modelled phone the governor gives up pixels and keeps the frames', () => {
    // 1.5 ms per layer per million pixels: twelve layers at native is 4 + 12 * 1.32 * 1.5 = 28 ms.
    const governed = run(CYCLE_S * 6, true, 1.5)
    const locked = run(CYCLE_S * 6, false, 1.5)
    assert.ok(governed.lowest < 2, 'the resolution came down')
    assert.ok(governed.changes >= 6, `${governed.changes} changes: it breathes`)
    assert.ok(governed.over < 0.05, `${(governed.over * 100).toFixed(1)}% of frames over budget with the governor`)
    assert.equal(locked.changes, 0)
    assert.equal(locked.lowest, 2)
    assert.equal(locked.peak, 12, 'with nothing to judge by, the fog stays as it was')
    assert.ok(locked.over > 0.3, `${(locked.over * 100).toFixed(1)}% over budget locked at native`)
})

test('a fast device is pushed until the governor has work, and a slow one is let off', () => {
    // Fast enough to shrug off the first three cycles: the fog has to reach its thickest before a frame is late.
    const fast = run(CYCLE_S * 6, true, 0.15)
    assert.ok(fast.peak > 12, 'more fog than the first cycle brought')
    assert.ok(fast.lowest < 2, 'and in the end the resolution moved')
    // Slow enough that even at half resolution a dozen layers is too much: it spends the cycle on its floor.
    const slow = run(CYCLE_S * 6, true, 40)
    assert.ok(slow.peak < 12, `peak ${slow.peak}`)
})
