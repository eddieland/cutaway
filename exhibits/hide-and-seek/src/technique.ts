/**
 * E2.5 Hide and Seek: the occlusion test, and the city it is tried on.
 *
 * Frustum culling (E2.2, E2.4) asks "could this be on screen?" Occlusion culling asks the next question: "is there
 * something in front of it?" The scene's depth image already says how far away the nearest surface is at every
 * pixel. Shrink it into a pyramid whose every texel holds the *farthest* depth of the pixels it covers
 * (`core/hiz.ts`), and one or four reads answer for a whole rectangle of the screen: if an object's nearest point
 * is further away than the farthest depth anywhere in its rectangle, every pixel of it is behind something.
 *
 *   1. Put a box round the object's bounding sphere and project its eight corners: a screen rectangle, and the
 *      nearest depth of any corner. (A corner of the box is nearer than any point of the sphere, so this is safe.)
 *   2. Pick the pyramid level where the rectangle covers at most two texels each way.
 *   3. Read those texels, take the farthest. Hidden if the object's nearest depth is beyond it.
 *
 * Depth runs 0 at the near plane to 1 at the far plane (WebGPU's clip space), and a pixel nothing was drawn to is 1.
 * `hide.tsl.ts` runs the same three steps on the GPU for every object. A note on `!`: TypeScript cannot prove a
 * typed-array index is in range; `!` says it is, and costs nothing.
 */
import { hashCell, hashToFloat, nextHash, pyramidLevels } from '@cutaway/core'
import type { PyramidLevel } from '@cutaway/core'

// ----- The test -----

/** Where an object lands on the screen: a rectangle in pixels (top row 0) and its nearest depth. */
export interface ScreenRect {
    minX: number
    minY: number
    maxX: number
    maxY: number
    nearest: number
}

/**
 * Step 1. Project the box round a sphere with the view-projection matrix `m` (column-major, as three stores it).
 * Returns false when any corner is behind the camera: such an object straddles the near plane and is never culled.
 */
export function projectSphere(
    m: ArrayLike<number>,
    x: number,
    y: number,
    z: number,
    radius: number,
    widthPx: number,
    heightPx: number,
    out: ScreenRect,
): boolean {
    out.minX = Infinity
    out.minY = Infinity
    out.maxX = -Infinity
    out.maxY = -Infinity
    out.nearest = Infinity
    for (let corner = 0; corner < 8; corner++) {
        const cx = x + (corner & 1 ? radius : -radius)
        const cy = y + (corner & 2 ? radius : -radius)
        const cz = z + (corner & 4 ? radius : -radius)
        const w = m[3]! * cx + m[7]! * cy + m[11]! * cz + m[15]!
        if (w <= 1e-4) {
            return false
        }
        const ndcX = (m[0]! * cx + m[4]! * cy + m[8]! * cz + m[12]!) / w
        const ndcY = (m[1]! * cx + m[5]! * cy + m[9]! * cz + m[13]!) / w
        const depth = (m[2]! * cx + m[6]! * cy + m[10]! * cz + m[14]!) / w
        // Clip space to pixels: x from the left, y from the top.
        const px = (ndcX * 0.5 + 0.5) * widthPx
        const py = (0.5 - ndcY * 0.5) * heightPx
        out.minX = Math.min(out.minX, px)
        out.maxX = Math.max(out.maxX, px)
        out.minY = Math.min(out.minY, py)
        out.maxY = Math.max(out.maxY, py)
        out.nearest = Math.min(out.nearest, depth)
    }
    // Only the part on the screen matters.
    out.minX = Math.max(0, out.minX)
    out.minY = Math.max(0, out.minY)
    out.maxX = Math.min(widthPx - 1, out.maxX)
    out.maxY = Math.min(heightPx - 1, out.maxY)
    return true
}

/**
 * Step 2. The level at which the rectangle touches at most two texels each way. A texel of level k covers
 * 2^(k+1) pixels each way, so a rectangle `span` pixels across needs 2^(k+1) >= span.
 */
export function pyramidLevelFor(rect: ScreenRect, levelCount: number): number {
    const span = Math.max(rect.maxX - rect.minX, rect.maxY - rect.minY, 1)
    return Math.min(levelCount - 1, Math.max(0, Math.ceil(Math.log2(span)) - 1))
}

/** Step 3. Is the object behind what is already drawn? `pyramid` holds every level, `levels` says where. */
export function isOccluded(pyramid: Float32Array, levels: readonly PyramidLevel[], rect: ScreenRect): boolean {
    if (rect.minX > rect.maxX || rect.minY > rect.maxY) {
        // Off the screen altogether: the frustum test's business, not this one's.
        return false
    }
    const k = pyramidLevelFor(rect, levels.length)
    const level = levels[k]!
    const shift = 2 ** (k + 1)
    const x0 = Math.min(level.width - 1, Math.floor(rect.minX / shift))
    const x1 = Math.min(level.width - 1, Math.floor(rect.maxX / shift))
    const y0 = Math.min(level.height - 1, Math.floor(rect.minY / shift))
    const y1 = Math.min(level.height - 1, Math.floor(rect.maxY / shift))
    let farthest = 0
    for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
            farthest = Math.max(farthest, pyramid[level.offset + ty * level.width + tx]!)
        }
    }
    return rect.nearest > farthest
}

