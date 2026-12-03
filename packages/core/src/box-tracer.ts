/**
 * Rays against boxes: the stand-in world a light bake sees. Every object is its axis-aligned bounding box with one
 * colour, standing on an endless ground plane at y = 0. Coarse, and enough: bounced light is blurry, and a probe two
 * metres away cannot tell a building from its box.
 *
 * The boxes are sorted into a flat grid of cells over x and z, and a ray visits only the cells it passes over, so the
 * cost of a ray follows its length and not the size of the town. A few boxes may be marked `loose`: they are tested
 * by every ray and may be moved freely, which is how one wall can slide without the grid being rebuilt.
 */

export interface BoxWorld {
    readonly count: number
    /** xyz per box. A loose box's may be rewritten at any time. */
    readonly min: Float32Array
    readonly max: Float32Array
    /** Linear RGB per box: the share of light it sends back. */
    readonly albedo: Float32Array
    readonly groundAlbedo: readonly [number, number, number]
    /** Boxes outside the grid, tested by every ray. */
    readonly loose: readonly number[]
    readonly cellM: number
    readonly cellsX: number
    readonly cellsZ: number
    readonly gridMinX: number
    readonly gridMinZ: number
    /** `cellStart[c] .. cellStart[c + 1]` are cell c's entries in `cellBoxes`. */
    readonly cellStart: Uint32Array
    readonly cellBoxes: Uint32Array
}

/** What a ray met. One is reused for every ray: nothing here allocates. */
export interface RayHit {
    /** Distance along the ray. */
    t: number
    /** The box's index, or -1 for the ground. */
    box: number
    /** The surface's unit normal, facing the side the ray came from. */
    nx: number
    ny: number
    nz: number
    /** True when the ray began inside the box and this is its way out. */
    inside: boolean
}

export function createRayHit(): RayHit {
    return { t: 0, box: -1, nx: 0, ny: 1, nz: 0, inside: false }
}

export interface BoxWorldOptions {
    readonly min: Float32Array
    readonly max: Float32Array
    readonly albedo: Float32Array
    readonly groundAlbedo: readonly [number, number, number]
    /** Indices of boxes that will move. */
    readonly loose?: readonly number[]
    readonly cellM?: number
}

export function buildBoxWorld(options: BoxWorldOptions): BoxWorld {
    const { min, max } = options
    const count = min.length / 3
    const loose = options.loose ?? []
    const cellM = options.cellM ?? 2
    let minX = Infinity
    let minZ = Infinity
    let maxX = -Infinity
    let maxZ = -Infinity
    for (let i = 0; i < count; i++) {
        if (loose.includes(i)) {
            continue
        }
        minX = Math.min(minX, min[i * 3] ?? 0)
        minZ = Math.min(minZ, min[i * 3 + 2] ?? 0)
        maxX = Math.max(maxX, max[i * 3] ?? 0)
        maxZ = Math.max(maxZ, max[i * 3 + 2] ?? 0)
    }
    if (minX > maxX) {
        minX = 0
        maxX = 0
        minZ = 0
        maxZ = 0
    }
    const cellsX = Math.max(1, Math.ceil((maxX - minX) / cellM + 1e-6))
    const cellsZ = Math.max(1, Math.ceil((maxZ - minZ) / cellM + 1e-6))
    const cellOf = (value: number, origin: number, cells: number): number =>
        Math.min(cells - 1, Math.max(0, Math.floor((value - origin) / cellM)))

    // Two passes over the boxes: count each cell's entries, then fill them in.
    const cellStart = new Uint32Array(cellsX * cellsZ + 1)
    const visit = (each: (cell: number, box: number) => void): void => {
        for (let i = 0; i < count; i++) {
            if (loose.includes(i)) {
                continue
            }
            const x0 = cellOf(min[i * 3] ?? 0, minX, cellsX)
            const x1 = cellOf(max[i * 3] ?? 0, minX, cellsX)
            const z0 = cellOf(min[i * 3 + 2] ?? 0, minZ, cellsZ)
            const z1 = cellOf(max[i * 3 + 2] ?? 0, minZ, cellsZ)
            for (let cz = z0; cz <= z1; cz++) {
                for (let cx = x0; cx <= x1; cx++) {
                    each(cz * cellsX + cx, i)
                }
            }
        }
    }
    visit((cell) => {
        cellStart[cell + 1] = (cellStart[cell + 1] ?? 0) + 1
    })
    for (let c = 0; c < cellsX * cellsZ; c++) {
        cellStart[c + 1] = (cellStart[c + 1] ?? 0) + (cellStart[c] ?? 0)
    }
    const cellBoxes = new Uint32Array(cellStart[cellsX * cellsZ] ?? 0)
    const cursor = cellStart.slice(0, cellsX * cellsZ)
    visit((cell, box) => {
        const slot = cursor[cell] ?? 0
        cellBoxes[slot] = box
        cursor[cell] = slot + 1
    })

    return {
        count,
        min,
        max,
        albedo: options.albedo,
        groundAlbedo: options.groundAlbedo,
        loose,
        cellM,
        cellsX,
        cellsZ,
        gridMinX: minX,
        gridMinZ: minZ,
        cellStart,
        cellBoxes,
    }
}

