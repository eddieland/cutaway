/**
 * Level of detail: which version of an object to draw, decided by how wrong it would look.
 *
 * This is the page to read for E2.6 Far Enough. Each object has a chain of levels, level 0 the full model and
 * each next one simpler. Baked beside every level is its *error*: the furthest its surface strays from the
 * original's, as a distance (tools/bake/src/lod.ts). At run time that distance is turned into pixels:
 *
 *     projected error (px) = error (m) / distance (m) * pixels per radian
 *
 * A length seen from far away covers an angle of about length / distance radians, and the screen shows
 * `pixelsPerRadian` pixels for each radian. Then one rule:
 *
 *     draw the simplest level whose projected error is no more than the allowed error
 *
 * Why error and not distance. "Switch at 50 m" has to be tuned for every model, every field of view and every
 * screen. "Never be more than one pixel wrong" is tuned once, and a big model simply switches further out than a
 * small one, a zoomed-in camera later than a wide one.
 *
 * Why hysteresis. An object sitting exactly on a boundary would change level every time the camera breathes. So
 * the two directions get different thresholds: step *up* in detail the moment the allowed error is exceeded
 * (the promise is kept at once), but step *down* only once the simpler level fits with room to spare. Between
 * the two, whatever is drawn now stays.
 *
 * Why a cross-fade. A switch replaces every pixel of the object in one frame, and the eye is built to notice
 * that. Fading spreads it over a fraction of a second. Both levels are drawn while it lasts, each on its own
 * share of a dither pattern, so no blending or sorting is needed: a pixel belongs to one level or the other.
 *
 * The last level of a chain may be nothing at all. Its error is the object's whole size: leaving a thing out is
 * wrong by exactly as much as the thing is big.
 */

/** How many pixels one radian of view angle covers at the middle of a screen `heightPx` tall. */
export function pixelsPerRadian(heightPx: number, fovYRad: number): number {
    return heightPx / (2 * Math.tan(fovYRad / 2))
}

/** The size in pixels of a length `lengthM` seen from `distanceM` away. */
export function projectedPx(lengthM: number, distanceM: number, pxPerRadian: number): number {
    return (lengthM / Math.max(distanceM, 1e-6)) * pxPerRadian
}

/** The distance beyond which a length projects to no more than `allowedPx`. */
export function switchDistanceM(lengthM: number, pxPerRadian: number, allowedPx: number): number {
    return (lengthM * pxPerRadian) / Math.max(allowedPx, 1e-6)
}

export interface LodSettings {
    /** The most a drawn level may be wrong by, in pixels. */
    allowedPx: number
    /**
     * How much room a simpler level must leave before it is adopted, as a share of the allowed error. 0 is no
     * hysteresis; 0.2 means a level is stepped down to only when its error is under 80% of what is allowed.
     */
    hysteresis: number
    /** How long a switch takes to fade. 0 switches at once. */
    fadeS: number
    /** Off: every object is drawn at level 0. The break-it switch. */
    enabled: boolean
}

/**
 * The rule, for one object. `errorsM[first .. first + count)` are its chain's errors, level 0 first and rising;
 * `sizeFactor` is `scale * pixelsPerRadian / distance`, which turns an error in model units into pixels.
 * `current` is the level drawn now. Returns the level to draw next.
 */
export function pickLevel(
    errorsM: Float32Array,
    first: number,
    count: number,
    sizeFactor: number,
    allowedPx: number,
    hysteresis: number,
    current: number,
): number {
    // The simplest level that fits. Errors rise along the chain, so stop at the first that does not.
    let fits = 0
    while (fits + 1 < count && (errorsM[first + fits + 1] ?? Infinity) * sizeFactor <= allowedPx) {
        fits += 1
    }
    // More detail is needed: step up at once.
    if (fits <= current) {
        return fits
    }
    // Less detail would do. Step down only as far as fits with room to spare.
    const roomyPx = allowedPx * (1 - hysteresis)
    let next = current
    while (next + 1 <= fits && (errorsM[first + next + 1] ?? Infinity) * sizeFactor <= roomyPx) {
        next += 1
    }
    return next
}

