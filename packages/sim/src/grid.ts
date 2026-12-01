/**
 * The map every simulation here stands on: a rectangle of square cells, each open or a wall. World
 * coordinates start at the grid's corner, so cell (cx, cy) covers x from `cx * cellM` to `(cx + 1) * cellM`.
 * The grid's second axis is called y here and is drawn as z in a scene.
 */
export interface SimGrid {
    readonly width: number
    readonly height: number
    readonly cellM: number
    /** One byte per cell, row by row: 1 is a wall. */
    readonly walls: Uint8Array
}

export function createGrid(width: number, height: number, cellM: number): SimGrid {
    return { width, height, cellM, walls: new Uint8Array(width * height) }
}

export function cellIndex(grid: SimGrid, cx: number, cy: number): number {
    return cy * grid.width + cx
}

export function inGrid(grid: SimGrid, cx: number, cy: number): boolean {
    return cx >= 0 && cy >= 0 && cx < grid.width && cy < grid.height
}

/** Walls, and everything off the edge of the map. */
export function isWall(grid: SimGrid, cx: number, cy: number): boolean {
    return !inGrid(grid, cx, cy) || grid.walls[cy * grid.width + cx] === 1
}

/** Build or remove a wall. Returns whether the map changed. */
export function setWall(grid: SimGrid, cx: number, cy: number, wall: boolean): boolean {
    if (!inGrid(grid, cx, cy)) {
        return false
    }
    const at = cy * grid.width + cx
    const value = wall ? 1 : 0
    if (grid.walls[at] === value) {
        return false
    }
    grid.walls[at] = value
    return true
}

/** The cell a world coordinate falls in, along either axis. */
export function cellOf(grid: SimGrid, m: number): number {
    return Math.floor(m / grid.cellM)
}

/** The world coordinate of a cell's centre, along either axis. */
export function cellCentreM(grid: SimGrid, c: number): number {
    return (c + 0.5) * grid.cellM
}
