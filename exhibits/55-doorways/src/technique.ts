/**
 * E55 Doorways: the technique.
 *
 * Frustum culling (E02) asks of every object: "is it inside the pyramid the camera sees?"
 * Indoors that is a poor question. Most of the pyramid is behind a wall. A dungeon of sixty
 * rooms might have twenty inside the pyramid and three you can actually see.
 *
 * Portal culling asks a better one: "which rooms can I see into?" You can only see into
 * another room through a doorway. So:
 *
 *   start in the room you are standing in, looking through the whole screen;
 *   for each doorway of that room that shows on screen, step through it,
 *   now looking only through the part of the screen the doorway covers;
 *   repeat from there, until no doorway shows.
 *
 * Every room stepped into is drawn. Rooms that are never stepped into are never even looked
 * at, so the cost follows what you can see, not how big the dungeon is.
 *
 * The world is made of cells (rooms and corridors, each a box) and portals (each doorway, a
 * rectangle between a corridor and the room at one of its ends). Everything is plain
 * arithmetic on typed arrays; three's own culling is switched off.
 *
 * A note on `!`: TypeScript cannot prove a typed-array index is in range, so reads are
 * marked with `!`. It means "this index exists" and costs nothing at run time.
 */
import {
    PLANE_BOTTOM,
    PLANE_COUNT,
    PLANE_FAR,
    PLANE_LEFT,
    PLANE_NEAR,
    PLANE_RIGHT,
    PLANE_STRIDE,
    PLANE_TOP,
    SOLID,
    WALL_HEIGHT_M,
    boxInFrustum,
    normalizePlanes,
    tileToWorldX,
    tileToWorldZ,
} from '@cutaway/core'
import type { Dungeon } from '@cutaway/core'

/** The dungeon as cells and portals, laid out flat. Cell c is room c, or corridor c - rooms. */
export interface PortalWorld {
    readonly cells: number
    readonly rooms: number
    /** Six numbers per cell: the box's lowest corner, then its highest. */
    readonly cellBox: Float32Array
    readonly portals: number
    /** Two per portal: the cells on its two sides. Portal 2k and 2k + 1 are the ends of corridor k. */
    readonly portalCells: Int32Array
    /** Twelve per portal: its four corners, in order round its edge. */
    readonly portalCorners: Float32Array
    /** The portals of cell c are `cellPortals[cellPortalStart[c] .. cellPortalStart[c + 1])`. */
    readonly cellPortalStart: Uint32Array
    readonly cellPortals: Uint32Array
    /** One per portal: 1 while its door stands open. Tap a door to change it. */
    readonly open: Uint8Array
}

/** Step 0. Read the cells and portals off the dungeon's rooms and corridors. */
export function buildPortalWorld(dungeon: Dungeon): PortalWorld {
    const rooms = dungeon.rooms.length
    const corridors = dungeon.corridors.length
    const cells = rooms + corridors
    const cellBox = new Float32Array(cells * 6)
    const rects = [...dungeon.rooms, ...dungeon.corridors]
    rects.forEach((rect, c) => {
        cellBox.set(
            [
                tileToWorldX(dungeon, rect.x0),
                0,
                tileToWorldZ(dungeon, rect.z0),
                tileToWorldX(dungeon, rect.x1),
                WALL_HEIGHT_M,
                tileToWorldZ(dungeon, rect.z1),
            ],
            c * 6,
        )
    })

    const portals = corridors * 2
    const portalCells = new Int32Array(portals * 2)
    const portalCorners = new Float32Array(portals * 12)
    const perCell: number[][] = rects.map(() => [])
    dungeon.corridors.forEach((corridor, k) => {
        for (let end = 0; end < 2; end++) {
            const p = k * 2 + end
            const room = end === 0 ? corridor.a : corridor.b
            portalCells[p * 2] = rooms + k
            portalCells[p * 2 + 1] = room
            perCell[rooms + k]!.push(p)
            perCell[room]!.push(p)
            // The doorway is the corridor's cross-section where it meets the room: one tile wide, wall high.
            const x0 = tileToWorldX(dungeon, end === 0 || !corridor.alongX ? corridor.x0 : corridor.x1)
            const z0 = tileToWorldZ(dungeon, end === 0 || corridor.alongX ? corridor.z0 : corridor.z1)
            const x1 = corridor.alongX ? x0 : tileToWorldX(dungeon, corridor.x1)
            const z1 = corridor.alongX ? tileToWorldZ(dungeon, corridor.z1) : z0
            portalCorners.set([x0, 0, z0, x0, WALL_HEIGHT_M, z0, x1, WALL_HEIGHT_M, z1, x1, 0, z1], p * 12)
        }
    })
    const cellPortalStart = new Uint32Array(cells + 1)
    const cellPortals = new Uint32Array(portals * 2)
    perCell.forEach((list, c) => {
        cellPortals.set(list, cellPortalStart[c])
        cellPortalStart[c + 1] = cellPortalStart[c]! + list.length
    })
    return {
        cells,
        rooms,
        cellBox,
        portals,
        portalCells,
        portalCorners,
        cellPortalStart,
        cellPortals,
        open: new Uint8Array(portals).fill(1),
    }
}

