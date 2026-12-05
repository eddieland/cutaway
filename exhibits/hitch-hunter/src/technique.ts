/**
 * E3.4 Hitch Hunter: the enemy of streaming is the single slow frame.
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

/**
 * The measuring itself began in this file and moved to `packages/stream/src/hitch.ts` when
 * E3.6 Infinite needed the same flags. Read it there:
 *
 *   FrameCost         what one frame cost: the frame, and its decode, upload and compile
 *   STREAM_BUDGET_MS  how much streaming work a frame may hold: 4 of the 5 ms of script
 *   isHitch(cost)     a hitch is a frame whose streaming work went over that budget. Judging
 *                     by the work, not by the frame's total, holds on a slow renderer too
 *   HitchLog          the flags: a fixed-size record of where hitches happened and what each cost
 *
 * What is left here is the one cost that cannot be measured and has to be inferred.
 */
export { HitchLog, STREAM_BUDGET_MS, isHitch, otherMs, streamMs, type FrameCost } from '@cutaway/stream'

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
