/**
 * Two rulers for E2.8's island: how far a simplified surface is from the island it was made from, in meters,
 * measured and not taken from the simplifier (D89).
 *
 * Why measure. meshoptimizer returns an error figure with every simplification, and E2.6's chains store it as it
 * comes (D35). It is an estimate. For the island simplified in one piece it is far under the truth at the fine end
 * (the half-size level reports 0.2 cm and is off by more than 5), and E2.8 compares two ways of simplifying one
 * island. So both are held to one measure, this one: the plain chain's levels (`plain-chain.ts`) and the groups of
 * the cluster hierarchy (`cluster-hierarchy.ts`).
 *
 * What a figure says. No point of the island's own surface, at a vertex or between vertices, is further from the
 * simplified surface than the figure. It is a bound from above: never under the truth, and sometimes over it, as
 * said below. And it is from the island's side only: it does not say that every point of the simplified surface is
 * that near the island.
 *
 * How. The island's surface is flat on each of its own triangles. Lay a triangle of the simplified surface over the
 * island, and the ground under it falls into flat pieces: of each of the island's triangles, the part the triangle
 * passes over. A piece has few corners, of two kinds: a vertex of the island, and a place where an edge of the
 * triangle crosses an edge of the island. The distance from a point to a triangle only curves upward as the point
 * moves along a flat piece, so it has no peak in the middle of one: all of a piece is as near to a triangle as the
 * furthest of its corners is. So a ruler asks, of each piece, how near one triangle of the surface keeps to all of
 * it; takes the triangle that keeps nearest, which is the one above or one near it; and answers with the largest
 * over the pieces. Nothing is sampled and nothing stops at a tolerance: the figure is defined to its last digit,
 * and the tests find the same one the slow way.
 *
 * That needs the island's own edges. It is a heightfield on a square grid with the diagonals of its cells turning
 * from one cell to the next, as `islandMesh` cuts them, and the rulers know that pattern: a test holds them to the
 * mesh. A vertex's place on the grid is two whole numbers, so "under this triangle" is decided without rounding: a
 * vertex on an edge two triangles share is under both.
 *
 * Where it is over the truth. One triangle answers for all of a piece. The surface can be nearest to one end of a
 * piece on one triangle and to the other end on another, with neither as near to the whole of it, and then the
 * figure is over what the surface really keeps to. Sharing a piece out among triangles would mean finding the peaks
 * of the distance to several triangles at once, which are not at corners: a search that ends at a tolerance, and a
 * figure that depends on it. So it is not done, and what that costs is known. The figure is over the truth by no
 * more than a piece is long, a piece being part of one triangle of the island: next to nothing where the surface is
 * meters off, and not next to nothing where it is centimeters off. Tried on the island against its ground sampled
 * finer than its grid, which finds the truth or a little under it: in the hierarchy's groups that record their own
 * measure (eight samples to a cell) the sampling found 99.7% of the record in the median group, under 93% in one
 * group in ten, and 66% in the worst; of the plain chain's thirteen levels (four to a cell) it found all of the
 * record, to a part in a hundred, at six, and the records of the others are over what it found by 2% to 18%.
 *
 * The two rulers differ in what they are given:
 *
 *   - `createHeightfieldRuler` measures a surface that stands for the whole island, a level of the chain or a cut.
 *     Any triangle of the surface may answer for a piece. A vertex nothing passes over (the surface's rim has
 *     pulled back from it) is measured to the nearest triangle wherever that is, and the ground round such a vertex
 *     is not looked at between the vertices. None of the island's chain or of its cuts has such a vertex; the case
 *     is kept because a ruler that skipped them would report a missing shore as no error at all.
 *   - `createPatchRuler` measures a patch, a cluster of the hierarchy: a few triangles, only the ground under
 *     them, and only they may answer for it. A patch has neighbors, and they may not be drawn when it is. It also
 *     says how far that ground reaches from a point, which a sphere that has to hold it needs to know, and which of
 *     the island's vertices are in it, which is how the hierarchy finds ground that a group has left bare.
 *
 * Three shortcuts, none of which changes an answer. The point of a triangle straight above or below a point of the
 * ground is no nearer than the nearest, so that vertical gap is the most the distance can be, and it costs one
 * line: a distance is worked out only for a piece with a corner whose gap is above the largest figure so far. The
 * gap between two flat things is largest at a corner, and the corners of one of the island's triangles are on the
 * grid: so a triangle of the island with no gap that large at its own three vertices is not cut into pieces at
 * all. And a triangle other than the one above is tried only when the one above leaves a piece further off than
 * the largest figure so far.
 */