/** Which cell a point on the floor is in, or -1 for solid rock. */
export function cellAtTile(dungeon: Dungeon, tileX: number, tileZ: number): number {
    if (tileX < 0 || tileZ < 0 || tileX >= dungeon.width || tileZ >= dungeon.height) {
        return -1
    }
    if (dungeon.tiles[tileZ * dungeon.width + tileX] === SOLID) {
        return -1
    }
    const inside = (rect: { x0: number; z0: number; x1: number; z1: number }): boolean =>
        tileX >= rect.x0 && tileX < rect.x1 && tileZ >= rect.z0 && tileZ < rect.z1
    const room = dungeon.rooms.findIndex(inside)
    return room === -1 ? dungeon.rooms.length + dungeon.corridors.findIndex(inside) : room
}

/**
 * Step 1. The six planes of the frustum through a window of the screen.
 *
 * E02's `extractPlanes` (packages/core/src/frustum.ts) reads the planes of the whole screen
 * out of the view-projection matrix `m`: each rule the GPU applies, such as x >= -w, is a
 * plane. The screen runs from -1 to 1 across and up. A window is a smaller rectangle of it,
 * x0..x1 and y0..y1, and its rules are the same with the window's edges in place of -1 and 1:
 *
 *     x >= x0 * w      x <= x1 * w      y >= y0 * w      y <= y1 * w
 *
 * Near and far are unchanged. With the window (-1, -1, 1, 1) this is exactly E02's function.
 */
export function windowPlanes(
    m: ArrayLike<number>,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    clipZeroToOne: boolean,
    out: Float32Array,
): Float32Array {
    for (let axis = 0; axis < 4; axis++) {
        const x = m[axis * 4]! // row 0
        const y = m[axis * 4 + 1]! // row 1
        const z = m[axis * 4 + 2]! // row 2
        const w = m[axis * 4 + 3]! // row 3
        out[PLANE_LEFT + axis] = x - x0 * w // left:   x >= x0 * w
        out[PLANE_RIGHT + axis] = x1 * w - x // right:  x <= x1 * w
        out[PLANE_BOTTOM + axis] = y - y0 * w // bottom: y >= y0 * w
        out[PLANE_TOP + axis] = y1 * w - y // top:    y <= y1 * w
        out[PLANE_NEAR + axis] = clipZeroToOne ? z : w + z // near, as in E02
        out[PLANE_FAR + axis] = w - z // far
    }
    return normalizePlanes(out)
}

/** Scratch space for clipping: a doorway has 4 corners and each of 6 planes can add one. */
const clipA = new Float32Array(16 * 3)
const clipB = new Float32Array(16 * 3)

