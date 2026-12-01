/**
 * Stand-ins for the tile tree (E14 Horizon): one per tile of every level above the chunks themselves.
 * `packages/core/src/hlod.ts` describes the tree; this file makes the two kinds of stand-in it names.
 *
 * A recipe stand-in is the tile's own objects, thinned out. Each keeps its place and is drawn at the simplest
 * level of its LOD chain whose error fits the tile's target; anything smaller than the target is left out. It
 * is a recipe like a chunk's, so it costs a few bytes an object, and the decode worker expands it.
 *
 * A mesh stand-in is for tiles so coarse that single objects cannot be simplified any further: a building is
 * already a box. From there the only way down is to merge. The whole world is drawn once into a height grid,
 * one cell per target error: each cell remembers the tallest thing standing on its centre. Coarser grids are
 * made from finer ones, four cells into one, so a block that is there at one level is there at the next. A
 * tile's mesh is then its part of the grid, turned into flat tops and the walls between cells of different
 * height, with equal neighbours merged into one rectangle.
 */
import {
    FLOATS_PER_VERTEX,
    TILE_QUAD_TOP,
    TILE_QUAD_WALLS,
    standInKeeps,
    standInLevel,
    tileMeshLiveBytes,
    writeChunkRecipe,
    writeTileMesh,
} from '@cutaway/core'
import type { ChunkContent, HlodLevelSpec, KitLodManifest, MeshSource, MeshTable, WorldSpec } from '@cutaway/core'

import { averageUv } from './colour.ts'
import type { Palette } from './colour.ts'
import type { LodLevel } from './lod.ts'

export interface HlodSource {
    readonly world: WorldSpec
    /** The generator's output for chunk (cx, cz), with kinds already turned into kit model numbers. */
    readonly chunk: (cx: number, cz: number) => ChunkContent & { readonly model: readonly number[] }
    /** The kit's models and their chains, in mesh-table order. */
    readonly chains: readonly (readonly LodLevel[])[]
    readonly lods: KitLodManifest
    /** The kit's models followed by every LOD level: what a recipe stand-in's model numbers index. */
    readonly table: MeshTable
}

export interface BakedTile {
    readonly bytes: Uint8Array<ArrayBuffer>
    readonly liveBytes: number
    readonly triangles: number
    readonly errorM: number
}

/** The diagonal of a model's box: its size, as LOD selection means it. */
function sizeOf(mesh: MeshSource): number {
    return Math.hypot(
        (mesh.max[0] ?? 0) - (mesh.min[0] ?? 0),
        (mesh.max[1] ?? 0) - (mesh.min[1] ?? 0),
        (mesh.max[2] ?? 0) - (mesh.min[2] ?? 0),
    )
}

// ---------------------------------------------------------------------------------------
// Recipe stand-ins.
// ---------------------------------------------------------------------------------------

/** The stand-in for tile (tx, tz) of a recipe level. */
export function bakeRecipeTile(source: HlodSource, spec: HlodLevelSpec, tx: number, tz: number): BakedTile {
    const { world, chains, lods, table } = source
    const kitModels = chains.length
    const x: number[] = []
    const z: number[] = []
    const yaw: number[] = []
    const scale: number[] = []
    const model: number[] = []
    let errorM = 0
    let vertices = 0
    let indices = 0
    for (let dz = 0; dz < spec.spanChunks; dz++) {
        for (let dx = 0; dx < spec.spanChunks; dx++) {
            const chunk = source.chunk(tx * spec.spanChunks + dx, tz * spec.spanChunks + dz)
            for (let i = 0; i < chunk.count; i++) {
                const m = chunk.model[i] ?? 0
                const s = chunk.scale[i] ?? 1
                const chain = chains[m] ?? []
                const original = chain[0]
                if (original === undefined) {
                    continue
                }
                if (!standInKeeps(sizeOf(original.mesh), s, spec.targetErrorM)) {
                    // Left out. The picture is wrong there by the object's whole size.
                    errorM = Math.max(errorM, sizeOf(original.mesh) * s)
                    continue
                }
                const errors = chain.map((level) => level.errorM)
                const level = standInLevel(errors, s, spec.targetErrorM)
                errorM = Math.max(errorM, (errors[level] ?? 0) * s)
                const entry = level === 0 ? m : kitModels + (lods.models[m]?.first ?? 0) + level - 1
                x.push((chunk.x[i] ?? 0) + dx * world.chunkSizeM)
                z.push((chunk.z[i] ?? 0) + dz * world.chunkSizeM)
                yaw.push(chunk.yaw[i] ?? 0)
                scale.push(s)
                model.push(entry)
                vertices += table.vertexCount[entry] ?? 0
                indices += table.indexCount[entry] ?? 0
            }
        }
    }
    const bytes = writeChunkRecipe(
        { cx: tx, cz: tz, district: 0, count: model.length, x, z, yaw, scale, model },
        world.chunkSizeM * spec.spanChunks,
    )
    return { bytes, liveBytes: vertices * FLOATS_PER_VERTEX * 4 + indices * 2, triangles: indices / 3, errorM }
}