import { pointTriangleDistance } from './distance.ts'

/** How many vertices a side the square grid has that `positions` are the vertices of. */
function gridSide(positions: Float32Array): number {
    const count = positions.length / 3
    const side = Math.round(Math.sqrt(count))
    if (side * side !== count) {
        throw new Error(`${count} vertices are not a square grid`)
    }
    return side
}

/**
 * One triangle of a simplified surface laid over the grid, and the pieces of the island's ground under it, one at a
 * time: `lay` sets the triangle and `nextPiece` moves to the next piece. A ruler keeps one and uses it for every
 * triangle.
 */
interface Overlay {
    /** The triangle: three vertices of the island, and the column and row of each. */
    a: number
    b: number
    c: number
    ai: number
    aj: number
    bi: number
    bj: number
    ci: number
    cj: number
    /** 1 or -1: which way round the three go, seen from above. */
    sign: number
    /** The triangle's plane: its height over vertex a, and what that changes by from one column or row to the next. */
    ya: number
    perColumn: number
    perRow: number
    /** The rectangle of the grid round the triangle: its first column and row, and how many of each. */
    firstI: number
    firstJ: number
    columns: number
    rows: number
    /** Per grid point of the rectangle: a bit for each edge of the triangle that the point is outside of. */
    outside: Uint8Array
    /** Per grid point of the rectangle: how far above or below it the triangle's plane passes, in meters. */
    gapsAt: Float64Array
    /** The point a patch's reach is measured from, if `reaching`; and per grid point, its distance from it, squared. */
    reaching: boolean
    fromX: number
    fromY: number
    fromZ: number
    reachesAt: Float64Array
    /**
     * What a piece has to pass to be worth cutting out: `nextPiece` skips one that can have no corner with a gap
     * over `pastGapM` and none further than `pastReachSquared` from the point.
     */
    pastGapM: number
    pastReachSquared: number
    /** The piece `nextPiece` will try next: a cell of the rectangle, twice, plus which half of it. */
    next: number
    /** The cell the piece is in. */
    cellI: number
    cellJ: number
    /** The piece: how many corners, where each is on the grid (column and row, fractions included), and in space. */
    count: number
    us: Float64Array
    vs: Float64Array
    points: Float64Array
    /** How far above or below each corner the triangle passes. */
    gapsM: Float64Array
    /** What each corner counts for: 1 unless a ruler says otherwise. */
    weights: Float64Array
    /** Room to cut a piece in. */
    spareUs: Float64Array
    spareVs: Float64Array
}

/**
 * A triangle of the island cut by a triangle over it has six corners at most, and a cut that touches a corner can
 * list it twice.
 */
const MOST_CORNERS = 8

function createOverlay(): Overlay {
    return {
        a: 0,
        b: 0,
        c: 0,
        ai: 0,
        aj: 0,
        bi: 0,
        bj: 0,
        ci: 0,
        cj: 0,
        sign: 1,
        ya: 0,
        perColumn: 0,
        perRow: 0,
        firstI: 0,
        firstJ: 0,
        columns: 0,
        rows: 0,
        outside: new Uint8Array(64),
        gapsAt: new Float64Array(64),
        reaching: false,
        fromX: 0,
        fromY: 0,
        fromZ: 0,
        reachesAt: new Float64Array(64),
        pastGapM: -1,
        pastReachSquared: 0,
        next: 0,
        cellI: 0,
        cellJ: 0,
        count: 0,
        us: new Float64Array(MOST_CORNERS),
        vs: new Float64Array(MOST_CORNERS),
        points: new Float64Array(MOST_CORNERS * 3),
        gapsM: new Float64Array(MOST_CORNERS),
        weights: new Float64Array(MOST_CORNERS).fill(1),
        spareUs: new Float64Array(MOST_CORNERS),
        spareVs: new Float64Array(MOST_CORNERS),
    }
}

/**
 * Lay the triangle on vertices `a`, `b` and `c` over the grid, ready for `nextPiece`. False for a triangle with
 * nothing under it: three vertices in a row, which the simplifier does make. That is a triangle standing on edge,
 * and the ground along it is under the triangles on either side of it, whose edges it is on.
 */
