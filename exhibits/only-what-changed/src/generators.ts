import { WorkerPool } from '@cutaway/stream'
import type { ChunkGenerate, PoolWorker } from '@cutaway/stream'

import { isGenerateReply } from './protocol.ts'
import type { GenerateMessage, GenerateRequest } from './protocol.ts'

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

/** What a chunk at (cx, cz) of the world is to be made with, read at the moment it is asked for. */
export type ReadChunkSettings = (cx: number, cz: number) => Pick<GenerateRequest, 'gain' | 'edits'>

/** E3.6's generator in the worker pool, with the terrain's constant and the chunk's edits added to each request. */
export class WorkerGenerator {
    readonly size: number
    readonly stats = { generated: 0, discarded: 0, failed: 0, lastGenerateMs: 0 }
    readonly #pool: WorkerPool<GenerateRequest, GenerateMessage, ArrayBuffer>
    readonly #seed: number
    readonly #settings: ReadChunkSettings

    constructor(seed: number, size: number, settings: ReadChunkSettings) {
        this.size = size
        this.#seed = seed
        this.#settings = settings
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

    readonly generate: ChunkGenerate = (cx, cz, signal) => {
        const { gain, edits } = this.#settings(cx, cz)
        return this.#pool.run({ seed: this.#seed, cx, cz, gain, edits }, signal)
    }

    dispose(): void {
        this.#pool.dispose()
    }
}
