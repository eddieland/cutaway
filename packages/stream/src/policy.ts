/**
 * The streaming policy: what to load, what to keep, what to drop, and in which order.
 *
 * This is the page to read for E3.3 The Conveyor. Everything else in this package is
 * machinery that carries out these few rules.
 *
 * One number decides everything: a chunk's *effective distance*. It is the distance from the
 * camera to the chunk's center, shortened ahead of you and lengthened behind you:
 *
 *     effective = distance * (1 - e * cos(angle between travel direction and the chunk))
 *
 * Then:
 *
 *     effective <= loadRadius   the chunk is wanted: request it if it is not here
 *     distance  <= keepRadius   the chunk may stay if it is here, but is not asked for
 *     otherwise                 the chunk is dropped, and a request in flight is aborted
 *
 * and requests start in order of effective distance, smallest first.
 *
 * Why two radii. With one radius, a chunk sitting on the boundary is loaded, dropped and
 * loaded again every time the camera jitters. The band between the two radii is hysteresis:
 * a chunk has to travel the width of the band before its fate changes back.
 *
 * Why the stretch. `distance * (1 - e * cos)` <= R is the polar equation of an ellipse with
 * the camera at one focus. With e = 0 it is a circle. As e grows, the region reaches further
 * ahead (R / (1 - e)) and less far behind (R / (1 + e)), so the bytes you can afford go where
 * you are about to be instead of where you have just been.
 *
 * Why the keep region does not stretch. It is a plain circle on purpose. A first version
 * leaned it the same way, and the journey tests caught the flaw: turn round, and a leaning
 * keep region swings away from everything you just loaded. Hysteresis has to hold against
 * turning as well as against moving. So choose `keepRadiusM` at least as large as the
 * furthest the load region reaches, `loadRadiusM / (1 - headingWeight)`.
 */

export interface StreamPolicy {
    /** Edge length of one square chunk. */
    chunkSizeM: number
    /** Chunks whose effective distance is inside this are requested. */
    loadRadiusM: number
    /** Chunks nearer than this are kept. Equal to `loadRadiusM` means no hysteresis. */
    keepRadiusM: number
    /** How strongly the regions lean toward the direction of travel, 0 (not at all) to 0.8. */
    headingWeight: number
    /** The lean grows with speed and is complete at this speed. Standing still, it is zero. */
    fullLeanSpeedMPerS: number
    /** Most requests on the network at once. `Infinity` removes the cap. */
    maxConcurrent: number
    /** Most bytes of decoded chunks held at once, counting those still on their way. */
    memoryBudgetBytes: number
    /** Main-thread time one frame may spend uploading. `Infinity` uploads whole chunks at once. */
    uploadBudgetMs: number
    /** A failed request waits this long before its first retry, then twice as long each time. */
    retryBaseS: number
    retryMaxS: number
}

export function defaultPolicy(): StreamPolicy {
    return {
        chunkSizeM: 24,
        loadRadiusM: 84,
        keepRadiusM: 126,
        headingWeight: 0.3,
        fullLeanSpeedMPerS: 10,
        maxConcurrent: 6,
        memoryBudgetBytes: 48 * 1024 * 1024,
        uploadBudgetMs: 2,
        retryBaseS: 0.5,
        retryMaxS: 8,
    }
}

/** The `e` in the formula above: no lean at rest, the full `headingWeight` at speed. */
export function leanFor(policy: StreamPolicy, speedMPerS: number): number {
    const t = Math.min(1, Math.max(0, speedMPerS / policy.fullLeanSpeedMPerS))
    return Math.min(0.8, Math.max(0, policy.headingWeight)) * t
}

/**
 * Effective distance of a point `(dxM, dzM)` away from the camera, traveling along the unit
 * vector `(dirX, dirZ)` with lean `e`. `distance * cos(angle)` is just the part of the
 * offset that lies along the direction of travel, so no trigonometry is needed.
 */
export function effectiveDistanceM(dxM: number, dzM: number, dirX: number, dirZ: number, e: number): number {
    const distance = Math.hypot(dxM, dzM)
    const along = dxM * dirX + dzM * dirZ
    return distance - e * along
}

/** How far a region of radius `radiusM` reaches at `angleRad` from the direction of travel. */
export function reachM(radiusM: number, e: number, angleRad: number): number {
    return radiusM / (1 - e * Math.cos(angleRad))
}

/** Seconds to wait before retry number `attempt` (1 is the first retry). */
export function retryDelayS(policy: StreamPolicy, attempt: number): number {
    return Math.min(policy.retryMaxS, policy.retryBaseS * 2 ** Math.max(0, attempt - 1))
}
