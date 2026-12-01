import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createRng, ktx2IndexBytes } from '@cutaway/core'
import type { Ktx2Index, Ktx2Level } from '@cutaway/core'

import { INDEX_REQUEST_BYTES, TextureStreamer, defaultTexturePolicy } from './textures.ts'
import type { TexturePolicy } from './textures.ts'
import type { ByteRange, Transport } from './transport.ts'

const IDENTIFIER = [0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]

/**
 * A KTX2 file with `size`-texel levels that are not compressed: enough for the streamer, which reads the header and
 * the index and hands each level's bytes to a decoder. Smallest level first, as three's writer stores them.
 */
function fakeKtx2(size: number): Uint8Array {
    const levels: number[] = []
    for (let width = size; width >= 1; width >>= 1) {
        levels.push(width * width * 4)
    }
    const indexEnd = ktx2IndexBytes(levels.length)
    const total = indexEnd + levels.reduce((a, b) => a + b, 0)
    const bytes = new Uint8Array(total)
    const view = new DataView(bytes.buffer)
    bytes.set(IDENTIFIER)
    view.setUint32(12, 43, true)
    view.setUint32(20, size, true)
    view.setUint32(24, size, true)
    view.setUint32(40, levels.length, true)
    let at = indexEnd
    for (let l = levels.length - 1; l >= 0; l--) {
        const length = levels[l] ?? 0
        view.setUint32(80 + l * 24, at, true)
        view.setUint32(80 + l * 24 + 8, length, true)
        view.setUint32(80 + l * 24 + 16, length, true)
        at += length
    }
    return bytes
}

/** Read through a function, so an earlier assertion about the value does not narrow it for good. */
function finestOf(streamer: TextureStreamer, t: number): number {
    return streamer.finest[t] ?? -1
}

interface Rig {
    readonly streamer: TextureStreamer
    readonly requests: { file: string; range: ByteRange | null }[]
    /** Ticks, letting every promise settle between them. */
    run: (ticks: number, each?: (tick: number) => void) => Promise<void>
}

const SIZE = 256
/** A 256-texel texture with every level: 256 kB, then 64 kB, 16 kB... */
const LEVEL_BYTES = Array.from({ length: 9 }, (_, l) => (SIZE >> l) ** 2 * 4)
const ALL_BYTES = LEVEL_BYTES.reduce((a, b) => a + b, 0)

function rig(count: number, policy: Partial<TexturePolicy> = {}): Rig {
    const file = fakeKtx2(SIZE)
    const requests: { file: string; range: ByteRange | null }[] = []
    const transport: Transport = {
        fetch(url, range) {
            requests.push({ file: url, range })
            const slice = file.slice(range?.start ?? 0, Math.min(range?.end ?? file.length, file.length))
            return Promise.resolve(slice.buffer)
        },
    }
    const streamer = new TextureStreamer({
        files: Array.from({ length: count }, (_, i) => `t${i}.ktx2`),
        fileBytes: Array.from({ length: count }, () => file.byteLength),
        transport,
        decode: (compressed) => Promise.resolve(new Uint8Array(compressed)),
        policy: { ...defaultTexturePolicy(), tailPx: 16, maxConcurrent: 4, ...policy },
    })
    return {
        streamer,
        requests,
        async run(ticks, each) {
            for (let i = 0; i < ticks; i++) {
                each?.(i)
                streamer.tick()
                // oxlint-disable-next-line no-await-in-loop -- one tick at a time, as frames are
                await new Promise((resolve) => {
                    setImmediate(resolve)
                })
            }
        },
    }
}

test('a texture arrives as its index, then its tail in one range, then one level at a time', async () => {
    const { streamer, requests, run } = rig(1, { budgetBytes: Infinity })
    streamer.wanted[0] = 0
    streamer.priority[0] = 100
    await run(20)
    assert.equal(streamer.finest[0], 0)
    // Index; the tail of levels 16 texels and narrower (4 to 8); then levels 3, 2, 1 and 0.
    assert.equal(requests.length, 6)
    assert.deepEqual(requests[0]?.range, { start: 0, end: INDEX_REQUEST_BYTES })
    const index: Ktx2Index | null | undefined = streamer.index[0]
    assert.ok(index !== null && index !== undefined)
    const tail: readonly Ktx2Level[] = index.levels.slice(4)
    assert.deepEqual(requests[1]?.range, {
        start: Math.min(...tail.map((level) => level.byteOffset)),
        end: Math.max(...tail.map((level) => level.byteOffset + level.byteLength)),
    })
    for (const [k, level] of [3, 2, 1, 0].entries()) {
        const entry: Ktx2Level | undefined = index.levels[level]
        assert.ok(entry !== undefined)
        assert.deepEqual(requests[2 + k]?.range, { start: entry.byteOffset, end: entry.byteOffset + entry.byteLength })
    }
    assert.equal(streamer.heldBytes, ALL_BYTES)
    assert.equal(streamer.pixels[0]?.[0]?.byteLength, LEVEL_BYTES[0])
})

