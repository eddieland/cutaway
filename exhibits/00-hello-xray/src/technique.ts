/**
 * E00 Hello, X-ray: the technique.
 *
 * This exhibit teaches how to read the others, so its "technique" is the X-ray kit's central
 * trick, the Lens. The Lens is not a second render of the scene. It is one question, asked
 * by every pixel of every material: "am I inside the Lens?"
 *
 * In the shader (packages/gfx/src/stage.tsl.ts, `lensMask`) the question is one line:
 *
 *     inside = distance(thisPixel, lensCentre) < lensRadius        // circle
 *     inside = thisPixel.x < lensCentre.x                          // wipe
 *
 * and each material ends with
 *
 *     colour = mix(normalColour, diagnosticColour, inside)
 *
 * The centre and radius live in one shared uniform, so moving the Lens costs nothing: no
 * geometry changes, nothing is re-uploaded. The functions below are the same question asked
 * on the CPU, where the HUD needs the answer to count what is under the Lens.
 */

export interface LensShape {
    /** "off", "circle", "wipe" or "full". */
    readonly mode: string
    readonly x: number
    readonly y: number
    readonly radius: number
}

/** The same test the shader runs per pixel, for one point on screen. */
export function insideLens(lens: LensShape, x: number, y: number): boolean {
    if (lens.mode === 'full') {
        return true
    }
    if (lens.mode === 'wipe') {
        return x < lens.x
    }
    if (lens.mode === 'circle') {
        return Math.hypot(x - lens.x, y - lens.y) < lens.radius
    }
    return false
}

/**
 * How many of the given screen points fall inside the Lens. `points` is x, y pairs;
 * points behind the camera are passed as NaN and never count.
 */
export function countInsideLens(lens: LensShape, points: Float32Array, count: number): number {
    let inside = 0
    for (let i = 0; i < count; i++) {
        const x = points[i * 2] ?? Number.NaN
        const y = points[i * 2 + 1] ?? Number.NaN
        if (Number.isNaN(x)) {
            continue
        }
        if (insideLens(lens, x, y)) {
            inside += 1
        }
    }
    return inside
}