/** Rays start this far along themselves, so a ray leaving a surface does not hit that surface. */
const EPSILON = 1e-4

/**
 * One box, by the slab method: on each axis the ray is inside the box between two distances, and it is inside the
 * box where all three stretches overlap. Records the hit if it is nearer than `hit.t`.
 */
function testBox(
    world: BoxWorld,
    box: number,
    ox: number,
    oy: number,
    oz: number,
    ix: number,
    iy: number,
    iz: number,
    hit: RayHit,
): void {
    const { min, max } = world
    const b = box * 3
    let nearAxis = 0
    let farAxis = 0
    // x, then y, then z. `i*` is one over the direction; an axis the ray does not move along divides to infinity,
    // which the comparisons handle unless the origin sits exactly on a face.
    const tx0 = ((min[b] ?? 0) - ox) * ix
    const tx1 = ((max[b] ?? 0) - ox) * ix
    let near = Math.min(tx0, tx1)
    let far = Math.max(tx0, tx1)
    const ty0 = ((min[b + 1] ?? 0) - oy) * iy
    const ty1 = ((max[b + 1] ?? 0) - oy) * iy
    const yNear = Math.min(ty0, ty1)
    const yFar = Math.max(ty0, ty1)
    if (yNear > near) {
        near = yNear
        nearAxis = 1
    }
    if (yFar < far) {
        far = yFar
        farAxis = 1
    }
    const tz0 = ((min[b + 2] ?? 0) - oz) * iz
    const tz1 = ((max[b + 2] ?? 0) - oz) * iz
    const zNear = Math.min(tz0, tz1)
    const zFar = Math.max(tz0, tz1)
    if (zNear > near) {
        near = zNear
        nearAxis = 2
    }
    if (zFar < far) {
        far = zFar
        farAxis = 2
    }
    // NaN (0 times infinity, an origin exactly on a face of an axis the ray does not cross) fails both tests.
    if (!(near <= far) || far < EPSILON) {
        return
    }
    const inside = near < EPSILON
    const t = inside ? far : near
    if (t >= hit.t) {
        return
    }
    const axis = inside ? farAxis : nearAxis
    const inverse = axis === 0 ? ix : axis === 1 ? iy : iz
    // Entering, the face met looks back along the ray. Leaving from inside, the wall met faces inwards: the same.
    const sign = inverse > 0 ? -1 : 1
    hit.t = t
    hit.box = box
    hit.inside = inside
    hit.nx = axis === 0 ? sign : 0
    hit.ny = axis === 1 ? sign : 0
    hit.nz = axis === 2 ? sign : 0
}

