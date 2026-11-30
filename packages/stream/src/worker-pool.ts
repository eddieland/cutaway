import { parseChunkRecipe, parseMeshTable } from '@cutaway/core'
import type { MeshTable } from '@cutaway/core'

import { expandChunk } from './expand.ts'
import type { DecodedChunk } from './expand.ts'
import { isFromWorker } from './protocol.ts'
import type { InitMessage, ToWorker } from './protocol.ts'
import type { ChunkDecoder } from './streamer.ts'

/** The little of a `Worker` the pool uses, so tests can stand in a fake. */
export interface WorkerLike {
    post: (message: ToWorker, transfer: ArrayBuffer[]) => void
    /** Register the one handler for messages coming back. */
    listen: (handler: (data: unknown) => void) => void
    terminate: () => void
}

export type DecodeSettings = Omit<InitMessage, 'type'>

interface Job {
    readonly id: number
    readonly signal: AbortSignal
    readonly resolve: (chunk: DecodedChunk) => void
    readonly reject: (reason: unknown) => void
    /** Present until the job is handed to a worker. */
    bytes: ArrayBuffer | undefined
}

/**
 * A fixed set of decode workers. Each works on one chunk at a time; the rest wait in a
 * queue. A job aborted while waiting is never sent, and one aborted while running has its
 * result thrown away.
 */
export class DecodePool implements ChunkDecoder<DecodedChunk> {
    readonly size: number
    readonly stats = { decoded: 0, failed: 0, discarded: 0, decodeMsSum: 0, lastDecodeMs: 0 }

    readonly #workers: WorkerLike[] = []
    /** The job each worker is busy with, by worker index. */
    readonly #running: (Job | undefined)[] = []
    readonly #waiting: Job[] = []
    #nextId = 1
    #disposed = false

    constructor(spawn: () => WorkerLike, size: number, settings: DecodeSettings) {
        this.size = size
        for (let w = 0; w < size; w++) {
            const worker = spawn()
            worker.listen((data) => this.#onMessage(w, data))
            // Each worker owns a copy of the kit; the original stays usable on this thread.
            const kit = structuredClone(settings.kit)
            worker.post({ ...settings, type: 'init', kit }, [kit])
            this.#workers.push(worker)
            this.#running.push(undefined)
        }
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

    decode(bytes: ArrayBuffer, _cx: number, _cz: number, signal: AbortSignal): Promise<DecodedChunk> {
        return new Promise((resolve, reject) => {
            if (this.#disposed || signal.aborted) {
                reject(new Error(signal.aborted ? 'the decode was aborted' : 'the decode pool is disposed'))
                return
            }
            this.#waiting.push({ id: this.#nextId++, signal, resolve, reject, bytes })
            this.#dispatch()
        })
    }

    dispose(): void {
        this.#disposed = true
        for (const worker of this.#workers) {
            worker.terminate()
        }
        for (const job of [...this.#running, ...this.#waiting]) {
            job?.reject(new Error('the decode pool is disposed'))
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
            // Skip anything cancelled while it waited: no point decoding it.
            while (job?.signal.aborted === true) {
                this.stats.discarded += 1
                job.reject(job.signal.reason)
                job = this.#waiting.shift()
            }
            if (job?.bytes === undefined) {
                return
            }
            const bytes = job.bytes
            job.bytes = undefined
            this.#running[w] = job
            this.#workers[w]?.post({ type: 'decode', id: job.id, bytes }, [bytes])
        }
    }

    #onMessage(w: number, data: unknown): void {
        const job = this.#running[w]
        if (!isFromWorker(data) || job === undefined || job.id !== data.id) {
            return
        }
        this.#running[w] = undefined
        if (data.type === 'failed') {
            this.stats.failed += 1
            job.reject(new Error(data.message))
        } else if (job.signal.aborted) {
            this.stats.discarded += 1
            job.reject(job.signal.reason)
        } else {
            this.stats.decoded += 1
            this.stats.decodeMsSum += data.decodeMs
            this.stats.lastDecodeMs = data.decodeMs
            job.resolve(data.chunk)
        }
        this.#dispatch()
    }
}

/**
 * The same decode, done on the calling thread, inside `decode` itself. This is E13's first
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
