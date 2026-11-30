import assert from 'node:assert/strict'
import { test } from 'node:test'

import { parseChunkRecipe, parseMeshTable, writeChunkRecipe, writeMeshTable } from '@cutaway/core'

import { expandChunk } from './expand.ts'
import { createWorldCatalog, isWorldManifest } from './manifest.ts'
import { isFromWorker, isToWorker, transferList } from './protocol.ts'
import type { FromWorker, ToWorker } from './protocol.ts'
import { settle } from './testing.ts'
import { DecodePool, MainThreadDecoder, WorkerPool } from './worker-pool.ts'
import type { PoolWorker, WorkerLike } from './worker-pool.ts'

const kitBytes = writeMeshTable([
    {
        vertices: new Float32Array(24).fill(0.5),
        indices: new Uint16Array([0, 1, 2]),
        min: [0, 0, 0],
        max: [1, 1, 1],
    },
])
const settings = { kit: kitBytes.buffer, chunkSizeM: 24, maxPartVertices: 8192, occlusion: false }

function recipeBytes(count: number): ArrayBuffer {
    const list = Array.from({ length: count }, (_, i) => i + 1)
    const zeros = list.map(() => 0)
    const source = {
        cx: 0,
        cz: 0,
        district: 0,
        count,
        x: list,
        z: list,
        yaw: zeros,
        scale: list,
        model: zeros,
    }
    return writeChunkRecipe(source, 24).buffer
}

/** A worker that does the real decode, but only when the test says `finish`. */
class FakeWorker implements WorkerLike {
    readonly received: ToWorker[] = []
    readonly transfers: ArrayBuffer[][] = []
    terminated = false
    #handler: (data: unknown) => void = () => {}
    #pending: { id: number; bytes: ArrayBuffer }[] = []

    post(message: ToWorker, transfer: ArrayBuffer[]): void {
        assert.ok(isToWorker(message))
        this.received.push(message)
        this.transfers.push(transfer)
        if (message.type === 'decode') {
            this.#pending.push({ id: message.id, bytes: message.bytes })
        }
    }

    listen(handler: (data: unknown) => void): void {
        this.#handler = handler
    }

    terminate(): void {
        this.terminated = true
    }

    get pending(): number {
        return this.#pending.length
    }

    finish(fail = false): void {
        const job = this.#pending.shift()
        if (job === undefined) {
            throw new Error('nothing to finish')
        }
        const kit = parseMeshTable(kitBytes.buffer)
        const chunk = expandChunk(parseChunkRecipe(job.bytes, 24), kit, settings)
        const reply: FromWorker = fail
            ? { type: 'failed', id: job.id, message: 'boom' }
            : { type: 'decoded', id: job.id, chunk, decodeMs: 1.5 }
        assert.ok(isFromWorker(reply))
        this.#handler(reply)
    }
}

/** Worker `index` of the pool, which the test knows is there. */
function at(workers: readonly FakeWorker[], index: number): FakeWorker {
    const worker = workers[index]
    if (worker === undefined) {
        throw new Error(`the pool has no worker ${index}`)
    }
    return worker
}

function makePool(size: number) {
    const workers: FakeWorker[] = []
    const pool = new DecodePool(
        () => {
            const worker = new FakeWorker()
            workers.push(worker)
            return worker
        },
        size,
        settings,
    )
    return { pool, workers }
}

test('every worker is initialised with its own copy of the kit, transferred', () => {
    const { workers } = makePool(3)
    assert.equal(workers.length, 3)
    for (const worker of workers) {
        const init = worker.received[0]
        if (init?.type !== 'init') {
            assert.fail('the first message a worker gets is init')
        }
        assert.notEqual(init.kit, kitBytes.buffer)
        assert.equal(init.kit.byteLength, kitBytes.byteLength)
        assert.deepEqual(worker.transfers[0], [init.kit])
    }
})

