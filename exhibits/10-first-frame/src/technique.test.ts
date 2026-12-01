import assert from 'node:assert/strict'
import { test } from 'node:test'

import { recordLoad, runReplay, startReplay, unlockedBy } from './simulate.ts'
import { UNLOCKS, boxMesh, bundledManifest, pictureFor, stageOf, stagedManifest } from './technique.ts'
import type { Picture } from './technique.ts'

/** The site's own sizes, as measured when the exhibit was built. */
const SIZES = { pageBytes: 246_000, layoutBytes: 21_000, shapesBytes: 620_000, colourBytes: 20_000, lightBytes: 2200 }
const staged = stagedManifest(SIZES)
const bundle = bundledManifest(SIZES)
const signal = new AbortController().signal

function blank(): Picture {
    return { ground: false, blocks: false, shapes: false, colour: false, light: false }
}

test('the two manifests carry the same bytes and unlock the same five things', () => {
    const total = staged.reduce((sum, file) => sum + file.bytes, 0)
    assert.equal(bundle.length, 1)
    assert.equal(bundle[0]!.bytes, total)
    assert.deepEqual(
        staged.flatMap((file) => file.unlocks),
        UNLOCKS,
    )
    assert.deepEqual(bundle[0]!.unlocks, UNLOCKS)
})

test('one request at a time, the files arrive in manifest order and the picture improves five times', async () => {
    const replay = startReplay(staged, 1, '3g', 1, signal)
    const stages: number[] = []
    const picture = blank()
    while (!replay.load.done) {
        // oxlint-disable-next-line no-await-in-loop -- the simulation is sequential by nature
        await runReplay(replay, replay.load.timeS + 0.1)
        const stage = stageOf(pictureFor((unlock) => replay.load.has(unlock), picture))
        if (stages.at(-1) !== stage) {
            stages.push(stage)
        }
    }
    assert.deepEqual(stages, [0, 1, 2, 3, 4, 5], 'blank, stage, blocks, shapes, colour, light')
    const arrived = [...replay.load.arrivedAtS]
    assert.deepEqual(
        arrived,
        arrived.toSorted((a, b) => a - b),
    )
    assert.equal(replay.network.stats.peakInFlight, 1)
})

async function checkFirstFrame(network: string, firstBelowS: number, bundleAboveS: number): Promise<void> {
    const [split, whole] = await Promise.all([recordLoad(staged, 1, network, 1), recordLoad(bundle, 1, network, 1)])
    assert.ok(split.firstFrameS < firstBelowS, `${network}: staged first frame at ${split.firstFrameS} s`)
    assert.ok(whole.firstFrameS > bundleAboveS, `${network}: bundled first frame at ${whole.firstFrameS} s`)
    assert.equal(whole.firstFrameS, whole.completeS, 'a bundle shows nothing until it shows everything')
    assert.ok(split.firstFrameS < whole.firstFrameS / 2, 'less than half the wait')
}

test('first frame: under half the wait on either network, and under half a second on 4G', async () => {
    await Promise.all([checkFirstFrame('3g', 2.2, 4.5), checkFirstFrame('4g', 0.5, 0.8)])
})

test('the price of staging: one at a time, the last file lands later than the bundle would have', async () => {
    const [split, whole] = await Promise.all([recordLoad(staged, 1, '3g', 1), recordLoad(bundle, 1, '3g', 1)])
    // Five round trips of latency in place of one.
    assert.ok(split.completeS > whole.completeS + 1.5, `${split.completeS} s against ${whole.completeS} s`)
})

test('requests side by side buy most of that back, and change the order things arrive in', async () => {
    const [serial, side, whole] = await Promise.all([
        recordLoad(staged, 1, '3g', 1),
        recordLoad(staged, 3, '3g', 1),
        recordLoad(bundle, 1, '3g', 1),
    ])
    assert.ok(side.completeS < serial.completeS - 1)
    assert.ok(side.completeS < whole.completeS + 1.2, 'within a round trip or so of the bundle')
    assert.equal(side.firstFrameS, serial.firstFrameS, 'the page still comes first, alone')
    // The palette (index 3) is small and overtakes the models (index 2).
    assert.ok(side.arrivedAtS[3]! < side.arrivedAtS[2]!)
})