/** Every kind's chain, laid end to end. A *run* is one level of one kind: `start[kind] + level`. */
export interface LodChains {
    /** `start[k] .. start[k + 1]` are the runs of kind k. */
    readonly start: Uint32Array
    /** Per run: the level's error in model units. */
    readonly errorsM: Float32Array
    /** Per run: triangles in the level. 0 for a level that is nothing. */
    readonly triangles: Uint32Array
}

/**
 * Lay out chains for `packLodSlots`. `levels[k]` lists kind k's levels, level 0 first. With `sizeM` given, each
 * chain gets one more level, nothing at all, whose error is the kind's size.
 */
export function createLodChains(
    levels: readonly (readonly { readonly errorM: number; readonly triangles: number }[])[],
    sizeM?: readonly number[],
): LodChains {
    const start = new Uint32Array(levels.length + 1)
    const errors: number[] = []
    const triangles: number[] = []
    levels.forEach((chain, kind) => {
        start[kind] = errors.length
        let last = 0
        for (const level of chain) {
            errors.push(level.errorM)
            triangles.push(level.triangles)
            last = level.errorM
        }
        const size = sizeM?.[kind]
        if (size !== undefined) {
            // Nothing is never a better stand-in than the level before it.
            errors.push(Math.max(size, last))
            triangles.push(0)
        }
    })
    start[levels.length] = errors.length
    return { start, errorsM: new Float32Array(errors), triangles: new Uint32Array(triangles) }
}

/** The objects the selector looks at. Flat arrays, so the loop reads memory in order. */
export interface LodObjects {
    readonly count: number
    /** xyz per object. */
    readonly center: Float32Array
    readonly scale: Float32Array
    readonly kind: Uint8Array
}

/** Slot flag: the low seven bits say how much of the dither pattern this entry covers, 127 for all of it. */
export const LOD_COVER_ALL = 127
/** Slot flag: this entry is the level being faded out, so it takes the other share of the pattern. */
export const LOD_FADING_OUT = 128

/**
 * Level-of-detail state for many objects: the level each is drawn at, and any fade in progress.
 * `update` applies `pickLevel` to every object and advances the fades. Nothing allocates after construction.
 */
export class LodSelector {
    /** The level each object is settling on. */
    readonly level: Uint8Array
    /** The level it is fading from. Equal to `level` when no fade is running. */
    readonly from: Uint8Array
    /** Progress of the fade, 0 to 1. 1 when settled. */
    readonly fade: Float32Array
    /** Level changes in the last `update`, and in every update so far. */
    lastSwitches = 0
    totalSwitches = 0
    /** Objects part-way through a fade after the last `update`. */
    fading = 0

    constructor(count: number) {
        this.level = new Uint8Array(count)
        this.from = new Uint8Array(count)
        this.fade = new Float32Array(count).fill(1)
    }

    /**
     * End every fade where it stands and forget the switches counted so far. For the first frame, when
     * objects go from "nothing chosen yet" to their levels and there is no old picture to fade from.
     */
    settle(): void {
        this.from.set(this.level)
        this.fade.fill(1)
        this.lastSwitches = 0
        this.totalSwitches = 0
        this.fading = 0
    }

    /**
     * One frame. The camera is at `(camX, camY, camZ)`. Returns true when anything changed, so the caller
     * knows whether the list of what to draw has to be written again.
     */
    update(
        objects: LodObjects,
        chains: LodChains,
        camX: number,
        camY: number,
        camZ: number,
        pxPerRadian: number,
        settings: LodSettings,
        dtS: number,
    ): boolean {
        const { center, scale, kind } = objects
        const { level, from, fade } = this
        const { start, errorsM } = chains
        const fadeStep = settings.fadeS > 0 ? dtS / settings.fadeS : 1
        let switches = 0
        let fading = 0
        let changed = false
        for (let i = 0; i < objects.count; i++) {
            const current = level[i] ?? 0
            let next = 0
            if (settings.enabled) {
                const dx = (center[i * 3] ?? 0) - camX
                const dy = (center[i * 3 + 1] ?? 0) - camY
                const dz = (center[i * 3 + 2] ?? 0) - camZ
                const distanceM = Math.hypot(dx, dy, dz)
                const sizeFactor = ((scale[i] ?? 1) * pxPerRadian) / Math.max(distanceM, 1e-6)
                const first = start[kind[i] ?? 0] ?? 0
                const count = (start[(kind[i] ?? 0) + 1] ?? 0) - first
                next = pickLevel(errorsM, first, count, sizeFactor, settings.allowedPx, settings.hysteresis, current)
            }
            if (next !== current) {
                // A switch. The level drawn until now fades out as the new one fades in.
                from[i] = current
                level[i] = next
                fade[i] = settings.fadeS > 0 ? 0 : 1
                switches += 1
                changed = true
            }
            const t = fade[i] ?? 1
            if (t < 1) {
                const advanced = Math.min(1, t + fadeStep)
                fade[i] = advanced
                changed = true
                if (advanced < 1) {
                    fading += 1
                } else {
                    from[i] = level[i] ?? 0
                }
            }
        }
        this.lastSwitches = switches
        this.totalSwitches += switches
        this.fading = fading
        return changed
    }
}