// ---------------------------------------------------------------------------------------
// Mesh stand-ins.
// ---------------------------------------------------------------------------------------

/** Heights are kept to this share of a cell, so that nearly equal roofs merge. */
const HEIGHT_STEPS_PER_CELL = 4
/** An object is drawn into the grid if its footprint is at least this share of a cell... */
const MIN_FOOTPRINT_SHARE = 1 / 8
/** ...and it is at least this share of a cell tall. */
const MIN_HEIGHT_SHARE = 0.5
/** A coarse cell is filled when at least this many of the four finer cells under it are. */
const MIN_FILLED_OF_FOUR = 2

/** One level's height grid over the whole world. A cell with `steps` 0 is empty. */
export interface HeightGrid {
    /** Cells along each side. */
    readonly size: number
    readonly cellM: number
    /** Height of each cell in steps of `cellM / HEIGHT_STEPS_PER_CELL`. */
    readonly steps: Uint16Array
    /** The kit model that owns each cell: its colours are the cell's. */
    readonly model: Uint8Array
}

/** One object's footprint: a rectangle about its own origin, turned and set down in the world. */
interface Footprint {
    readonly centreX: number
    readonly centreZ: number
    readonly yawRad: number
    /** The rectangle, in the object's own frame. */
    readonly x0: number
    readonly x1: number
    readonly z0: number
    readonly z1: number
    /** Its height, in the grid's steps. */
    readonly height: number
    readonly model: number
}

/** Raise every cell whose centre the footprint covers to the object's height, unless something taller is there. */
function stamp(grid: HeightGrid, print: Footprint): void {
    const { size, cellM, steps, model } = grid
    const cos = Math.cos(print.yawRad)
    const sin = Math.sin(print.yawRad)
    const reach = Math.hypot(Math.max(-print.x0, print.x1), Math.max(-print.z0, print.z1))
    const jTo = Math.floor((print.centreZ + reach) / cellM)
    const kTo = Math.floor((print.centreX + reach) / cellM)
    for (let j = Math.floor((print.centreZ - reach) / cellM); j <= jTo; j++) {
        for (let k = Math.floor((print.centreX - reach) / cellM); k <= kTo; k++) {
            // The cell's centre, in the object's own frame: the turn of `expandChunk`, undone.
            const offX = (k + 0.5) * cellM - print.centreX
            const offZ = (j + 0.5) * cellM - print.centreZ
            const localX = offX * cos - offZ * sin
            const localZ = offX * sin + offZ * cos
            const inside = localX >= print.x0 && localX <= print.x1 && localZ >= print.z0 && localZ <= print.z1
            // The world wraps, and so does the grid.
            const at = (((j % size) + size) % size) * size + (((k % size) + size) % size)
            if (inside && print.height > (steps[at] ?? 0)) {
                steps[at] = print.height
                model[at] = print.model
            }
        }
    }
}

