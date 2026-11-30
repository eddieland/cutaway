import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createRng } from '@cutaway/core'

import { defaultPolicy } from './policy.ts'
import type { StreamPolicy } from './policy.ts'
import { SimulatedTransport } from './sim-transport.ts'
import { CHUNK_STATE, ChunkStreamer } from './streamer.ts'
import { CountingSink, SimulatedDecoder, settle, syntheticCatalog, syntheticSize } from './testing.ts'

const STEP_S = 1 / 60

function rig(overrides: Partial<StreamPolicy> = {}) {
    const policy = { ...defaultPolicy(), ...overrides }
    const catalog = syntheticCatalog()
    const transport = new SimulatedTransport({
        rng: createRng(1),
        sizeOf: (url) => syntheticSize(catalog, url),
        source: (url) => new ArrayBuffer(syntheticSize(catalog, url)),
    })
    transport.latencyMs = 50
    const decoder = new SimulatedDecoder()
    const sink = new CountingSink()
    const streamer = new ChunkStreamer<ArrayBuffer>({
        catalog,
        transport,
        decoder,
        sink,
        policy,
        nowMs: sink.nowMs,
    })
    const camera = { x: 12, z: 12, dirX: 1, dirZ: 0, speed: 0 }
    const run = async (seconds: number, each?: () => void): Promise<void> => {
        for (let i = 0; i < Math.round(seconds / STEP_S); i++) {
            camera.x += camera.dirX * camera.speed * STEP_S
            camera.z += camera.dirZ * camera.speed * STEP_S
            transport.advance(STEP_S)
            decoder.advance(STEP_S)
            // oxlint-disable-next-line no-await-in-loop -- stepping simulated time is sequential
            await settle()
            sink.beginTick()
            streamer.tick(STEP_S, camera.x, camera.z, camera.dirX, camera.dirZ, camera.speed)
            each?.()
        }
    }
    const states = (): Record<string, number> => {
        const out: Record<string, number> = {}
        const names = Object.entries(CHUNK_STATE)
        for (let slot = 0; slot < streamer.highWater; slot++) {
            const name = names.find(([, value]) => value === streamer.state[slot])?.[0] ?? '?'
            if (name !== 'free') {
                out[name] = (out[name] ?? 0) + 1
            }
        }
        return out
    }
    return { policy, catalog, transport, decoder, sink, streamer, camera, run, states }
}

/** Chunks whose centre is within `radiusM` of the point. */
function chunksWithin(x: number, z: number, radiusM: number, size: number): number {
    let n = 0
    const reach = Math.ceil(radiusM / size) + 1
    const cx = Math.floor(x / size)
    const cz = Math.floor(z / size)
    for (let dz = -reach; dz <= reach; dz++) {
        for (let dx = -reach; dx <= reach; dx++) {
            const px = (cx + dx + 0.5) * size - x
            const pz = (cz + dz + 0.5) * size - z
            if (Math.hypot(px, pz) <= radiusM) {
                n += 1
            }
        }
    }
    return n
}

test('standing still, exactly the load region becomes live, once', async () => {
    const { streamer, policy, sink, run, states } = rig()
    await run(5)
    const expected = chunksWithin(12, 12, policy.loadRadiusM, policy.chunkSizeM)
    assert.equal(streamer.liveCount, expected)
    assert.deepEqual(states(), { live: expected })
    assert.equal(streamer.stats.requests, expected, 'one request per chunk')
    assert.equal(sink.shown, expected)
    assert.equal(sink.visibleCount, expected)
    await run(5)
    assert.equal(streamer.stats.requests, expected, 'nothing is asked for twice')
})

test('requests start nearest first and never exceed the concurrency cap', async () => {
    const { streamer, transport, run } = rig({ maxConcurrent: 4 })
    transport.latencyMs = 400
    let peak = 0
    await run(0.1, () => {
        peak = Math.max(peak, transport.inFlight)
    })
    assert.equal(streamer.fetchingCount, 4)
    assert.equal(peak, 4)
    // The four in flight are the four nearest; everything queued is further away.
    let furthestFetching = 0
    for (let slot = 0; slot < streamer.highWater; slot++) {
        if (streamer.state[slot] === CHUNK_STATE.fetching) {
            furthestFetching = Math.max(furthestFetching, streamer.score[slot] ?? 0)
        }
    }
    assert.ok(streamer.queueLength > 10)
    for (let i = 0; i < streamer.queueLength; i++) {
        const slot = streamer.queue[i] ?? 0
        assert.ok((streamer.score[slot] ?? 0) >= furthestFetching)
        if (i > 0) {
            const previous = streamer.queue[i - 1] ?? 0
            assert.ok((streamer.score[slot] ?? 0) >= (streamer.score[previous] ?? 0), 'queue is sorted')
        }
    }
    await run(6)
    assert.equal(streamer.stats.peakFetching, 4)
})

