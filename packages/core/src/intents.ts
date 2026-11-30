/**
 * Plain data that crosses between the DOM layer and the GPU layer. `shell` fills these in,
 * `gfx` reads them, and neither knows the other exists.
 */

/** What the viewer asked for this frame, already translated from touch, mouse or keys. */
export interface Intents {
    /** Primary drag (one finger, left mouse button), in CSS pixels since last frame. */
    lookDxPx: number
    lookDyPx: number
    /** Secondary drag (two fingers, right button or shift-drag), in CSS pixels. */
    panDxPx: number
    panDyPx: number
    /** Pinch or wheel. Positive zooms in. In "notches": 1 is about one wheel click. */
    zoomSteps: number
    /** Virtual stick or WASD, each in [-1, 1]. Y is forward. */
    moveX: number
    moveY: number
    /** Last pointer position over the canvas, CSS pixels from its top-left corner. */
    pointerX: number
    pointerY: number
    /** True while a finger or button is down, or a mouse is hovering the canvas. */
    pointerActive: boolean
    /** True once the viewer has touched anything. Hooks stop their autopilot on this. */
    touched: boolean
    /** Taps since last frame (a press and release without a drag). */
    tapCount: number
    tapX: number
    tapY: number
}

export function createIntents(): Intents {
    return {
        lookDxPx: 0,
        lookDyPx: 0,
        panDxPx: 0,
        panDyPx: 0,
        zoomSteps: 0,
        moveX: 0,
        moveY: 0,
        pointerX: 0,
        pointerY: 0,
        pointerActive: false,
        touched: false,
        tapCount: 0,
        tapX: 0,
        tapY: 0,
    }
}

/** Reset the per-frame accumulators. Held state (stick, pointer position) survives. */
export function endIntentFrame(intents: Intents): void {
    intents.lookDxPx = 0
    intents.lookDyPx = 0
    intents.panDxPx = 0
    intents.panDyPx = 0
    intents.zoomSteps = 0
    intents.tapCount = 0
}

/** A label pinned to a point in the world, already projected to the screen by `gfx`. */
export interface ScreenLabel {
    text: string
    xPx: number
    yPx: number
    /** CSS colour. */
    color: string
    visible: boolean
}

/** A rectangle of the canvas in CSS pixels, y down. Used for the picture-in-picture view. */
export interface ViewRect {
    x: number
    y: number
    width: number
    height: number
}

export type CapabilityTier = 'full' | 'basic' | 'none'

/** One frame's worth of numbers for the HUD strip. */
export interface FrameSample {
    /** Wall time between this frame and the previous one. */
    frameMs: number
    /** Main-thread time spent in update and render submission. */
    cpuMs: number
    /** GPU time from timestamp queries, or -1 when the device cannot report it. */
    gpuMs: number
}
