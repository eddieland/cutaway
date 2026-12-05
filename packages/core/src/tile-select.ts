/**
 * The tile tree's walk: hierarchical level of detail. This is the page to read for E3.5 Horizon.
 *
 * E2.6 chose a level for each object. That stops paying off with distance: a town a kilometer
 * away is tens of thousands of objects that are each already a box, and a box cannot be made
 * simpler. The only move left is to merge. So the world is cut into a tree of tiles
 * (packages/core/src/hlod.ts): a tile covers four tiles of the level below, and every tile has
 * one mesh baked for it that stands in for everything inside. Each stand-in has an error, in
 * meters, as E2.6's levels had.
 *
 * Drawing is then one walk down the tree, from the tiles that are the whole world:
 *
 *     error in pixels = tile's error (m) / distance to the tile (m) * pixels per radian
 *
 *     if that is within the allowed error:   draw this tile's stand-in, and stop
 *     otherwise:                             look at its four children instead
 *
 * Near the camera the walk goes all the way down to real chunks. Far away it stops early, at
 * one mesh for a square kilometer. The number of tiles drawn grows with the *logarithm* of the
 * view distance, because each level up covers four times the ground at the same cost.
 *
 * Two practical rules complete it. A tile is only split when all four children have arrived:
 * until then the parent stays, so streaming can be late but never leaves a hole. And a split
 * tile merges back only with room to spare (hysteresis, as in E2.6), so a tile on the boundary
 * does not flip every frame.
 *
 * Nothing here knows about three or about loading. `live` answers "has this tile arrived?",
 * and the answer is a list of tiles to draw. three's `LOD` object is not used.
 *
 * A typed-array read here is written `a[i] ?? 0`: TypeScript cannot prove the index is in range,
 * and `core` does not use `!`. Every index used is in range, so the `?? 0` never applies.
 */
import { projectedPx, switchDistanceM } from './lod.ts'

/** The tree's shape and every tile's error: what the manifest says, in flat arrays. */
export interface TileTree {
    /** Levels, finest first. Level 0 is the chunks themselves; the last is one tile, the whole world. */
    readonly levels: number
    readonly chunkSizeM: number
    /** Per level: tiles along each side of the world. The world wraps, so tile x means x modulo this. */
    readonly tilesPerSide: Uint16Array
    /** Per level: edge of a tile in meters. */
    readonly tileSizeM: Float32Array
    /** Per level, per tile (row by row): the stand-in's error in meters. */
    readonly errorM: readonly Float32Array[]
    /** Per level: the largest error of any tile. */
    readonly maxErrorM: Float32Array
    /** Nothing in the world is taller than this. Tiles are boxes this high for measuring distance. */
    readonly heightM: number
}

/** Who has arrived. The streamers answer this; a test answers it from a set. */
export interface LiveTiles {
    /** A handle for tile (tx, tz) of `level` if it is ready to draw, or -1. */
    slotOf: (level: number, tx: number, tz: number) => number
}

export interface HorizonSettings {
    /** The most a drawn tile may be wrong by, in pixels. */
    allowedPx: number
    /** A split tile merges back when its error is under this share less than the allowed error. */
    hysteresis: number
    /** Tiles further than this are not drawn at all. */
    viewDistanceM: number
}

/**
 * How far the default settings let a stand-in be wrong. Four pixels, where E2.6 allows one: every halving of
 * this quadruples the ground each level has to hold in memory, and at two pixels a desktop screen asks for more
 * than the default memory budget has. The slider goes down to one; watch "memory" and "worst error" as it does.
 */
export const DEFAULT_ALLOWED_PX = 4
/** How much room a split tile needs before it merges back, as a share of the allowed error. */
export const HYSTERESIS = 0.2

function wrap(c: number, size: number): number {
    return ((c % size) + size) % size
}

/** One number per tile of any level, for remembering which tiles are split. */
function tileKey(level: number, tx: number, tz: number): number {
    return ((tx + 32_768) * 65_536 + (tz + 32_768)) * 8 + level
}

/**
 * Distance from the camera to the nearest point of a tile's box. Not to its center: a tile
 * you are standing on is at distance zero however large it is, and must split.
 */
export function distanceToTileM(
    tree: TileTree,
    level: number,
    tx: number,
    tz: number,
    camX: number,
    camY: number,
    camZ: number,
): number {
    const size = tree.tileSizeM[level] ?? 0
    const dx = Math.max(tx * size - camX, 0, camX - (tx + 1) * size)
    const dz = Math.max(tz * size - camZ, 0, camZ - (tz + 1) * size)
    const dy = Math.max(0, camY - tree.heightM)
    return Math.hypot(dx, dy, dz)
}

