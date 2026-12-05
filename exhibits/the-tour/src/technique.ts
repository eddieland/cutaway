/**
 * E7.1 The Tour: one world with everything switched on, and what happens to one object in one frame.
 *
 * Nothing in this world is new. Each system was taught alone by an earlier exhibit; the capstone's work is putting
 * them in an order where each one can use what the one before it left behind. A frame, in that order:
 *
 *   1. stream     E3.3, E3.5   fetch, decode and upload the city tiles the camera will soon need
 *   2. refine     E3.5        pick, for each part of the city, the coarsest tile whose error fits in a pixel
 *   3. step       E4.2, E4.3   move every walker one step along the flow field; the pose table animates them
 *   4. city       E3.5        draw the chosen tiles: the picture, and the depth everything else is tested against
 *   5. pyramid    E2.5        shrink that depth into a pyramid of "farthest so far"
 *   6. cull       E2.4-E2.6    one GPU thread per walker: in view, big enough, not behind the city? which level?
 *   7. crowd      E4.3, E2.4   one indirect draw per level, of the survivors only
 *
 * Steps 4 to 7 are the part E2.5 taught in two phases. Here the occluders are known before anything is culled (the
 * city is drawn whatever happens), so one phase is enough and nothing is a frame late: the city is the first phase.
 *
 * `routeObject` is step 6 for one walker, on the CPU, in the order the GPU kernel (`gfx/gpu-cull.tsl.ts`,
 * `createRoutedCull`) runs it. The tests hold the order: a test that is switched off lets everything through it,
 * and the cheapest rejection is made first.
 */

/** Why a walker was not drawn, or that it was. The same order as the GPU's counters. */
export const VERDICT_OUTSIDE = 0
export const VERDICT_OCCLUDED = 1
export const VERDICT_TOO_SMALL = 2
export const VERDICT_DRAWN = 3

/** The three switches the cull itself obeys. */
export interface CullTests {
    /** E2.4: drop what is outside the culling camera's view. */
    readonly frustum: boolean
    /** E2.5: drop what the city hides. */
    readonly occlusion: boolean
    /** E2.6: draw a coarser level when it cannot be told apart, and nothing when it is under a pixel. */
    readonly detail: boolean
}

export interface RouteInput {
    /** Bounding sphere: center and radius in meters. */
    readonly x: number
    readonly y: number
    readonly z: number
    readonly radiusM: number
    /** Inside all six planes of the culling camera (E2.2's test). */
    readonly inView: boolean
    /** Meters from the camera. */
    readonly distanceM: number
    /** The depth pyramid's answer for this sphere (E2.5's test). Only asked if everything before it passed. */
    readonly hidden: () => boolean
}

export interface Route {
    verdict: number
    /** The level drawn, finest 0; -1 when not drawn. */
    level: number
}

/**
 * Where one walker goes this frame. `levelErrorsM` is each level's error in meters, finest first; `allowedPx` the
 * error a viewer will not notice. Writes into `out` and returns it.
 */
export function routeObject(
    object: RouteInput,
    tests: CullTests,
    pxPerRadian: number,
    allowedPx: number,
    levelErrorsM: readonly number[],
    out: Route,
): Route {
    out.level = -1
    // The cheapest test first: six dot products rule out most of a world.
    if (tests.frustum && !object.inView) {
        out.verdict = VERDICT_OUTSIDE
        return out
    }
    // What one meter measures on screen at this distance: E2.6's conversion from an error to pixels.
    const pxPerM = pxPerRadian / Math.max(object.distanceM, 0.001)
    // Smaller than the allowed error altogether: the coarsest level of all is nothing.
    if (tests.detail && object.radiusM * 2 * pxPerM <= allowedPx) {
        out.verdict = VERDICT_TOO_SMALL
        return out
    }
    // The dearest test last, and only for what is left: four reads of the depth pyramid.
    if (tests.occlusion && object.hidden()) {
        out.verdict = VERDICT_OCCLUDED
        return out
    }
    // The coarsest level whose error still fits. Errors grow with the level, so the last that fits wins.
    let level = 0
    for (let l = 1; l < levelErrorsM.length && tests.detail; l++) {
        if ((levelErrorsM[l] ?? 0) * pxPerM <= allowedPx) {
            level = l
        }
    }
    out.verdict = VERDICT_DRAWN
    out.level = level
    return out
}

/**
 * The distance at which a level of error `errorM` starts to be used: where it shrinks to `allowedPx` on screen.
 * The same conversion, solved for distance, for the X-ray's rings and the tour's commentary.
 */
export function levelDistanceM(errorM: number, pxPerRadian: number, allowedPx: number): number {
    return (errorM * pxPerRadian) / Math.max(allowedPx, 1e-6)
}