test('one job per worker; the rest queue and follow in order', async () => {
    const { pool, workers } = makePool(2)
    const order: number[] = []
    const signal = new AbortController().signal
    const run = async (count: number): Promise<void> => {
        const chunk = await pool.decode(recipeBytes(count), 0, 0, signal)
        order.push(chunk.vertexCount / 3)
    }
    for (const count of [1, 2, 3, 4]) {
        void run(count)
    }
    assert.equal(pool.busy, 2)
    assert.equal(pool.waiting, 2)
    assert.equal(at(workers, 0).pending, 1)
    assert.equal(at(workers, 1).pending, 1)
    at(workers, 1).finish()
    await settle()
    assert.deepEqual(order, [2])
    assert.equal(at(workers, 1).pending, 1, 'the freed worker took the next job')
    at(workers, 0).finish()
    at(workers, 1).finish()
    at(workers, 0).finish()
    await settle()
    assert.deepEqual(order, [2, 1, 3, 4])
    assert.equal(pool.stats.decoded, 4)
    assert.equal(pool.stats.decodeMsSum, 6)
    assert.equal(pool.busy, 0)
})

test('the chunk file is transferred to the worker, not copied', () => {
    const { pool, workers } = makePool(1)
    const bytes = recipeBytes(2)
    void pool.decode(bytes, 0, 0, new AbortController().signal).catch(() => {})
    const message = at(workers, 0).received[1]
    assert.equal(message?.type, 'decode')
    assert.deepEqual(at(workers, 0).transfers[1], [bytes])
})

test('a job aborted while waiting is never sent; one aborted while running is discarded', async () => {
    const { pool, workers } = makePool(1)
    const running = new AbortController()
    const waiting = new AbortController()
    const outcomes: string[] = []
    const run = async (name: string, signal: AbortSignal): Promise<void> => {
        try {
            await pool.decode(recipeBytes(1), 0, 0, signal)
            outcomes.push(`${name} ok`)
        } catch {
            outcomes.push(`${name} rejected`)
        }
    }
    void run('a', running.signal)
    void run('b', waiting.signal)
    void run('c', new AbortController().signal)
    waiting.abort()
    running.abort()
    at(workers, 0).finish()
    await settle()
    await settle()
    assert.deepEqual(outcomes, ['a rejected', 'b rejected'])
    assert.equal(pool.stats.discarded, 2)
    // Only "a" and "c" ever reached the worker: init, a, c.
    assert.equal(at(workers, 0).received.length, 3)
    at(workers, 0).finish()
    await settle()
    assert.deepEqual(outcomes, ['a rejected', 'b rejected', 'c ok'])
})

test('a worker failure rejects that job and the pool carries on', async () => {
    const { pool, workers } = makePool(1)
    const signal = new AbortController().signal
    let failed = false
    void pool.decode(recipeBytes(1), 0, 0, signal).catch(() => {
        failed = true
    })
    const next = pool.decode(recipeBytes(2), 0, 0, signal)
    at(workers, 0).finish(true)
    await settle()
    assert.ok(failed)
    at(workers, 0).finish()
    assert.equal((await next).vertexCount, 6)
    assert.equal(pool.stats.failed, 1)
})

test('dispose terminates the workers and rejects what was outstanding', async () => {
    const { pool, workers } = makePool(2)
    const signal = new AbortController().signal
    let rejected = 0
    const watch = async (): Promise<void> => {
        try {
            await pool.decode(recipeBytes(1), 0, 0, signal)
        } catch {
            rejected += 1
        }
    }
    for (let i = 0; i < 3; i++) {
        void watch()
    }
    pool.dispose()
    await settle()
    assert.equal(rejected, 3)
    assert.ok(workers.every((worker) => worker.terminated))
    await assert.rejects(pool.decode(recipeBytes(1), 0, 0, signal))
})

test('a decoded chunk lists every buffer for transfer', () => {
    const kit = parseMeshTable(kitBytes.buffer)
    const chunk = expandChunk(parseChunkRecipe(recipeBytes(5), 24), kit, {
        ...settings,
        maxPartVertices: 6,
    })
    assert.equal(chunk.parts.length, 3)
    const list = transferList(chunk)
    assert.equal(list.length, 6)
    assert.equal(new Set(list).size, 6)
})