/**
 * The walk. Call `select` once a frame; afterwards `count` tiles are listed in `level`, `tx`,
 * `tz`, `slot` and `px`, and the tiles that were split are listed the same way under `split`.
 * Nothing allocates after construction.
 */
export class TileSelector {
    readonly capacity: number
    /** Tiles to draw. */
    count = 0
    readonly level: Uint8Array
    readonly tx: Int32Array
    readonly tz: Int32Array
    readonly slot: Int32Array
    /** Each drawn tile's error in pixels from here. 0 for a chunk. */
    readonly px: Float32Array
    /** Tiles that were split instead of drawn, for the X-ray. */
    splitCount = 0
    readonly splitLevel: Uint8Array
    readonly splitTx: Int32Array
    readonly splitTz: Int32Array
    /** Tiles in view that could not be drawn: neither they nor anything above them has arrived. */
    holes = 0
    /** Tiles that wanted to split but were held back because a child has not arrived. */
    waiting = 0
    /** The largest error among the stand-ins drawn, in pixels. */
    worstPx = 0
    /** Tiles drawn, per level. */
    readonly perLevel = new Uint16Array(8)

    #wasSplit = new Set<number>()
    #isSplit = new Set<number>()
    // The walk's arguments, held here so the recursion passes only a tile.
    #tree: TileTree | null = null
    #live: LiveTiles | null = null
    #camX = 0
    #camY = 0
    #camZ = 0
    #pxPerRadian = 0
    #allowedPx = 0
    #mergePx = 0

    constructor(capacity = 2048) {
        this.capacity = capacity
        this.level = new Uint8Array(capacity)
        this.tx = new Int32Array(capacity)
        this.tz = new Int32Array(capacity)
        this.slot = new Int32Array(capacity)
        this.px = new Float32Array(capacity)
        this.splitLevel = new Uint8Array(capacity)
        this.splitTx = new Int32Array(capacity)
        this.splitTz = new Int32Array(capacity)
    }

    select(
        tree: TileTree,
        live: LiveTiles,
        camX: number,
        camY: number,
        camZ: number,
        pxPerRadian: number,
        settings: HorizonSettings,
    ): void {
        this.#tree = tree
        this.#live = live
        this.#camX = camX
        this.#camY = camY
        this.#camZ = camZ
        this.#pxPerRadian = pxPerRadian
        this.#allowedPx = settings.allowedPx
        this.#mergePx = settings.allowedPx * (1 - settings.hysteresis)
        this.count = 0
        this.splitCount = 0
        this.holes = 0
        this.waiting = 0
        this.worstPx = 0
        this.perLevel.fill(0)
        // Last frame's splits are what hysteresis remembers; this frame's are collected afresh.
        const swap = this.#wasSplit
        this.#wasSplit = this.#isSplit
        this.#isSplit = swap
        swap.clear()

        // Start from every copy of the top tile within the view distance. The world wraps, so
        // beyond its own edge the same tile comes round again, and the horizon is made of it.
        const top = tree.levels - 1
        const size = tree.tileSizeM[top] ?? 0
        const reach = settings.viewDistanceM
        const x0 = Math.floor((camX - reach) / size)
        const x1 = Math.floor((camX + reach) / size)
        const z0 = Math.floor((camZ - reach) / size)
        const z1 = Math.floor((camZ + reach) / size)
        for (let z = z0; z <= z1; z++) {
            for (let x = x0; x <= x1; x++) {
                if (distanceToTileM(tree, top, x, z, camX, camY, camZ) <= reach) {
                    this.#visit(top, x, z)
                }
            }
        }
    }