/**
 * Turn the selector's state into the list of what to draw: one stretch of `slots` per run, holding the objects
 * drawn at that level. A fading object appears twice, once in each level's stretch, with flags that give the
 * two entries complementary shares of the dither pattern.
 *
 * `runFirst` and `runCount` receive each run's stretch; `runCount` is also the scratch the counting sort
 * needs. Returns the number of slots written. If `slots` is too short for every fade, the fading-out entries
 * that do not fit are left out: those objects switch at once.
 */
export function packLodSlots(
    selector: LodSelector,
    objects: LodObjects,
    chains: LodChains,
    slots: Uint32Array,
    runFirst: Uint32Array,
    runCount: Uint32Array,
): number {
    const { level, from, fade } = selector
    const { kind } = objects
    const { start, triangles } = chains
    const runs = start.at(-1) ?? 0
    runCount.fill(0, 0, runs)

    // Count what each run will hold: settled and fading-in objects first, then as many fading-out as fit.
    let wanted = 0
    for (let i = 0; i < objects.count; i++) {
        const run = (start[kind[i] ?? 0] ?? 0) + (level[i] ?? 0)
        if ((triangles[run] ?? 0) > 0) {
            runCount[run] = (runCount[run] ?? 0) + 1
            wanted += 1
        }
    }
    let room = slots.length - wanted
    for (let i = 0; i < objects.count && room > 0; i++) {
        if ((fade[i] ?? 1) < 1) {
            const run = (start[kind[i] ?? 0] ?? 0) + (from[i] ?? 0)
            if ((triangles[run] ?? 0) > 0) {
                runCount[run] = (runCount[run] ?? 0) + 1
                room -= 1
            }
        }
    }

    // Where each run's stretch begins.
    let total = 0
    for (let run = 0; run < runs; run++) {
        runFirst[run] = total
        total += runCount[run] ?? 0
        runCount[run] = 0
    }

    // Write the entries, in the same order the counting visited them.
    for (let i = 0; i < objects.count; i++) {
        const run = (start[kind[i] ?? 0] ?? 0) + (level[i] ?? 0)
        if ((triangles[run] ?? 0) > 0) {
            const t = fade[i] ?? 1
            const cover = t < 1 ? Math.max(1, Math.round(t * LOD_COVER_ALL)) : LOD_COVER_ALL
            const at = (runFirst[run] ?? 0) + (runCount[run] ?? 0)
            slots[at] = (i | (cover << 24)) >>> 0
            runCount[run] = (runCount[run] ?? 0) + 1
        }
    }
    room = slots.length - wanted
    for (let i = 0; i < objects.count && room > 0; i++) {
        const t = fade[i] ?? 1
        if (t < 1) {
            const run = (start[kind[i] ?? 0] ?? 0) + (from[i] ?? 0)
            if ((triangles[run] ?? 0) > 0) {
                const cover = Math.max(1, Math.round(t * LOD_COVER_ALL))
                const at = (runFirst[run] ?? 0) + (runCount[run] ?? 0)
                slots[at] = (i | ((cover | LOD_FADING_OUT) << 24)) >>> 0
                runCount[run] = (runCount[run] ?? 0) + 1
                room -= 1
            }
        }
    }
    return total
}