function lay(positions: Float32Array, side: number, a: number, b: number, c: number, over: Overlay): boolean {
    const ai = a % side
    const aj = (a - ai) / side
    const bi = b % side
    const bj = (b - bi) / side
    const ci = c % side
    const cj = (c - ci) / side
    // Twice the triangle's area on the grid. Negative for one seen from below.
    const area = (bi - ai) * (cj - aj) - (ci - ai) * (bj - aj)
    over.next = 0
    over.columns = 0
    over.rows = 0
    if (area === 0) {
        return false
    }
    const sign = Math.sign(area)
    const firstI = Math.min(ai, bi, ci)
    const firstJ = Math.min(aj, bj, cj)
    const columns = Math.max(ai, bi, ci) - firstI + 1
    const rows = Math.max(aj, bj, cj) - firstJ + 1
    if (columns * rows > over.outside.length) {
        over.outside = new Uint8Array(columns * rows * 2)
        over.gapsAt = new Float64Array(columns * rows * 2)
        over.reachesAt = new Float64Array(columns * rows * 2)
    }
    const ya = positions[a * 3 + 1] ?? 0
    const yb = (positions[b * 3 + 1] ?? 0) - ya
    const yc = (positions[c * 3 + 1] ?? 0) - ya
    const perColumn = (yb * (cj - aj) - yc * (bj - aj)) / area
    const perRow = (yc * (bi - ai) - yb * (ci - ai)) / area
    Object.assign(over, { a, b, c, ai, aj, bi, bj, ci, cj, sign, ya, perColumn, perRow, firstI, firstJ, columns, rows })
    const { outside, gapsAt, reachesAt, reaching, fromX, fromY, fromZ } = over
    // What a corner's share in a grid point changes by from one column to the next.
    const stepA = sign * (bj - cj)
    const stepB = sign * (cj - aj)
    let at = 0
    for (let j = firstJ; j < firstJ + rows; j++) {
        // The share each corner has in grid point (i, j), times the area: none of the three is under 0 inside the
        // triangle and on its edges. A corner's share is under 0 beyond the edge opposite it. A vertex's place on
        // the grid is two whole numbers, so this is decided without rounding.
        let wa = sign * ((bi - firstI) * (cj - j) - (ci - firstI) * (bj - j))
        let wb = sign * ((ci - firstI) * (aj - j) - (ai - firstI) * (cj - j))
        const overRow = ya + (firstI - ai) * perColumn + (j - aj) * perRow
        const v = (j * side + firstI) * 3
        for (let i = 0; i < columns; i++) {
            outside[at] = (wa < 0 ? 1 : 0) | (wb < 0 ? 2 : 0) | (sign * area - wa - wb < 0 ? 4 : 0)
            const y = positions[v + i * 3 + 1] ?? 0
            gapsAt[at] = Math.abs(overRow + i * perColumn - y)
            if (reaching) {
                const dx = (positions[v + i * 3] ?? 0) - fromX
                const dz = (positions[v + i * 3 + 2] ?? 0) - fromZ
                reachesAt[at] = dx * dx + (y - fromY) * (y - fromY) + dz * dz
            }
            at += 1
            wa += stepA
            wb += stepB
        }
    }
    return true
}

/**
 * Cut the piece along the line through grid points (pi, pj) and (qi, qj), an edge of the triangle, and keep the
 * part on the triangle's side of it.
 */
function cutAlong(over: Overlay, pi: number, pj: number, qi: number, qj: number): void {
    const { us, vs, spareUs, spareVs, sign, count } = over
    let kept = 0
    let fromU = us[count - 1] ?? 0
    let fromV = vs[count - 1] ?? 0
    let fromSide = sign * ((pi - fromU) * (qj - fromV) - (qi - fromU) * (pj - fromV))
    for (let k = 0; k < count; k++) {
        const u = us[k] ?? 0
        const v = vs[k] ?? 0
        const side = sign * ((pi - u) * (qj - v) - (qi - u) * (pj - v))
        if (side >= 0 !== fromSide >= 0) {
            // The piece's edge crosses the line here.
            const along = fromSide / (fromSide - side)
            spareUs[kept] = fromU + along * (u - fromU)
            spareVs[kept] = fromV + along * (v - fromV)
            kept += 1
        }
        if (side >= 0) {
            spareUs[kept] = u
            spareVs[kept] = v
            kept += 1
        }
        fromU = u
        fromV = v
        fromSide = side
    }
    over.us = spareUs
    over.vs = spareVs
    over.spareUs = us
    over.spareVs = vs
    over.count = kept
}