/**
 * Cut a flat polygon down to the part in front of all six planes (Sutherland-Hodgman). Walk
 * round its edge one plane at a time: keep each corner that is in front, and wherever an
 * edge crosses the plane, add the crossing point. Leaves the result in `clipA` and returns
 * how many corners it has; fewer than 3 means nothing is left.
 */
function clipToFrustum(planes: Float32Array, corners: Float32Array, at: number): number {
    let from = clipA
    let to = clipB
    for (let i = 0; i < 12; i++) {
        from[i] = corners[at + i]!
    }
    let count = 4
    for (let p = 0; p < PLANE_COUNT * PLANE_STRIDE && count >= 3; p += PLANE_STRIDE) {
        const a = planes[p]!
        const b = planes[p + 1]!
        const c = planes[p + 2]!
        const d = planes[p + 3]!
        let kept = 0
        for (let i = 0; i < count; i++) {
            const j = (i + 1) % count
            const ix = from[i * 3]!
            const iy = from[i * 3 + 1]!
            const iz = from[i * 3 + 2]!
            const jx = from[j * 3]!
            const jy = from[j * 3 + 1]!
            const jz = from[j * 3 + 2]!
            const di = a * ix + b * iy + c * iz + d
            const dj = a * jx + b * jy + c * jz + d
            if (di >= 0) {
                to[kept * 3] = ix
                to[kept * 3 + 1] = iy
                to[kept * 3 + 2] = iz
                kept += 1
            }
            if (di >= 0 !== dj >= 0) {
                const t = di / (di - dj)
                to[kept * 3] = ix + (jx - ix) * t
                to[kept * 3 + 1] = iy + (jy - iy) * t
                to[kept * 3 + 2] = iz + (jz - iz) * t
                kept += 1
            }
        }
        count = kept
        const swap = from
        from = to
        to = swap
    }
    if (from !== clipA) {
        clipA.set(from.subarray(0, count * 3))
    }
    return count
}

/**
 * Step 2. The window a doorway makes.
 *
 * Clip the doorway's rectangle to the frustum we are already looking through. If nothing is
 * left, the doorway cannot be seen. Otherwise project what is left onto the screen and take
 * the rectangle that bounds it. That rectangle is the new, smaller window; it is written to
 * `out` as x0, y0, x1, y1.
 *
 * A bounding rectangle is a little bigger than a doorway seen at an angle. That is the
 * conservative direction again: we may step into a room we cannot quite see, never the
 * other way round.
 */
export function portalWindow(
    m: ArrayLike<number>,
    planes: Float32Array,
    corners: Float32Array,
    at: number,
    out: Float32Array,
    outAt: number,
): boolean {
    const count = clipToFrustum(planes, corners, at)
    if (count < 3) {
        return false
    }
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    for (let i = 0; i < count; i++) {
        const x = clipA[i * 3]!
        const y = clipA[i * 3 + 1]!
        const z = clipA[i * 3 + 2]!
        // To clip space, then divide by w: where on screen this corner lands, -1..1.
        const w = m[3]! * x + m[7]! * y + m[11]! * z + m[15]!
        const sx = (m[0]! * x + m[4]! * y + m[8]! * z + m[12]!) / w
        const sy = (m[1]! * x + m[5]! * y + m[9]! * z + m[13]!) / w
        x0 = Math.min(x0, sx)
        x1 = Math.max(x1, sx)
        y0 = Math.min(y0, sy)
        y1 = Math.max(y1, sy)
    }
    // A hair wider, so rounding never shaves a visible sliver off.
    out[outAt] = x0 - 1e-4
    out[outAt + 1] = y0 - 1e-4
    out[outAt + 2] = x1 + 1e-4
    out[outAt + 3] = y1 + 1e-4
    return true
}

/** How close to a doorway the camera may stand before both sides count as "the room you are in". */
const DOORWAY_MARGIN_M = 0.3
const MAX_DEPTH = 24

