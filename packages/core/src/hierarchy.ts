import { BOX_INSIDE, BOX_OUTSIDE, boxInFrustum, classifyBox, frustumCorners } from './frustum.ts'

/**
 * Spatial hierarchies for culling: a uniform grid and a bounding-volume hierarchy. E2.3 Divide
 * the World is the exhibit that teaches them.
 *
 * E2.2 tests every object against the frustum, every frame: the cost follows how many objects
 * *exist*. Both structures here group objects that are near each other and give each group a
 * box around all of it. Then one test of the group's box can settle the whole group:
 *
 *     the box is wholly outside   nothing in it can be seen. Skip all of it, untested.
 *     the box is wholly inside    everything in it is in view. Take all of it, untested.
 *     the box straddles the edge  no shortcut. Look inside.
 *
 * Only groups cut by the frustum's surface cost any more than one test, and those are few:
 * the cost now follows what is *visible*, and the size of the frustum's edge.
 *
 * Both structures keep their objects in `order`: a list of object numbers arranged so that
 * every group is one contiguous stretch of it. "Take all of it" is then a copy of that
 * stretch. Objects are boxes: `center` and `half` hold x, y, z for each.
 */

/** What a cull did, for the HUD. The caller owns one of these and passes it in each frame. */
export interface CullStats {
    /** Box-against-frustum tests, of groups and of single objects together. */
    tests: number
    /** Groups skipped whole, taken whole, and looked inside. */
    wholeOut: number
    wholeIn: number
    split: number
    /** Objects that were taken without a test of their own. */
    untested: number
    /** Set when `out` filled up and some visible objects were left out. */
    overflowed: boolean
}

export function createCullStats(): CullStats {
    return { tests: 0, wholeOut: 0, wholeIn: 0, split: 0, untested: 0, overflowed: false }
}

function resetStats(stats: CullStats): void {
    stats.tests = 0
    stats.wholeOut = 0
    stats.wholeIn = 0
    stats.split = 0
    stats.untested = 0
    stats.overflowed = false
}

/**
 * A record of which groups a cull looked at and what it decided, for the X-ray view: one
 * entry per group, `group * 4 + answer`, where the answer is `BOX_OUTSIDE`, `BOX_STRADDLES`
 * or `BOX_INSIDE`. `length` entries are valid. Pass `null` to keep no record.
 */
export interface CullTrail {
    readonly entries: Uint32Array
    length: number
}

export function createCullTrail(capacity: number): CullTrail {
    return { entries: new Uint32Array(capacity), length: 0 }
}

function note(trail: CullTrail | null, group: number, answer: number): void {
    if (trail !== null && trail.length < trail.entries.length) {
        trail.entries[trail.length++] = group * 4 + answer
    }
}

/** Copy a whole stretch of `order` into `out`: every object of a group, taken untested. */
function takeAll(
    order: Uint32Array,
    first: number,
    count: number,
    out: Uint32Array,
    at: number,
    stats: CullStats,
): number {
    const room = Math.min(count, out.length - at)
    if (room < count) {
        stats.overflowed = true
    }
    out.set(order.subarray(first, first + room), at)
    stats.untested += room
    return at + room
}

/** Test each object of a stretch of `order` by itself, as E2.2 does, and keep the survivors. */
function testEach(
    order: Uint32Array,
    first: number,
    count: number,
    planes: Float32Array,
    center: Float32Array,
    half: Float32Array,
    out: Uint32Array,
    at: number,
    stats: CullStats,
): number {
    let next = at
    for (let i = first; i < first + count; i++) {
        const o = order[i] ?? 0
        const visible = boxInFrustum(
            planes,
            center[o * 3] ?? 0,
            center[o * 3 + 1] ?? 0,
            center[o * 3 + 2] ?? 0,
            half[o * 3] ?? 0,
            half[o * 3 + 1] ?? 0,
            half[o * 3 + 2] ?? 0,
        )
        if (!visible) {
            continue
        }
        if (next >= out.length) {
            stats.overflowed = true
            break
        }
        out[next++] = o
    }
    stats.tests += count
    return next
}