/**
 * The height of a cell's surface, `s` of the way across the cell and `t` of the way down it, from the heights of its
 * four corners: a and b on its first row, c and d on its second. `turned` is which way the cell is cut.
 */
function heightInCell(turned: boolean, s: number, t: number, ya: number, yb: number, yc: number, yd: number): number {
    if (turned) {
        // Cut from b to c: the triangle at a, or the one at d.
        return s + t <= 1 ? ya + s * (yb - ya) + t * (yc - ya) : yd + (1 - s) * (yc - yd) + (1 - t) * (yb - yd)
    }
    // Cut from a to d: the triangle at c, or the one at b.
    return t >= s ? ya + s * (yd - yc) + t * (yc - ya) : ya + s * (yb - ya) + t * (yd - yb)
}

/**
 * `islandMesh` cuts cell (i, j) from (i + 1, j) to (i, j + 1) when i + j is odd, and from (i, j) to (i + 1, j + 1)
 * when it is even. These are the two triangles of a cell cut the second way and then of one cut the first way, as
 * the column and row of each corner, counted from the cell's own.
 */
const HALVES = Uint8Array.of(0, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1, 0, 1, 1, 0)

/**
 * One of the island's own triangles, `half` 0 or 1 of cell (i, j), cut down to what the triangle laid over the
 * grid passes over: a flat piece of the ground. False if nothing is left of it.
 */
function cutPiece(positions: Float32Array, side: number, over: Overlay, i: number, j: number, half: number): boolean {
    const turned = (i + j) % 2 === 1
    const first = ((turned ? 2 : 0) + half) * 6
    let everywhere = 7
    let somewhere = 0
    let gapM = 0
    let reachSquared = 0
    for (let k = 0; k < 3; k++) {
        const u = i + (HALVES[first + k * 2] ?? 0)
        const v = j + (HALVES[first + k * 2 + 1] ?? 0)
        const at = (v - over.firstJ) * over.columns + (u - over.firstI)
        const bits = over.outside[at] ?? 0
        everywhere &= bits
        somewhere |= bits
        gapM = Math.max(gapM, over.gapsAt[at] ?? 0)
        reachSquared = Math.max(reachSquared, over.reachesAt[at] ?? 0)
        over.us[k] = u
        over.vs[k] = v
    }
    if (everywhere !== 0) {
        // All three corners are beyond one edge of the triangle.
        return false
    }
    // The island's triangle is flat and so is the plane above it: the gap between them is largest at one of the
    // island's triangle's own three corners, wherever it is cut, and so is the distance from a point. If neither is
    // past what is known already, nothing in the piece is.
    if (gapM <= over.pastGapM && reachSquared <= over.pastReachSquared) {
        return false
    }
    over.count = 3
    if ((somewhere & 1) !== 0) {
        cutAlong(over, over.bi, over.bj, over.ci, over.cj)
    }
    if ((somewhere & 2) !== 0) {
        cutAlong(over, over.ci, over.cj, over.ai, over.aj)
    }
    if ((somewhere & 4) !== 0) {
        cutAlong(over, over.ai, over.aj, over.bi, over.bj)
    }
    if (over.count < 3) {
        return false
    }
    // The cell's four corners: a and b on its first row, c and d on its second.
    const a = (j * side + i) * 3
    const c = a + side * 3
    const xa = positions[a] ?? 0
    const za = positions[a + 2] ?? 0
    const acrossM = (positions[a + 3] ?? 0) - xa
    const downM = (positions[c + 2] ?? 0) - za
    const ya = positions[a + 1] ?? 0
    const yb = positions[a + 4] ?? 0
    const yc = positions[c + 1] ?? 0
    const yd = positions[c + 4] ?? 0
    const { us, vs, points, gapsM } = over
    for (let k = 0; k < over.count; k++) {
        const u = us[k] ?? 0
        const v = vs[k] ?? 0
        // The surface is continuous across the cell's cut, so a corner that rounding has put a hair on the wrong
        // side of it gets the same height to within that hair.
        const y = heightInCell(turned, u - i, v - j, ya, yb, yc, yd)
        points[k * 3] = xa + (u - i) * acrossM
        points[k * 3 + 1] = y
        points[k * 3 + 2] = za + (v - j) * downM
        gapsM[k] = Math.abs(over.ya + (u - over.ai) * over.perColumn + (v - over.aj) * over.perRow - y)
    }
    over.cellI = i
    over.cellJ = j
    return true
}

