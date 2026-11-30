import { chunkKey } from './grid.ts'
import type { ChunkCatalog } from './grid.ts'
import { ByteLru } from './lru.ts'
import { effectiveDistanceM, leanFor, retryDelayS } from './policy.ts'
import type { StreamPolicy } from './policy.ts'
import type { Transport } from './transport.ts'

/**
 * The lifecycle of a chunk (docs/ARCHITECTURE.md):
 *
 *   absent -> queued -> fetching -> decoding -> uploading -> live -> evicted -> absent
 *                           \------- failed, retry with backoff -------/
 *
 * "absent" is a chunk with no record at all, and "evicted" is an event, not a state.
 * "fetching" means waiting on the transport, whatever it is: for a generator transport the
 * chunk is being generated, not downloaded.
 */
export const CHUNK_STATE = {
    free: 0,
    queued: 1,
    fetching: 2,
    decoding: 3,
    uploading: 4,
    live: 5,
    failed: 6,
} as const

/** Turns downloaded bytes into something uploadable. Off the main thread in the browser. */
export interface ChunkDecoder<T> {
    decode: (bytes: ArrayBuffer, cx: number, cz: number, signal: AbortSignal) => Promise<T>
}

/**
 * Where decoded chunks go: GPU resources in the browser, counters in tests. `slot` is the
 * streamer's handle for the chunk. It stays the same from the first slice to `evict`.
 */
export interface ChunkSink<T> {
    /** In how many pieces this chunk is uploaded. Each piece is one unit of budgeted work. */
    sliceCount: (decoded: T) => number
    uploadSlice: (slot: number, cx: number, cz: number, decoded: T, slice: number) => void
    /** Every slice is uploaded: the chunk may be drawn from now on. */
    show: (slot: number) => void
    /** Free everything uploaded for this slot, shown or not. */
    evict: (slot: number) => void
}

export interface StreamerOptions<T> {
    readonly catalog: ChunkCatalog
    readonly transport: Transport
    readonly decoder: ChunkDecoder<T>
    readonly sink: ChunkSink<T>
    /** Read every tick, so sliders may write straight into it. */
    readonly policy: StreamPolicy
    /**
     * The clock the upload budget is measured against. The streamer never reads a real clock
     * itself: the browser passes one in, tests pass a fake that charges a fixed cost per slice.
     */
    readonly nowMs: () => number
    /** Most chunk records at once. */
    readonly capacity?: number
}

export interface StreamStats {
    /** Requests handed to the transport. */
    requests: number
    /** Requests for a chunk that was dropped less than `THRASH_WINDOW_S` ago. */
    reloads: number
    /** In-flight work thrown away because the chunk left the keep region. */
    cancelled: number
    /** Live chunks dropped because they left the keep region. */
    evictions: number
    /** Chunks dropped or refused to stay inside the memory budget. */
    memoryEvictions: number
    failures: number
    retries: number
    /** Bytes that came over the network. A generator transport adds nothing here. */
    downloadedBytes: number
    /** Chunks a generator transport made, and their bytes. */
    generatedChunks: number
    generatedBytes: number
    slicesUploaded: number
    /** Chunks that reached `live`, and how long each waited from first wanted to live. */
    arrivals: number
    waitSumS: number
    waitMaxS: number
    /** The worst overshoot of the memory budget ever seen. Should stay 0. */
    maxOverBudgetBytes: number
    /** The most requests ever on the network at once. */
    peakFetching: number
}

interface InboxItem<T> {
    readonly slot: number
    readonly generation: number
    readonly bytes: ArrayBuffer | undefined
    readonly decoded: T | undefined
    readonly failed: boolean
}

const THRASH_WINDOW_S = 10
const DROP_MEMORY = 256
const FLASH_MEMORY = 32

/**
 * The chunk streamer: one `tick` per frame carries out the policy in `policy.ts`.
 *
 * It owns the records and the bookkeeping, and nothing else. Bytes come from a `Transport`,
 * decoding happens in a `ChunkDecoder`, uploads go to a `ChunkSink`. All three are passed
 * in, which is why the whole thing runs in plain Node against simulated versions of each.
 *
 * Promises are how results arrive, but never how decisions are made: a finished fetch or
 * decode only drops a note in an inbox, and the next `tick` reads it. Every state change
 * therefore happens inside `tick`, in a fixed order, which keeps a run repeatable.
 */
