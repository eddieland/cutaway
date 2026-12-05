import { WorkerPool } from '@cutaway/stream'
import type { ChunkGenerate, PoolWorker } from '@cutaway/stream'

import { isGenerateReply } from './protocol.ts'
import type { GenerateMessage, GenerateRequest } from './protocol.ts'
import { createColumnScratch, generateColumn } from './technique.ts'

/** Start one generator worker. The URL form is what lets the bundler find and build the worker. */
function spawnGenerateWorker(): PoolWorker<GenerateMessage> {
    const worker = new Worker(new URL('./generate-worker.ts', import.meta.url), { type: 'module' })
    return {
        post: (message, transfer) => worker.postMessage(message, transfer),
        listen(handler) {
            worker.addEventListener('message', (event: MessageEvent<unknown>) => handler(event.data))
        },
        terminate: () => worker.terminate(),
    }
}

/**
 * The generator in the worker pool: the pool Phase 3 built for decoding downloaded chunks,
 * with a third kind of job. A job that is aborted while it waits is never started.
 */
export class WorkerGenerator {
    readonly size: number
    readonly stats = { generated: 0, discarded: 0, failed: 0, lastGenerateMs: 0 }
    readonly #pool: WorkerPool<GenerateRequest, GenerateMessage, ArrayBuffer>
    readonly #seed: number

    constructor(seed: number, size: number) {
        this.size = size
        this.#seed = seed
        const { stats } = this
        /** The time the reply being handled says it took. `settled` runs straight after `reply`. */
        let replyMs = 0
        const workers = Array.from({ length: size }, spawnGenerateWorker)
        this.#pool = new WorkerPool<GenerateRequest, GenerateMessage, ArrayBuffer>(workers, {
            request: (id, request) => ({ message: { ...request, type: 'generate', id }, transfer: [] }),
            reply(data) {
                if (!isGenerateReply(data)) {
                    return null
                }
                if (data.type === 'failed') {
                    return { id: data.id, error: data.message }
                }
                replyMs = data.generateMs
                return { id: data.id, result: data.bytes }
            },
            settled(outcome) {
                if (outcome === 'done') {
                    stats.generated += 1
                    stats.lastGenerateMs = replyMs
                } else if (outcome === 'failed') {
                    stats.failed += 1
                } else {
                    stats.discarded += 1
                }
            },
        })
    }

    get busy(): number {
        return this.#pool.busy
    }

    readonly generate: ChunkGenerate = (cx, cz, signal) => this.#pool.run({ seed: this.#seed, cx, cz }, signal)

    dispose(): void {
        this.#pool.dispose()
    }
}

/**
 * The same generator on the calling thread, inside `generate` itself. This is the break-it
 * switch: work that belongs in a worker lands in the middle of a frame, as E3.4's first switch
 * did with decoding.
 */
export class MainThreadGenerator {
    readonly stats = { generated: 0, lastGenerateMs: 0 }
    /** Time spent generating since this was last set to 0. The caller resets it every frame. */
    frameMs = 0
    /** The chunk generated most recently. */
    lastCx = 0
    lastCz = 0
    readonly #seed: number
    readonly #nowMs: () => number
    readonly #scratch = createColumnScratch()

    /** `nowMs` is a clock to measure with. Nothing is scheduled from it. */
    constructor(seed: number, nowMs: () => number) {
        this.#seed = seed
        this.#nowMs = nowMs
    }

    readonly generate: ChunkGenerate = (cx, cz) => {
        const startMs = this.#nowMs()
        const bytes = generateColumn(this.#seed, cx, cz, this.#scratch)
        const ms = this.#nowMs() - startMs
        this.lastCx = cx
        this.lastCz = cz
        this.stats.generated += 1
        this.stats.lastGenerateMs = ms
        this.frameMs += ms
        return Promise.resolve(bytes)
    }
}
