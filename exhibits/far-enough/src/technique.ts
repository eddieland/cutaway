/**
 * E2.6 Far Enough: level of detail.
 *
 * Draw each object with as few triangles as it can have without looking wrong from here.
 *
 * The rule is reusable, so it lives in a package, and that is the page to read first:
 * packages/core/src/lod.ts. It is short. In brief:
 *
 *   projected error (px) = level's baked error (m) / distance (m) * pixels per radian
 *
 *   draw the simplest level whose projected error <= the allowed error
 *   step up in detail the moment that is broken; step down only with room to spare
 *   fade each switch over a fraction of a second, on a dither pattern
 *
 * Where the errors come from: tools/bake/src/lod.ts simplifies every kit model to a chain of
 * levels and writes down how far each strays from the original.
 *
 * This file is the exhibit's half: the numbers it picks, what each of its three break-it
 * switches does to them, and the flight from a building's front to a kilometer away.
 *
 * A note on `!`: TypeScript cannot prove that a typed-array index is in range, so reads are
 * marked with `!`. It means "this index exists" and costs nothing at run time.
 */
import { switchDistanceM } from '@cutaway/core'
import type { LodSettings } from '@cutaway/core'

export interface FarEnoughSettings {
    /** Break-it 1. Off: every object is drawn in full, whatever its distance. */
    readonly lod: boolean
    /** Break-it 2. Off: one threshold for both directions. */
    readonly hysteresis: boolean
    /** Break-it 3. Off: a switch happens in a single frame. */
    readonly crossFade: boolean
    readonly allowedPx: number
}

/**
 * A simpler level is adopted only once its error is under 80% of what is allowed. Seen as
 * distance, that is a band a quarter of the switch distance wide (1 / 0.8 = 1.25): far wider
 * than any sway of the camera, and narrow enough that little detail is drawn for nothing.
 */
export const HYSTERESIS = 0.2
/** How long a switch takes. Long enough to hide, short enough that few objects are drawn twice. */
export const FADE_S = 0.3
/** The allowed error the exhibit opens with: one pixel. */
export const DEFAULT_ALLOWED_PX = 1
/** The positions of the "allowed error" slider. Doubling each step: the eye judges error by ratio. */
export const ALLOWED_PX_STEPS = [0.25, 0.5, 1, 2, 4, 8, 16] as const

/** Write the exhibit's settings into the selector's. Called every frame; it is four assignments. */
export function applySettings(out: LodSettings, settings: FarEnoughSettings): void {
    // Break it 1, LOD off. Nothing is chosen: level 0 everywhere. The triangle count stops
    // depending on distance, which is the whole cost the technique removes.
    out.enabled = settings.lod

    out.allowedPx = settings.allowedPx

    // Break it 2, no hysteresis. Up and down share one threshold, so an object exactly on a
    // boundary changes level whenever the camera moves at all, and a camera always moves.
    out.hysteresis = settings.hysteresis ? HYSTERESIS : 0

    // Break it 3, no cross-fade. The new level replaces the old in one frame. Each switch is
    // within the allowed error, and still the eye catches it: it is tuned to notice change.
    out.fadeS = settings.crossFade ? FADE_S : 0
}

// ---------------------------------------------------------------------------------------
// The flight. Distance is handled on a log scale throughout: flying from 4 m to 8 m changes
// the picture as much as flying from 500 m to 1000 m.
// ---------------------------------------------------------------------------------------

/** The near end: a few meters from a building's front. */
export const NEAR_M = 4
/** The far end: a kilometer back. */
export const FAR_M = 1000
/** Positions of the distance slider, from `NEAR_M` to `FAR_M`. */
export const DISTANCE_STEPS = 120
/** Seconds for the autopilot to fly out and back in. */
export const FLIGHT_S = 36
/** The camera never sits quite still: it drifts in and out by this share of its distance. */
export const SWAY = 0.004

export function distanceAtStep(step: number): number {
    return NEAR_M * (FAR_M / NEAR_M) ** (step / DISTANCE_STEPS)
}

export function stepAtDistance(distanceM: number): number {
    const t = Math.log(distanceM / NEAR_M) / Math.log(FAR_M / NEAR_M)
    return Math.min(DISTANCE_STEPS, Math.max(0, Math.round(t * DISTANCE_STEPS)))
}

/**
 * Where the autopilot is `timeS` into its flight: out for half of `FLIGHT_S`, back for the
 * other half, easing at both ends so the turn-round is not a jolt.
 */
export function flightDistanceM(timeS: number): number {
    const phase = (timeS / FLIGHT_S) % 1
    const outAndBack = phase < 0.5 ? phase * 2 : 2 - phase * 2 // 0 -> 1 -> 0
    const eased = outAndBack * outAndBack * (3 - 2 * outAndBack)
    return NEAR_M * (FAR_M / NEAR_M) ** eased
}

/** The slow drift that keeps the hook alive, as a factor on the camera's distance. */
export function swayFactor(timeS: number): number {
    return 1 + SWAY * Math.sin(timeS * 1.7)
}

// ---------------------------------------------------------------------------------------
// For the X-ray: where the boundaries are.
// ---------------------------------------------------------------------------------------

/**
 * The distances at which an object with this chain changes level, nearest first, written to
 * `out`. `errorsM[first .. first + count)` are the chain's errors. Level k takes over at
 * `out[k - 1]`. Returns how many were written: one less than the chain is long.
 *
 * This is the rule read backwards. "Error e projects to the allowed pixels at distance d"
 * gives d = e * scale * pixelsPerRadian / allowedPx, so each level has one distance.
 */
export function switchDistancesM(
    errorsM: Float32Array,
    first: number,
    count: number,
    scale: number,
    pxPerRadian: number,
    allowedPx: number,
    out: Float32Array,
): number {
    for (let level = 1; level < count; level++) {
        out[level - 1] = switchDistanceM(errorsM[first + level]! * scale, pxPerRadian, allowedPx)
    }
    return count - 1
}
