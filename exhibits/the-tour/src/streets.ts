import { WORLD, WORLD_STREET } from '@cutaway/core'
import type { WorldSpec } from '@cutaway/core'
import { cellIndex, createGrid, setWall } from '@cutaway/sim'
import type { SimGrid } from '@cutaway/sim'

/**
 * Where the crowd may walk: the streamed city's streets, sidewalks and alleys, as E4.2's grid. The generator
 * (`core/world.ts`) lays every chunk out the same way, a street along each edge and an alley across the middle, so
 * the walkable cells follow from its numbers alone, with nothing downloaded. Everything else is a wall.
 *
 * The map covers `chunks` x `chunks` chunks from chunk (chunkX, chunkZ). Its cell (0, 0) is at the world position
 * (`originXM`, `originZM`); the grid's y is the world's z, as in every sim grid.
 */
export interface StreetMap {
    readonly grid: SimGrid
    readonly originXM: number
    readonly originZM: number
    readonly sizeM: number
    /** Walkable cells within a few meters of the map's center: where everyone is going. */
    readonly goals: readonly number[]
    /** Walkable cells on the map's outer edge: where a new walker appears. */
    readonly spawns: Uint32Array
}

/** Is a point, in meters from its chunk's low corner, on a street, a sidewalk or the alley? */
export function walkable(localXM: number, localZM: number, spec: WorldSpec = WORLD): boolean {
    const size = spec.chunkSizeM
    const street = WORLD_STREET.halfWidthM + WORLD_STREET.sidewalkM
    if (localXM < street || localXM > size - street || localZM < street || localZM > size - street) {
        return true
    }
    // The alley splits the block between the two streets that run along x, as `generateChunk` builds it.
    const blockW = size - WORLD_STREET.halfWidthM * 2
    const blockD = (blockW - WORLD_STREET.alleyM) / 2
    const alleyFrom = WORLD_STREET.halfWidthM + blockD
    return localZM >= alleyFrom && localZM <= alleyFrom + WORLD_STREET.alleyM
}

export function buildStreetMap(
    chunkX: number,
    chunkZ: number,
    chunks: number,
    cellM: number,
    goalRadiusM: number,
    spec: WorldSpec = WORLD,
): StreetMap {
    const sizeM = chunks * spec.chunkSizeM
    const cells = Math.round(sizeM / cellM)
    const grid = createGrid(cells, cells, cellM)
    const size = spec.chunkSizeM
    const spawns: number[] = []
    const goals: number[] = []
    const centerM = sizeM / 2
    for (let cy = 0; cy < cells; cy++) {
        for (let cx = 0; cx < cells; cx++) {
            // A cell is judged at its center.
            const xM = (cx + 0.5) * cellM
            const zM = (cy + 0.5) * cellM
            const open = walkable(xM % size, zM % size, spec)
            setWall(grid, cx, cy, !open)
            if (!open) {
                continue
            }
            const cell = cellIndex(grid, cx, cy)
            if (cx === 0 || cy === 0 || cx === cells - 1 || cy === cells - 1) {
                spawns.push(cell)
            }
            if (Math.hypot(xM - centerM, zM - centerM) <= goalRadiusM) {
                goals.push(cell)
            }
        }
    }
    return {
        grid,
        originXM: chunkX * size,
        originZM: chunkZ * size,
        sizeM,
        goals,
        spawns: new Uint32Array(spawns),
    }
}