/**
 * Whether a cell of the rectangle, `i` columns and `j` rows into it, can hold a piece worth cutting out: the same
 * two questions `cutPiece` asks of each half, asked once of the cell's four corners, which settles most cells.
 */
function cellMatters(over: Overlay, i: number, j: number): boolean {
    const { outside, gapsAt, reachesAt } = over
    const at = j * over.columns + i
    const below = at + over.columns
    if (((outside[at] ?? 0) & (outside[at + 1] ?? 0) & (outside[below] ?? 0) & (outside[below + 1] ?? 0)) !== 0) {
        return false
    }
    return (
        Math.max(gapsAt[at] ?? 0, gapsAt[at + 1] ?? 0, gapsAt[below] ?? 0, gapsAt[below + 1] ?? 0) > over.pastGapM ||
        Math.max(reachesAt[at] ?? 0, reachesAt[at + 1] ?? 0, reachesAt[below] ?? 0, reachesAt[below + 1] ?? 0) >
            over.pastReachSquared
    )
}

/** Move to the next piece of the ground under the triangle that `lay` laid. False when there are no more. */
function nextPiece(positions: Float32Array, side: number, over: Overlay): boolean {
    const across = over.columns - 1
    const last = across * (over.rows - 1) * 2
    while (over.next < last) {
        const cell = over.next >> 1
        const half = over.next & 1
        const i = cell % across
        const j = (cell - i) / across
        if (half === 0 && !cellMatters(over, i, j)) {
            over.next += 2
            continue
        }
        over.next += 1
        if (cutPiece(positions, side, over, over.firstI + i, over.firstJ + j, half)) {
            return true
        }
    }
    return false
}

/** How far the point at `at` in `points` is from the triangle on vertices `a`, `b` and `c`. */
function toTriangleM(
    positions: Float32Array,
    points: Float64Array,
    at: number,
    a: number,
    b: number,
    c: number,
): number {
    return pointTriangleDistance(
        points[at] ?? 0,
        points[at + 1] ?? 0,
        points[at + 2] ?? 0,
        positions[a * 3] ?? 0,
        positions[a * 3 + 1] ?? 0,
        positions[a * 3 + 2] ?? 0,
        positions[b * 3] ?? 0,
        positions[b * 3 + 1] ?? 0,
        positions[b * 3 + 2] ?? 0,
        positions[c * 3] ?? 0,
        positions[c * 3 + 1] ?? 0,
        positions[c * 3 + 2] ?? 0,
    )
}

/**
 * How far the furthest corner of the piece is from the triangle on vertices `a`, `b` and `c`, by weight: all of the
 * piece is within that of the triangle, because the piece is flat and the distance to a triangle has no peak in the
 * middle of a flat piece. Stops at `enough`, and answers `enough`, as soon as a corner is that far.
 */
function furthestM(positions: Float32Array, over: Overlay, a: number, b: number, c: number, enough: number): number {
    let furthest = 0
    for (let k = 0; k < over.count && furthest < enough; k++) {
        furthest = Math.max(furthest, toTriangleM(positions, over.points, k * 3, a, b, c) * (over.weights[k] ?? 0))
    }
    return Math.min(furthest, enough)
}

/** The largest of gap times weight among the piece's corners: the most `furthestM` from the triangle above can be. */
function largestGap(over: Overlay): number {
    let largest = 0
    for (let k = 0; k < over.count; k++) {
        largest = Math.max(largest, (over.gapsM[k] ?? 0) * (over.weights[k] ?? 0))
    }
    return largest
}

/** How far vertex `v` is from the nearest of some triangles, wherever they are: every one is tried. */
function toNearestM(positions: Float32Array, indices: Uint32Array, v: number): number {
    const point = Float64Array.of(positions[v * 3] ?? 0, positions[v * 3 + 1] ?? 0, positions[v * 3 + 2] ?? 0)
    let nearestM = Infinity
    for (let t = 0; t < indices.length; t += 3) {
        const awayM = toTriangleM(positions, point, 0, indices[t] ?? 0, indices[t + 1] ?? 0, indices[t + 2] ?? 0)
        nearestM = Math.min(nearestM, awayM)
    }
    return nearestM
}