test('moving ahead: the direction of travel is served first', async () => {
    const { streamer, policy, camera, transport, run } = rig()
    transport.latencyMs = 300
    camera.speed = 20
    await run(0.05)
    // Of the first requests, more lie ahead of the camera than behind it.
    let ahead = 0
    let behind = 0
    for (let slot = 0; slot < streamer.highWater; slot++) {
        if (streamer.state[slot] !== CHUNK_STATE.fetching) {
            continue
        }
        const dx = ((streamer.cx[slot] ?? 0) + 0.5) * policy.chunkSizeM - camera.x
        if (dx > 12) {
            ahead += 1
        } else if (dx < -12) {
            behind += 1
        }
    }
    assert.equal(streamer.fetchingCount, policy.maxConcurrent)
    assert.ok(ahead >= 3 && behind === 0, `${ahead} ahead, ${behind} behind`)
})

test('a chunk that leaves the keep circle is evicted; one inside the band stays', async () => {
    const { streamer, policy, sink, camera, run } = rig()
    await run(4)
    const home = streamer.slotAt(0, 0)
    assert.equal(streamer.state[home], CHUNK_STATE.live)
    // Move so that chunk (0, 0) is past the load radius but inside the keep radius.
    camera.x = 12 + (policy.loadRadiusM + policy.keepRadiusM) / 2
    await run(2)
    assert.equal(streamer.slotAt(0, 0), home, 'kept in the hysteresis band')
    assert.equal(streamer.isWanted(home), false)
    assert.equal(sink.evicted, 0 + streamer.stats.evictions)
    // And now beyond the keep radius.
    camera.x = 12 + policy.keepRadiusM + 30
    await run(2)
    assert.equal(streamer.slotAt(0, 0), -1)
    assert.ok(streamer.stats.evictions > 0)
    assert.equal(sink.evicted, streamer.stats.evictions)
    assert.equal(sink.visibleCount, streamer.liveCount)
})

test('requests that leave the keep region are aborted, and their results ignored', async () => {
    const { streamer, transport, camera, sink, run } = rig()
    transport.latencyMs = 500
    await run(0.2)
    assert.ok(transport.inFlight > 0)
    camera.x += 1000
    await run(0.05)
    assert.ok(streamer.stats.cancelled >= 6, `${streamer.stats.cancelled} cancelled`)
    assert.equal(transport.stats.aborted, streamer.stats.cancelled)
    await run(6)
    // Everything live is around the new position; nothing from the old one slipped through.
    for (let slot = 0; slot < streamer.highWater; slot++) {
        if (streamer.state[slot] === CHUNK_STATE.free) {
            continue
        }
        assert.ok((streamer.cx[slot] ?? 0) > 30, 'only chunks near the new position remain')
    }
    assert.equal(sink.visibleCount, streamer.liveCount)
})

test('failed requests retry with backoff and every chunk still arrives', async () => {
    const { streamer, policy, transport, run, states } = rig()
    transport.failureRate = 0.4
    await run(1)
    assert.ok((states()['failed'] ?? 0) > 0, 'some chunks are waiting out a backoff')
    transport.failureRate = 0
    await run(policy.retryMaxS + 4)
    const expected = chunksWithin(12, 12, policy.loadRadiusM, policy.chunkSizeM)
    assert.equal(streamer.liveCount, expected)
    assert.ok(streamer.stats.failures > 0)
    assert.equal(streamer.stats.retries, streamer.stats.failures)
    assert.equal(streamer.stats.requests, expected + streamer.stats.failures)
})