/** Grow the box at `at` in `bounds` (min xyz, max xyz) to hold object `o`. */
function include(bounds: Float32Array, at: number, center: Float32Array, half: Float32Array, o: number): void {
    for (let axis = 0; axis < 3; axis++) {
        const c = center[o * 3 + axis] ?? 0
        const h = half[o * 3 + axis] ?? 0
        bounds[at + axis] = Math.min(bounds[at + axis] ?? 0, c - h)
        bounds[at + 3 + axis] = Math.max(bounds[at + 3 + axis] ?? 0, c + h)
    }
}

function emptyBox(bounds: Float32Array, at: number): void {
    bounds.fill(Infinity, at, at + 3)
    bounds.fill(-Infinity, at + 3, at + 6)
}

/** Classify the box at `at` in `bounds` against the frustum. */
function classifyAt(planes: Float32Array, bounds: Float32Array, at: number): number {
    const minX = bounds[at] ?? 0
    const minY = bounds[at + 1] ?? 0
    const minZ = bounds[at + 2] ?? 0
    const maxX = bounds[at + 3] ?? 0
    const maxY = bounds[at + 4] ?? 0
    const maxZ = bounds[at + 5] ?? 0
    return classifyBox(
        planes,
        (minX + maxX) / 2,
        (minY + maxY) / 2,
        (minZ + maxZ) / 2,
        (maxX - minX) / 2,
        (maxY - minY) / 2,
        (maxZ - minZ) / 2,
    )
}

// -------------------------------------------------------------------------------------------
// The uniform grid: squares of one size laid over the ground.
// -------------------------------------------------------------------------------------------

/**
 * A grid of square cells on the ground plane. An object belongs to the cell its center is
 * in. Building one is a counting sort: cheap, and no decisions to make beyond the cell size.
 */
export interface UniformGrid {
    readonly cellSizeM: number
    readonly minX: number
    readonly minZ: number
    readonly cellsX: number
    readonly cellsZ: number
    /** Cell c holds the objects `order[cellStart[c] .. cellStart[c + 1])`. */
    readonly cellStart: Uint32Array
    readonly order: Uint32Array
    /** Per cell, the box around its objects: min xyz, max xyz. Not the square itself: tall things stick up. */
    readonly bounds: Float32Array
}

export function buildGrid(center: Float32Array, half: Float32Array, count: number, cellSizeM: number): UniformGrid {
    let minX = Infinity
    let minZ = Infinity
    let maxX = -Infinity
    let maxZ = -Infinity
    for (let o = 0; o < count; o++) {
        minX = Math.min(minX, center[o * 3] ?? 0)
        maxX = Math.max(maxX, center[o * 3] ?? 0)
        minZ = Math.min(minZ, center[o * 3 + 2] ?? 0)
        maxZ = Math.max(maxZ, center[o * 3 + 2] ?? 0)
    }
    if (count === 0) {
        minX = minZ = maxX = maxZ = 0
    }
    const cellsX = Math.max(1, Math.floor((maxX - minX) / cellSizeM) + 1)
    const cellsZ = Math.max(1, Math.floor((maxZ - minZ) / cellSizeM) + 1)
    const cells = cellsX * cellsZ
    const cellOf = (o: number): number =>
        Math.floor(((center[o * 3 + 2] ?? 0) - minZ) / cellSizeM) * cellsX +
        Math.floor(((center[o * 3] ?? 0) - minX) / cellSizeM)

    // Counting sort: how many per cell, where each cell starts, then drop each object in its cell.
    const cellStart = new Uint32Array(cells + 1)
    for (let o = 0; o < count; o++) {
        const next = cellOf(o) + 1
        cellStart[next] = (cellStart[next] ?? 0) + 1
    }
    for (let c = 0; c < cells; c++) {
        cellStart[c + 1] = (cellStart[c + 1] ?? 0) + (cellStart[c] ?? 0)
    }
    const cursor = cellStart.slice(0, cells)
    const order = new Uint32Array(count)
    const bounds = new Float32Array(cells * 6)
    for (let c = 0; c < cells; c++) {
        emptyBox(bounds, c * 6)
    }
    for (let o = 0; o < count; o++) {
        const c = cellOf(o)
        const at = cursor[c] ?? 0
        cursor[c] = at + 1
        order[at] = o
        include(bounds, c * 6, center, half, o)
    }
    return { cellSizeM, minX, minZ, cellsX, cellsZ, cellStart, order, bounds }
}

const corners = new Float32Array(24)

