/**
 * E3.6 Infinite: a world with no edge, generated chunk by chunk as you travel.
 *
 * Streaming is scheduling and budgets, whatever the source. E3.3 The Conveyor streams a world
 * that was baked into files: its streamer asks a *transport* for a chunk and gets bytes back
 * some time later. The streamer never asks where the bytes came from. So here a function that
 * makes the chunk stands where the network stood, and nothing else changes: the same
 * priorities, the same two radii, the same concurrency cap, the same cancellation, the same
 * memory budget and least-recently-used eviction, the same sliced upload.
 *
 * The rules are E3.3's and live in packages/stream/src/policy.ts. The swap is twenty lines in
 * packages/stream/src/generator.ts: a transport whose `fetch` calls a generator. This file is
 * the generator, and the numbers this exhibit picks:
 *
 *   generateColumn   make one chunk of the world from nothing but the seed and its position
 *   parseColumn      read the result back as upload slices
 *   applySettings    what the break-it switch changes
 */
import { CHUNK } from '@cutaway/core'
import type { StreamPolicy } from '@cutaway/stream'

/** A streamed chunk is a column of the voxel world: 32 x 32 blocks of ground, 64 blocks tall. */
export const COLUMN_M = CHUNK
/** Chunks nearer than this (by effective distance) are generated. Fog ends well inside it. */
export const LOAD_RADIUS_M = 96
/** Chunks nearer than this are kept: 1.5 times the load radius, as in E3.3, so the load region fits at full lean. */
export const KEEP_RADIUS_M = 144
export const HEADING_LEAN = 0.3
/**
 * What the memory budget charges for a chunk. A generated chunk's size is not known until it
 * has been made, and the budget has to plan before that, so every chunk is charged the same:
 * what the heaviest weighs on this terrain. A typical one is two thirds of that.
 */
export const COLUMN_BUDGET_BYTES = 96 * 1024

/*
 * Step 1 is `generateColumn`, and step 2 `parseColumn`. Both moved out of this file when a second exhibit (E6.16)
 * needed them: the generator to packages/core/src/column.ts, the reader to packages/stream/src/column.ts. Read
 * them there; they are the lesson.
 */
export {
    COLUMN_CHUNKS,
    SLICE_QUADS,
    columnFaces,
    createColumnScratch,
    generateColumn,
    type ColumnScratch,
} from '@cutaway/core'
export { parseColumn } from '@cutaway/stream'

export interface InfiniteSettings {
    /** The break-it switch. Off: chunks are generated on the main thread, inside the frame. */
    readonly workerGeneration: boolean
    /** Workers in the pool. */
    readonly workers: number
    readonly memoryBudgetMb: number
}

/** Write the exhibit's settings into the streamer's policy. Called every frame. */
export function applySettings(policy: StreamPolicy, settings: InfiniteSettings): void {
    policy.chunkSizeM = COLUMN_M
    policy.loadRadiusM = LOAD_RADIUS_M
    policy.keepRadiusM = KEEP_RADIUS_M
    policy.headingWeight = HEADING_LEAN
    // The concurrency cap was the number of requests on the network. Here it is the number of
    // chunks being generated at once, so it is the number of workers: one more would only wait
    // in the pool's queue, where the streamer can no longer put a nearer chunk ahead of it.
    //
    // Break it: the same schedule with no workers. The cap still lets that many chunks start in
    // one tick, and now each is generated there and then, in the middle of the frame.
    policy.maxConcurrent = settings.workers
    policy.memoryBudgetBytes = settings.memoryBudgetMb * 1024 * 1024
}
