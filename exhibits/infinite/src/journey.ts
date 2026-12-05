import { createRng } from '@cutaway/core'
import {
    CHUNK_STATE,
    ChunkStreamer,
    CountingSink,
    JOURNEY_STEP_S,
    JourneyWalker,
    SimulatedDecoder,
    SimulatedGenerator,
    chunkKey,
    createGeneratorTransport,
    defaultPolicy,
    generatedCatalog,
    settle,
} from '@cutaway/stream'
import type { JourneyPath, StreamStats } from '@cutaway/stream'

import { COLUMN_BUDGET_BYTES, COLUMN_M, applySettings, createColumnScratch, generateColumn } from './technique.ts'

/**
 * A simulated journey through the generated world: a camera travels a path for a while and we
 * count what a visitor would have seen go wrong. It is E3.3's test bench (packages/stream's
 * journey.ts) with the simulated network taken out and a generator put in. Time is simulated,
 * so five minutes of travel run in a second or two; the chunks are really generated.
 */
export interface InfiniteJourneyOptions {
    readonly path: JourneyPath
    readonly seconds: number
    readonly speedMPerS: number
    readonly seed?: number
    /** Workers in the pool, and how long each takes over one chunk, in simulated seconds. */
    readonly workers?: number
    readonly generateS?: number
    readonly memoryBudgetMb?: number
    /** How far the camera can see. Holes are counted inside this distance. */
    readonly viewDistanceM?: number
    /** Holes are not counted for this long at the start, while the first region is made. */
    readonly warmUpS?: number
    /** Distance the shuttle path travels each way. */
    readonly shuttleM?: number
    /**
     * Generate every chunk for real and keep a fingerprint of each, to compare when it is made
     * again. Off, a chunk is four bytes: enough for every count but `mismatches`.
     */
    readonly real?: boolean
}

export interface InfiniteJourneyResult {
    readonly ticks: number
    readonly distanceM: number
    /** Sum over ticks of chunks missing in front of the camera, after the warm-up. */
    readonly holeTicks: number
    readonly maxHoles: number
    /** Chunks the generator made, and how many different places they were. */
    readonly generated: number
    readonly places: number
    /** Chunks asked for while a request for the same chunk was still running. Must be 0. */
    readonly duplicateRequests: number
    /** Chunks asked for while the same chunk was still in memory. Must be 0. */
    readonly generatedWhileHeld: number
    /** Chunks made a second time whose bytes differed from the first. Must be 0. Counted only with `real`. */
    readonly mismatches: number
    /** Chunks made a second time, after having been dropped. */
    readonly regenerated: number
    readonly peakLive: number
    readonly liveAtEnd: number
    readonly peakReservedBytes: number
    /** The furthest chunk from the origin that was made, in chunks. */
    readonly furthestChunk: number
    readonly stats: StreamStats
}

/** Half-angle of the cone that counts as "in front of the camera". */
const VIEW_COS = Math.cos((50 * Math.PI) / 180)

/** A fingerprint of a buffer: FNV-1a over its bytes. Two different chunks will not share one by accident. */
export function fingerprint(bytes: ArrayBuffer): number {
    let h = 0x811c9dc5
    for (const byte of new Uint8Array(bytes)) {
        h = Math.imul(h ^ byte, 0x01000193)
    }
    return h >>> 0
}

