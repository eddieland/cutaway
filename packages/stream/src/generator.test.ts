import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createGeneratorTransport, generatedCatalog } from './generator.ts'
import { defaultPolicy } from './policy.ts'
import { CHUNK_STATE, ChunkStreamer } from './streamer.ts'
import { CountingSink, SimulatedDecoder, SimulatedGenerator, settle } from './testing.ts'

function bench(workers: number) {
    const asked: string[] = []
    const generator = new SimulatedGenerator((cx, cz) => {
        asked.push(`${cx},${cz}`)
        return new ArrayBuffer(100)
    })
    generator.workers = workers
    const decoder = new SimulatedDecoder()
    decoder.decodeS = 0
    const sink = new CountingSink()
    const policy = { ...defaultPolicy(), maxConcurrent: workers }
    const streamer = new ChunkStreamer<ArrayBuffer>({
        catalog: generatedCatalog(50_000),
        transport: createGeneratorTransport(generator.generate),
        decoder,
        sink,
        policy,
        nowMs: sink.nowMs,
    })
    const run = async (ticks: number, x: number, z: number): Promise<void> => {
        for (let i = 0; i < ticks; i++) {
            generator.advance(1 / 60)
            decoder.advance(1 / 60)
            // oxlint-disable-next-line no-await-in-loop -- the simulation is sequential by nature
            await settle()
            sink.beginTick()
            streamer.tick(1 / 60, x, z, 0, 1, 0)
        }
    }
    return { asked, generator, streamer, policy, run }
}

test('a generator stands where the network stood: chunks arrive, and nothing is downloaded', async () => {
    const { streamer, generator, run } = bench(2)
    await run(600, 5, 5)
    assert.ok(streamer.liveCount > 20)
    assert.equal(streamer.queueLength, 0)
    assert.equal(streamer.stats.downloadedBytes, 0)
    assert.equal(streamer.stats.generatedChunks, streamer.liveCount)
    assert.equal(streamer.stats.generatedBytes, streamer.liveCount * 100)
    assert.equal(generator.made, streamer.liveCount)
})

test('the concurrency cap bounds generation, and the nearest chunk is made first', async () => {
    const { streamer, asked, run } = bench(2)
    await run(1, 12, 12)
    assert.equal(streamer.fetchingCount, 2, 'two workers, two chunks being made')
    await run(600, 12, 12)
    assert.equal(asked[0], '0,0', 'the chunk underfoot came first')
    assert.equal(streamer.stats.peakFetching, 2)
})

test('a chunk that leaves the keep region while waiting is never generated', async () => {
    const { streamer, generator, run } = bench(1)
    await run(1, 0, 0)
    const queued = streamer.queueLength
    assert.ok(queued > 10)
    // Jump far away: everything asked for so far is now unwanted.
    await run(2, 50_000, 50_000)
    for (let slot = 0; slot < streamer.highWater; slot++) {
        if (streamer.state[slot] !== CHUNK_STATE.free) {
            assert.ok(Math.abs((streamer.cx[slot] ?? 0) * 24 - 50_000) < 500, 'only chunks near the new place remain')
        }
    }
    assert.equal(generator.discarded, 1, 'the one job in a worker was thrown away')
    assert.equal(generator.made, 0)
    assert.equal(streamer.stats.cancelled, 1)
})

test('anything that is not a pair of coordinates is refused', async () => {
    const transport = createGeneratorTransport(() => Promise.resolve(new ArrayBuffer(1)))
    const signal = new AbortController().signal
    await assert.rejects(transport.fetch('chunks/0_0.bin', null, signal))
    await assert.rejects(transport.fetch('1.5,2', null, signal))
    assert.equal((await transport.fetch('-3,70000', null, signal)).byteLength, 1)
})
