/**
 * E2.4 The Sieve: the parts of the technique that run in script.
 *
 * The GPU path is in `packages/gfx/src/gpu-cull.tsl.ts`; read that first. In short, every frame:
 *
 *   1. one compute thread per object tests its bounding sphere against the culling camera's six planes
 *   2. a survivor takes the next place in its kind's list with an atomic add on that kind's draw count
 *   3. one indirect draw per kind draws exactly as many copies as the count says, each looking up its object
 *
 * The CPU's share of that is six planes and two dispatches, whatever the number of objects. This file is the
 * comparison: the same field, the same sphere buffer, and E2.2's loop over it, which costs one trip per object.
 *
 * A note on `!`: TypeScript cannot prove that a typed-array index is in range, so reads are marked with `!`. It
 * means "this index exists" and costs nothing at run time.
 */
import { hashCell, hashToFloat, nextHash, sphereInFrustum } from '@cutaway/core'

/** Meters between neighboring objects. */
export const SPACING_M = 0.6
export const MIN_OBJECTS = 10_000
export const MAX_OBJECTS = 1_000_000
/** Floats per object in each buffer. */
export const LANES = 4

/** What the field needs to know about each kind of model: its bounding sphere and how much to enlarge it. */
export interface KindShape {
    /** Height of the sphere's center above the model's origin, before scaling. */
    readonly centerY: number
    /** Radius before scaling. */
    readonly radius: number
    /** How much bigger than the kit model it is drawn. */
    readonly scale: number
}

/**
 * The sphere round a model that may be turned any way about its vertical axis: centered on that axis halfway up,
 * and reaching the furthest corner of its box.
 */
export function kindShape(min: readonly number[], max: readonly number[], scale: number): KindShape {
    const centerY = ((min[1] ?? 0) + (max[1] ?? 0)) / 2
    const reachX = Math.max(Math.abs(min[0] ?? 0), Math.abs(max[0] ?? 0))
    const reachZ = Math.max(Math.abs(min[2] ?? 0), Math.abs(max[2] ?? 0))
    const reachY = ((max[1] ?? 0) - (min[1] ?? 0)) / 2
    return { centerY, radius: Math.hypot(reachX, reachY, reachZ), scale }
}

/** The field is square: this many objects along each side. */
export function fieldSide(count: number): number {
    return Math.ceil(Math.sqrt(count))
}

/**
 * Lay `count` objects out on a jittered grid, one every `SPACING_M`, centered on the origin. Object i is in row
 * `i / side`, column `i % side`, so buffer order is the field's own order, and object i is of kind `i % kinds`.
 * Writes, per object, `spheres` (x, y, z, radius) and `transforms` (x, y, z, scale).
 */
export function scatterField(
    seed: number,
    count: number,
    shapes: readonly KindShape[],
    spheres: Float32Array,
    transforms: Float32Array,
): void {
    const side = fieldSide(count)
    const half = (side * SPACING_M) / 2
    for (let i = 0; i < count; i++) {
        const column = i % side
        const row = (i - column) / side
        const shape = shapes[i % shapes.length]!
        let h = hashCell(seed, column, row)
        const x = (column + 0.5) * SPACING_M - half + (hashToFloat(h) - 0.5) * SPACING_M * 0.6
        h = nextHash(h)
        const z = (row + 0.5) * SPACING_M - half + (hashToFloat(h) - 0.5) * SPACING_M * 0.6
        h = nextHash(h)
        const scale = shape.scale * (0.8 + hashToFloat(h) * 0.4)
        const at = i * LANES
        transforms[at] = x
        transforms[at + 1] = 0
        transforms[at + 2] = z
        transforms[at + 3] = scale
        spheres[at] = x
        spheres[at + 1] = shape.centerY * scale
        spheres[at + 2] = z
        spheres[at + 3] = shape.radius * scale
    }
}

/**
 * The CPU path: E2.2's loop, over the very sphere buffer the GPU reads. Survivors of kind k go into `lists[k]`,
 * and `counts[k]` says how many. `survived[i]` is set to 1 or 0 for the strip. Returns the total kept.
 */
export function cullOnCpu(
    planes: Float32Array,
    spheres: Float32Array,
    count: number,
    lists: readonly Uint32Array[],
    counts: Uint32Array,
    survived: Uint32Array,
): number {
    const kinds = lists.length
    counts.fill(0)
    let kept = 0
    for (let i = 0; i < count; i++) {
        const at = i * LANES
        const inside = sphereInFrustum(planes, spheres[at]!, spheres[at + 1]!, spheres[at + 2]!, spheres[at + 3]!)
        survived[i] = inside ? 1 : 0
        if (inside) {
            const kind = i % kinds
            lists[kind]![counts[kind]!] = i
            counts[kind] = counts[kind]! + 1
            kept += 1
        }
    }
    return kept
}

/** Which path did the culling. */
export const PATH_GPU = 0
export const PATH_CPU = 1

/**
 * The plot: main-thread cull time against object count, one line per path. Counts are kept in buckets as wide as
 * the slider's step; each bucket's time is a running average, so a dragged slider leaves a steady line behind it.
 */
export class CostPlot {
    readonly step: number
    readonly buckets: number
    /** Per path, per bucket: the averaged milliseconds, or -1 where nothing has been measured. */
    readonly ms: readonly [Float32Array, Float32Array]
    readonly #frames: readonly [Uint32Array, Uint32Array]

    constructor(step: number, maxCount: number) {
        this.step = step
        this.buckets = Math.floor(maxCount / step) + 1
        this.ms = [new Float32Array(this.buckets).fill(-1), new Float32Array(this.buckets).fill(-1)]
        this.#frames = [new Uint32Array(this.buckets), new Uint32Array(this.buckets)]
    }

    /** The bucket a count falls in. */
    bucketOf(count: number): number {
        return Math.max(0, Math.min(this.buckets - 1, Math.round(count / this.step)))
    }

    add(path: number, count: number, ms: number): void {
        const series = this.ms[path === PATH_CPU ? 1 : 0]
        const frames = this.#frames[path === PATH_CPU ? 1 : 0]
        const b = this.bucketOf(count)
        const seen = frames[b]!
        // The first frame at a new count is cold (the field was just rebuilt), so the second replaces it.
        series[b] = seen <= 1 ? ms : series[b]! * 0.8 + ms * 0.2
        frames[b] = seen + 1
    }

    /** Points measured on a path. */
    points(path: number): number {
        let n = 0
        for (const ms of this.ms[path === PATH_CPU ? 1 : 0]) {
            n += ms >= 0 ? 1 : 0
        }
        return n
    }

    clear(): void {
        for (let p = 0; p < 2; p++) {
            this.ms[p]?.fill(-1)
            this.#frames[p]?.fill(0)
        }
    }
}
