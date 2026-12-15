/**
 * Where the camera that chooses stands: on a low hill near the island's center by default, and along the
 * "Distance" control from close to the ground out to where one simpler model of the whole island does as well.
 * Headless numbers only; index.ts turns them into an orbit.
 */

/** The camera's vertical field of view. The counts in the exhibit's notes and in D89 were made at this. */
export const FOV_DEG = 50
/** The nearest the camera comes to the island's center. */
export const NEAR_DISTANCE_M = 10
/** The lowest the camera looks from: at this pitch it clears the ground at every distance and every yaw. */
export const MIN_PITCH_RAD = 0.26
/** Positions on the "Distance" control: 0 is `NEAR_DISTANCE_M`, the last is `farDistanceM`. */
export const DISTANCE_STEPS = 100
/** The hill's pitch: 15 degrees, a little over the lowest, on any screen. */
export const HILL_PITCH_RAD = 0.262

/** The hill on a landscape screen, and on a portrait one three wide by five tall or narrower: a phone held upright. */
const HILL_LANDSCAPE_M = 25
const HILL_PORTRAIT_M = 54
const PORTRAIT_ASPECT = 0.6

/**
 * The hill: how far from the center the camera starts. A landscape screen stands 25 m off. A phone held upright
 * stands 54 m off, and a screen between the two shapes in proportion.
 *
 * The 54 m is this island's, found by counting (D89): from there, whichever way the camera faces on a 390 by 844
 * screen, two colors or more each hold 8% of the island's pixels on the Lens's side and no one color holds more
 * than 65%. From 42 m, where the far shore fits the frame as well, a third of the way round the camera looks across
 * one slope and nine tenths of the Lens's side is a single color.
 */
export function hillDistanceM(aspect: number): number {
    const upright = Math.min(1, Math.max(0, (1 - aspect) / (1 - PORTRAIT_ASPECT)))
    return HILL_LANDSCAPE_M + (HILL_PORTRAIT_M - HILL_LANDSCAPE_M) * upright
}

/**
 * How far back the camera has to be for the whole island to be in view from any side: the island's half side over
 * the sine of the narrower of the view's two half angles. An island's corner reaches further than its side, so
 * this is "in view" as the eye judges it, not a bound on the frustum.
 */
export function wholeIslandDistanceM(sizeM: number, aspect: number): number {
    const halfTall = Math.tan((FOV_DEG * Math.PI) / 360)
    const halfNarrow = Math.atan(halfTall * Math.min(1, aspect))
    return sizeM / 2 / Math.sin(halfNarrow)
}

/**
 * Meters of distance for each CSS pixel of the canvas's height, at the far end of the "Distance" control. The
 * allowed error is in pixels, so on a taller canvas every level holds to a greater distance, and so does the
 * distance at which one simpler model of the whole island draws no more than the clusters do.
 *
 * Counted on the baked island from 24 sides, on 28 canvases from 568 by 320 to 3,840 by 2,160 (D89). The model
 * first catches up, from every side, by 0.24 to 0.54 m a pixel. Then the clusters pull ahead again on some sides,
 * until the model steps down to 2,048 triangles: at half a meter a pixel a canvas 1,080 px tall has the clusters
 * ahead from 12 sides of the 24. At 0.7 m a pixel the model does as well from every side on every one of the 28,
 * and on 304 more, so the far end is a place where the lesson's last caption is true whichever way the camera
 * faces.
 */
const FAR_M_PER_PX = 0.7

/**
 * The far end of the "Distance" control: 0.7 m for every pixel of the canvas's height, and never nearer than half
 * again past the whole island in view. The first is a matter of the screen's size, and decides on most screens: a
 * window twice as tall has to back away twice as far for the same error to cover a pixel. The second is a matter of
 * its shape, and decides on a narrow phone held upright.
 */
export function farDistanceM(sizeM: number, aspect: number, heightPx: number): number {
    return Math.max(wholeIslandDistanceM(sizeM, aspect) * 1.5, FAR_M_PER_PX * heightPx)
}