/** A bucket is a square of the grid this many columns and rows a side. */
const BUCKET = 8

/**
 * The triangles of a surface sorted into buckets by where they are on the grid, so that the ones near a place can
 * be found without trying them all. A triangle is in every bucket that the rectangle round it touches.
 */
interface Buckets {
    /** How many buckets a side. */
    across: number
    /** Per bucket, where its triangles start in `triangles`; one more at the end. */
    starts: Uint32Array
    /** Each triangle as the place of its first vertex in the surface's list of indices. */
    triangles: Uint32Array
}

/** Calls `visit` with each bucket that the triangle at `t` of `indices` is in. */
function bucketsOf(
    indices: Uint32Array,
    t: number,
    side: number,
    across: number,
    visit: (bucket: number) => void,
): void {
    const a = indices[t] ?? 0
    const b = indices[t + 1] ?? 0
    const c = indices[t + 2] ?? 0
    const rowOf = (v: number): number => Math.floor(v / side)
    const firstColumn = Math.floor(Math.min(a % side, b % side, c % side) / BUCKET)
    const lastColumn = Math.floor(Math.max(a % side, b % side, c % side) / BUCKET)
    const lastRow = Math.floor(Math.max(rowOf(a), rowOf(b), rowOf(c)) / BUCKET)
    for (let row = Math.floor(Math.min(rowOf(a), rowOf(b), rowOf(c)) / BUCKET); row <= lastRow; row++) {
        for (let column = firstColumn; column <= lastColumn; column++) {
            visit(row * across + column)
        }
    }
}

function sortIntoBuckets(indices: Uint32Array, side: number): Buckets {
    const across = Math.ceil(side / BUCKET)
    const starts = new Uint32Array(across * across + 1)
    for (let t = 0; t < indices.length; t += 3) {
        bucketsOf(indices, t, side, across, (bucket) => {
            starts[bucket + 1] = (starts[bucket + 1] ?? 0) + 1
        })
    }
    for (let bucket = 0; bucket < across * across; bucket++) {
        starts[bucket + 1] = (starts[bucket + 1] ?? 0) + (starts[bucket] ?? 0)
    }
    const triangles = new Uint32Array(starts[across * across] ?? 0)
    const filled = new Uint32Array(starts)
    for (let t = 0; t < indices.length; t += 3) {
        bucketsOf(indices, t, side, across, (bucket) => {
            triangles[filled[bucket] ?? 0] = t
            filled[bucket] = (filled[bucket] ?? 0) + 1
        })
    }
    return { across, starts, triangles }
}

/**
 * What a point of the ground counts for, given its x, y and z: a distance there is multiplied by it. Pixels per
 * radian over the point's distance from an eye makes an error in meters the error on that eye's screen, in pixels.
 * 0 leaves a point out.
 */
export type Weigh = (x: number, y: number, z: number) => number

/**
 * A ruler over a heightfield: `positions` are the vertices of a square grid, row by row, as `islandMesh` makes them
 * and with its cells cut as `islandMesh` cuts them.
 *
 * The function it returns measures one surface that stands for the whole island, given as triangles over those
 * vertices: for every flat piece of the island's ground, how near one triangle of the surface keeps to all of it,
 * and of those answers the largest, in meters. With `weigh` it is distance times weight, taken at the corners of
 * the pieces: a weight that changes between two corners is not followed between them.
 */
