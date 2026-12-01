import { readKtx2Index } from '@cutaway/core'
import type { Ktx2Index } from '@cutaway/core'

import type { ByteRange, Transport } from './transport.ts'

/**
 * Texture streaming: fetch a texture's small mip levels first and a sharper one only when a surface is large enough
 * on screen to show it, inside a memory budget. Headless: the caller says how sharp each texture should be and how
 * much it matters; this decides what to fetch, what to drop, and hands back decoded levels to upload.
 *
 * A texture's life, all of it through HTTP ranges of one KTX2 file (D40, D46):
 *
 *   1. its first bytes: the header and the level index, which say where every level is
 *   2. the tail: every level of `tailPx` texels or fewer, in one range (the writer stores them together)
 *   3. one level at a time, each twice the size of the last, while the level it holds is coarser than wanted
 *
 * The rules, in the order `tick` applies them:
 *
 *   - Levels are held from the coarsest up, with no gaps: a texture is "everything from level `finest` down".
 *   - A level finer than its texture now wants is not dropped at once; it is cached, and the cache is a
 *     least-recently-needed list. That is the LRU over levels.
 *   - Bytes held plus bytes on their way never pass the budget. To make room, drop cached levels first, oldest
 *     first; then levels of textures that matter less than the one asking. Never the tail.
 *   - Requests go out most important texture first, at most `maxConcurrent` at a time.
 *
 * Promises deliver results but decide nothing: a finished fetch or decode leaves a note that the next tick reads, so
 * a run is repeatable on the simulated network.
 */

/** Decompress one level. In the browser, a worker with three's `zstddec`; in tests, Node's Zstandard. */
export type LevelDecoder = (
    compressed: Uint8Array,
    uncompressedBytes: number,
    signal: AbortSignal,
) => Promise<Uint8Array>

/** What the streamer does with one texture right now. */
export const TEXTURE_STATE = {
    /** Nothing in flight. */
    idle: 0,
    fetchingIndex: 1,
    fetching: 2,
    decoding: 3,
    failed: 4,
} as const

/** How many bytes are asked for to read the index: enough for the header, the index, and the descriptors after it. */
export const INDEX_REQUEST_BYTES = 1024

export interface TexturePolicy {
    /** Bytes of decoded levels that may be held, counting those on their way. */
    budgetBytes: number
    maxConcurrent: number
    /** Levels this many texels wide or narrower are the tail: fetched together, never dropped. */
    tailPx: number
    /**
     * Break it: fetch each whole file in one request and hold every level, with no budget. The device's own limit
     * still stands, as `deviceLimitBytes`: passing it ends the run with a simulated out-of-memory.
     */
    wholeFiles: boolean
    deviceLimitBytes: number
}

export function defaultTexturePolicy(): TexturePolicy {
    return {
        budgetBytes: 48 * 2 ** 20,
        maxConcurrent: 2,
        tailPx: 64,
        wholeFiles: false,
        deviceLimitBytes: Infinity,
    }
}

export interface TextureStreamerOptions {
    /** File names, relative to the transport's base. One texture each. */
    readonly files: readonly string[]
    /** Each file's size, from the manifest: only the whole-file mode needs it. */
    readonly fileBytes: readonly number[]
    readonly transport: Transport
    readonly decode: LevelDecoder
    readonly policy: TexturePolicy
}

/** The most levels a texture may have: 2^15 texels across. */
const MAX_LEVELS = 16

interface Note {
    readonly texture: number
    readonly kind: 'index' | 'levels' | 'whole' | 'decoded' | 'fetchFailed' | 'decodeFailed'
    readonly bytes?: Uint8Array
    readonly pixels?: Uint8Array[]
}

export class TextureStreamer {
    readonly count: number
    readonly policy: TexturePolicy

    // ----- Set by the caller before each tick -----
    /** The finest level each texture should have, from its screen coverage. */
    readonly wanted: Int8Array
    /** How much each texture matters: its size on screen, in pixels. 0 when out of view. */
    readonly priority: Float32Array

    // ----- Read by the caller -----
    readonly state: Uint8Array
    /** The finest level held, or the level count when nothing is held yet. -1 until the index is known. */
    readonly finest: Int8Array
    /** The level on its way, while fetching or decoding. */
    readonly pending: Int8Array
    /** Set when a texture's held levels change; the caller clears it after rebuilding the GPU texture. */
    readonly dirty: Uint8Array
    readonly index: (Ktx2Index | null)[]
    /** Decoded levels held, finest first from `finest`. */
    readonly pixels: (Uint8Array | null)[][]
    heldBytes = 0
    /** Bytes of the levels on their way, reserved against the budget when the request starts. */
    reservedBytes = 0
    outOfMemory = false
    readonly stats = {
        requests: 0,
        /** Bytes that came over the wire. */
        wireBytes: 0,
        /** Levels dropped to keep inside the budget, or because they were not needed. */
        evicted: 0,
    }