/** The far plane of the camera that chooses is never nearer than this, as E2.7's. */
const MIN_FAR_PLANE_M = 600

/**
 * The far plane of the camera that chooses: past the island's far corner from the far end of the "Distance"
 * control, and from the camera itself where that stands further off than the far end. It can: a camera frozen at
 * the far end stays where it is when the window is made smaller and the far end comes in. A far plane that followed
 * the far end alone would then lie between that camera and the island, and nothing would be drawn.
 */
export function farPlaneM(sizeM: number, farEndM: number, cameraM: number): number {
    return Math.max(MIN_FAR_PLANE_M, Math.ceil(Math.max(farEndM, cameraM) + sizeM))
}

/**
 * The control's steps are even in ratio, not in meters: a step near the ground is a third of a meter, and a step
 * at the far end is ten or twenty.
 */
export function distanceAtStep(step: number, farM: number): number {
    return NEAR_DISTANCE_M * (farM / NEAR_DISTANCE_M) ** (step / DISTANCE_STEPS)
}

/** The step nearest a distance. */
export function stepAtDistance(distanceM: number, farM: number): number {
    const t = Math.log(distanceM / NEAR_DISTANCE_M) / Math.log(farM / NEAR_DISTANCE_M)
    return Math.min(DISTANCE_STEPS, Math.max(0, Math.round(t * DISTANCE_STEPS)))
}

/** The observer looks down on the frozen camera's wedge at this pitch: 58 degrees. */
export const OBSERVER_PITCH_RAD = 1.012
/** The furthest the observer stands: gfx's observer camera sees 2,000 m, and index.ts lets it pull back half again. */
export const OBSERVER_STAND_MAX_M = 1200

/** Where the observer stands on Freeze, as an orbit takes it. */
export interface ObserverStand {
    /** From its target back to the observer. */
    distanceM: number
    /** Its target: this far past the island's center along the frozen camera's heading... */
    aheadM: number
    /** ...and this far to the heading's right. */
    asideM: number
}

/**
 * Where the observer goes on Freeze: up behind the frozen camera, looking down along its heading, so the wedge that
 * camera draws runs up the screen from the camera at the bottom to the far shore at the top.
 *
 * The wedge has to land where the screen is free, which kit's layout decides, in three ways. On a wide screen that
 * is between the frozen camera's own picture and the controls, over the lesson's caption. On a phone held upright
 * the counters fill the top left and the frozen camera's own picture the top right, so the wedge goes under the
 * counters, left of the picture and over the caption. On a phone on its side the counters are down the left, the
 * picture is at the right and the caption under it, so the wedge goes between the two, under the title. The
 * distance is whatever puts the wedge's two ends on those rows, or fits its width into that band if that is
 * further.
 *
 * A fourth way is not kit's. `bare` is a canvas with none of that over it, which is how the card's film is made:
 * all that lies on a film is its label at the top left and its number at the bottom right, so the wedge has the
 * whole width between the two.
 *
 * `behindM` is how far behind the island's center the frozen camera stands, along the ground. A camera further
 * back than the island is wide is left off the bottom of the screen: the island stays large enough to read.
 */
