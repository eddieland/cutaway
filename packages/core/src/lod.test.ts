import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    LOD_COVER_ALL,
    LOD_FADING_OUT,
    LodSelector,
    createLodChains,
    packLodSlots,
    pickLevel,
    pixelsPerRadian,
    projectedPx,
    switchDistanceM,
} from './lod.ts'
import type { LodObjects, LodSettings } from './lod.ts'

/** One kind with four levels and then nothing: errors 0, 0.05, 0.1, 0.4, and a size of 3. */
const CHAINS = createLodChains(
    [
        [
            { errorM: 0, triangles: 1000 },
            { errorM: 0.05, triangles: 500 },
            { errorM: 0.1, triangles: 250 },
            { errorM: 0.4, triangles: 10 },
        ],
    ],
    [3],
)
const PX_PER_RADIAN = pixelsPerRadian(540, Math.PI / 3)
const SETTINGS: LodSettings = { allowedPx: 1, hysteresis: 0.2, fadeS: 0, enabled: true }

/** `count` objects in a row along +x, one unit apart, starting at x = 1. */
function row(count: number): LodObjects {
    const center = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
        center[i * 3] = i + 1
    }
    return { count, center, scale: new Float32Array(count).fill(1), kind: new Uint8Array(count) }
}

function one(x: number): LodObjects {
    return { count: 1, center: new Float32Array([x, 0, 0]), scale: new Float32Array([1]), kind: new Uint8Array(1) }
}

test('a length projects to fewer pixels the further away it is', () => {
    assert.ok(Math.abs(PX_PER_RADIAN - 467.65) < 0.01)
    assert.equal(projectedPx(1, 100, PX_PER_RADIAN), PX_PER_RADIAN / 100)
    assert.equal(projectedPx(2, 100, PX_PER_RADIAN), projectedPx(1, 50, PX_PER_RADIAN))
    const d = switchDistanceM(0.1, PX_PER_RADIAN, 1)
    assert.ok(Math.abs(projectedPx(0.1, d, PX_PER_RADIAN) - 1) < 1e-9, 'at the switch distance the error is allowed')
})

/** The level `selector`'s one object is drawn at once the camera is `d` away from it. */
function settledLevel(selector: LodSelector, d: number): number {
    selector.update(one(d), CHAINS, 0, 0, 0, PX_PER_RADIAN, SETTINGS, 1 / 60)
    return selector.level[0] ?? 0
}

test('the level never falls as distance grows, and reaches every level', () => {
    const seen = new Set<number>()
    let last = 0
    for (let d = 1; d < 3000; d *= 1.01) {
        // A fresh selector each time: the level asked for with nothing drawn before.
        const level = settledLevel(new LodSelector(1), d)
        assert.ok(level >= last, `level fell from ${last} to ${level} at ${d} m`)
        last = level
        seen.add(level)
    }
    assert.deepEqual([...seen], [0, 1, 2, 3, 4])
})

test('what is drawn is never wrong by more than the allowed error', () => {
    const selector = new LodSelector(1)
    // Fly out and back in, so both directions of the hysteresis are crossed.
    const path: number[] = []
    for (let d = 2; d < 2500; d *= 1.03) {
        path.push(d)
    }
    for (const d of [...path, ...path.toReversed()]) {
        selector.update(one(d), CHAINS, 0, 0, 0, PX_PER_RADIAN, SETTINGS, 1 / 60)
        const errorM = CHAINS.errorsM[selector.level[0] ?? 0] ?? 0
        assert.ok(projectedPx(errorM, d, PX_PER_RADIAN) <= SETTINGS.allowedPx + 1e-6, `too coarse at ${d} m`)
    }
})

test('a bigger object switches further out, by exactly its scale', () => {
    const at = (scale: number, d: number): number =>
        pickLevel(CHAINS.errorsM, 0, 5, (scale * PX_PER_RADIAN) / d, 1, 0, 0)
    const boundary = switchDistanceM(0.1, PX_PER_RADIAN, 1)
    assert.equal(at(1, boundary * 1.01), 2)
    assert.equal(at(2, boundary * 1.01), 1)
    assert.equal(at(2, boundary * 2.01), 2)
})