/** The finest grid: every object of the world drawn in as the box of its footprint. */
export function rasterizeWorld(source: HlodSource, cellM: number): HeightGrid {
    const { world, chains } = source
    const size = Math.round((world.sizeChunks * world.chunkSizeM) / cellM)
    const stepM = cellM / HEIGHT_STEPS_PER_CELL
    const grid: HeightGrid = { size, cellM, steps: new Uint16Array(size * size), model: new Uint8Array(size * size) }
    for (let c = 0; c < world.sizeChunks ** 2; c++) {
        const cx = c % world.sizeChunks
        const cz = Math.floor(c / world.sizeChunks)
        const chunk = source.chunk(cx, cz)
        for (let i = 0; i < chunk.count; i++) {
            const model = chunk.model[i] ?? 0
            const mesh = chains[model]?.[0]?.mesh
            const s = chunk.scale[i] ?? 1
            const x0 = (mesh?.min[0] ?? 0) * s
            const x1 = (mesh?.max[0] ?? 0) * s
            const z0 = (mesh?.min[2] ?? 0) * s
            const z1 = (mesh?.max[2] ?? 0) * s
            const heightM = ((mesh?.max[1] ?? 0) - (mesh?.min[1] ?? 0)) * s
            // Too small for this grid: a lamp post must not become a pillar a cell wide.
            if ((x1 - x0) * (z1 - z0) < cellM * cellM * MIN_FOOTPRINT_SHARE || heightM < cellM * MIN_HEIGHT_SHARE) {
                continue
            }
            stamp(grid, {
                centreX: cx * world.chunkSizeM + (chunk.x[i] ?? 0),
                centreZ: cz * world.chunkSizeM + (chunk.z[i] ?? 0),
                yawRad: chunk.yaw[i] ?? 0,
                x0,
                x1,
                z0,
                z1,
                height: Math.max(1, Math.round(heightM / stepM)),
                model,
            })
        }
    }
    return grid
}

/** The next coarser grid: four cells into one. Filled if enough of the four are, at their mean height. */
export function coarsen(fine: HeightGrid): HeightGrid {
    const size = fine.size / 2
    const steps = new Uint16Array(size * size)
    const model = new Uint8Array(size * size)
    for (let j = 0; j < size; j++) {
        for (let i = 0; i < size; i++) {
            let filled = 0
            let sum = 0
            let tallest = 0
            let owner = 0
            for (let d = 0; d < 4; d++) {
                const at = (j * 2 + (d >> 1)) * fine.size + i * 2 + (d & 1)
                const h = fine.steps[at] ?? 0
                filled += h > 0 ? 1 : 0
                sum += h
                if (h > tallest) {
                    tallest = h
                    owner = fine.model[at] ?? 0
                }
            }
            if (filled >= MIN_FILLED_OF_FOUR) {
                // A coarse cell is twice the size, so the same height is half as many of its steps.
                steps[j * size + i] = Math.max(1, Math.round(sum / filled / 2))
                model[j * size + i] = owner
            }
        }
    }
    return { size, cellM: fine.cellM * 2, steps, model }
}

/** The palette UVs nearest the average colour of each model's roof and of its walls: what its cells are painted. */
export function standInColours(
    chains: readonly (readonly LodLevel[])[],
    palette: Palette,
): { top: number[][]; side: number[][] } {
    const top: number[][] = []
    const side: number[][] = []
    for (const chain of chains) {
        const mesh = chain[0]?.mesh
        top.push(mesh === undefined ? [0, 0] : averageUv(mesh, palette, (_fx, fy) => fy >= 0.5))
        side.push(mesh === undefined ? [0, 0] : averageUv(mesh, palette, (_fx, fy) => Math.abs(fy) < 0.5))
    }
    return { top, side }
}

/**
 * The mesh for tile (tx, tz), `span` cells of `grid` along each side: tops, then walls. Positions are local to
 * the tile's corner.
 */
