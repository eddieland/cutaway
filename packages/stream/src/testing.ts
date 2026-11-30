import type { ChunkGenerate } from './generator.ts'
import type { ChunkCatalog } from './grid.ts'
import type { ChunkDecoder, ChunkSink } from './streamer.ts'

/**
 * Stand-ins for the worker pool and the GPU, for running the streamer in plain Node.
 * They do no real work; they take simulated time and count what happened.
 */

/**
 * Let results that travel through promises land. Call it between advancing the simulated
 * transport and ticking the streamer: one turn of the microtask queue is enough.
 */
export function settle(): Promise<void> {
    return Promise.resolve()
}

interface PendingDecode {
    readonly bytes: ArrayBuffer
    readonly signal: AbortSignal
    readonly resolve: (bytes: ArrayBuffer) => void
    readonly reject: (reason: unknown) => void
    leftS: number
}

/** A decoder with a fixed number of workers, each taking `decodeS` simulated seconds. */
export class SimulatedDecoder implements ChunkDecoder<ArrayBuffer> {
    decodeS = 0.02
    workers = 2
    decoded = 0
    readonly #pending: PendingDecode[] = []

    decode(bytes: ArrayBuffer, _cx: number, _cz: number, signal: AbortSignal): Promise<ArrayBuffer> {
        return new Promise((resolve, reject) => {
            this.#pending.push({ bytes, signal, resolve, reject, leftS: this.decodeS })
        })
    }

    advance(dtS: number): void {
        const pending = this.#pending
        // The first `workers` entries are being worked on; the rest wait their turn.
        let busy = 0
        for (let i = 0; i < pending.length && busy < this.workers; i++) {
            const job = pending[i]
            if (job === undefined) {
                continue
            }
            if (job.signal.aborted) {
                pending.splice(i--, 1)
                job.reject(job.signal.reason)
                continue
            }
            busy += 1
            job.leftS -= dtS
            if (job.leftS > 0) {
                continue
            }
            pending.splice(i--, 1)
            this.decoded += 1
            job.resolve(job.bytes)
        }
    }
}

interface PendingGenerate {
    readonly cx: number
    readonly cz: number
    readonly signal: AbortSignal
    readonly resolve: (bytes: ArrayBuffer) => void
    readonly reject: (reason: unknown) => void
    leftS: number
}

/**
 * A worker pool for generated chunks, on simulated time: `workers` jobs run at once, each
 * takes `generateS`, and the rest wait in the order they were asked for. `make` does the real
 * work, at the moment a job finishes. A job aborted while waiting is never made.
 */
export class SimulatedGenerator {
    generateS = 0.02
    workers = 2
    /** Jobs that ran to the end, and jobs dropped before or while running. */
    made = 0
    discarded = 0
    readonly #make: (cx: number, cz: number) => ArrayBuffer
    readonly #pending: PendingGenerate[] = []

    constructor(make: (cx: number, cz: number) => ArrayBuffer) {
        this.#make = make
    }

    readonly generate: ChunkGenerate = (cx, cz, signal) =>
        new Promise((resolve, reject) => {
            this.#pending.push({ cx, cz, signal, resolve, reject, leftS: this.generateS })
        })

    advance(dtS: number): void {
        const pending = this.#pending
        let busy = 0
        for (let i = 0; i < pending.length; i++) {
            const job = pending[i]
            if (job === undefined) {
                continue
            }
            if (job.signal.aborted) {
                pending.splice(i--, 1)
                this.discarded += 1
                job.reject(job.signal.reason)
                continue
            }
            // The first `workers` live entries are being worked on; the rest wait their turn.
            if (busy >= this.workers) {
                continue
            }
            busy += 1
            job.leftS -= dtS
            if (job.leftS > 0) {
                continue
            }
            pending.splice(i--, 1)
            this.made += 1
            job.resolve(this.#make(job.cx, job.cz))
        }
    }
}

/** A sink that uploads nothing. Each slice advances a fake clock by `sliceCostMs`. */
export class CountingSink implements ChunkSink<ArrayBuffer> {
    slicesPerChunk = 2
    sliceCostMs = 0.5
    clockMs = 0
    shown = 0
    evicted = 0
    /** The most slices ever uploaded between two calls to `beginTick`. */
    peakSlicesPerTick = 0
    #slicesThisTick = 0
    readonly #visible = new Set<number>()

    readonly nowMs = (): number => this.clockMs

    beginTick(): void {
        this.#slicesThisTick = 0
    }

    sliceCount(): number {
        return this.slicesPerChunk
    }

    uploadSlice(): void {
        this.clockMs += this.sliceCostMs
        this.#slicesThisTick += 1
        if (this.#slicesThisTick > this.peakSlicesPerTick) {
            this.peakSlicesPerTick = this.#slicesThisTick
        }
    }

    show(slot: number): void {
        if (this.#visible.has(slot)) {
            throw new Error(`slot ${slot} shown twice`)
        }
        this.#visible.add(slot)
        this.shown += 1
    }

    evict(slot: number): void {
        this.#visible.delete(slot)
        this.evicted += 1
    }

    get visibleCount(): number {
        return this.#visible.size
    }
}

/** Integer hash of a chunk coordinate, for made-up but repeatable sizes. */
function hash2(x: number, z: number): number {
    let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(z, 0x165667b1)
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
    return (h ^ (h >>> 13)) >>> 0
}

/** An endless made-up world: every chunk exists, with sizes like the baked one's. */
export function syntheticCatalog(): ChunkCatalog {
    return {
        wireBytes: (cx, cz) => 1200 + (hash2(cx, cz) % 1600),
        liveBytes: (cx, cz) => 250_000 + (hash2(cz, cx) % 300_000),
        url: (cx, cz) => `c/${cx}_${cz}.bin`,
    }
}

/** The size in bytes behind a `syntheticCatalog` URL. */
export function syntheticSize(catalog: ChunkCatalog, url: string): number {
    const match = /^c\/(-?\d+)_(-?\d+)\.bin$/u.exec(url)
    if (match === null) {
        return 0
    }
    return catalog.wireBytes(Number(match[1]), Number(match[2]))
}