/**
 * Cull with the grid. The visible objects' numbers are written to `out`; returns how many.
 *
 * A grid's own trick comes before any test: the frustum's eight corners give a rectangle on
 * the ground, and only the cells under that rectangle are looked at. The rest of the world,
 * however big, costs nothing. Each cell under it then gets the three-way test.
 */
export function cullGrid(
    grid: UniformGrid,
    planes: Float32Array,
    center: Float32Array,
    half: Float32Array,
    out: Uint32Array,
    stats: CullStats,
    trail: CullTrail | null,
): number {
    resetStats(stats)
    if (trail !== null) {
        trail.length = 0
    }
    frustumCorners(planes, corners)
    let minX = Infinity
    let minZ = Infinity
    let maxX = -Infinity
    let maxZ = -Infinity
    for (let c = 0; c < 24; c += 3) {
        minX = Math.min(minX, corners[c] ?? 0)
        maxX = Math.max(maxX, corners[c] ?? 0)
        minZ = Math.min(minZ, corners[c + 2] ?? 0)
        maxZ = Math.max(maxZ, corners[c + 2] ?? 0)
    }
    // An object's center is in its cell, but its box may reach into the next: look one cell further out.
    const size = grid.cellSizeM
    const x0 = Math.max(0, Math.floor((minX - grid.minX) / size) - 1)
    const x1 = Math.min(grid.cellsX - 1, Math.floor((maxX - grid.minX) / size) + 1)
    const z0 = Math.max(0, Math.floor((minZ - grid.minZ) / size) - 1)
    const z1 = Math.min(grid.cellsZ - 1, Math.floor((maxZ - grid.minZ) / size) + 1)

    let visible = 0
    for (let cz = z0; cz <= z1; cz++) {
        for (let cx = x0; cx <= x1; cx++) {
            const cell = cz * grid.cellsX + cx
            const first = grid.cellStart[cell] ?? 0
            const count = (grid.cellStart[cell + 1] ?? 0) - first
            if (count === 0) {
                continue
            }
            const answer = classifyAt(planes, grid.bounds, cell * 6)
            stats.tests += 1
            note(trail, cell, answer)
            if (answer === BOX_OUTSIDE) {
                stats.wholeOut += 1
            } else if (answer === BOX_INSIDE) {
                stats.wholeIn += 1
                visible = takeAll(grid.order, first, count, out, visible, stats)
            } else {
                stats.split += 1
                visible = testEach(grid.order, first, count, planes, center, half, out, visible, stats)
            }
        }
    }
    return visible
}

// -------------------------------------------------------------------------------------------
// The bounding-volume hierarchy: boxes inside boxes.
// -------------------------------------------------------------------------------------------

/**
 * A binary tree of boxes. The root's box holds everything. Each node that is not a leaf has
 * two children, which between them hold what it holds; a leaf holds a handful of objects.
 * Unlike a grid it fits itself to where the objects are: an empty field costs no nodes.
 */
export interface Bvh {
    readonly nodeCount: number
    /** Per node: min xyz, max xyz. */
    readonly bounds: Float32Array
    /** Per node: its left child. The right child is the next node. -1 for a leaf. */
    readonly left: Int32Array
    /** Node n holds the objects `order[first[n] .. first[n] + count[n])`. */
    readonly first: Uint32Array
    readonly count: Uint32Array
    readonly order: Uint32Array
}

/**
 * Build the tree, top down. Take all the objects, put a box round them, and if there are
 * more than `leafSize`, cut them in two halves of equal number across the box's longest
 * side and do the same to each half. Cutting at the middle object, not the middle of the
 * box, keeps the tree balanced whatever the layout.
 */