export function meshTile(
    grid: HeightGrid,
    span: number,
    tx: number,
    tz: number,
    colours: { readonly top: readonly (readonly number[])[]; readonly side: readonly (readonly number[])[] },
): BakedTile {
    const { size, cellM } = grid
    const stepM = cellM / HEIGHT_STEPS_PER_CELL
    const quads: number[] = []
    // The tile's own short list of colours: each UV it uses, once.
    const palette: number[] = []
    const colourOf = new Map<string, number>()
    const colour = (uv: readonly number[]): number => {
        const key = `${uv[0]} ${uv[1]}`
        let id = colourOf.get(key)
        if (id === undefined) {
            id = palette.length / 2
            colourOf.set(key, id)
            palette.push(uv[0] ?? 0, uv[1] ?? 0)
        }
        return id
    }
    /** Steps and owner of the cell (i, j) of this tile; cells beyond its edge are the neighbouring tile's. */
    const at = (i: number, j: number): number =>
        ((((tz * span + j) % size) + size) % size) * size + ((((tx * span + i) % size) + size) % size)
    const stepsAt = (i: number, j: number): number => grid.steps[at(i, j)] ?? 0
    const modelAt = (i: number, j: number): number => grid.model[at(i, j)] ?? 0

    // Tops: grow each unvisited cell into the widest, then deepest, rectangle of cells like it.
    const done = new Uint8Array(span * span)
    const like = (i: number, j: number, h: number, m: number): boolean =>
        i < span && j < span && done[j * span + i] === 0 && stepsAt(i, j) === h && modelAt(i, j) === m
    for (let j = 0; j < span; j++) {
        for (let i = 0; i < span; i++) {
            const h = stepsAt(i, j)
            if (h === 0 || done[j * span + i] === 1) {
                continue
            }
            const m = modelAt(i, j)
            let w = 1
            while (like(i + w, j, h, m)) {
                w += 1
            }
            let d = 1
            for (;;) {
                let whole = true
                for (let k = 0; k < w && whole; k++) {
                    whole = like(i + k, j + d, h, m)
                }
                if (!whole) {
                    break
                }
                d += 1
            }
            for (let b = 0; b < d; b++) {
                done.fill(1, (j + b) * span + i, (j + b) * span + i + w)
            }
            quads.push(TILE_QUAD_TOP, colour(colours.top[m] ?? [0, 0]), i, j, w, d, h, 0)
        }
    }

    // Walls: wherever a cell stands taller than its neighbour, from the neighbour's height up to its own.
    // A run of cells with the same two heights and the same owner shares one wall.
    const sides = [
        { di: 1, dj: 0 },
        { di: -1, dj: 0 },
        { di: 0, dj: 1 },
        { di: 0, dj: -1 },
    ]
    for (const [side, { di, dj }] of sides.entries()) {
        for (let line = 0; line < span; line++) {
            let run: number
            for (let along = 0; along < span; along += run) {
                // `line` picks the row or column of cells the wall belongs to; `along` runs down it.
                const i = di === 0 ? along : line
                const j = di === 0 ? line : along
                const h = stepsAt(i, j)
                const low = stepsAt(i + di, j + dj)
                run = 1
                if (h <= low) {
                    continue
                }
                const m = modelAt(i, j)
                const same = (a: number): boolean => {
                    const ai = di === 0 ? a : line
                    const aj = di === 0 ? line : a
                    return (
                        a < span && stepsAt(ai, aj) === h && modelAt(ai, aj) === m && stepsAt(ai + di, aj + dj) === low
                    )
                }
                while (same(along + run)) {
                    run += 1
                }
                quads.push(TILE_QUAD_WALLS[side] ?? 1, colour(colours.side[m] ?? [0, 0]), line, along, run, 0, h, low)
            }
        }
    }

    const quadCount = quads.length / 8
    return {
        bytes: writeTileMesh({ span, cellM, stepM, colours: palette, quads }),
        liveBytes: tileMeshLiveBytes(quadCount),
        triangles: quadCount * 2,
        // A footprint's edge lands on the grid, so it moves by up to half a cell's diagonal; and a thing
        // smaller than a cell either fills one or is gone. A cell is the honest figure.
        errorM: cellM,
    }
}