/** One walk through the doors, and what it found. Made once and reused, so a frame allocates nothing. */
export interface Traversal {
    /** One per cell: 1 when the walk stepped into it, so it must be drawn. */
    readonly visible: Uint8Array
    /**
     * The steps taken, for the X-ray view. Step s entered `stepCell[s]` through portal
     * `stepPortal[s]` (-1 for the cell the camera is in) from step `stepParent[s]`, looking
     * through the window `stepWindow[s * 4 .. s * 4 + 4)`.
     */
    readonly stepCell: Int32Array
    readonly stepPortal: Int32Array
    readonly stepParent: Int32Array
    readonly stepDepth: Uint8Array
    readonly stepWindow: Float32Array
    readonly capacity: number
    steps: number
    doorwaysTested: number
    deepest: number
    /** True if the walk ran out of room for steps. The caller should then fall back to the frustum test. */
    overflowed: boolean
}

export function createTraversal(world: PortalWorld, capacity = 256): Traversal {
    return {
        visible: new Uint8Array(world.cells),
        stepCell: new Int32Array(capacity),
        stepPortal: new Int32Array(capacity),
        stepParent: new Int32Array(capacity),
        stepDepth: new Uint8Array(capacity),
        stepWindow: new Float32Array(capacity * 4),
        capacity,
        steps: 0,
        doorwaysTested: 0,
        deepest: 0,
        overflowed: false,
    }
}

const stepPlanes = new Float32Array(PLANE_COUNT * PLANE_STRIDE)
const candidate = new Float32Array(4)

/**
 * Step 3. Follow the doors.
 *
 * `m` is the camera's view-projection matrix and (eyeX, eyeZ) is where it stands. The walk
 * starts in the cell that contains the eye, with the whole screen as its window. If the eye
 * is right in a doorway, both sides start: there the near plane can slice the doorway away
 * entirely, and a camera half-way through a door is in both rooms anyway.
 *
 * The steps are worked through in the order they were found. For each, every open doorway of
 * its cell (bar the one it came in by) is tested against the step's window. A doorway that
 * shows becomes a new step, with a window no bigger than the one it was seen through.
 * Windows only shrink, so the walk ends by itself.
 *
 * Two things keep it small. A step is not taken into a cell that is already on its own path
 * back to the eye: cells are boxes, and a straight line of sight cannot leave a box and come
 * back into it. And a step is not taken if the same cell was already entered through a window
 * that contains this one: it could show nothing new.
 */