/** Levels for a depth target of this size, as `core` builds them. */
export function levelsFor(widthPx: number, heightPx: number): PyramidLevel[] {
    return pyramidLevels(widthPx, heightPx)
}

// ----- The city -----

/** Meters from one block's middle to the next. */
export const BLOCK_M = 24
/** The building's footprint inside its block; the rest is street. */
export const BUILDING_M = 15
export const BLOCKS_PER_SIDE = 40
export const PROPS_PER_BLOCK = 120
/** The strip along each wall where props stand. */
export const PAVEMENT_M = 2.2
/** Floats per object in each buffer. */
export const LANES = 4
export const KIND_BUILDING = 0
/** Props alternate between the remaining kinds by number. */
export const PROP_KINDS = 2

export interface CityLayout {
    readonly buildings: number
    readonly total: number
    readonly halfM: number
}

export function cityLayout(): CityLayout {
    const buildings = BLOCKS_PER_SIDE * BLOCKS_PER_SIDE
    return { buildings, total: buildings * (1 + PROPS_PER_BLOCK), halfM: (BLOCKS_PER_SIDE * BLOCK_M) / 2 }
}

/** The kind of object i: buildings first, then props alternating. */
export function kindOf(i: number, buildings: number): number {
    return i < buildings ? KIND_BUILDING : 1 + ((i - buildings) % PROP_KINDS)
}

/** A prop's bounding sphere, before scaling: centered this high, this big. */
export interface PropShape {
    readonly centerY: number
    readonly radius: number
    readonly scale: number
}

/** The sphere round a kit model that may be turned any way about its vertical axis. */
export function kindShape(min: readonly number[], max: readonly number[], scale: number): PropShape {
    const reachX = Math.max(Math.abs(min[0] ?? 0), Math.abs(max[0] ?? 0))
    const reachZ = Math.max(Math.abs(min[2] ?? 0), Math.abs(max[2] ?? 0))
    const reachY = ((max[1] ?? 0) - (min[1] ?? 0)) / 2
    return { centerY: ((min[1] ?? 0) + (max[1] ?? 0)) / 2, radius: Math.hypot(reachX, reachY, reachZ), scale }
}

/**
 * Buildings first, one per block, a box of the footprint and a height of 12 to 60 m; then props, scattered over the
 * streets round each block. Writes, per object, `spheres` (x, y, z, radius) and `transforms` (x, z, width, height):
 * a building is a unit box stretched to width and height, a prop is its model scaled by width.
 */
export function scatterCity(
    seed: number,
    props: readonly PropShape[],
    spheres: Float32Array,
    transforms: Float32Array,
): CityLayout {
    const layout = cityLayout()
    const { buildings, halfM } = layout
    for (let b = 0; b < buildings; b++) {
        const bx = b % BLOCKS_PER_SIDE
        const bz = (b - bx) / BLOCKS_PER_SIDE
        const x = (bx + 0.5) * BLOCK_M - halfM
        const z = (bz + 0.5) * BLOCK_M - halfM
        const height = 12 + hashToFloat(hashCell(seed, bx, bz)) * 48
        const at = b * LANES
        transforms.set([x, z, BUILDING_M, height], at)
        spheres.set([x, height / 2, z, Math.hypot(BUILDING_M / Math.SQRT2, height / 2)], at)
    }
    for (let p = 0; p < buildings * PROPS_PER_BLOCK; p++) {
        const i = buildings + p
        const block = Math.floor(p / PROPS_PER_BLOCK)
        const bx = block % BLOCKS_PER_SIDE
        const bz = (block - bx) / BLOCKS_PER_SIDE
        const shape = props[kindOf(i, buildings) - 1]!
        // On the pavement round the building: a side, a place along it, and a distance out from the wall. The
        // middle of each street stays clear.
        let h = hashCell(seed + 1, p, 7)
        const side = Math.floor(hashToFloat(h) * 4)
        h = nextHash(h)
        const along = (hashToFloat(h) - 0.5) * (BUILDING_M + 2 * PAVEMENT_M)
        h = nextHash(h)
        const out = BUILDING_M / 2 + 0.5 + hashToFloat(h) * (PAVEMENT_M - 0.5)
        const u = side === 0 ? out : side === 1 ? -out : along
        const v = side === 2 ? out : side === 3 ? -out : along
        h = nextHash(h)
        const scale = shape.scale * (0.8 + hashToFloat(h) * 0.5)
        const x = (bx + 0.5) * BLOCK_M - halfM + u
        const z = (bz + 0.5) * BLOCK_M - halfM + v
        const at = i * LANES
        transforms.set([x, z, scale, scale], at)
        spheres.set([x, shape.centerY * scale, z, shape.radius * scale], at)
    }
    return layout
}