export function createHeightfieldRuler(positions: Float32Array): (indices: Uint32Array, weigh?: Weigh) => number {
    const side = gridSide(positions)
    const count = side * side
    const over = createOverlay()
    /** Per vertex: 1 once a triangle has passed over it. */
    const covered = new Uint8Array(count)
    /** The most cells a meter can span: along the shorter side of one. */
    const cellsPerM =
        1 / Math.min((positions[3] ?? 0) - (positions[0] ?? 0), (positions[side * 3 + 2] ?? 0) - (positions[2] ?? 0))

    /** `weigh` asked at each corner of the piece. The largest of the answers. */
    const weighPiece = (weigh: Weigh): number => {
        let largest = 0
        for (let k = 0; k < over.count; k++) {
            const weight = weigh(over.points[k * 3] ?? 0, over.points[k * 3 + 1] ?? 0, over.points[k * 3 + 2] ?? 0)
            over.weights[k] = weight
            largest = Math.max(largest, weight)
        }
        return largest
    }

    /**
     * How near one triangle of the surface keeps to all of the piece: the triangle above it, or a nearer one if
     * that is over `atLeast`. A nearer one is within the same distance of the piece's cell, across the ground, so
     * only the buckets that far round the cell are looked in.
     */
    const heldByOne = (indices: Uint32Array, buckets: Buckets, heaviest: number, atLeast: number): number => {
        let best = furthestM(positions, over, over.a, over.b, over.c, Infinity)
        if (best <= atLeast) {
            return best
        }
        const { across, starts, triangles } = buckets
        const reach = (best / heaviest) * cellsPerM
        const bucketAt = (place: number): number => Math.min(across - 1, Math.max(0, Math.floor(place / BUCKET)))
        const lastRow = bucketAt(over.cellJ + 1 + reach)
        const lastColumn = bucketAt(over.cellI + 1 + reach)
        for (let row = bucketAt(over.cellJ - reach); row <= lastRow; row++) {
            for (let column = bucketAt(over.cellI - reach); column <= lastColumn; column++) {
                const bucket = row * across + column
                for (let k = starts[bucket] ?? 0; k < (starts[bucket + 1] ?? 0) && best > atLeast; k++) {
                    const t = triangles[k] ?? 0
                    best = furthestM(positions, over, indices[t] ?? 0, indices[t + 1] ?? 0, indices[t + 2] ?? 0, best)
                }
            }
        }
        return best
    }

    return (indices, weigh) => {
        covered.fill(0)
        // A vertex the surface uses is on it, even if every triangle that uses it stands on edge.
        for (const v of indices) {
            covered[v] = 1
        }
        const buckets = sortIntoBuckets(indices, side)
        over.weights.fill(1)
        let largest = 0
        for (let t = 0; t < indices.length; t += 3) {
            if (!lay(positions, side, indices[t] ?? 0, indices[t + 1] ?? 0, indices[t + 2] ?? 0, over)) {
                continue
            }
            for (let at = 0; at < over.columns * over.rows; at++) {
                if (over.outside[at] === 0) {
                    covered[(over.firstJ + Math.floor(at / over.columns)) * side + over.firstI + (at % over.columns)] =
                        1
                }
            }
            // With a weight a piece is cut out to ask its corners' weights, however small its gap, unless it has
            // none: ground that lies in the triangle is at no distance from it, whatever it weighs.
            over.pastGapM = weigh === undefined ? largest : 0
            while (nextPiece(positions, side, over)) {
                const heaviest = weigh === undefined ? 1 : weighPiece(weigh)
                // The gap is the most the distance can be.
                if (largestGap(over) > largest) {
                    largest = Math.max(largest, heldByOne(indices, buckets, heaviest, largest))
                    over.pastGapM = weigh === undefined ? largest : 0
                }
            }
        }
        for (let v = 0; v < count; v++) {
            if (covered[v] === 1) {
                continue
            }
            const weight =
                weigh === undefined
                    ? 1
                    : weigh(positions[v * 3] ?? 0, positions[v * 3 + 1] ?? 0, positions[v * 3 + 2] ?? 0)
            // A weight of 0 leaves a vertex out, however far it is (and with no surface at all, Infinity times 0
            // is not a number).
            if (weight !== 0) {
                largest = Math.max(largest, toNearestM(positions, indices, v) * weight)
            }
        }
        return largest
    }
}

/** What a patch ruler finds under one patch. */
export interface PatchMeasure {
    /**
     * In meters: no point of the island's surface under the patch is further than this from the patch's own
     * triangles. The largest, over the flat pieces of that ground, of how near one triangle of the patch keeps to
     * all of the piece; or the `atLeastM` that was asked with, if no piece is further off than that.
     */
    readonly errorM: number
    /** How far the furthest point of that ground is from the point that was asked with, in meters. */
    readonly reachM: number
    /**
     * The island's vertices in that ground: every one a triangle of the patch passes over, the patch's border
     * included, each once. A new list at every call, for the caller to keep.
     */
    readonly vertices: Uint32Array
}