test('a texture far away stops at the level it wants', async () => {
    const { streamer, requests, run } = rig(1, { budgetBytes: Infinity })
    streamer.wanted[0] = 2
    streamer.priority[0] = 10
    await run(20)
    assert.equal(streamer.finest[0], 2)
    assert.equal(requests.length, 4)
    assert.equal(streamer.starved(0), false)
})

test('held and reserved bytes never pass the budget, however the camera moves', async () => {
    const budget = 600_000
    const { streamer, run } = rig(8, { budgetBytes: budget })
    const rng = createRng(11)
    let peak = 0
    await run(400, (tick) => {
        // Every 20 ticks the camera is somewhere else: new wishes, new importance.
        if (tick % 20 === 0) {
            for (let t = 0; t < 8; t++) {
                streamer.wanted[t] = rng.int(5)
                streamer.priority[t] = rng.next() * 1000
            }
        }
        peak = Math.max(peak, streamer.heldBytes + streamer.reservedBytes)
    })
    assert.ok(peak <= budget, `peak ${peak}`)
    assert.ok(streamer.stats.evicted > 0)
    // Every texture always keeps its tail, so nothing on the wall is ever blank.
    for (let t = 0; t < 8; t++) {
        assert.ok((streamer.finest[t] ?? 99) <= 4)
    }
})

test('the more important texture takes the memory, and gives it back when it matters less', async () => {
    // Room for one texture in full and the other's tail, not both in full.
    const { streamer, run } = rig(2, { budgetBytes: ALL_BYTES + 2000 })
    streamer.wanted.fill(0)
    streamer.priority[0] = 500
    streamer.priority[1] = 100
    await run(30)
    assert.equal(streamer.finest[0], 0)
    assert.ok((streamer.finest[1] ?? 0) > 0)
    assert.equal(streamer.starved(1), true)

    streamer.priority[0] = 50
    await run(30)
    assert.equal(finestOf(streamer, 1), 0)
    assert.ok(finestOf(streamer, 0) > 0)
    assert.ok(streamer.heldBytes <= ALL_BYTES + 2000)
})

test('levels no longer wanted stay cached until their room is needed, the longest unneeded first', async () => {
    const { streamer, run } = rig(3, { budgetBytes: ALL_BYTES * 1.6 })
    // Texture 0 sharpens fully, then texture 1 is looked at; neither is wanted sharp after that.
    streamer.wanted.fill(8)
    streamer.wanted[0] = 0
    streamer.priority.fill(10)
    await run(20)
    streamer.wanted[0] = 3
    streamer.wanted[1] = 1
    await run(20)
    // Both stay sharper than they want: the cache.
    assert.equal(streamer.finest[0], 0)
    assert.equal(streamer.finest[1], 1)
    streamer.wanted[1] = 3
    const evicted = streamer.stats.evicted
    // Texture 2 is low priority, yet it may take cached levels: nobody needs them.
    streamer.wanted[2] = 0
    streamer.priority[2] = 1
    await run(20)
    assert.equal(streamer.finest[2], 0)
    assert.ok(streamer.stats.evicted > evicted)
    // Texture 0's level 0 was unneeded longest, so it went first.
    assert.ok(finestOf(streamer, 0) > 0)
})

test('lowering the budget drops levels until inside it, least important first', async () => {
    const { streamer, run } = rig(3, { budgetBytes: Infinity })
    streamer.wanted.fill(0)
    streamer.priority[0] = 300
    streamer.priority[1] = 200
    streamer.priority[2] = 100
    await run(30)
    assert.equal(streamer.heldBytes, ALL_BYTES * 3)
    streamer.policy.budgetBytes = ALL_BYTES * 1.5
    await run(2)
    assert.ok(streamer.heldBytes <= ALL_BYTES * 1.5)
    // The most important keeps everything; the least important gives up at least as much as the middle one.
    assert.equal(streamer.finest[0], 0)
    assert.ok((streamer.finest[2] ?? 0) >= (streamer.finest[1] ?? 0))
    assert.ok((streamer.finest[2] ?? 0) > 0)
})

test('whole files pass the budget and stop at the device limit with a simulated out-of-memory', async () => {
    const { streamer, requests, run } = rig(8, {
        budgetBytes: ALL_BYTES,
        wholeFiles: true,
        deviceLimitBytes: ALL_BYTES * 3.5,
    })
    streamer.wanted.fill(0)
    streamer.priority.fill(1)
    await run(40)
    assert.equal(streamer.outOfMemory, true)
    assert.ok(streamer.heldBytes > streamer.policy.budgetBytes)
    assert.ok(streamer.heldBytes + streamer.reservedBytes <= ALL_BYTES * 3.5)
    // One request a file, the whole file, and no index requests.
    assert.ok(requests.every((request) => request.range?.start === 0 && request.range.end > INDEX_REQUEST_BYTES))
})
