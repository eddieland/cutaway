import { parseChunkRecipe, parseMeshTable } from '@cutaway/core'
import type { MeshTable } from '@cutaway/core'

import { expandChunk } from './expand.ts'
import type { DecodedChunk } from './expand.ts'
import { isFromWorker } from './protocol.ts'
import type { InitMessage, ToWorker } from './protocol.ts'
import type { ChunkDecoder } from './streamer.ts'

/** The little of a `Worker` a pool uses, so tests can stand in a fake. */
export interface PoolWorker<Message> {
    post: (message: Message, transfer: ArrayBuffer[]) => void
    /** Register the one handler for messages coming back. */
    listen: (handler: (data: unknown) => void) => void
    terminate: () => void
}

/** How a pool talks to its workers: what a job looks like on the way out, and a reply on the way back. */
export interface PoolProtocol<Request, Message, Result> {
    /** The message that starts job `id`, and the buffers to hand over with it. */
    request: (id: number, request: Request) => { message: Message; transfer: ArrayBuffer[] }
    /** Read a reply: the job it answers and its result or its error. Null for anything that is not a reply. */
    reply: (data: unknown) => { id: number; result: Result } | { id: number; error: string } | null
    /** Called as a job ends, before its promise settles. For counters. */
    settled?: (outcome: 'done' | 'failed' | 'discarded', result: Result | undefined) => void
}

interface Job<Request, Result> {
    readonly id: number
    readonly signal: AbortSignal
    readonly resolve: (result: Result) => void
    readonly reject: (reason: unknown) => void
    /** Present until the job is handed to a worker. */
    request: Request | undefined
}

/**
 * A fixed set of workers. Each works on one job at a time; the rest wait in a queue. A job
 * aborted while waiting is never sent, and one aborted while running has its result thrown
 * away. What a job is, the pool does not know: the protocol turns requests into messages
 * and replies into results.
 */
export class WorkerPool<Request, Message, Result> {
    readonly size: number

    readonly #workers: readonly PoolWorker<Message>[]
    readonly #protocol: PoolProtocol<Request, Message, Result>
    /** The job each worker is busy with, by worker index. */
    readonly #running: (Job<Request, Result> | undefined)[] = []
    readonly #waiting: Job<Request, Result>[] = []
    #nextId = 1
    #disposed = false

    constructor(workers: readonly PoolWorker<Message>[], protocol: PoolProtocol<Request, Message, Result>) {
        this.size = workers.length
        this.#workers = workers
        this.#protocol = protocol
        workers.forEach((worker, w) => {
            worker.listen((data) => this.#onMessage(w, data))
            this.#running.push(undefined)
        })
    }

    get busy(): number {
        let n = 0
        for (const job of this.#running) {
            if (job !== undefined) {
                n += 1
            }
        }
        return n
    }

    get waiting(): number {
        return this.#waiting.length
    }

    run(request: Request, signal: AbortSignal): Promise<Result> {
        return new Promise((resolve, reject) => {
            if (this.#disposed || signal.aborted) {
                reject(new Error(signal.aborted ? 'the job was aborted' : 'the worker pool is disposed'))
                return
            }
            this.#waiting.push({ id: this.#nextId++, signal, resolve, reject, request })
            this.#dispatch()
        })
    }

    dispose(): void {
        this.#disposed = true
        for (const worker of this.#workers) {
            worker.terminate()
        }
        for (const job of [...this.#running, ...this.#waiting]) {
            job?.reject(new Error('the worker pool is disposed'))
        }
        this.#running.fill(undefined)
        this.#waiting.length = 0
    }

    #dispatch(): void {
        for (let w = 0; w < this.#workers.length; w++) {
            if (this.#running[w] !== undefined) {
                continue
            }
            let job = this.#waiting.shift()
            // Skip anything canceled while it waited: no point starting it.
            while (job?.signal.aborted === true) {
                this.#protocol.settled?.('discarded', undefined)
                job.reject(job.signal.reason)
                job = this.#waiting.shift()
            }
            if (job?.request === undefined) {
                return
            }
            const { message, transfer } = this.#protocol.request(job.id, job.request)
            job.request = undefined
            this.#running[w] = job
            this.#workers[w]?.post(message, transfer)
        }
    }

    #onMessage(w: number, data: unknown): void {
        const job = this.#running[w]
        const reply = this.#protocol.reply(data)
        if (reply === null || job === undefined || job.id !== reply.id) {
            return
        }
        this.#running[w] = undefined
        if ('error' in reply) {
            this.#protocol.settled?.('failed', undefined)
            job.reject(new Error(reply.error))
        } else if (job.signal.aborted) {
            this.#protocol.settled?.('discarded', undefined)
            job.reject(job.signal.reason)
        } else {
            this.#protocol.settled?.('done', reply.result)
            job.resolve(reply.result)
        }
        this.#dispatch()
    }
}