export function buildBvh(center: Float32Array, half: Float32Array, count: number, leafSize: number): Bvh {
    const leaf = Math.max(1, Math.floor(leafSize))
    const order = new Uint32Array(count)
    for (let o = 0; o < count; o++) {
        order[o] = o
    }
    // A leaf never has fewer than half of `leaf` objects, which bounds the number of nodes.
    const capacity = 4 * Math.ceil(count / leaf) + 3
    const bounds = new Float32Array(capacity * 6)
    const left = new Int32Array(capacity).fill(-1)
    const first = new Uint32Array(capacity)
    const counts = new Uint32Array(capacity)
    let nodeCount = 1
    first[0] = 0
    counts[0] = count
    // Nodes are finished in the order they are made, so a simple walk along the array builds the tree.
    for (let node = 0; node < nodeCount; node++) {
        const start = first[node] ?? 0
        const n = counts[node] ?? 0
        emptyBox(bounds, node * 6)
        let longest = 0
        let spread = -1
        for (let axis = 0; axis < 3; axis++) {
            let lo = Infinity
            let hi = -Infinity
            for (let i = start; i < start + n; i++) {
                const c = center[(order[i] ?? 0) * 3 + axis] ?? 0
                lo = Math.min(lo, c)
                hi = Math.max(hi, c)
            }
            if (hi - lo > spread) {
                spread = hi - lo
                longest = axis
            }
        }
        for (let i = start; i < start + n; i++) {
            include(bounds, node * 6, center, half, order[i] ?? 0)
        }
        if (n <= leaf) {
            continue
        }
        const middle = start + (n >> 1)
        selectMiddle(order, center, longest, start, start + n - 1, middle)
        left[node] = nodeCount
        first[nodeCount] = start
        counts[nodeCount] = middle - start
        first[nodeCount + 1] = middle
        counts[nodeCount + 1] = start + n - middle
        nodeCount += 2
    }
    return {
        nodeCount,
        bounds: bounds.slice(0, nodeCount * 6),
        left: left.slice(0, nodeCount),
        first: first.slice(0, nodeCount),
        count: counts.slice(0, nodeCount),
        order,
    }
}

/**
 * Rearrange `order[lo..hi]` so that the object at `middle` is the one a full sort along
 * `axis` would put there, with nothing after it smaller and nothing before it larger. This
 * is quickselect: a sort that stops caring about each side as soon as it knows which side
 * the middle is on, so it takes time in proportion to the stretch, not n log n.
 */
function selectMiddle(
    order: Uint32Array,
    center: Float32Array,
    axis: number,
    lo: number,
    hi: number,
    middle: number,
): void {
    let from = lo
    let to = hi
    while (from < to) {
        const pivot = center[(order[(from + to) >> 1] ?? 0) * 3 + axis] ?? 0
        let i = from
        let j = to
        while (i <= j) {
            while ((center[(order[i] ?? 0) * 3 + axis] ?? 0) < pivot) {
                i += 1
            }
            while ((center[(order[j] ?? 0) * 3 + axis] ?? 0) > pivot) {
                j -= 1
            }
            if (i <= j) {
                const swap = order[i] ?? 0
                order[i] = order[j] ?? 0
                order[j] = swap
                i += 1
                j -= 1
            }
        }
        if (middle <= j) {
            to = j
        } else if (middle >= i) {
            from = i
        } else {
            return
        }
    }
}

const stack = new Int32Array(128)

/**
 * Cull with the tree. The visible objects' numbers are written to `out`; returns how many.
 *
 * Start at the root and ask the three-way question of each node's box. Outside: stop, and
 * nothing below it is ever looked at. Inside: take every object below it, without visiting
 * a single node more. Straddling: ask the same of its two children, or, at a leaf, test its
 * few objects one by one.
 */
export function cullBvh(
    bvh: Bvh,
    planes: Float32Array,
    center: Float32Array,
    half: Float32Array,
    out: Uint32Array,
    stats: CullStats,
    trail: CullTrail | null,
): number {
    resetStats(stats)
    if (trail !== null) {
        trail.length = 0
    }
    let visible = 0
    let depth = 0
    if ((bvh.count[0] ?? 0) > 0) {
        stack[depth++] = 0
    }
    while (depth > 0) {
        const node = stack[--depth] ?? 0
        const answer = classifyAt(planes, bvh.bounds, node * 6)
        stats.tests += 1
        note(trail, node, answer)
        if (answer === BOX_OUTSIDE) {
            stats.wholeOut += 1
            continue
        }
        const first = bvh.first[node] ?? 0
        const count = bvh.count[node] ?? 0
        if (answer === BOX_INSIDE) {
            stats.wholeIn += 1
            visible = takeAll(bvh.order, first, count, out, visible, stats)
            continue
        }
        stats.split += 1
        const child = bvh.left[node] ?? -1
        if (child === -1) {
            visible = testEach(bvh.order, first, count, planes, center, half, out, visible, stats)
        } else {
            stack[depth++] = child + 1
            stack[depth++] = child
        }
    }
    return visible
}
