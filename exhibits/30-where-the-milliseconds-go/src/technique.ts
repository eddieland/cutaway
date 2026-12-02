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
 * Where each layer of the exploded frame stands, the scale that fits the stack to a fixed length, and the ruler's
 * ticks: `layoutStack`, `stackScale` and `rulerStepMs` in `packages/core/src/frame-stack.ts`. They moved there when
 * E40's tour began to explode its own frame the same way.
 */
export { layoutStack, rulerStepMs, stackScale } from '@cutaway/core'