test('a camera that sits still switches nothing, with or without hysteresis', () => {
    for (const hysteresis of [0, 0.2]) {
        const selector = new LodSelector(200)
        const objects = row(200)
        const settings = { ...SETTINGS, hysteresis }
        selector.update(objects, CHAINS, 0, 0, 0, PX_PER_RADIAN, settings, 1 / 60)
        const afterFirst = selector.totalSwitches
        for (let frame = 0; frame < 300; frame++) {
            assert.equal(selector.update(objects, CHAINS, 0, 0, 0, PX_PER_RADIAN, settings, 1 / 60), false)
        }
        assert.equal(selector.totalSwitches, afterFirst)
    }
})

test('at a boundary, a camera that only breathes flickers without hysteresis and not with it', () => {
    // The object sits exactly where level 2 becomes allowed; the camera sways a centimetre to and fro.
    const boundary = switchDistanceM(0.1, PX_PER_RADIAN, 1)
    const switchesWith = (hysteresis: number): number => {
        const selector = new LodSelector(1)
        const objects = one(boundary)
        const settings = { ...SETTINGS, hysteresis }
        selector.update(objects, CHAINS, 0, 0, 0, PX_PER_RADIAN, settings, 1 / 60)
        const settled = selector.totalSwitches
        for (let frame = 0; frame < 600; frame++) {
            const sway = Math.sin(frame * 0.7) * 0.01
            selector.update(objects, CHAINS, sway, 0, 0, PX_PER_RADIAN, settings, 1 / 60)
        }
        return selector.totalSwitches - settled
    }
    assert.equal(switchesWith(0.2), 0)
    assert.ok(switchesWith(0) > 100, `only ${switchesWith(0)} switches without hysteresis`)
})

test('hysteresis is a band: out at the far edge, back at the near one', () => {
    const selector = new LodSelector(1)
    const boundary = switchDistanceM(0.1, PX_PER_RADIAN, 1)
    const settle = (d: number): number => {
        selector.update(one(d), CHAINS, 0, 0, 0, PX_PER_RADIAN, SETTINGS, 1 / 60)
        return selector.level[0] ?? 0
    }
    assert.equal(settle(boundary * 0.99), 1)
    assert.equal(settle(boundary * 1.1), 1, 'inside the band going out: stays finer')
    assert.equal(settle(boundary * 1.26), 2, 'past 1 / (1 - 0.2) of the boundary: steps down')
    assert.equal(settle(boundary * 1.1), 2, 'inside the band coming back: stays coarser')
    assert.equal(settle(boundary * 0.99), 1, 'the allowed error is exceeded: steps up at once')
})

test('switched off, everything is level 0', () => {
    const selector = new LodSelector(50)
    const objects = row(50)
    selector.update(objects, CHAINS, -500, 0, 0, PX_PER_RADIAN, SETTINGS, 1 / 60)
    assert.ok(selector.level.some((level) => level > 0))
    selector.update(objects, CHAINS, -500, 0, 0, PX_PER_RADIAN, { ...SETTINGS, enabled: false }, 1 / 60)
    assert.ok(selector.level.every((level) => level === 0))
})