test('the main-thread decoder gives the same chunk and accounts its time', async () => {
    let clock = 0
    const decoder = new MainThreadDecoder(settings, () => (clock += 2))
    const chunk = await decoder.decode(recipeBytes(3))
    const kit = parseMeshTable(kitBytes.buffer)
    assert.deepEqual(chunk, expandChunk(parseChunkRecipe(recipeBytes(3), 24), kit, settings))
    assert.equal(decoder.frameMs, 2)
    assert.equal(decoder.stats.decoded, 1)
    await assert.rejects(decoder.decode(new ArrayBuffer(4)))
})

test('the catalogue wraps coordinates onto the baked world', () => {
    const n = 4
    const list = Array.from({ length: n * n }, (_, i) => i + 100)
    const manifest: unknown = {
        version: 1,
        seed: 1,
        sizeChunks: n,
        chunkSizeM: 24,
        dir: 'world-abc/',
        districts: ['a'],
        wireBytes: list,
        liveBytes: list.map((b) => b * 1000),
        triangles: list,
        district: list.map(() => 0),
    }
    assert.ok(isWorldManifest(manifest))
    assert.ok(!isWorldManifest({ sizeChunks: 4, chunkSizeM: 24, dir: 'x', wireBytes: [1] }))
    if (!isWorldManifest(manifest)) {
        return
    }
    const catalog = createWorldCatalog(manifest)
    assert.equal(catalog.url(1, 2), 'world-abc/1_2.bin')
    assert.equal(catalog.url(-1, 6), 'world-abc/3_2.bin')
    assert.equal(catalog.wireBytes(5, -2), 100 + 2 * n + 1)
    assert.equal(catalog.liveBytes(1, 2), (100 + 2 * n + 1) * 1000)
    assert.equal(catalog.sizeOfUrl('world-abc/3_2.bin'), 100 + 2 * n + 3)
    assert.equal(catalog.sizeOfUrl('nope'), 0)
    assert.equal(
        catalog.totalWireBytes,
        list.reduce((a, b) => a + b, 0),
    )
})

/** A worker for a job that has nothing to do with chunks: it doubles a number, when told to. */
class DoublingWorker implements PoolWorker<{ id: number; value: number }> {
    readonly inbox: { id: number; value: number }[] = []
    #handler: (data: unknown) => void = () => {}

    post(message: { id: number; value: number }): void {
        this.inbox.push(message)
    }

    listen(handler: (data: unknown) => void): void {
        this.#handler = handler
    }

    terminate(): void {
        this.inbox.length = 0
    }

    finish(): void {
        const job = this.inbox.shift()
        if (job !== undefined) {
            this.#handler({ id: job.id, doubled: job.value * 2 })
        }
    }

    /** Say something that is not a reply. */
    mutter(): void {
        this.#handler('not a reply')
    }
}

test('the pool does not care what a job is: a second protocol queues, runs and cancels the same way', async () => {
    const worker = new DoublingWorker()
    const outcomes: string[] = []
    const pool = new WorkerPool<number, { id: number; value: number }, number>([worker], {
        request: (id, value) => ({ message: { id, value }, transfer: [] }),
        reply(data) {
            const ok = typeof data === 'object' && data !== null && 'id' in data && 'doubled' in data
            return ok && typeof data.id === 'number' && typeof data.doubled === 'number'
                ? { id: data.id, result: data.doubled }
                : null
        },
        settled: (outcome) => {
            outcomes.push(outcome)
        },
    })
    const results: number[] = []
    const cancelled = new AbortController()
    const run = async (value: number, signal: AbortSignal): Promise<void> => {
        try {
            results.push(await pool.run(value, signal))
        } catch {
            results.push(-1)
        }
    }
    void run(4, new AbortController().signal)
    void run(5, cancelled.signal)
    void run(6, new AbortController().signal)
    assert.equal(pool.busy, 1)
    assert.equal(pool.waiting, 2)
    cancelled.abort()
    // Something that is not a reply is ignored, and the job stays running.
    worker.mutter()
    await settle()
    assert.deepEqual(results, [])
    assert.equal(pool.busy, 1)
    worker.finish()
    await settle()
    // The first job is done, the cancelled one was never sent, and the third is now with the worker.
    assert.deepEqual(results, [8, -1])
    assert.equal(worker.inbox.length, 1)
    worker.finish()
    await settle()
    assert.deepEqual(results, [8, -1, 12])
    assert.deepEqual(outcomes, ['done', 'discarded', 'done'])
})