export class ChunkStreamer<T> {
    readonly capacity: number
    /** Records live in slots 0 to `highWater - 1`. A slot's state is `CHUNK_STATE.free` when unused. */
    highWater = 0
    readonly state: Uint8Array
    readonly cx: Int32Array
    readonly cz: Int32Array
    /** Effective distance at the last tick: the chunk's priority, smaller is sooner. */
    readonly score: Float32Array
    /** Plain distance from the camera to the chunk's centre at the last tick. */
    readonly distance: Float32Array
    readonly slicesDone: Uint16Array
    readonly sliceTotal: Uint16Array
    /** Failed attempts so far. */
    readonly attempt: Uint8Array
    /** Queued slots in priority order, best first. Valid for the first `queueLength` entries. */
    readonly queue: Int32Array
    queueLength = 0

    /** The last few evictions, for the magenta flash. A ring; `flashHead` is the next write. */
    readonly flashCx = new Int32Array(FLASH_MEMORY)
    readonly flashCz = new Int32Array(FLASH_MEMORY)
    readonly flashAtS = new Float64Array(FLASH_MEMORY).fill(-1e9)
    flashHead = 0

    timeS = 0
    tickCount = 0
    /** Bytes of every chunk that is live or on its way. This is what the budget limits. */
    reservedBytes = 0
    liveCount = 0
    fetchingCount = 0
    decodingCount = 0
    uploadingCount = 0
    /** Queued chunks that could not start this tick because memory is full. */
    starvedCount = 0
    /** Time the last tick spent uploading, by the injected clock. */
    lastUploadMs = 0
    readonly stats: StreamStats = {
        requests: 0,
        reloads: 0,
        cancelled: 0,
        evictions: 0,
        memoryEvictions: 0,
        failures: 0,
        retries: 0,
        downloadedBytes: 0,
        generatedChunks: 0,
        generatedBytes: 0,
        slicesUploaded: 0,
        arrivals: 0,
        waitSumS: 0,
        waitMaxS: 0,
        maxOverBudgetBytes: 0,
        peakFetching: 0,
    }

    readonly #options: StreamerOptions<T>
    readonly #slotOf = new Map<number, number>()
    readonly #free: number[] = []
    readonly #generation: Uint32Array
    readonly #lastWantedTick: Int32Array
    readonly #wantedAtS: Float64Array
    readonly #retryAtS: Float64Array
    readonly #liveBytes: Float64Array
    readonly #decoded: (T | undefined)[] = []
    readonly #abort: (AbortController | undefined)[] = []
    readonly #lru: ByteLru
    readonly #inbox: InboxItem<T>[] = []
    readonly #dropKey = new Float64Array(DROP_MEMORY).fill(-1)
    readonly #dropAtS = new Float64Array(DROP_MEMORY)
    #dropHead = 0

    constructor(options: StreamerOptions<T>) {
        this.#options = options
        const n = options.capacity ?? 1024
        this.capacity = n
        this.state = new Uint8Array(n)
        this.cx = new Int32Array(n)
        this.cz = new Int32Array(n)
        this.score = new Float32Array(n)
        this.distance = new Float32Array(n)
        this.slicesDone = new Uint16Array(n)
        this.sliceTotal = new Uint16Array(n)
        this.attempt = new Uint8Array(n)
        this.queue = new Int32Array(n)
        this.#generation = new Uint32Array(n)
        this.#lastWantedTick = new Int32Array(n).fill(-1)
        this.#wantedAtS = new Float64Array(n)
        this.#retryAtS = new Float64Array(n)
        this.#liveBytes = new Float64Array(n)
        this.#lru = new ByteLru(n)
    }

    /**
     * One frame of streaming. `focus` is the camera on the ground plane, `dir` its unit
     * direction of travel, `dtS` the simulated time since the last tick.
     */
    tick(dtS: number, focusX: number, focusZ: number, dirX: number, dirZ: number, speedMPerS: number): void {
        this.timeS += dtS
        this.tickCount += 1
        this.#accept()
        this.#classify(focusX, focusZ, dirX, dirZ, leanFor(this.#options.policy, speedMPerS))
        this.#drop()
        this.#makeRoom(0, -Infinity)
        this.#start()
        this.#upload()
        const over = this.reservedBytes - this.#options.policy.memoryBudgetBytes
        if (over > this.stats.maxOverBudgetBytes) {
            this.stats.maxOverBudgetBytes = over
        }
    }

    /** The slot holding chunk (cx, cz), or -1. */
    slotAt(cx: number, cz: number): number {
        return this.#slotOf.get(chunkKey(cx, cz)) ?? -1
    }