/**
 * The nearest thing along a ray from (ox, oy, oz) in the unit direction (dx, dy, dz), no further than `maxT`.
 * Returns false, and leaves `hit.t` at `maxT`, when there is nothing.
 */
export function traceRay(
    world: BoxWorld,
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxT: number,
    hit: RayHit,
): boolean {
    hit.t = maxT
    hit.box = -2
    hit.inside = false
    const ix = 1 / dx
    const iy = 1 / dy
    const iz = 1 / dz

    // The ground: a plane, met only by a ray heading down from above it.
    if (dy < 0 && oy > 0) {
        const t = -oy * iy
        if (t < hit.t) {
            hit.t = t
            hit.box = -1
            hit.nx = 0
            hit.ny = 1
            hit.nz = 0
        }
    }
    for (const box of world.loose) {
        testBox(world, box, ox, oy, oz, ix, iy, iz, hit)
    }

    // Walk the cells the ray passes over, nearest first (a 2D DDA), stopping once a hit is nearer than the next cell.
    const { cellM, cellsX, cellsZ, gridMinX, gridMinZ, cellStart, cellBoxes } = world
    const gridMaxX = gridMinX + cellsX * cellM
    const gridMaxZ = gridMinZ + cellsZ * cellM
    // Where the ray is over the grid at all: from `enter` to `leave`.
    let enter = 0
    let leave = hit.t
    const ax0 = (gridMinX - ox) * ix
    const ax1 = (gridMaxX - ox) * ix
    const az0 = (gridMinZ - oz) * iz
    const az1 = (gridMaxZ - oz) * iz
    if (dx !== 0) {
        enter = Math.max(enter, Math.min(ax0, ax1))
        leave = Math.min(leave, Math.max(ax0, ax1))
    } else if (ox < gridMinX || ox > gridMaxX) {
        return hit.box !== -2
    }
    if (dz !== 0) {
        enter = Math.max(enter, Math.min(az0, az1))
        leave = Math.min(leave, Math.max(az0, az1))
    } else if (oz < gridMinZ || oz > gridMaxZ) {
        return hit.box !== -2
    }
    if (enter > leave) {
        return hit.box !== -2
    }
    const startX = ox + dx * (enter + EPSILON)
    const startZ = oz + dz * (enter + EPSILON)
    let cx = Math.min(cellsX - 1, Math.max(0, Math.floor((startX - gridMinX) / cellM)))
    let cz = Math.min(cellsZ - 1, Math.max(0, Math.floor((startZ - gridMinZ) / cellM)))
    const stepX = dx > 0 ? 1 : -1
    const stepZ = dz > 0 ? 1 : -1
    // Distance along the ray to the next cell boundary on each axis, and between boundaries.
    const deltaX = dx === 0 ? Infinity : Math.abs(cellM * ix)
    const deltaZ = dz === 0 ? Infinity : Math.abs(cellM * iz)
    let nextX = dx === 0 ? Infinity : (gridMinX + (cx + (dx > 0 ? 1 : 0)) * cellM - ox) * ix
    let nextZ = dz === 0 ? Infinity : (gridMinZ + (cz + (dz > 0 ? 1 : 0)) * cellM - oz) * iz
    while (cx >= 0 && cx < cellsX && cz >= 0 && cz < cellsZ) {
        const cell = cz * cellsX + cx
        const end = cellStart[cell + 1] ?? 0
        for (let e = cellStart[cell] ?? 0; e < end; e++) {
            testBox(world, cellBoxes[e] ?? 0, ox, oy, oz, ix, iy, iz, hit)
        }
        const cellExit = Math.min(nextX, nextZ)
        if (hit.t <= cellExit || cellExit > leave) {
            break
        }
        if (nextX < nextZ) {
            cx += stepX
            nextX += deltaX
        } else {
            cz += stepZ
            nextZ += deltaZ
        }
    }
    return hit.box !== -2
}
