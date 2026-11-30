/**
 * E13 Hitch Hunter: the enemy of streaming is the single slow frame.
 *
 * A chunk arriving means work: decode it, upload it, and the first time anything is drawn
 * with a new material, compile a pipeline for it. Do that work carelessly and it lands in
 * one frame. The viewer does not see "streaming"; they see a stutter.
 *
 * The discipline that removes hitches is a budget, and three habits that keep inside it:
 *
 *   decode    in a worker, so it costs the frame nothing
 *   upload    a slice at a time, stopping when the frame's upload budget is spent
 *   compile   ahead of time (warm-up), before the first chunk that needs the pipeline
 *
 * This file is the measuring side: what a frame cost, how the cost is split between those
 * three causes, and when it counts as a hitch. The three habits themselves are in
 * packages/stream (worker-pool.ts, the `#upload` step of streamer.ts) and packages/gfx
 * (uploader.ts).
 */

/** What one frame cost, in milliseconds. */
export interface FrameCost {
    /** Wall time from the previous frame to this one. */
    frameMs: number
    /** Decoding done on the main thread. Zero when the workers do it. */
    decodeMs: number
    /** Handing vertex data to the GPU. */
    uploadMs: number
    /** Compiling a pipeline because a material was drawn for the first time. */
    compileMs: number
}

/**
 * How much streaming work one frame may contain before it counts as a hitch. The whole
 * main-thread script budget is 5 ms a frame (docs/ARCHITECTURE.md), and streaming is not
 * the only script, so it gets most of that but not all.
 */
export const STREAM_BUDGET_MS = 4

/** The streaming work in a frame: the part this exhibit can explain. */
export function streamMs(cost: FrameCost): number {
    return cost.decodeMs + cost.uploadMs + cost.compileMs
}

/**
 * A hitch is a frame whose streaming work went over budget. Judging by the work, not by the
 * frame's total, means the answer is about streaming and not about whatever else the device
 * was doing, and it holds on a slow renderer where every frame is long.
 */
export function isHitch(cost: FrameCost): boolean {
    return streamMs(cost) > STREAM_BUDGET_MS
}

/** The rest of the frame: everything that was not streaming work. */
export function otherMs(cost: FrameCost): number {
    return Math.max(0, cost.frameMs - streamMs(cost))
}

/**
 * The compile cost of a frame cannot be timed directly: the renderer compiles inside its
 * own render call. So it is inferred: on a frame that used `firstUses` materials for the
 * first time, whatever the render call took beyond what it typically takes is compile.
 */
export function compileShareMs(renderMs: number, typicalRenderMs: number, firstUses: number): number {
    if (firstUses === 0) {
        return 0
    }
    return Math.max(0, renderMs - typicalRenderMs)
}

/**
 * The flags: a fixed-size record of where hitches happened and what each one cost. When it
 * is full the oldest flag is overwritten, so a long journey cannot grow it.
 */
export class HitchLog {
    readonly capacity: number
    /** Flags planted since the last clear, including any that have been overwritten. */
    total = 0
    readonly x: Float32Array
    readonly z: Float32Array
    readonly frameMs: Float32Array
    readonly decodeMs: Float32Array
    readonly uploadMs: Float32Array
    readonly compileMs: Float32Array
    /** The largest streaming cost of any flagged frame since the last clear. */
    worstStreamMs = 0

    constructor(capacity = 32) {
        this.capacity = capacity
        this.x = new Float32Array(capacity)
        this.z = new Float32Array(capacity)
        this.frameMs = new Float32Array(capacity)
        this.decodeMs = new Float32Array(capacity)
        this.uploadMs = new Float32Array(capacity)
        this.compileMs = new Float32Array(capacity)
    }

    /** How many flags are standing: `total`, up to the capacity. */
    get count(): number {
        return Math.min(this.total, this.capacity)
    }

    /** Record a frame if it was a hitch. Returns its flag number (from 1), or 0 if it was not. */
    record(cost: FrameCost, x: number, z: number): number {
        if (!isHitch(cost)) {
            return 0
        }
        const at = this.total % this.capacity
        this.x[at] = x
        this.z[at] = z
        this.frameMs[at] = cost.frameMs
        this.decodeMs[at] = cost.decodeMs
        this.uploadMs[at] = cost.uploadMs
        this.compileMs[at] = cost.compileMs
        this.total += 1
        this.worstStreamMs = Math.max(this.worstStreamMs, streamMs(cost))
        return this.total
    }

    /** Where flag number `number` is stored, or -1 if it was never planted or is overwritten. */
    indexOf(number: number): number {
        if (number < 1 || number > this.total || number <= this.total - this.capacity) {
            return -1
        }
        return (number - 1) % this.capacity
    }

    /** The oldest flag still standing. */
    get firstNumber(): number {
        return Math.max(1, this.total - this.capacity + 1)
    }

    clear(): void {
        this.total = 0
        this.worstStreamMs = 0
    }
}