    /** True when the slot was inside the load region at the last tick. */
    isWanted(slot: number): boolean {
        return this.#lastWantedTick[slot] === this.tickCount
    }

    /**
     * Chunks the camera could see that are not there: within `viewDistanceM`, inside the cone
     * around the direction of travel (or right underfoot), in the catalogue, and not live.
     */
    countHolesAhead(
        focusX: number,
        focusZ: number,
        dirX: number,
        dirZ: number,
        viewDistanceM: number,
        cosHalfAngle: number,
    ): number {
        const { catalog, policy } = this.#options
        const size = policy.chunkSizeM
        const x0 = Math.floor((focusX - viewDistanceM) / size)
        const x1 = Math.floor((focusX + viewDistanceM) / size)
        const z0 = Math.floor((focusZ - viewDistanceM) / size)
        const z1 = Math.floor((focusZ + viewDistanceM) / size)
        let holes = 0
        for (let z = z0; z <= z1; z++) {
            for (let x = x0; x <= x1; x++) {
                const dx = (x + 0.5) * size - focusX
                const dz = (z + 0.5) * size - focusZ
                const distance = Math.hypot(dx, dz)
                if (distance > viewDistanceM) {
                    continue
                }
                const ahead = distance < size || dx * dirX + dz * dirZ >= distance * cosHalfAngle
                if (!ahead || catalog.wireBytes(x, z) === 0) {
                    continue
                }
                const slot = this.#slotOf.get(chunkKey(x, z))
                if (slot === undefined || this.state[slot] !== CHUNK_STATE.live) {
                    holes += 1
                }
            }
        }
        return holes
    }

    /** Abort everything in flight and evict everything uploaded. */
    dispose(): void {
        for (let slot = 0; slot < this.highWater; slot++) {
            if (this.state[slot] !== CHUNK_STATE.free) {
                this.#release(slot, false)
            }
        }
        this.#inbox.length = 0
    }

    // ---------------------------------------------------------------------------------------
    // 1. Accept what finished since the last tick.
    // ---------------------------------------------------------------------------------------
    #accept(): void {
        const inbox = this.#inbox
        // oxlint-disable-next-line typescript/prefer-for-of -- runs every tick: an index loop allocates no iterator
        for (let i = 0; i < inbox.length; i++) {
            const item = inbox[i]
            if (item === undefined) {
                continue
            }
            const slot = item.slot
            // The record was dropped (and maybe reused) while this result was on its way.
            if (this.#generation[slot] !== item.generation) {
                continue
            }
            const state = this.state[slot]
            if (item.failed) {
                if (state === CHUNK_STATE.fetching || state === CHUNK_STATE.decoding) {
                    this.#fail(slot)
                }
            } else if (item.bytes !== undefined && state === CHUNK_STATE.fetching) {
                this.fetchingCount -= 1
                this.decodingCount += 1
                this.state[slot] = CHUNK_STATE.decoding
                if (this.#options.transport.generates === true) {
                    this.stats.generatedChunks += 1
                    this.stats.generatedBytes += item.bytes.byteLength
                } else {
                    this.stats.downloadedBytes += item.bytes.byteLength
                }
                void this.#decode(slot, item.bytes)
            } else if (item.decoded !== undefined && state === CHUNK_STATE.decoding) {
                this.decodingCount -= 1
                this.uploadingCount += 1
                this.state[slot] = CHUNK_STATE.uploading
                this.#decoded[slot] = item.decoded
                this.slicesDone[slot] = 0
                this.sliceTotal[slot] = Math.max(1, this.#options.sink.sliceCount(item.decoded))
            }
        }
        inbox.length = 0
    }

    // ---------------------------------------------------------------------------------------
    // 2. Score every chunk, and open a record for each wanted chunk that has none.
    // ---------------------------------------------------------------------------------------
    #classify(focusX: number, focusZ: number, dirX: number, dirZ: number, e: number): void {
        const { catalog, policy } = this.#options
        const size = policy.chunkSizeM
        const loadRadiusM = policy.loadRadiusM
        const tick = this.tickCount

        for (let slot = 0; slot < this.highWater; slot++) {
            const state = this.state[slot]
            if (state === CHUNK_STATE.free) {
                continue
            }
            const dx = ((this.cx[slot] ?? 0) + 0.5) * size - focusX
            const dz = ((this.cz[slot] ?? 0) + 0.5) * size - focusZ
            const score = effectiveDistanceM(dx, dz, dirX, dirZ, e)
            this.score[slot] = score
            this.distance[slot] = Math.hypot(dx, dz)
            if (score <= loadRadiusM) {
                this.#lastWantedTick[slot] = tick
                if (state === CHUNK_STATE.live) {
                    this.#lru.touch(slot)
                }
            }
        }