export async function runInfiniteJourney(options: InfiniteJourneyOptions): Promise<InfiniteJourneyResult> {
    const seed = options.seed ?? 1
    const rng = createRng(seed)
    const workers = options.workers ?? 3
    const policy = defaultPolicy()
    applySettings(policy, { workerGeneration: true, workers, memoryBudgetMb: options.memoryBudgetMb ?? 12 })

    // What the test watches: every chunk the generator is asked for, and whether it should have been.
    const scratch = createColumnScratch()
    const firstPrint = new Map<number, number>()
    const requested = new Set<number>()
    const inMemory = new Set<number>()
    const inFlight = new Set<number>()
    let duplicateRequests = 0
    let generatedWhileHeld = 0
    let mismatches = 0
    let regenerated = 0
    let furthestChunk = 0

    const generator = new SimulatedGenerator((cx, cz) => {
        const key = chunkKey(cx, cz)
        inFlight.delete(key)
        furthestChunk = Math.max(furthestChunk, Math.abs(cx), Math.abs(cz))
        const bytes = options.real === true ? generateColumn(seed, cx, cz, scratch) : new ArrayBuffer(4)
        const print = options.real === true ? fingerprint(bytes) : 0
        const before = firstPrint.get(key)
        if (before === undefined) {
            firstPrint.set(key, print)
        } else {
            regenerated += 1
            mismatches += before === print ? 0 : 1
        }
        return bytes
    })
    generator.workers = workers
    generator.generateS = options.generateS ?? 0.02
    const transport = createGeneratorTransport((cx, cz, signal) => {
        const key = chunkKey(cx, cz)
        duplicateRequests += inFlight.has(key) ? 1 : 0
        generatedWhileHeld += inMemory.has(key) ? 1 : 0
        inFlight.add(key)
        requested.add(key)
        signal.addEventListener(
            'abort',
            () => {
                inFlight.delete(key)
            },
            { once: true },
        )
        return generator.generate(cx, cz, signal)
    })

    const decoder = new SimulatedDecoder()
    // Reading a column back is making views: no time at all.
    decoder.decodeS = 0
    const sink = new CountingSink()
    const streamer = new ChunkStreamer<ArrayBuffer>({
        catalog: generatedCatalog(COLUMN_BUDGET_BYTES),
        transport,
        decoder,
        sink,
        policy,
        nowMs: sink.nowMs,
    })

    const viewDistanceM = options.viewDistanceM ?? 95
    const warmUpS = options.warmUpS ?? 3
    const walker = new JourneyWalker(options.path, options.speedMPerS, rng.fork('path'), options.shuttleM)
    const ticks = Math.round(options.seconds / JOURNEY_STEP_S)
    let holeTicks = 0
    let maxHoles = 0
    let peakLive = 0
    let peakReservedBytes = 0

    for (let tick = 0; tick < ticks; tick++) {
        walker.step(tick)
        const { x, z, dirX, dirZ } = walker
        generator.advance(JOURNEY_STEP_S)
        decoder.advance(JOURNEY_STEP_S)
        // Results travel through promises. One turn of the microtask queue delivers them.
        // oxlint-disable-next-line no-await-in-loop -- the simulation is sequential by nature
        await settle()
        sink.beginTick()
        streamer.tick(JOURNEY_STEP_S, x, z, dirX, dirZ, options.speedMPerS)

        // What is in memory now: every chunk that has been made and not yet dropped.
        inMemory.clear()
        for (let slot = 0; slot < streamer.highWater; slot++) {
            const state = streamer.state[slot] ?? CHUNK_STATE.free
            if (state >= CHUNK_STATE.decoding && state <= CHUNK_STATE.live) {
                inMemory.add(chunkKey(streamer.cx[slot] ?? 0, streamer.cz[slot] ?? 0))
            }
        }
        peakLive = Math.max(peakLive, streamer.liveCount)
        peakReservedBytes = Math.max(peakReservedBytes, streamer.reservedBytes)
        if (tick * JOURNEY_STEP_S >= warmUpS) {
            const holes = streamer.countHolesAhead(x, z, dirX, dirZ, viewDistanceM, VIEW_COS)
            holeTicks += holes
            maxHoles = Math.max(maxHoles, holes)
        }
    }

    return {
        ticks,
        distanceM: ticks * JOURNEY_STEP_S * options.speedMPerS,
        holeTicks,
        maxHoles,
        generated: generator.made,
        places: firstPrint.size,
        duplicateRequests,
        generatedWhileHeld,
        mismatches,
        regenerated,
        peakLive,
        liveAtEnd: streamer.liveCount,
        peakReservedBytes,
        furthestChunk,
        stats: { ...streamer.stats },
    }
}

/** The size of one streamed chunk, for callers that turn chunks into meters. */
export const JOURNEY_CHUNK_M = COLUMN_M