test('a palette that arrives before its models waits for them', async () => {
    const replay = startReplay(staged, 3, '3g', 1, signal)
    const picture = blank()
    let sawEarlyColour = false
    while (!replay.load.done) {
        // oxlint-disable-next-line no-await-in-loop -- the simulation is sequential by nature
        await runReplay(replay, replay.load.timeS + 0.05)
        pictureFor((unlock) => replay.load.has(unlock), picture)
        if (replay.load.has('colour') && !replay.load.has('shapes')) {
            sawEarlyColour = true
            assert.equal(picture.colour, false)
            assert.equal(picture.shapes, false)
            assert.equal(picture.blocks, replay.load.has('layout'), 'boxes, if the layout is here, and still grey')
        }
    }
    assert.ok(sawEarlyColour)
    assert.equal(stageOf(picture), 5)
})

test('nothing but the page is asked for until the page is here', async () => {
    const replay = startReplay(staged, 4, '3g', 1, signal)
    await runReplay(replay, 0.5)
    assert.equal(replay.network.stats.started, 1)
    await runReplay(replay, replay.load.unlockedAtS('page') < 0 ? 5 : 0)
    assert.equal(replay.network.stats.peakInFlight, 4, 'then everything else at once')
})

test('the same seed is the same load, to the tick; another seed is not', async () => {
    const [a, b, c] = await Promise.all([
        recordLoad(staged, 2, '3g', 7),
        recordLoad(staged, 2, '3g', 7),
        recordLoad(staged, 2, '3g', 8),
    ])
    assert.deepEqual(a.arrivedAtS, b.arrivedAtS)
    assert.deepEqual(a.firstByteAtS, b.firstByteAtS)
    assert.notDeepEqual(a.arrivedAtS, c.arrivedAtS)
})

test('a file knows when its wait ended and how much of it is here', async () => {
    const replay = startReplay(staged, 1, '3g', 1, signal)
    await runReplay(replay, 1.2)
    // 3G: about 0.56 s of latency, then 246 kB at 200 kB/s.
    assert.ok(replay.load.firstByteAtS[0]! > 0.4 && replay.load.firstByteAtS[0]! < 0.7)
    assert.ok(replay.load.fraction(0) > 0.3 && replay.load.fraction(0) < 0.7)
    assert.equal(replay.load.fraction(1), 0)
    assert.equal(replay.load.arrivedBytes, 0)
    await runReplay(replay)
    assert.equal(replay.load.arrivedBytes, 909_200)
})

test('a placeholder box has the model’s size, six faces that look outward, and the kit’s layout', () => {
    const box = boxMesh([-1, 0, -2], [1, 3, 2])
    assert.equal(box.vertices.length, 24 * 8)
    assert.equal(box.indices.length, 36)
    for (let i = 0; i < 36; i += 3) {
        const a = box.indices[i]! * 8
        const b = box.indices[i + 1]! * 8
        const c = box.indices[i + 2]! * 8
        const v = box.vertices
        const ux = v[b]! - v[a]!
        const uy = v[b + 1]! - v[a + 1]!
        const uz = v[b + 2]! - v[a + 2]!
        const wx = v[c]! - v[a]!
        const wy = v[c + 1]! - v[a + 1]!
        const wz = v[c + 2]! - v[a + 2]!
        const dot = (uy * wz - uz * wy) * v[a + 3]! + (uz * wx - ux * wz) * v[a + 4]! + (ux * wy - uy * wx) * v[a + 5]!
        assert.ok(dot > 0, `triangle ${i / 3} faces along its normal`)
    }
    for (let at = 0; at < box.vertices.length; at += 8) {
        assert.ok(Math.abs(box.vertices[at]!) === 1 && [0, 3].includes(box.vertices[at + 1]!))
        assert.equal(Math.abs(box.vertices[at + 2]!), 2)
    }
})

test('a record played back gives the picture the live load gave', async () => {
    const record = await recordLoad(staged, 1, '3g', 1)
    const picture = blank()
    const stageAt = (timeS: number): number =>
        stageOf(pictureFor((unlock) => unlockedBy(record, unlock, timeS), picture))
    assert.equal(stageAt(0), 0, 'a blank page')
    assert.equal(stageAt(record.firstFrameS - 0.01), 0)
    assert.equal(stageAt(record.firstFrameS), 1, 'the stage and its streets')
    assert.equal(stageAt(record.arrivedAtS[1]!), 2, 'blocks')
    assert.equal(stageAt(record.arrivedAtS[2]!), 3, 'shapes')
    assert.equal(stageAt(record.completeS), 5)
    const whole = await recordLoad(bundle, 1, '3g', 1)
    assert.equal(stageOf(pictureFor((unlock) => unlockedBy(whole, unlock, whole.completeS - 0.01), picture)), 0)
    assert.equal(stageOf(pictureFor((unlock) => unlockedBy(whole, unlock, whole.completeS), picture)), 5)
})