test('the memory budget is never exceeded, and the nearest chunks win it', async () => {
    const budget = 6_000_000
    const { streamer, policy, run } = rig({ memoryBudgetBytes: budget })
    await run(6)
    assert.equal(streamer.stats.maxOverBudgetBytes, 0)
    assert.ok(streamer.reservedBytes <= budget)
    assert.ok(streamer.liveCount >= 8 && streamer.liveCount < 30, `${streamer.liveCount} live`)
    assert.ok(streamer.starvedCount > 0, 'the rest wait, starved')
    // Every live chunk is nearer than every starved one.
    let furthestLive = 0
    let nearestQueued = Infinity
    for (let slot = 0; slot < streamer.highWater; slot++) {
        const score = streamer.score[slot] ?? 0
        if (streamer.state[slot] === CHUNK_STATE.live) {
            furthestLive = Math.max(furthestLive, score)
        }
        if (streamer.state[slot] === CHUNK_STATE.queued) {
            nearestQueued = Math.min(nearestQueued, score)
        }
    }
    assert.ok(furthestLive <= nearestQueued + policy.chunkSizeM)
    const requests = streamer.stats.requests
    await run(4)
    assert.equal(streamer.stats.requests, requests, 'standing still under a tight budget is stable')
})

test('lowering the budget evicts the least recently wanted chunks first', async () => {
    const { streamer, policy, camera, run } = rig()
    await run(4)
    // Step sideways: some chunks fall into the keep band and stop being wanted.
    camera.x += 36
    await run(3)
    let unwantedLive = 0
    for (let slot = 0; slot < streamer.highWater; slot++) {
        if (streamer.state[slot] === CHUNK_STATE.live && !streamer.isWanted(slot)) {
            unwantedLive += 1
        }
    }
    assert.ok(unwantedLive > 0)
    const wantedLive = streamer.liveCount - unwantedLive
    // Squeeze by a couple of megabytes: only unwanted chunks should go.
    policy.memoryBudgetBytes = streamer.reservedBytes - 2_000_000
    await run(0.1)
    let stillWantedLive = 0
    for (let slot = 0; slot < streamer.highWater; slot++) {
        if (streamer.state[slot] === CHUNK_STATE.live && streamer.isWanted(slot)) {
            stillWantedLive += 1
        }
    }
    assert.equal(stillWantedLive, wantedLive)
    assert.ok(streamer.stats.memoryEvictions > 0)
    assert.ok(streamer.reservedBytes <= policy.memoryBudgetBytes)
})

test('uploads are sliced by the budget; an unlimited budget uploads everything at once', async () => {
    const sliced = rig({ uploadBudgetMs: 1 })
    sliced.decoder.workers = 16
    sliced.decoder.decodeS = 0
    sliced.sink.slicesPerChunk = 3
    sliced.transport.latencyMs = 0
    sliced.policy.maxConcurrent = Infinity
    await sliced.run(3)
    // 0.5 ms per slice against a 1 ms budget: two slices a tick, however much is waiting.
    assert.equal(sliced.sink.peakSlicesPerTick, 2)

    const whole = rig({ uploadBudgetMs: Infinity })
    whole.decoder.workers = 16
    whole.decoder.decodeS = 0
    whole.sink.slicesPerChunk = 3
    whole.transport.latencyMs = 0
    whole.policy.maxConcurrent = Infinity
    await whole.run(3)
    assert.ok(whole.sink.peakSlicesPerTick >= 30, `${whole.sink.peakSlicesPerTick} in one tick`)
    assert.equal(whole.streamer.liveCount, sliced.streamer.liveCount, 'both arrive in the end')
})

test('a zero upload budget still makes progress: one slice per tick', async () => {
    const { streamer, sink, policy, run } = rig({ uploadBudgetMs: 0 })
    await run(8)
    assert.equal(sink.peakSlicesPerTick, 1)
    assert.equal(streamer.liveCount, chunksWithin(12, 12, policy.loadRadiusM, policy.chunkSizeM))
})

test('dispose aborts what is in flight and evicts what is uploaded', async () => {
    const { streamer, transport, sink, run } = rig()
    transport.latencyMs = 300
    await run(1)
    assert.ok(streamer.liveCount > 0 && transport.inFlight > 0)
    streamer.dispose()
    assert.equal(transport.inFlight, 0)
    assert.equal(sink.visibleCount, 0)
    assert.equal(streamer.liveCount, 0)
    assert.equal(streamer.reservedBytes, 0)
})

async function statsOfOneRun(): Promise<string> {
    const { streamer, camera, transport, run } = rig()
    transport.failureRate = 0.1
    camera.speed = 14
    await run(20)
    return JSON.stringify(streamer.stats)
}

test('the same inputs give the same run', async () => {
    assert.equal(await statsOfOneRun(), await statsOfOneRun())
})