    readonly #files: readonly string[]
    readonly #fileBytes: readonly number[]
    readonly #transport: Transport
    readonly #decode: LevelDecoder
    /** Per texture and level: the tick it was last needed. The LRU over levels. */
    readonly #lastNeeded: Uint32Array
    readonly #order: Int32Array
    readonly #notes: Note[] = []
    readonly #aborts: (AbortController | null)[]
    #tick = 0
    #inFlight = 0

    constructor(options: TextureStreamerOptions) {
        const n = options.files.length
        this.count = n
        this.policy = options.policy
        this.#files = options.files
        this.#fileBytes = options.fileBytes
        this.#transport = options.transport
        this.#decode = options.decode
        this.wanted = new Int8Array(n)
        this.priority = new Float32Array(n)
        this.state = new Uint8Array(n)
        this.finest = new Int8Array(n).fill(-1)
        this.pending = new Int8Array(n).fill(-1)
        this.dirty = new Uint8Array(n)
        this.index = Array.from({ length: n }, () => null)
        this.pixels = Array.from({ length: n }, () => [])
        this.#lastNeeded = new Uint32Array(n * MAX_LEVELS)
        this.#order = new Int32Array(n)
        this.#aborts = Array.from({ length: n }, () => null)
    }

    get inFlight(): number {
        return this.#inFlight
    }

    /** The first level of the tail: the finest level `tailPx` wide or narrower. */
    tailLevel(t: number): number {
        const index = this.index[t]
        if (index === null || index === undefined) {
            return 0
        }
        let level = 0
        while (level < index.levels.length - 1 && (index.levels[level]?.width ?? 0) > this.policy.tailPx) {
            level++
        }
        return level
    }

    /** Decoded bytes of texture `t`'s levels from `from` to the coarsest. */
    bytesFrom(t: number, from: number): number {
        const levels = this.index[t]?.levels ?? []
        let sum = 0
        for (let l = Math.max(0, from); l < levels.length; l++) {
            sum += levels[l]?.uncompressedByteLength ?? 0
        }
        return sum
    }

    /** True when a texture holds less detail than it wants: the budget or the network is holding it back. */
    starved(t: number): boolean {
        return (this.finest[t] ?? -1) > (this.wanted[t] ?? 0)
    }

    tick(): void {
        this.#tick += 1
        this.#readNotes()
        this.#markNeeded()
        if (!this.policy.wholeFiles) {
            // The budget may have been lowered: drop until inside it again.
            while (this.heldBytes + this.reservedBytes > this.policy.budgetBytes && this.#evictOne(Infinity, -1)) {
                // Each pass drops one level.
            }
        }
        this.#startRequests()
    }

    dispose(): void {
        for (const abort of this.#aborts) {
            abort?.abort()
        }
    }

