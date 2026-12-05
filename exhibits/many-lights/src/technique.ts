/**
 * E5.2 Many Lights: how clustered lighting decides which lights a pixel considers.
 *
 * This is the rule three's own addon follows (ClusteredLightsNode in r187's examples/jsm, which the exhibit runs and
 * reads back), written out on the CPU to be read and tested. The exhibit does not use this file to light anything: it
 * uses it to check that what it reads back from the addon is what the rule says.
 *
 * The view is cut into cells: `tileSizePx` square tiles across the screen, times `slices` slices in depth. The slices
 * are exponential, each one further than the last by the same factor, so cells near the camera are thin and cells far
 * away are deep: about the same size on screen. Each light reaches a sphere (its cut-off distance). A light is listed
 * in every cell whose box its sphere touches, up to a cap per cell. A pixel looks up its own cell and loops over that
 * list, not over every light.
 */

/** The grid of one view. */
export interface ClusterGrid {
    /** Tiles across and down, and slices in depth. */
    readonly nx: number
    readonly ny: number
    readonly nz: number
    readonly nearM: number
    readonly farM: number
    /** 1 / projection[0][0] and 1 / projection[1][1]: how wide the view is per meter of depth. */
    readonly invFocalX: number
    readonly invFocalY: number
}

/** Tiles of `tileSizePx` over a drawing buffer, rounded up, as the addon fits its grid. */
export function tilesFor(sizePx: number, tileSizePx: number): number {
    return Math.max(1, Math.ceil(sizePx / tileSizePx))
}

/**
 * The slice a view depth (meters in front of the camera) falls in. Exponential: slice z spans
 * near * (far / near)^(z / slices) to near * (far / near)^((z + 1) / slices).
 */
export function sliceOf(depthM: number, grid: ClusterGrid): number {
    const t = Math.log(depthM / grid.nearM) / Math.log(grid.farM / grid.nearM)
    return Math.min(grid.nz - 1, Math.max(0, Math.floor(t * grid.nz)))
}

/** Depth, in meters in front of the camera, where slice z begins. Slice nz begins at the far plane. */
export function sliceStartM(z: number, grid: ClusterGrid): number {
    return grid.nearM * (grid.farM / grid.nearM) ** (z / grid.nz)
}

/**
 * The view-space box of cell (cx, cy, cz), into `out` as min x, y, z, max x, y, z. View space looks down -z; row 0 is
 * the top of the screen. The box holds the cell's eight corners, so it is a little larger than the cell itself.
 */
export function cellBox(cx: number, cy: number, cz: number, grid: ClusterGrid, out: Float32Array): Float32Array {
    const xMin = (cx * 2) / grid.nx - 1
    const xMax = ((cx + 1) * 2) / grid.nx - 1
    const yMax = 1 - (cy * 2) / grid.ny
    const yMin = 1 - ((cy + 1) * 2) / grid.ny
    const near = sliceStartM(cz, grid)
    const far = sliceStartM(cz + 1, grid)
    out[0] = Math.min(xMin * near, xMin * far) * grid.invFocalX
    out[1] = Math.min(yMin * near, yMin * far) * grid.invFocalY
    out[2] = -far
    out[3] = Math.max(xMax * near, xMax * far) * grid.invFocalX
    out[4] = Math.max(yMax * near, yMax * far) * grid.invFocalY
    out[5] = -near
    return out
}

/** Whether a sphere touches a box: the box's nearest point to the center is within the radius. */
export function sphereTouchesBox(x: number, y: number, z: number, radius: number, box: Float32Array): boolean {
    const dx = x - Math.max(box[0] ?? 0, Math.min(x, box[3] ?? 0))
    const dy = y - Math.max(box[1] ?? 0, Math.min(y, box[4] ?? 0))
    const dz = z - Math.max(box[2] ?? 0, Math.min(z, box[5] ?? 0))
    return dx * dx + dy * dy + dz * dz <= radius * radius
}

/** How many of the lights (four floats each: view-space center, radius) touch the box. */
export function lightsTouching(lights: Float32Array, lightCount: number, box: Float32Array): number {
    let n = 0
    for (let i = 0; i < lightCount; i++) {
        const at = i * 4
        if (sphereTouchesBox(lights[at] ?? 0, lights[at + 1] ?? 0, lights[at + 2] ?? 0, lights[at + 3] ?? 0, box)) {
            n += 1
        }
    }
    return n
}

/** What one assignment of lights to cells came to. */
export interface CellCounts {
    /** Cells in the grid, and how many hold at least one light. */
    cells: number
    occupied: number
    /** Lights listed, summed over every cell, after the cap. */
    entries: number
    /** The most lights in one cell, after the cap. */
    most: number
    /** Cells that had more lights than the cap: the extra lights are dropped there, and that patch goes dark. */
    overCap: number
}

/**
 * Assign lights to cells. `lights` is four floats a light: view-space center and radius. `perCell` receives each
 * cell's count after the cap, indexed x + y * nx + z * nx * ny as the addon indexes it. Allocates nothing.
 */
export function assignLights(
    lights: Float32Array,
    lightCount: number,
    grid: ClusterGrid,
    cap: number,
    perCell: Uint16Array,
    box: Float32Array,
    out: CellCounts,
): CellCounts {
    const cells = grid.nx * grid.ny * grid.nz
    perCell.fill(0, 0, cells)
    out.cells = cells
    out.occupied = 0
    out.entries = 0
    out.most = 0
    out.overCap = 0
    for (let cz = 0; cz < grid.nz; cz++) {
        for (let cy = 0; cy < grid.ny; cy++) {
            for (let cx = 0; cx < grid.nx; cx++) {
                const n = lightsTouching(lights, lightCount, cellBox(cx, cy, cz, grid, box))
                const kept = Math.min(n, cap)
                perCell[cx + cy * grid.nx + cz * grid.nx * grid.ny] = kept
                out.occupied += kept > 0 ? 1 : 0
                out.entries += kept
                out.most = Math.max(out.most, kept)
                out.overCap += n > cap ? 1 : 0
            }
        }
    }
    return out
}

/** Count what the addon's lists hold: `chunksPerCell` groups of four 1-based light numbers a cell, 0 ending a list. */
export function countLists(lists: Int32Array, cells: number, chunksPerCell: number, out: CellCounts): CellCounts {
    out.cells = cells
    out.occupied = 0
    out.entries = 0
    out.most = 0
    out.overCap = 0
    const slots = chunksPerCell * 4
    for (let c = 0; c < cells; c++) {
        let n = 0
        while (n < slots && (lists[c * slots + n] ?? 0) !== 0) {
            n += 1
        }
        out.occupied += n > 0 ? 1 : 0
        out.entries += n
        out.most = Math.max(out.most, n)
        // A full list cannot say whether a light was dropped; count it as at the cap.
        out.overCap += n === slots ? 1 : 0
    }
    return out
}
