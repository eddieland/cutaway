/**
 * E30 Where the Milliseconds Go: a frame is a list of passes, and each one can be timed.
 *
 * Two small ideas live here. The first is the frame plan: which passes run, in what order, and what each one reads
 * and writes. A pass is one trip through the GPU with one set of outputs: everything drawn into the shadow map is one
 * pass; the blur is two more, because each direction writes a different target. Turning a feature off is removing
 * its passes from the plan, and that is the only way its cost really leaves the frame.
 *
 * The second is the exploded view. The GPU writes a timestamp as each pass starts and ends (timestamp queries), so
 * every pass has a duration. Laying the passes out along a line in the order they ran, each taking up as much line as
 * it took milliseconds, turns the frame into a ruler: the stack's length is the frame's GPU time, and the widest gap
 * is the pass to look at first.
 *
 * How the timestamps get their labels is in `packages/core/src/pass-ledger.ts` (D57): three already writes a pair
 * around every pass it encodes; the exhibit wraps each stretch of drawing in `passes.begin(label)` and `end()`, and
 * the ledger sums the answers by label when they come back, a frame or two later.
 */

/** The passes this frame can contain, in the order they run. */
export const PASS_NAMES = ['shadow', 'scene', 'bloom', 'composite'] as const
export type PassName = (typeof PASS_NAMES)[number]

/** The three switches that change the plan. */
export interface FrameSwitches {
    /** Draw the world from the sun first, so the scene can ask "is this point lit?". */
    readonly shadows: boolean
    /** Bloom and a composite after the scene. Off: the scene draws straight to the screen. */
    readonly post: boolean
}

export interface PlannedPass {
    readonly name: PassName
    /** The render targets (or the world) this pass samples. */
    readonly reads: readonly string[]
    /** Where its output lands. 'screen' is what you see. */
    readonly writes: string
    /** How many times it goes through the GPU: the blur is a bright pass and one pass per direction. */
    readonly gpuPasses: number
}

/** The frame, as the switches make it. Every pass reads only what an earlier pass wrote. */
export function planFrame(switches: FrameSwitches): PlannedPass[] {
    const plan: PlannedPass[] = []
    if (switches.shadows) {
        // Depth from the sun's point of view. Nothing in it is seen directly; the scene reads it back.
        plan.push({ name: 'shadow', reads: ['world'], writes: 'shadow map', gpuPasses: 1 })
    }
    plan.push({
        name: 'scene',
        reads: switches.shadows ? ['world', 'shadow map'] : ['world'],
        // With post-processing on, the scene is not the end of the frame: it lands in a target for later passes.
        writes: switches.post ? 'scene colour' : 'screen',
        gpuPasses: 1,
    })
    if (switches.post) {
        plan.push(
            // Keep what is brighter than white, shrink it, blur it across and then down.
            { name: 'bloom', reads: ['scene colour'], writes: 'bloom', gpuPasses: 3 },
            // Add the glow back, squeeze the range into what a screen can show, darken the corners.
            { name: 'composite', reads: ['scene colour', 'bloom'], writes: 'screen', gpuPasses: 1 },
        )
    }
    return plan
}

/**
 * Where each layer of the exploded frame stands. `ms[i]` is the time of the plan's pass i; the stack runs from the
 * frame's first instant at the back to its last at the front (position 0), `metresPerMs` to the millisecond. A
 * layer stands where its pass finished, since that is when its picture exists; the gap behind it is its duration.
 * Writes positions (metres, zero or negative) into `out` and returns the frame's total in milliseconds.
 */
export function layoutStack(ms: ArrayLike<number>, count: number, metresPerMs: number, out: Float64Array): number {
    let totalMs = 0
    for (let i = 0; i < count; i++) {
        totalMs += Math.max(0, ms[i] ?? 0)
    }
    let endMs = 0
    for (let i = 0; i < count; i++) {
        endMs += Math.max(0, ms[i] ?? 0)
        out[i] = (endMs - totalMs) * metresPerMs
    }
    return totalMs
}

/**
 * Metres per millisecond, so the whole stack is `lengthM` long whatever the device: a phone's 2 ms and a software
 * renderer's 2,000 ms both fill the view, and the ruler's numbers say which it was. Below `floorMs` the scale stops
 * growing, so a frame that is nearly free looks nearly free.
 */
export function stackScale(totalMs: number, lengthM: number, floorMs = 0.5): number {
    return lengthM / Math.max(totalMs, floorMs)
}

/** The ruler's tick spacing: 1, 2 or 5 times a power of ten, giving at most `maxTicks` ticks along `totalMs`. */
export function rulerStepMs(totalMs: number, maxTicks = 12): number {
    const rough = Math.max(totalMs, 1e-3) / maxTicks
    const power = 10 ** Math.floor(Math.log10(rough))
    for (const multiple of [1, 2, 5, 10]) {
        if (power * multiple >= rough) {
            return power * multiple
        }
    }
    return power * 10
}