        // The load region reaches furthest straight ahead; a square of that size contains it.
        const reach = loadRadiusM / (1 - e)
        const x0 = Math.floor((focusX - reach) / size)
        const x1 = Math.floor((focusX + reach) / size)
        const z0 = Math.floor((focusZ - reach) / size)
        const z1 = Math.floor((focusZ + reach) / size)
        for (let z = z0; z <= z1; z++) {
            for (let x = x0; x <= x1; x++) {
                const dx = (x + 0.5) * size - focusX
                const dz = (z + 0.5) * size - focusZ
                const score = effectiveDistanceM(dx, dz, dirX, dirZ, e)
                if (score > loadRadiusM) {
                    continue
                }
                const key = chunkKey(x, z)
                if (this.#slotOf.has(key) || catalog.wireBytes(x, z) === 0) {
                    continue
                }
                const slot = this.#allocate()
                if (slot === -1) {
                    return
                }
                this.#slotOf.set(key, slot)
                this.state[slot] = CHUNK_STATE.queued
                this.cx[slot] = x
                this.cz[slot] = z
                this.score[slot] = score
                this.distance[slot] = Math.hypot(dx, dz)
                this.attempt[slot] = 0
                this.#lastWantedTick[slot] = tick
                this.#wantedAtS[slot] = this.timeS
                this.#liveBytes[slot] = catalog.liveBytes(x, z)
            }
        }
    }

    // ---------------------------------------------------------------------------------------
    // 3. Drop what left the keep region. Work in flight is aborted, not left to finish.
    // ---------------------------------------------------------------------------------------
    #drop(): void {
        const policy = this.#options.policy
        const keepRadiusM = Math.max(policy.keepRadiusM, policy.loadRadiusM)
        const tick = this.tickCount
        for (let slot = 0; slot < this.highWater; slot++) {
            const state = this.state[slot]
            if (state === CHUNK_STATE.free) {
                continue
            }
            const wanted = this.#lastWantedTick[slot] === tick
            // Nothing has been spent yet on a queued or failed chunk, so it only waits while wanted.
            const waiting = state === CHUNK_STATE.queued || state === CHUNK_STATE.failed
            const outside = !wanted && (this.distance[slot] ?? 0) > keepRadiusM
            if (outside || (waiting && !wanted)) {
                if (state === CHUNK_STATE.live) {
                    this.stats.evictions += 1
                } else if (!waiting) {
                    this.stats.cancelled += 1
                }
                this.#release(slot, false)
            }
        }
    }

    // ---------------------------------------------------------------------------------------
    // 4. Stay inside the memory budget. `needBytes` is what a newcomer is about to reserve;
    //    it may only push out chunks that are further away than itself (`worseThanM`).
    // ---------------------------------------------------------------------------------------
    #makeRoom(needBytes: number, worseThanM: number): boolean {
        const budget = this.#options.policy.memoryBudgetBytes
        while (this.reservedBytes + needBytes > budget) {
            const victim = this.#pickVictim(worseThanM)
            if (victim === -1) {
                return false
            }
            this.stats.memoryEvictions += 1
            this.#release(victim, this.#lastWantedTick[victim] === this.tickCount)
        }
        return true
    }

    #pickVictim(worseThanM: number): number {
        // First choice: the live chunk that was wanted longest ago, if it is not wanted now.
        // Wanted chunks are touched every tick, so anything unwanted sits at the old end.
        const oldest = this.#lru.oldest()
        if (oldest !== -1 && this.#lastWantedTick[oldest] !== this.tickCount) {
            return oldest
        }
        // Otherwise everything held is wanted. Give up the furthest one, but only for
        // something nearer: that rule is what stops two chunks evicting each other forever.
        let worst = -1
        let worstScore = worseThanM
        for (let slot = 0; slot < this.highWater; slot++) {
            const state = this.state[slot] ?? CHUNK_STATE.free
            if (state < CHUNK_STATE.fetching || state > CHUNK_STATE.live) {
                continue
            }
            const score = this.score[slot] ?? 0
            if (score > worstScore) {
                worstScore = score
                worst = slot
            }
        }
        return worst
    }

    // ---------------------------------------------------------------------------------------
    // 5. Start requests: nearest effective distance first, up to the concurrency cap.
    // ---------------------------------------------------------------------------------------
    #start(): void {
        const policy = this.#options.policy
        const queue = this.queue
        const score = this.score
        let n = 0
        for (let slot = 0; slot < this.highWater; slot++) {
            if (this.state[slot] === CHUNK_STATE.failed && this.timeS >= (this.#retryAtS[slot] ?? 0)) {
                this.state[slot] = CHUNK_STATE.queued
                this.stats.retries += 1
            }
            if (this.state[slot] === CHUNK_STATE.queued) {
                queue[n++] = slot
            }
        }
        // Insertion sort: the queue is short and nearly sorted from one tick to the next.
        for (let i = 1; i < n; i++) {
            const slot = queue[i] ?? 0
            const key = score[slot] ?? 0
            let j = i - 1
            while (j >= 0 && (score[queue[j] ?? 0] ?? 0) > key) {
                queue[j + 1] = queue[j] ?? 0
                j -= 1
            }
            queue[j + 1] = slot
        }

        let started = 0
        this.starvedCount = 0
        for (let i = 0; i < n; i++) {
            const slot = queue[i] ?? 0
            if (this.fetchingCount >= policy.maxConcurrent) {
                break
            }
            if (!this.#makeRoom(this.#liveBytes[slot] ?? 0, score[slot] ?? 0)) {
                // Memory is full of nearer chunks. Everything after this one is further still.
                this.starvedCount = n - i
                break
            }
            this.#request(slot)
            started += 1
        }
        // Keep only what is still waiting, in order, for the HUD's queue.
        if (started > 0) {
            queue.copyWithin(0, started, n)
        }
        this.queueLength = n - started
    }

    #request(slot: number): void {
        const { catalog } = this.#options
        const x = this.cx[slot] ?? 0
        const z = this.cz[slot] ?? 0
        const key = chunkKey(x, z)
        for (let i = 0; i < DROP_MEMORY; i++) {
            if (this.#dropKey[i] === key && this.timeS - (this.#dropAtS[i] ?? 0) <= THRASH_WINDOW_S) {
                this.stats.reloads += 1
                break
            }
        }
        const controller = new AbortController()
        const generation = this.#generation[slot] ?? 0
        this.#abort[slot] = controller
        this.state[slot] = CHUNK_STATE.fetching
        this.fetchingCount += 1
        this.reservedBytes += this.#liveBytes[slot] ?? 0
        this.stats.requests += 1
        if (this.fetchingCount > this.stats.peakFetching) {
            this.stats.peakFetching = this.fetchingCount
        }
        void this.#fetch(slot, generation, catalog.url(x, z), controller.signal)
    }

    /** The promise side of a request. It decides nothing: it only leaves a note for `tick`. */
    async #fetch(slot: number, generation: number, url: string, signal: AbortSignal): Promise<void> {
        try {
            const bytes = await this.#options.transport.fetch(url, null, signal)
            this.#inbox.push({ slot, generation, bytes, decoded: undefined, failed: false })
        } catch {
            this.#inbox.push({ slot, generation, bytes: undefined, decoded: undefined, failed: true })
        }
    }

    async #decode(slot: number, bytes: ArrayBuffer): Promise<void> {
        const generation = this.#generation[slot] ?? 0
        const signal = this.#abort[slot]?.signal
        if (signal === undefined) {
            return
        }
        try {
            const x = this.cx[slot] ?? 0
            const z = this.cz[slot] ?? 0
            const decoded = await this.#options.decoder.decode(bytes, x, z, signal)
            this.#inbox.push({ slot, generation, bytes: undefined, decoded, failed: false })
        } catch {
            this.#inbox.push({ slot, generation, bytes: undefined, decoded: undefined, failed: true })
        }
    }

    // ---------------------------------------------------------------------------------------
    // 6. Upload decoded chunks a slice at a time, nearest first, until the budget is spent.
    //    One slice always goes through, so a tiny budget slows arrival but never stops it.
    // ---------------------------------------------------------------------------------------
    #upload(): void {
        this.lastUploadMs = 0
        if (this.uploadingCount === 0) {
            return
        }
        const { sink, policy, nowMs } = this.#options
        const startMs = nowMs()
        for (;;) {
            let slot = -1
            let best = Infinity
            for (let s = 0; s < this.highWater; s++) {
                if (this.state[s] === CHUNK_STATE.uploading && (this.score[s] ?? 0) < best) {
                    best = this.score[s] ?? 0
                    slot = s
                }
            }
            const decoded = slot === -1 ? undefined : this.#decoded[slot]
            if (slot === -1 || decoded === undefined) {
                break
            }
            const slice = this.slicesDone[slot] ?? 0
            sink.uploadSlice(slot, this.cx[slot] ?? 0, this.cz[slot] ?? 0, decoded, slice)
            this.slicesDone[slot] = slice + 1
            this.stats.slicesUploaded += 1
            if (slice + 1 >= (this.sliceTotal[slot] ?? 1)) {
                sink.show(slot)
                this.#decoded[slot] = undefined
                this.state[slot] = CHUNK_STATE.live
                this.uploadingCount -= 1
                this.liveCount += 1
                this.#lru.add(slot, this.#liveBytes[slot] ?? 0)
                const waitS = this.timeS - (this.#wantedAtS[slot] ?? 0)
                this.stats.arrivals += 1
                this.stats.waitSumS += waitS
                if (waitS > this.stats.waitMaxS) {
                    this.stats.waitMaxS = waitS
                }
            }
            this.lastUploadMs = nowMs() - startMs
            if (this.lastUploadMs >= policy.uploadBudgetMs) {
                break
            }
        }
    }

    // ---------------------------------------------------------------------------------------
    // Bookkeeping.
    // ---------------------------------------------------------------------------------------

    /** A fetch or decode failed: free its reservation and schedule a retry. */
    #fail(slot: number): void {
        if (this.state[slot] === CHUNK_STATE.fetching) {
            this.fetchingCount -= 1
        } else {
            this.decodingCount -= 1
        }
        this.reservedBytes -= this.#liveBytes[slot] ?? 0
        this.#abort[slot] = undefined
        // A new generation: anything else still in flight for this attempt is now stale.
        this.#generation[slot] = (this.#generation[slot] ?? 0) + 1
        const attempt = Math.min(255, (this.attempt[slot] ?? 0) + 1)
        this.attempt[slot] = attempt
        this.state[slot] = CHUNK_STATE.failed
        this.#retryAtS[slot] = this.timeS + retryDelayS(this.#options.policy, attempt)
        this.stats.failures += 1
    }

    /**
     * Undo whatever stage the chunk reached. With `requeue` the record stays and waits its
     * turn again (it is still wanted, memory was just needed for something nearer).
     */
    #release(slot: number, requeue: boolean): void {
        const state = this.state[slot]
        const spent = state !== CHUNK_STATE.queued && state !== CHUNK_STATE.failed
        if (state === CHUNK_STATE.fetching) {
            this.fetchingCount -= 1
        } else if (state === CHUNK_STATE.decoding) {
            this.decodingCount -= 1
        } else if (state === CHUNK_STATE.uploading) {
            this.uploadingCount -= 1
        } else if (state === CHUNK_STATE.live) {
            this.liveCount -= 1
            this.#lru.remove(slot)
            const at = this.flashHead
            this.flashCx[at] = this.cx[slot] ?? 0
            this.flashCz[at] = this.cz[slot] ?? 0
            this.flashAtS[at] = this.timeS
            this.flashHead = (at + 1) % FLASH_MEMORY
        }
        if (state === CHUNK_STATE.uploading || state === CHUNK_STATE.live) {
            this.#options.sink.evict(slot)
        }
        if (spent) {
            this.reservedBytes -= this.#liveBytes[slot] ?? 0
            this.#dropKey[this.#dropHead] = chunkKey(this.cx[slot] ?? 0, this.cz[slot] ?? 0)
            this.#dropAtS[this.#dropHead] = this.timeS
            this.#dropHead = (this.#dropHead + 1) % DROP_MEMORY
        }
        this.#abort[slot]?.abort()
        this.#abort[slot] = undefined
        this.#decoded[slot] = undefined
        this.#generation[slot] = (this.#generation[slot] ?? 0) + 1
        this.slicesDone[slot] = 0
        this.sliceTotal[slot] = 0
        if (requeue) {
            this.state[slot] = CHUNK_STATE.queued
            return
        }
        this.state[slot] = CHUNK_STATE.free
        this.#slotOf.delete(chunkKey(this.cx[slot] ?? 0, this.cz[slot] ?? 0))
        this.#free.push(slot)
    }

    #allocate(): number {
        const reused = this.#free.pop()
        if (reused !== undefined) {
            return reused
        }
        if (this.highWater >= this.capacity) {
            return -1
        }
        this.highWater += 1
        return this.highWater - 1
    }
}