/** A decode worker, as the pool sees it. */
export type WorkerLike = PoolWorker<ToWorker>

export type DecodeSettings = Omit<InitMessage, 'type'>

/**
 * The streamed world's decode workers: a `WorkerPool` whose jobs are chunk files and whose
 * results are upload-ready chunks. Each worker is handed its own copy of the kit first.
 */
export class DecodePool implements ChunkDecoder<DecodedChunk> {
    readonly size: number
    readonly stats = { decoded: 0, failed: 0, discarded: 0, decodeMsSum: 0, lastDecodeMs: 0 }

    readonly #pool: WorkerPool<ArrayBuffer, ToWorker, DecodedChunk>

    constructor(spawn: () => WorkerLike, size: number, settings: DecodeSettings) {
        this.size = size
        const workers: WorkerLike[] = []
        for (let w = 0; w < size; w++) {
            const worker = spawn()
            // Each worker owns a copy of the kit; the original stays usable on this thread.
            const kit = structuredClone(settings.kit)
            worker.post({ ...settings, type: 'init', kit }, [kit])
            workers.push(worker)
        }
        const { stats } = this
        /** The time the reply being handled says its decode took. `settled` runs straight after `reply`. */
        let replyMs = 0
        this.#pool = new WorkerPool<ArrayBuffer, ToWorker, DecodedChunk>(workers, {
            request: (id, bytes) => ({ message: { type: 'decode', id, bytes }, transfer: [bytes] }),
            reply(data) {
                if (!isFromWorker(data)) {
                    return null
                }
                if (data.type === 'failed') {
                    return { id: data.id, error: data.message }
                }
                replyMs = data.decodeMs
                return { id: data.id, result: data.chunk }
            },
            settled(outcome) {
                if (outcome === 'failed') {
                    stats.failed += 1
                } else if (outcome === 'discarded') {
                    stats.discarded += 1
                } else {
                    stats.decoded += 1
                    stats.decodeMsSum += replyMs
                    stats.lastDecodeMs = replyMs
                }
            },
        })
    }

    get busy(): number {
        return this.#pool.busy
    }

    get waiting(): number {
        return this.#pool.waiting
    }

    decode(bytes: ArrayBuffer, _cx: number, _cz: number, signal: AbortSignal): Promise<DecodedChunk> {
        return this.#pool.run(bytes, signal)
    }

    dispose(): void {
        this.#pool.dispose()
    }
}

/**
 * The same decode, done on the calling thread, inside `decode` itself. This is E3.4's first
 * break-it switch: the work that should be in a worker lands in the middle of a frame.
 */
export class MainThreadDecoder implements ChunkDecoder<DecodedChunk> {
    readonly stats = { decoded: 0, decodeMsSum: 0, lastDecodeMs: 0 }
    /** Time spent decoding since this was last set to 0. The caller resets it every frame. */
    frameMs = 0
    /** The chunk decoded most recently. */
    lastCx = 0
    lastCz = 0

    readonly #kit: MeshTable
    readonly #settings: DecodeSettings
    readonly #nowMs: () => number

    constructor(settings: DecodeSettings, nowMs: () => number) {
        this.#settings = settings
        this.#kit = parseMeshTable(settings.kit)
        this.#nowMs = nowMs
    }

    decode(bytes: ArrayBuffer, cx = 0, cz = 0): Promise<DecodedChunk> {
        const { chunkSizeM, maxPartVertices, occlusion } = this.#settings
        this.lastCx = cx
        this.lastCz = cz
        const startMs = this.#nowMs()
        try {
            const recipe = parseChunkRecipe(bytes, chunkSizeM)
            const chunk = expandChunk(recipe, this.#kit, { chunkSizeM, maxPartVertices, occlusion })
            const ms = this.#nowMs() - startMs
            this.stats.decoded += 1
            this.stats.decodeMsSum += ms
            this.stats.lastDecodeMs = ms
            this.frameMs += ms
            return Promise.resolve(chunk)
        } catch (error) {
            return Promise.reject(error instanceof Error ? error : new Error(String(error)))
        }
    }
}
