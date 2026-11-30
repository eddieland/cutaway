import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createRng } from '@cutaway/core'

import { SimulatedTransport } from './sim-transport.ts'
import { settle } from './testing.ts'

function make(sizeBytes: number, seed = 1): SimulatedTransport {
    const transport = new SimulatedTransport({
        rng: createRng(seed),
        sizeOf: () => sizeBytes,
        source: () => new ArrayBuffer(sizeBytes),
    })
    transport.jitter = 0
    return transport
}

/** Advance in 10 ms steps until `done()` or the limit; returns simulated seconds elapsed. */
async function runUntil(transport: SimulatedTransport, done: () => boolean, limitS = 60) {
    let t = 0
    while (!done() && t < limitS) {
        transport.advance(0.01)
        t += 0.01
        // oxlint-disable-next-line no-await-in-loop -- stepping simulated time is sequential
        await settle()
    }
    return t
}

test('a request takes its latency plus size over bandwidth', async () => {
    const transport = make(10_000)
    transport.latencyMs = 200
    transport.bandwidthBytesPerS = 20_000
    let bytes = 0
    const watch = async (): Promise<void> => {
        bytes = (await transport.fetch('a', null, new AbortController().signal)).byteLength
    }
    void watch()
    const t = await runUntil(transport, () => bytes > 0)
    assert.equal(bytes, 10_000)
    assert.ok(Math.abs(t - 0.7) < 0.03, `took ${t}`)
    assert.equal(transport.stats.completed, 1)
    assert.equal(transport.stats.deliveredBytes, 10_000)
})

test('requests in flight share the bandwidth', async () => {
    const transport = make(10_000)
    transport.latencyMs = 0
    transport.bandwidthBytesPerS = 20_000
    let done = 0
    const watch = async (url: string): Promise<void> => {
        await transport.fetch(url, null, new AbortController().signal)
        done += 1
    }
    for (const url of ['a', 'b', 'c', 'd']) {
        void watch(url)
    }
    const t = await runUntil(transport, () => done === 4)
    // Four at a quarter of the link each: all arrive together, four times later than one alone.
    assert.ok(Math.abs(t - 2) < 0.05, `took ${t}`)
    assert.equal(transport.stats.peakInFlight, 4)
})

test('a byte range is charged for its own length', async () => {
    const transport = make(1_000_000)
    transport.latencyMs = 0
    transport.bandwidthBytesPerS = 10_000
    let done = false
    const watch = async (): Promise<void> => {
        await transport.fetch('a', { start: 100, end: 1100 }, new AbortController().signal)
        done = true
    }
    void watch()
    const t = await runUntil(transport, () => done)
    assert.ok(Math.abs(t - 0.1) < 0.03, `took ${t}`)
})

test('abort rejects at once, frees the link and counts the wasted bytes', async () => {
    const transport = make(10_000)
    transport.latencyMs = 0
    transport.bandwidthBytesPerS = 10_000
    const controller = new AbortController()
    let rejected = false
    void transport.fetch('a', null, controller.signal).catch(() => {
        rejected = true
    })
    await runUntil(transport, () => false, 0.5)
    controller.abort()
    await settle()
    assert.ok(rejected)
    assert.equal(transport.inFlight, 0)
    assert.equal(transport.stats.aborted, 1)
    assert.ok(transport.stats.wastedBytes > 4000 && transport.stats.wastedBytes < 6000)
})

/** Start 200 requests on a failing network and report which of them failed. */
async function outcomes(seed: number): Promise<string> {
    const transport = make(2000, seed)
    transport.latencyMs = 10
    transport.failureRate = 0.3
    const result: string[] = []
    const watch = async (i: number): Promise<void> => {
        try {
            await transport.fetch(`u${i}`, null, new AbortController().signal)
            result[i] = 'ok'
        } catch {
            result[i] = 'fail'
        }
    }
    for (let i = 0; i < 200; i++) {
        void watch(i)
    }
    await runUntil(transport, () => transport.inFlight === 0)
    await settle()
    return result.join(',')
}

test('failures follow the seeded rate, and the same seed fails the same requests', async () => {
    const a = await outcomes(7)
    const b = await outcomes(7)
    const c = await outcomes(8)
    assert.equal(a, b)
    assert.notEqual(a, c)
    const failed = a.split(',').filter((item) => item === 'fail').length
    assert.ok(failed > 35 && failed < 85, `${failed} of 200 failed`)
})