    #readNotes(): void {
        const notes = this.#notes
        for (const note of notes) {
            const t = note.texture
            if (note.kind === 'fetchFailed' || note.kind === 'decodeFailed') {
                if (note.kind === 'fetchFailed') {
                    this.#inFlight -= 1
                }
                this.#release(t)
                this.state[t] = TEXTURE_STATE.failed
            } else if (note.kind === 'whole' && note.bytes !== undefined) {
                this.#inFlight -= 1
                this.#acceptWhole(t, note.bytes)
            } else if (note.kind === 'index' && note.bytes !== undefined) {
                const index = readKtx2Index(note.bytes)
                this.#inFlight -= 1
                this.#aborts[t] = null
                this.state[t] = TEXTURE_STATE.idle
                if ('levels' in index) {
                    this.index[t] = index
                    this.finest[t] = index.levels.length
                } else {
                    this.state[t] = TEXTURE_STATE.failed
                }
            } else if (note.kind === 'levels' && note.bytes !== undefined) {
                this.#inFlight -= 1
                this.state[t] = TEXTURE_STATE.decoding
                this.#decodeLevels(t, note.bytes)
            } else if (note.kind === 'decoded' && note.pixels !== undefined) {
                // Levels `pending` to `pending + pixels.length - 1` have arrived: they join the ones held.
                const first = this.pending[t] ?? 0
                const held = this.pixels[t] ?? []
                for (const [k, level] of note.pixels.entries()) {
                    held[first + k] = level
                }
                const bytes = this.bytesFrom(t, first) - this.bytesFrom(t, this.finest[t] ?? 0)
                this.reservedBytes -= bytes
                this.heldBytes += bytes
                this.finest[t] = first
                this.pending[t] = -1
                this.state[t] = TEXTURE_STATE.idle
                this.dirty[t] = 1
                this.#aborts[t] = null
            }
        }
        notes.length = 0
    }

    /** Every level from `wanted` down is needed now. Those finer than it age in the LRU. */
    #markNeeded(): void {
        for (let t = 0; t < this.count; t++) {
            const levels = this.index[t]?.levels.length ?? 0
            for (let l = Math.max(0, this.wanted[t] ?? 0); l < levels; l++) {
                this.#lastNeeded[t * MAX_LEVELS + l] = this.#tick
            }
        }
    }

    /**
     * Drop one level to make room for texture `asker` with `priority`. First any level no texture needs now, the one
     * needed longest ago; then the finest level of the least important texture that matters less than the asker.
     * Returns false when nothing may be dropped.
     */
    #evictOne(priority: number, asker: number): boolean {
        let victim = -1
        let oldest = Infinity
        for (let t = 0; t < this.count; t++) {
            const finest = this.finest[t] ?? -1
            if (t === asker || this.state[t] === TEXTURE_STATE.decoding || finest < 0) {
                continue
            }
            if (finest < (this.wanted[t] ?? 0) && finest < this.tailLevel(t)) {
                const age = this.#lastNeeded[t * MAX_LEVELS + finest] ?? 0
                if (age < oldest) {
                    oldest = age
                    victim = t
                }
            }
        }
        if (victim === -1) {
            let least = priority
            for (let t = 0; t < this.count; t++) {
                const finest = this.finest[t] ?? -1
                if (t === asker || this.state[t] === TEXTURE_STATE.decoding || finest < 0) {
                    continue
                }
                if (finest < this.tailLevel(t) && (this.priority[t] ?? 0) < least) {
                    least = this.priority[t] ?? 0
                    victim = t
                }
            }
        }
        if (victim === -1) {
            return false
        }
        const level = this.finest[victim] ?? 0
        const held = this.pixels[victim]
        if (held !== undefined) {
            held[level] = null
        }
        this.heldBytes -= this.index[victim]?.levels[level]?.uncompressedByteLength ?? 0
        this.finest[victim] = level + 1
        this.dirty[victim] = 1
        this.stats.evicted += 1
        return true
    }

    /** Bytes that dropping could free for an asker of `priority`, without dropping anything. */
    #freeable(priority: number, asker: number): number {
        let sum = 0
        for (let t = 0; t < this.count; t++) {
            const finest = this.finest[t] ?? -1
            if (t === asker || this.state[t] === TEXTURE_STATE.decoding || finest < 0) {
                continue
            }
            const tail = this.tailLevel(t)
            const from = (this.priority[t] ?? 0) < priority ? tail : Math.min(tail, this.wanted[t] ?? 0)
            sum += this.bytesFrom(t, finest) - this.bytesFrom(t, Math.max(finest, from))
        }
        return sum
    }

    #startRequests(): void {
        if (this.outOfMemory) {
            return
        }
        // Most important first. Eight textures: an insertion sort over a preallocated list.
        const order = this.#order
        for (let i = 0; i < this.count; i++) {
            let j = i
            while (j > 0 && (this.priority[order[j - 1] ?? 0] ?? 0) < (this.priority[i] ?? 0)) {
                order[j] = order[j - 1] ?? 0
                j--
            }
            order[j] = i
        }
        for (let k = 0; k < this.count && this.#inFlight < this.policy.maxConcurrent; k++) {
            const t = order[k] ?? 0
            if (this.state[t] !== TEXTURE_STATE.idle) {
                continue
            }
            const index = this.index[t]
            if (index === null || index === undefined) {
                if (this.policy.wholeFiles) {
                    this.#requestWhole(t)
                } else {
                    this.#request(t, 'index', { start: 0, end: INDEX_REQUEST_BYTES })
                }
                continue
            }
            if (!this.#requestNextLevel(t, index)) {
                return
            }
        }
    }

    /** Ask for the next level of texture `t`, if it wants one. False when the budget is full or memory has run out. */
    #requestNextLevel(t: number, index: Ktx2Index): boolean {
        const finest = this.finest[t] ?? 0
        if (finest <= (this.wanted[t] ?? 0)) {
            return true
        }
        const tail = this.tailLevel(t)
        // Nothing held: the whole tail. Otherwise the level one finer than the finest held.
        const first = finest >= index.levels.length ? tail : finest - 1
        const bytes = this.bytesFrom(t, first) - this.bytesFrom(t, finest)
        if (this.heldBytes + this.reservedBytes + bytes > this.policy.deviceLimitBytes) {
            this.outOfMemory = true
            return false
        }
        if (!this.policy.wholeFiles && first < tail) {
            const over = this.heldBytes + this.reservedBytes + bytes - this.policy.budgetBytes
            const priority = this.priority[t] ?? 0
            if (over > 0 && this.#freeable(priority, t) < over) {
                // It does not fit, and dropping what it may drop would not make it fit: it stays as it is.
                return true
            }
            while (this.heldBytes + this.reservedBytes + bytes > this.policy.budgetBytes) {
                this.#evictOne(priority, t)
            }
        }
        // The levels from `first` to `finest - 1` sit together in the file, smallest first.
        let start = Infinity
        let end = 0
        for (let l = first; l < finest; l++) {
            const level = index.levels[l]
            if (level !== undefined) {
                start = Math.min(start, level.byteOffset)
                end = Math.max(end, level.byteOffset + level.byteLength)
            }
        }
        this.pending[t] = first
        this.reservedBytes += bytes
        this.#request(t, 'levels', { start, end })
        return true
    }

    /** Break it: the whole file at once. The index comes with it, and every level is held. */
    #requestWhole(t: number): void {
        this.pending[t] = 0
        this.#request(t, 'whole', { start: 0, end: this.#fileBytes[t] ?? 0 })
    }

    #request(t: number, kind: 'index' | 'levels' | 'whole', range: ByteRange): void {
        const abort = new AbortController()
        this.#aborts[t] = abort
        this.state[t] = kind === 'index' ? TEXTURE_STATE.fetchingIndex : TEXTURE_STATE.fetching
        this.#inFlight += 1
        this.stats.requests += 1
        void this.#fetch(t, kind, range, abort.signal)
    }

    async #fetch(t: number, kind: 'index' | 'levels' | 'whole', range: ByteRange, signal: AbortSignal): Promise<void> {
        try {
            const buffer = await this.#transport.fetch(this.#files[t] ?? '', range, signal)
            this.stats.wireBytes += buffer.byteLength
            this.#notes.push({ texture: t, kind, bytes: new Uint8Array(buffer) })
        } catch {
            if (!signal.aborted) {
                this.#notes.push({ texture: t, kind: 'fetchFailed' })
            }
        }
    }

    /** A whole file arrived: read its index from it, then decode every level. */
    #acceptWhole(t: number, bytes: Uint8Array): void {
        const index = readKtx2Index(bytes)
        if (!('levels' in index)) {
            this.#release(t)
            this.state[t] = TEXTURE_STATE.failed
            return
        }
        this.index[t] = index
        this.finest[t] = index.levels.length
        const all = this.bytesFrom(t, 0)
        if (this.heldBytes + this.reservedBytes + all > this.policy.deviceLimitBytes) {
            // The file is here and there is no room for what it holds: this is where a real tab would be killed.
            this.outOfMemory = true
            this.pending[t] = -1
            this.state[t] = TEXTURE_STATE.idle
            return
        }
        this.reservedBytes += all
        this.state[t] = TEXTURE_STATE.decoding
        this.#decodeLevels(t, bytes)
    }

    #decodeLevels(t: number, bytes: Uint8Array): void {
        const index = this.index[t]
        const first = this.pending[t] ?? 0
        const finest = this.finest[t] ?? 0
        if (index === null || index === undefined) {
            return
        }
        // The bytes are one range: find each level inside it by its offset in the file.
        let rangeStart = Infinity
        for (let l = first; l < finest; l++) {
            rangeStart = Math.min(rangeStart, index.levels[l]?.byteOffset ?? Infinity)
        }
        if (this.policy.wholeFiles) {
            rangeStart = 0
        }
        const signal = this.#aborts[t]?.signal ?? new AbortController().signal
        const jobs: Promise<Uint8Array>[] = []
        for (let l = first; l < finest; l++) {
            const level = index.levels[l]
            if (level === undefined) {
                continue
            }
            const at = level.byteOffset - rangeStart
            jobs.push(this.#decode(bytes.subarray(at, at + level.byteLength), level.uncompressedByteLength, signal))
        }
        void this.#settleDecode(t, jobs, signal)
    }

    async #settleDecode(t: number, jobs: Promise<Uint8Array>[], signal: AbortSignal): Promise<void> {
        try {
            this.#notes.push({ texture: t, kind: 'decoded', pixels: await Promise.all(jobs) })
        } catch {
            if (!signal.aborted) {
                this.#notes.push({ texture: t, kind: 'decodeFailed' })
            }
        }
    }

    /** A request or decode failed: give back what it reserved. */
    #release(t: number): void {
        const first = this.pending[t] ?? -1
        if (first >= 0) {
            this.reservedBytes -= this.bytesFrom(t, first) - this.bytesFrom(t, Math.max(first, this.finest[t] ?? 0))
        }
        this.pending[t] = -1
        this.#aborts[t] = null
    }
}