    #visit(level: number, tx: number, tz: number): void {
        const tree = this.#tree
        const live = this.#live
        if (tree === null || live === null) {
            return
        }
        const n = tree.tilesPerSide[level] ?? 1
        const errorM = tree.errorM[level]?.[wrap(tz, n) * n + wrap(tx, n)] ?? 0
        const distanceM = distanceToTileM(tree, level, tx, tz, this.#camX, this.#camY, this.#camZ)
        const px = projectedPx(errorM, distanceM, this.#pxPerRadian)

        // The rule. A tile that is already split needs room to spare before it merges back.
        const key = tileKey(level, tx, tz)
        const limitPx = this.#wasSplit.has(key) ? this.#mergePx : this.#allowedPx
        if (level > 0 && px > limitPx) {
            // Too coarse from here: its four children should stand in for it, if they have all arrived.
            const cx = tx * 2
            const cz = tz * 2
            const below = level - 1
            const ready =
                live.slotOf(below, cx, cz) >= 0 &&
                live.slotOf(below, cx + 1, cz) >= 0 &&
                live.slotOf(below, cx, cz + 1) >= 0 &&
                live.slotOf(below, cx + 1, cz + 1) >= 0
            if (ready) {
                this.#isSplit.add(key)
                if (this.splitCount < this.capacity) {
                    const s = this.splitCount++
                    this.splitLevel[s] = level
                    this.splitTx[s] = tx
                    this.splitTz[s] = tz
                }
                this.#visit(below, cx, cz)
                this.#visit(below, cx + 1, cz)
                this.#visit(below, cx, cz + 1)
                this.#visit(below, cx + 1, cz + 1)
                return
            }
            this.waiting += 1
        }

        // Good enough from here, or the best there is so far: draw it.
        const slot = live.slotOf(level, tx, tz)
        if (slot < 0) {
            // Only a top tile can get here: any other was checked by its parent before the split.
            this.holes += 1
            return
        }
        if (this.count >= this.capacity) {
            return
        }
        const i = this.count++
        this.level[i] = level
        this.tx[i] = tx
        this.tz[i] = tz
        this.slot[i] = slot
        this.px[i] = px
        this.perLevel[level] = (this.perLevel[level] ?? 0) + 1
        if (level > 0 && px > this.worstPx) {
            this.worstPx = px
        }
    }
}

/**
 * How far from the camera the tiles of `level` have to be loaded, measured on the ground to a
 * tile's center, so that the walk above always finds what it asks for.
 *
 * A tile is asked for when its parent is too coarse, which is when the parent's box is nearer
 * than the distance at which the parent's error projects to the allowed pixels (less the
 * hysteresis, since a split parent stays split for longer). The tile's own center can be a
 * whole parent's diagonal further than the nearest point of that box. The top level has no
 * parent: it is needed out to the view distance.
 */
export function loadRadiusM(
    tree: TileTree,
    level: number,
    camY: number,
    pxPerRadian: number,
    settings: HorizonSettings,
): number {
    const top = tree.levels - 1
    if (level === top) {
        return settings.viewDistanceM + (tree.tileSizeM[top] ?? 0) * Math.SQRT1_2
    }
    const mergePx = settings.allowedPx * (1 - settings.hysteresis)
    const reach = Math.min(
        switchDistanceM(tree.maxErrorM[level + 1] ?? 0, pxPerRadian, mergePx),
        settings.viewDistanceM,
    )
    // Height counts too: from high above, the nearest tile is already far away.
    const up = Math.max(0, camY - tree.heightM)
    if (reach <= up) {
        return 0
    }
    return Math.sqrt(reach * reach - up * up) + (tree.tileSizeM[level + 1] ?? 0) * Math.SQRT2
}

/**
 * Share a memory budget out between the rationed levels, in proportion to what each would hold if it had all
 * it asked for: the ground inside its load radius, times how many bytes that level's tiles weigh per square
 * meter. Writes each level's budget in bytes to `out`. A level whose radius is zero (chunks, seen from high
 * up) gets nothing, and the others get its share.
 */
export function shareBudget(
    radiiM: ArrayLike<number>,
    bytesPerM2: ArrayLike<number>,
    levels: number,
    budgetBytes: number,
    out: Float64Array,
): void {
    let total = 0
    for (let level = 0; level < levels; level++) {
        const radiusM = radiiM[level] ?? 0
        const wanted = Math.PI * radiusM * radiusM * (bytesPerM2[level] ?? 0)
        out[level] = wanted
        total += wanted
    }
    for (let level = 0; level < levels; level++) {
        out[level] = total === 0 ? 0 : ((out[level] ?? 0) / total) * budgetBytes
    }
}

/**
 * What the same view would cost with no stand-ins: every chunk within the view distance, in
 * full. This is the headline's "of": the number the tree makes unnecessary.
 */
export function chunksWithinM(tree: TileTree, viewDistanceM: number): number {
    return Math.round((Math.PI * viewDistanceM * viewDistanceM) / (tree.chunkSizeM * tree.chunkSizeM))
}