/**
 * Measures one patch. `atLeastM` is an error already known, 0 for none: a caller that only wants to know whether
 * this patch is worse passes it in, and most of the ground is then never looked at twice. `x`, `y`, `z` is the
 * point the reach is measured from.
 */
export type PatchRuler = (indices: Uint32Array, atLeastM: number, x: number, y: number, z: number) => PatchMeasure

/**
 * A ruler for a patch of the same heightfield: a few triangles over its vertices, with other patches round them.
 *
 * Only the ground the patch passes over is measured, its border included, and only against the patch's own
 * triangles. That is the question a cluster of the hierarchy has to answer: when it is drawn, its triangles are
 * what stands over that ground, whatever is drawn next to it.
 *
 * The same pass also finds how far that ground reaches from a point. The ground is made of flat pieces, so the
 * furthest of their corners is the furthest of all of it. And it lists the island's vertices in that ground, which
 * laying a triangle over the grid has already sorted from the rest.
 *
 * No call does work the size of the grid: a patch costs what its own triangles cover.
 */
export function createPatchRuler(positions: Float32Array): PatchRuler {
    const side = gridSide(positions)
    const over = createOverlay()
    /** Per vertex: the last patch it was listed for, so that a vertex two triangles share is listed once. */
    const listedFor = new Uint32Array(side * side)
    /** Patches are counted from 1: no vertex has been listed for patch 0. */
    let patch = 0
    /** The vertices under the patch being measured. It grows to hold the largest patch there has been. */
    let under = new Uint32Array(256)

    /** Adds to `under`, from `count` on, the vertices under the triangle that `lay` laid. The count after. */
    const listUnder = (count: number): number => {
        const { outside, firstI, firstJ, columns, rows } = over
        if (count + columns * rows > under.length) {
            // Room for every vertex of the rectangle, so that the loop below has nothing to check.
            const grown = new Uint32Array((count + columns * rows) * 2)
            grown.set(under)
            under = grown
        }
        let listed = count
        let at = 0
        for (let j = firstJ; j < firstJ + rows; j++) {
            const first = j * side + firstI
            for (let v = first; v < first + columns; v++) {
                if (outside[at] === 0 && listedFor[v] !== patch) {
                    listedFor[v] = patch
                    under[listed] = v
                    listed += 1
                }
                at += 1
            }
        }
        return listed
    }

    /**
     * How near one triangle of the patch keeps to all of the piece: the triangle above it, or a nearer one of the
     * patch's if that is over `atLeastM`.
     */
    const heldByOne = (indices: Uint32Array, atLeastM: number): number => {
        let bestM = furthestM(positions, over, over.a, over.b, over.c, Infinity)
        for (let t = 0; t < indices.length && bestM > atLeastM; t += 3) {
            bestM = furthestM(positions, over, indices[t] ?? 0, indices[t + 1] ?? 0, indices[t + 2] ?? 0, bestM)
        }
        return bestM
    }

    return (indices, atLeastM, x, y, z) => {
        Object.assign(over, { reaching: true, fromX: x, fromY: y, fromZ: z, pastGapM: atLeastM, pastReachSquared: 0 })
        patch += 1
        let listed = 0
        for (let t = 0; t < indices.length; t += 3) {
            if (!lay(positions, side, indices[t] ?? 0, indices[t + 1] ?? 0, indices[t + 2] ?? 0, over)) {
                continue
            }
            // Every vertex under the triangle, whatever `atLeastM` lets the measuring below skip.
            listed = listUnder(listed)
            while (nextPiece(positions, side, over)) {
                for (let k = 0; k < over.count; k++) {
                    const dx = (over.points[k * 3] ?? 0) - x
                    const dy = (over.points[k * 3 + 1] ?? 0) - y
                    const dz = (over.points[k * 3 + 2] ?? 0) - z
                    over.pastReachSquared = Math.max(over.pastReachSquared, dx * dx + dy * dy + dz * dz)
                }
                // The gap is the most the distance can be.
                if (largestGap(over) > over.pastGapM) {
                    over.pastGapM = Math.max(over.pastGapM, heldByOne(indices, over.pastGapM))
                }
            }
        }
        return { errorM: over.pastGapM, reachM: Math.sqrt(over.pastReachSquared), vertices: under.slice(0, listed) }
    }
}