export function observerStand(
    widthPx: number,
    heightPx: number,
    behindM: number,
    yawRad: number,
    sizeM: number,
    stand: ObserverStand,
    bare = false,
): void {
    // kit's own rules for where it puts the second view (mount.ts, layoutInset): docked at the left on a wide
    // screen and growing with it, at the right edge otherwise, and smaller on a screen this short.
    const short = heightPx <= 480
    const wide = widthPx >= 900 && !short
    // CSS pixels from the screen's top to the far shore, from the camera to the screen's bottom, and the free
    // width's two sides. Upright: the counters above, the second view to the right, the caption below.
    let topPx = 290
    let bottomPx = 194
    let leftPx = 20
    let rightPx = widthPx * 0.64 - 20
    if (bare) {
        // Measured in the page that encodes a film (tools/capture, clips.ts), which lays both out from the frame's
        // corners in CSS pixels: the label ends 52 px from the top, and the number's digits start 72 px from the
        // bottom. The wedge's two ends keep 12 px clear of those, and its sides 20 px clear of the frame's.
        topPx = 64
        bottomPx = 84
        leftPx = 20
        rightPx = widthPx - 20
    } else if (wide) {
        // Under the frame-time graph and over the caption, between the second view and the docked controls,
        // which take 332 px at the right.
        const insetScale = Math.max(0.24, Math.min(0.4, (heightPx - 450) / heightPx))
        topPx = 150
        bottomPx = 165
        leftPx = 20 + widthPx * insetScale + 12
        rightPx = widthPx - 344
    } else if (short) {
        // Measured in the page at 844 by 390: the counters end at x = 263, and the caption starts 138 px from the
        // bottom, right of x = 396. The second view is 32% of the width, 10 px from the right edge.
        topPx = 64
        bottomPx = 150
        leftPx = 272
        rightPx = widthPx * 0.68 - 18
    }
    // A window too small for these keeps a strip between the rows and a band between the sides all the same.
    topPx = Math.min(topPx, heightPx * 0.4)
    bottomPx = Math.min(bottomPx, heightPx * 0.4)
    rightPx = Math.max(rightPx, leftPx + 96)

    const halfTall = Math.tan((FOV_DEG * Math.PI) / 360)
    const halfWide = (halfTall * widthPx) / heightPx
    const sin = Math.sin(OBSERVER_PITCH_RAD)
    const cos = Math.cos(OBSERVER_PITCH_RAD)
    // A point on the ground `a` meters past the target is seen at a tangent of a sin / (a cos + distance) above
    // the middle of the screen. Turned round: how far past the target, per meter of distance, each row is.
    const farUp = (1 - (2 * topPx) / heightPx) * halfTall
    const tipDown = (1 - (2 * bottomPx) / heightPx) * halfTall
    const farPerDistance = farUp / (sin - farUp * cos)
    const tipPerDistance = tipDown / (sin + tipDown * cos)

    // The island is a square: its furthest corner along a heading, and to either side of it.
    const reachM = (sizeM / 2) * (Math.abs(Math.sin(yawRad)) + Math.abs(Math.cos(yawRad)))
    const byLength = (Math.min(behindM, sizeM) + reachM) / (farPerDistance + tipPerDistance)
    // The wedge at the far shore: as wide as the frozen camera sees there, and no wider than the island.
    const wedgeHalfM = Math.min(reachM, (behindM + reachM) * halfWide)
    const bandHalf = ((rightPx - leftPx) / widthPx) * halfWide
    const farDepthPerDistance = 1 + farPerDistance * cos
    const byWidth = wedgeHalfM / (bandHalf * farDepthPerDistance)
    // A camera standing off the island sees the near shore too, and that is nearer the observer than the far
    // shore: as wide on the ground, it is wider on the screen. It lies two reaches nearer along the ground.
    const nearHalfM = Math.min(reachM, Math.max(0, behindM - reachM) * halfWide)
    const byNearWidth = nearHalfM > 0 ? (nearHalfM / bandHalf + 2 * reachM * cos) / farDepthPerDistance : 0

    // No further than the observer can see from, with room to pull back: where the free band is narrower than
    // that allows, the wedge runs a little under what is beside it.
    stand.distanceM = Math.min(OBSERVER_STAND_MAX_M, Math.max(byLength, byWidth, byNearWidth))
    stand.aheadM = reachM - farPerDistance * stand.distanceM
    // The free width's middle is not the screen's: the target moves aside to put the wedge there.
    const leftOfMiddle = (1 - (leftPx + rightPx) / widthPx) * halfWide
    stand.asideM = leftOfMiddle * stand.distanceM * farDepthPerDistance
}
