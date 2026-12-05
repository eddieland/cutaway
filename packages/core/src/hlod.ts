/**
 * The tile tree over the streamed world: hierarchical level of detail (E3.5 Horizon).
 *
 * The world is a grid of chunks. Group them two by two and each group is a tile twice the size; group those
 * and so on, up to one tile that is the whole world. Every tile of every level has a stand-in baked for it:
 * everything inside it as one mesh, simplified until its error is about the level's target. A far region is
 * then drawn as one coarse tile, and split into its four children only where the camera is near enough to
 * tell the difference.
 *
 * What a stand-in is depends on how coarse it has to be (tools/bake/src/hlod.ts builds them):
 *
 *   chunk    level 0: the chunk itself, a recipe expanded against the kit at full detail.
 *   recipe   the tile's objects as one recipe, each at the simplest level of its LOD chain that the target
 *            error allows, and anything smaller than the target left out. Tiny on the wire.
 *   mesh     a new mesh made for the tile: its objects redrawn as blocks on a grid as fine as the target
 *            error. Past a certain distance single objects cannot be simplified further, only merged.
 */

export type HlodKind = 'chunk' | 'recipe' | 'mesh'

export interface HlodLevelSpec {
    /** A tile of this level is `spanChunks` chunks along each side. */
    readonly spanChunks: number
    readonly kind: HlodKind
    /** The error the bake aims for, in meters: how far a stand-in may stray from what it stands for. */
    readonly targetErrorM: number
}

/**
 * The tree's levels, finest first. The error doubles with the tile size, so a tile is always swapped for its
 * parent at about the same size on screen, and each level needs about the same number of tiles.
 */
export const HLOD_LEVELS: readonly HlodLevelSpec[] = [
    { spanChunks: 1, kind: 'chunk', targetErrorM: 0 },
    { spanChunks: 2, kind: 'recipe', targetErrorM: 0.2 },
    { spanChunks: 4, kind: 'recipe', targetErrorM: 0.4 },
    { spanChunks: 8, kind: 'mesh', targetErrorM: 0.8 },
    { spanChunks: 16, kind: 'mesh', targetErrorM: 1.6 },
    { spanChunks: 32, kind: 'mesh', targetErrorM: 3.2 },
]

/** One level of `hlod.json`. Per-tile lists run row by row: index = tz * tilesPerSide + tx. */
export interface HlodLevelManifest extends HlodLevelSpec {
    /** Tiles along each side of the world at this level. */
    readonly tilesPerSide: number
    /** Directory of this level's files, relative to the manifest. A tile's file is `<tx>_<tz>.bin`. */
    readonly dir: string
    readonly wireBytes: readonly number[]
    /** Bytes of vertex and index data once decoded: what the memory budget counts. */
    readonly liveBytes: readonly number[]
    readonly triangles: readonly number[]
    /** Each tile's own error, in meters. At most the level's target, and often less. */
    readonly errorM: readonly number[]
}

/** `hlod.json`, as tools/bake writes it: the whole tree, known before any tile has arrived. */
export interface HlodManifest {
    readonly version: number
    readonly chunkSizeM: number
    /** The world is `sizeChunks` chunks square, and wraps. */
    readonly sizeChunks: number
    readonly levels: readonly HlodLevelManifest[]
}

function isNumberList(value: unknown, length: number): value is number[] {
    return Array.isArray(value) && value.length === length && value.every((n) => typeof n === 'number')
}

function isLevel(value: unknown): value is HlodLevelManifest {
    if (typeof value !== 'object' || value === null) {
        return false
    }
    if (!('tilesPerSide' in value) || typeof value.tilesPerSide !== 'number') {
        return false
    }
    const count = value.tilesPerSide * value.tilesPerSide
    return (
        'spanChunks' in value &&
        typeof value.spanChunks === 'number' &&
        'kind' in value &&
        (value.kind === 'chunk' || value.kind === 'recipe' || value.kind === 'mesh') &&
        'targetErrorM' in value &&
        typeof value.targetErrorM === 'number' &&
        'dir' in value &&
        typeof value.dir === 'string' &&
        'wireBytes' in value &&
        isNumberList(value.wireBytes, count) &&
        'liveBytes' in value &&
        isNumberList(value.liveBytes, count) &&
        'triangles' in value &&
        isNumberList(value.triangles, count) &&
        'errorM' in value &&
        isNumberList(value.errorM, count)
    )
}

export function isHlodManifest(value: unknown): value is HlodManifest {
    return (
        typeof value === 'object' &&
        value !== null &&
        'chunkSizeM' in value &&
        typeof value.chunkSizeM === 'number' &&
        'sizeChunks' in value &&
        typeof value.sizeChunks === 'number' &&
        'levels' in value &&
        Array.isArray(value.levels) &&
        value.levels.length > 0 &&
        value.levels.every((level) => isLevel(level))
    )
}

/**
 * The simplest level of an object's LOD chain that a recipe stand-in may use: the last whose error, at the
 * object's scale, is within the target. `errorsM` is the chain's errors, level 0 first and rising.
 */
export function standInLevel(errorsM: readonly number[], scale: number, targetErrorM: number): number {
    let level = 0
    while (level + 1 < errorsM.length && (errorsM[level + 1] ?? Infinity) * scale <= targetErrorM) {
        level += 1
    }
    return level
}

/** Whether an object of `sizeM` (its box's diagonal, unscaled) is big enough to appear in a stand-in. */
export function standInKeeps(sizeM: number, scale: number, targetErrorM: number): boolean {
    return sizeM * scale > targetErrorM
}