export function traverse(
    world: PortalWorld,
    m: ArrayLike<number>,
    clipZeroToOne: boolean,
    eyeX: number,
    eyeZ: number,
    out: Traversal,
): void {
    const { cellBox, portalCells, portalCorners, cellPortalStart, cellPortals, open } = world
    const { visible, stepCell, stepPortal, stepParent, stepDepth, stepWindow } = out
    visible.fill(0)
    out.steps = 0
    out.doorwaysTested = 0
    out.deepest = 0
    out.overflowed = false

    for (let c = 0; c < world.cells; c++) {
        const inX = eyeX >= cellBox[c * 6]! - DOORWAY_MARGIN_M && eyeX <= cellBox[c * 6 + 3]! + DOORWAY_MARGIN_M
        const inZ = eyeZ >= cellBox[c * 6 + 2]! - DOORWAY_MARGIN_M && eyeZ <= cellBox[c * 6 + 5]! + DOORWAY_MARGIN_M
        if (inX && inZ && out.steps < out.capacity) {
            const s = out.steps++
            stepCell[s] = c
            stepPortal[s] = -1
            stepParent[s] = -1
            stepDepth[s] = 0
            stepWindow[s * 4] = stepWindow[s * 4 + 1] = -1 // the whole screen
            stepWindow[s * 4 + 2] = stepWindow[s * 4 + 3] = 1
            visible[c] = 1
        }
    }

    for (let s = 0; s < out.steps; s++) {
        const cell = stepCell[s]!
        const depth = stepDepth[s]!
        const wx0 = stepWindow[s * 4]!
        const wy0 = stepWindow[s * 4 + 1]!
        const wx1 = stepWindow[s * 4 + 2]!
        const wy1 = stepWindow[s * 4 + 3]!
        windowPlanes(m, wx0, wy0, wx1, wy1, clipZeroToOne, stepPlanes)
        for (let k = cellPortalStart[cell]!; k < cellPortalStart[cell + 1]!; k++) {
            const portal = cellPortals[k]!
            if (portal === stepPortal[s] || open[portal] === 0) {
                continue // the way we came in, or a closed door: the chain ends here
            }
            const a = portalCells[portal * 2]!
            const next = a === cell ? portalCells[portal * 2 + 1]! : a
            if (onPath(stepCell, stepParent, s, next)) {
                continue
            }
            out.doorwaysTested += 1
            if (!portalWindow(m, stepPlanes, portalCorners, portal * 12, candidate, 0)) {
                continue // this doorway does not show in the window
            }
            // The new window: the doorway's rectangle, no bigger than the one we are looking through.
            const x0 = Math.max(wx0, candidate[0]!)
            const y0 = Math.max(wy0, candidate[1]!)
            const x1 = Math.min(wx1, candidate[2]!)
            const y1 = Math.min(wy1, candidate[3]!)
            if (x0 >= x1 || y0 >= y1) {
                continue
            }
            visible[next] = 1
            if (alreadyCovered(out, next, x0, y0, x1, y1)) {
                continue
            }
            if (out.steps >= out.capacity || depth + 1 > MAX_DEPTH) {
                out.overflowed = true
                continue
            }
            const n = out.steps++
            stepCell[n] = next
            stepPortal[n] = portal
            stepParent[n] = s
            stepDepth[n] = depth + 1
            stepWindow[n * 4] = x0
            stepWindow[n * 4 + 1] = y0
            stepWindow[n * 4 + 2] = x1
            stepWindow[n * 4 + 3] = y1
            out.deepest = Math.max(out.deepest, depth + 1)
        }
    }
}

/** True if `cell` is step `s` itself or one of the steps on its way back to the eye. */
function onPath(stepCell: Int32Array, stepParent: Int32Array, s: number, cell: number): boolean {
    for (let at = s; at !== -1; at = stepParent[at]!) {
        if (stepCell[at] === cell) {
            return true
        }
    }
    return false
}

/** True if `cell` has already been entered through a window that contains this one. */
function alreadyCovered(out: Traversal, cell: number, x0: number, y0: number, x1: number, y1: number): boolean {
    const { stepCell, stepWindow } = out
    for (let s = 0; s < out.steps; s++) {
        if (
            stepCell[s] === cell &&
            stepWindow[s * 4]! <= x0 &&
            stepWindow[s * 4 + 1]! <= y0 &&
            stepWindow[s * 4 + 2]! >= x1 &&
            stepWindow[s * 4 + 3]! >= y1
        ) {
            return true
        }
    }
    return false
}

/**
 * The break-it path, and E02's whole technique: test every cell's box against the six planes
 * of the full screen. It keeps every room in the wedge, walls or no walls. Returns how many.
 */
export function cellsInFrustum(world: PortalWorld, planes: Float32Array, visible: Uint8Array): number {
    const { cellBox } = world
    let count = 0
    for (let c = 0; c < world.cells; c++) {
        const hx = (cellBox[c * 6 + 3]! - cellBox[c * 6]!) / 2
        const hy = (cellBox[c * 6 + 4]! - cellBox[c * 6 + 1]!) / 2
        const hz = (cellBox[c * 6 + 5]! - cellBox[c * 6 + 2]!) / 2
        const inside = boxInFrustum(
            planes,
            cellBox[c * 6]! + hx,
            cellBox[c * 6 + 1]! + hy,
            cellBox[c * 6 + 2]! + hz,
            hx,
            hy,
            hz,
        )
        visible[c] = inside ? 1 : 0
        count += visible[c]!
    }
    return count
}
