/** What fits on a small screen. Nothing here touches the renderer, so it can be tested. */

/** A phone, either way up. Tablets and windows are bigger. */
export const isSmall = (width: number, height: number): boolean => Math.min(width, height) < 500

const DEGREE = Math.PI / 180
/** Held upright, a phone has to show this much from side to side, or the ramp beside you is out of the picture. */
const NARROWEST = 62 * DEGREE
/** Beyond this from top to bottom, showing more only bends the picture. */
const TALLEST = 98 * DEGREE
/** Sideways, a phone is wider than a monitor: past this the sides smear, and the middle, where you aim, shrinks. */
const WIDEST = 118 * DEGREE
/** Upright at full speed, on a phone. */
const MOST = 112 * DEGREE
/** The field of view the game starts with, and the one that is fitted. What a player or speed adds comes on top. */
const USUAL = 95 * DEGREE

const across = (angle: number, share: number): number => 2 * Math.atan(Math.tan(angle / 2) * share)
const upFrom43 = (angle: number): number => across(angle, 0.75)

/**
 * The camera's angle from top to bottom, in degrees, for a field of view counted on a 4:3 screen as the old games did.
 * A wider screen keeps the height of that picture and shows more at the sides. `push` is a moment's worth of degrees on
 * top, which the fastest run on an upright phone has room for too.
 */
export const verticalFov = (fovDeg: number, aspect: number, small: boolean, push = 0): number => {
    const plain = upFrom43(fovDeg * DEGREE)
    if (!small) {
        return plain / DEGREE + push
    }
    const usual = upFrom43(USUAL)
    const enough = Math.min(TALLEST, across(NARROWEST, 1 / aspect))
    const fitted = Math.min(Math.max(usual, enough), across(WIDEST, 1 / aspect))
    return Math.min(fitted + plain - usual, MOST) / DEGREE + push
}