test('a fade draws both levels on complementary shares of the pattern, then only the new one', () => {
    const selector = new LodSelector(1)
    const settings = { ...SETTINGS, fadeS: 0.25 }
    const boundary = switchDistanceM(0.1, PX_PER_RADIAN, 1)
    const slots = new Uint32Array(2)
    const runFirst = new Uint32Array(5)
    const runCount = new Uint32Array(5)
    selector.update(one(boundary * 0.9), CHAINS, 0, 0, 0, PX_PER_RADIAN, { ...settings, fadeS: 0 }, 1 / 60)
    assert.equal(packLodSlots(selector, one(0), CHAINS, slots, runFirst, runCount), 1)
    assert.deepEqual([...runCount], [0, 1, 0, 0, 0])
    assert.equal((slots[0] ?? 0) >>> 24, LOD_COVER_ALL)

    const far = one(boundary * 1.5)
    selector.update(far, CHAINS, 0, 0, 0, PX_PER_RADIAN, settings, 1 / 60)
    assert.equal(selector.fading, 1)
    assert.equal(packLodSlots(selector, far, CHAINS, slots, runFirst, runCount), 2)
    assert.deepEqual([...runCount], [0, 1, 1, 0, 0], 'one entry in the old level and one in the new')
    const incoming = (slots[runFirst[2] ?? 0] ?? 0) >>> 24
    const outgoing = (slots[runFirst[1] ?? 0] ?? 0) >>> 24
    assert.equal(outgoing, incoming | LOD_FADING_OUT, 'the same threshold, the other side of it')
    assert.ok(incoming > 0 && incoming < LOD_COVER_ALL)

    let frames = 1
    while (selector.fade.some((t) => t < 1)) {
        selector.update(far, CHAINS, 0, 0, 0, PX_PER_RADIAN, settings, 1 / 60)
        frames += 1
    }
    assert.equal(frames, 15, 'a quarter of a second at 60 frames a second')
    assert.equal(packLodSlots(selector, far, CHAINS, slots, runFirst, runCount), 1)
    assert.deepEqual([...runCount], [0, 0, 1, 0, 0])
})

test('settling ends every fade at once', () => {
    const selector = new LodSelector(50)
    const objects = row(50)
    selector.update(objects, CHAINS, -300, 0, 0, PX_PER_RADIAN, { ...SETTINGS, fadeS: 1 }, 1 / 60)
    assert.ok(selector.fading > 0 && selector.totalSwitches > 0)
    const levels = [...selector.level]
    selector.settle()
    assert.deepEqual([...selector.level], levels, 'the levels chosen stay')
    assert.deepEqual([...selector.from], levels)
    assert.equal(selector.fading + selector.totalSwitches + selector.lastSwitches, 0)
    assert.equal(selector.update(objects, CHAINS, -300, 0, 0, PX_PER_RADIAN, SETTINGS, 1 / 60), false)
})

test('the list holds every object once per level it is drawn at, grouped by run', () => {
    const count = 300
    const objects = row(count)
    const selector = new LodSelector(count)
    const settings = { ...SETTINGS, fadeS: 0.25 }
    const slots = new Uint32Array(count * 2)
    const runFirst = new Uint32Array(5)
    const runCount = new Uint32Array(5)
    selector.update(objects, CHAINS, 0, 0, 0, PX_PER_RADIAN, settings, 1 / 60)
    const used = packLodSlots(selector, objects, CHAINS, slots, runFirst, runCount)
    // Everything started at level 0, so each object that moved is fading: drawn in two runs.
    let expected = 0
    for (let i = 0; i < count; i++) {
        const level = selector.level[i] ?? 0
        expected += level === 4 ? 0 : 1
        expected += level === 0 ? 0 : 1
    }
    assert.equal(used, expected)
    for (let run = 0; run < 4; run++) {
        for (let s = runFirst[run] ?? 0; s < (runFirst[run] ?? 0) + (runCount[run] ?? 0); s++) {
            const slot = slots[s] ?? 0
            const i = slot & 0xffffff
            const fadingOut = (slot >>> 24) & LOD_FADING_OUT
            assert.equal(fadingOut ? selector.from[i] : selector.level[i], run)
        }
    }
    assert.equal(runCount[4], 0, 'nothing is listed for the level that is nothing')
})

test('a list too short for every fade drops fading-out entries, never an object', () => {
    const count = 100
    const objects = row(count)
    const selector = new LodSelector(count)
    selector.update(objects, CHAINS, -400, 0, 0, PX_PER_RADIAN, { ...SETTINGS, fadeS: 1 }, 1 / 60)
    const slots = new Uint32Array(count + 5)
    const runFirst = new Uint32Array(5)
    const runCount = new Uint32Array(5)
    const used = packLodSlots(selector, objects, CHAINS, slots, runFirst, runCount)
    assert.equal(used, count + 5)
    const fadingOut = [...slots].filter((slot) => (slot >>> 24) & LOD_FADING_OUT).length
    assert.equal(fadingOut, 5)
})
