/**
 * Two rulers for E2.8's island: how far a simplified surface is from the island it was made from, in meters,
 * measured and not taken from the simplifier (D89).
 *
 * Why measure. meshoptimizer returns an error figure with every simplification, and E2.6's chains store it as it
 * comes (D35). It is an estimate. For the island simplified in one piece it is far under the truth at the fine end
 * (the half-size level reports 0.2 cm and is off by 4.7), and E2.8 compares two ways of simplifying one island. So
 * both are held to one measure, this one: the plain chain's levels (`plain-chain.ts`) and the groups of the cluster
 * hierarchy (`cluster-hierarchy.ts`).
 *
 * What is measured. For a vertex of the island, the distance to the nearest point of the surface; the answer is the
 * largest over the vertices. The surfaces measured here are all made of the island's own vertices, so a vertex the
 * surface still uses is at no distance, and the vertices it dropped are where it is off.
 *
 * Which vertices, and that is the difference between the two rulers:
 *
 *   - `createHeightfieldRuler` measures a surface that stands for the whole island, a level of the chain or a cut:
 *     every vertex counts. One that nothing passes over (the surface's rim has pulled back from it) is measured to
 *     the nearest triangle wherever that is. None of the island's chain or of its cuts has such a vertex; the case
 *     is kept because a ruler that skipped them would report a missing shore as no error at all.
 *   - `createPatchRuler` measures a patch, a cluster of the hierarchy: only the vertices the patch passes over
 *     count, its border included, and only against the patch's own triangles. A patch has neighbors, and the ground
 *     beyond its border is theirs to answer for.
 *
 * How. The island is a heightfield on a square grid, which makes two shortcuts possible:
 *
 *   1. Lay every triangle of the surface over the grid and note how far above or below each vertex it passes. That
 *      vertical gap is never less than the distance (on a slope the nearest point is nearer than the point straight
 *      up), so it is an upper bound for every vertex at once, at the price of drawing the surface once. A vertex's
 *      place on the grid is two whole numbers, so "under this triangle" is decided without rounding: a vertex on an
 *      edge two triangles share is under both, whichever patches they belong to.
 *   2. Work out the distance itself only where it can matter: for the vertex with the largest bound, then the next,
 *      until no bound left is above the largest distance found. On the island that is a few dozen vertices of a
 *      quarter of a million. Each costs one pass over the surface's triangles, skipping those too far away across
 *      the ground to be nearer than the gap.
 *
 * What neither sees. Only vertices are measured. Between them the island's own triangles are flat, and a simplified
 * surface can differ there without differing at any vertex: a cell whose diagonal was turned agrees at all four
 * corners and not in the middle. So an error measured here is a bound at the island's vertices and no further. How
 * much lies between them was measured on the island with a grid twice as fine (the vertices, the middles of the
 * edges and of the cells), as the gap straight up or down: up to 22% more under the four finest levels of a chain
 * and 2% at most under the rest; 27% more under level 1 of the hierarchy and 3% at most under the levels above it,
 * where a grid four times as fine finds 4% at most. So a cut that keeps to its allowance at every vertex can be
 * over it between them. Of the exhibit's two views on a phone, measured on the finer grid, the one from the ground
 * is off by 0.30 px for a quarter of a pixel allowed and by 0.53 for a half, the one from above by 0.29 for a
 * quarter, and neither is over from one pixel up. Both sides of the exhibit's comparison are measured at the
 * vertices, so neither gains by it.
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
 * What `layOver` finds under one triangle: `count` vertices, each with how far above or below it the triangle
 * passes. A ruler keeps one list and writes over it for every triangle; it grows to the largest triangle seen.
 */
interface Hits {
    vertices: Uint32Array
    gapsM: Float64Array
    count: number
}

function createHits(): Hits {
    return { vertices: new Uint32Array(64), gapsM: new Float64Array(64), count: 0 }
}

/**
 * Step 1, for one triangle: lay it over the grid. Fills `hits` with every vertex the triangle passes over, its
 * edges and corners included.
 */
function layOver(positions: Float32Array, side: number, a: number, b: number, c: number, hits: Hits): void {
    hits.count = 0
    const ai = a % side
    const aj = (a - ai) / side
    const bi = b % side
    const bj = (b - bi) / side
    const ci = c % side
    const cj = (c - ci) / side
    // Twice the triangle's area on the grid. Negative for one seen from below, and 0 for three vertices in a row,
    // which the simplifier does make: a triangle standing on edge, with nothing under it. The vertices along it
    // are under the triangles on either side of it, whose edges they are on.
    const area = (bi - ai) * (cj - aj) - (ci - ai) * (bj - aj)
    if (area === 0) {
        return
    }
    const sign = Math.sign(area)
    const twiceArea = sign * area
    // What a corner's share changes by from one column to the next.
    const stepA = sign * (bj - cj)
    const stepB = sign * (cj - aj)
    const ya = positions[a * 3 + 1] ?? 0
    const yb = positions[b * 3 + 1] ?? 0
    const yc = positions[c * 3 + 1] ?? 0
    const firstI = Math.min(ai, bi, ci)
    const lastI = Math.max(ai, bi, ci)
    const firstJ = Math.min(aj, bj, cj)
    const lastJ = Math.max(aj, bj, cj)
    // Room for every grid point of the rectangle round the triangle.
    const room = (lastI - firstI + 1) * (lastJ - firstJ + 1)
    if (room > hits.vertices.length) {
        hits.vertices = new Uint32Array(room * 2)
        hits.gapsM = new Float64Array(room * 2)
    }
    const { vertices, gapsM } = hits
    let count = 0
    for (let j = firstJ; j <= lastJ; j++) {
        // The share each corner has in grid point (i, j), times the area: all three at least 0 inside the triangle
        // and on its edges.
        let wa = sign * ((bi - firstI) * (cj - j) - (ci - firstI) * (bj - j))
        let wb = sign * ((ci - firstI) * (aj - j) - (ai - firstI) * (cj - j))
        for (let i = firstI; i <= lastI; i++) {
            const wc = twiceArea - wa - wb
            if (wa >= 0 && wb >= 0 && wc >= 0) {
                const v = j * side + i
                const surfaceY = (wa * ya + wb * yb + wc * yc) / twiceArea
                vertices[count] = v
                gapsM[count] = Math.abs(surfaceY - (positions[v * 3 + 1] ?? 0))
                count += 1
            }
            wa += stepA
            wb += stepB
        }
    }
    hits.count = count
}

/**
 * Step 2, for one vertex: its distance to the nearest point of the triangles. `reachM` is a distance the answer is
 * known not to exceed, the vertex's gap: the nearest point is no further away than the point straight above or
 * below, so no further across the ground either. Infinity tries every triangle.
 */
function distanceM(positions: Float32Array, indices: Uint32Array, v: number, reachM: number): number {
    const x = positions[v * 3] ?? 0
    const y = positions[v * 3 + 1] ?? 0
    const z = positions[v * 3 + 2] ?? 0
    let nearestM = Infinity
    for (let t = 0; t < indices.length; t += 3) {
        const a = (indices[t] ?? 0) * 3
        const b = (indices[t + 1] ?? 0) * 3
        const c = (indices[t + 2] ?? 0) * 3
        const ax = positions[a] ?? 0
        const bx = positions[b] ?? 0
        const cx = positions[c] ?? 0
        if (Math.max(ax, bx, cx) < x - reachM || Math.min(ax, bx, cx) > x + reachM) {
            continue
        }
        const az = positions[a + 2] ?? 0
        const bz = positions[b + 2] ?? 0
        const cz = positions[c + 2] ?? 0
        if (Math.max(az, bz, cz) < z - reachM || Math.min(az, bz, cz) > z + reachM) {
            continue
        }
        const ay = positions[a + 1] ?? 0
        const by = positions[b + 1] ?? 0
        const cy = positions[c + 1] ?? 0
        nearestM = Math.min(nearestM, pointTriangleDistance(x, y, z, ax, ay, az, bx, by, bz, cx, cy, cz))
    }
    return nearestM
}

/**
 * A ruler over a heightfield: `positions` are the vertices of a square grid, row by row, as `islandMesh` makes them.
 *
 * The function it returns measures one surface that stands for the whole island, given as triangles over those
 * vertices: the largest distance from any vertex to the surface, in meters. With `weights`, one per vertex, it is
 * the largest of distance times weight: pixels per radian over a vertex's distance from an eye makes that the
 * largest error on that eye's screen, in pixels.
 */
export function createHeightfieldRuler(
    positions: Float32Array,
): (indices: Uint32Array, weights?: Float32Array | Float64Array) => number {
    const side = gridSide(positions)
    const count = side * side
    const hits = createHits()
    /** Per vertex: how far above or below it the surface passes. Infinity where it does not. */
    const gapsM = new Float64Array(count)
    /** Per vertex: the most it can count for. Its gap times its weight, until its distance has been worked out. */
    const bounds = new Float64Array(count)

    return (indices, weights) => {
        gapsM.fill(Infinity)
        // A vertex the surface uses is on it.
        for (const v of indices) {
            gapsM[v] = 0
        }
        for (let t = 0; t < indices.length; t += 3) {
            layOver(positions, side, indices[t] ?? 0, indices[t + 1] ?? 0, indices[t + 2] ?? 0, hits)
            for (let k = 0; k < hits.count; k++) {
                const v = hits.vertices[k] ?? 0
                // The smallest, where a folded surface passes over a vertex more than once.
                gapsM[v] = Math.min(gapsM[v] ?? 0, hits.gapsM[k] ?? 0)
            }
        }
        for (let v = 0; v < count; v++) {
            const weight = weights === undefined ? 1 : (weights[v] ?? 0)
            // A weight of 0 leaves a vertex out, whatever its gap (and Infinity times 0 is not a number).
            bounds[v] = weight === 0 ? 0 : (gapsM[v] ?? 0) * weight
        }
        let largest = 0
        for (;;) {
            // The vertex that could still count for most.
            let next = -1
            let most = largest
            for (let v = 0; v < count; v++) {
                const bound = bounds[v] ?? 0
                if (bound > most) {
                    most = bound
                    next = v
                }
            }
            if (next === -1) {
                return largest
            }
            // Infinity for a vertex nothing passes over: every triangle is tried.
            const awayM = distanceM(positions, indices, next, gapsM[next] ?? Infinity)
            const exact = awayM * (weights === undefined ? 1 : (weights[next] ?? 0))
            // No longer a bound, so it is never picked again: it is at most the largest, from here on.
            bounds[next] = exact
            largest = Math.max(largest, exact)
        }
    }
}

/** What a patch ruler finds under one patch. */
export interface PatchMeasure {
    /**
     * The largest distance, in meters, from a vertex the patch passes over to the patch itself; or the `atLeastM`
     * that was asked with, if no vertex is further off than that.
     */
    readonly errorM: number
    /** How far the furthest vertex the patch passes over is from the point that was asked with, in meters. */
    readonly reachM: number
}

/**
 * Measures one patch. `atLeastM` is an error already known, 0 for none: a caller that only wants to know whether
 * this patch is worse passes it in, and most vertices are then never looked at twice. `x`, `y`, `z` is the point
 * the reach is measured from.
 */
export type PatchRuler = (indices: Uint32Array, atLeastM: number, x: number, y: number, z: number) => PatchMeasure

/**
 * A ruler for a patch of the same heightfield: a few triangles over its vertices, with other patches round them.
 *
 * Only the vertices the patch passes over are measured, those on its border included, and each against the patch's
 * own triangles and no others. That is the question a cluster of the hierarchy has to answer: when it is drawn, its
 * triangles are what stands over those vertices, whatever is drawn next to it. The nearest point of a neighbor may
 * be nearer, and the neighbor may not be drawn.
 *
 * The same pass over the grid also finds how far those vertices reach from a point, which is what a sphere that
 * has to hold them needs to know.
 *
 * Nothing here is the size of the grid: a patch costs what its own triangles cover.
 */
export function createPatchRuler(positions: Float32Array): PatchRuler {
    const side = gridSide(positions)
    const hits = createHits()
    // The vertices that can still count, each with the gap that bounds it. Emptied for every patch.
    const candidates: number[] = []
    const boundsM: number[] = []

    return (indices, atLeastM, x, y, z) => {
        candidates.length = 0
        boundsM.length = 0
        let reachSquared = 0
        for (let t = 0; t < indices.length; t += 3) {
            layOver(positions, side, indices[t] ?? 0, indices[t + 1] ?? 0, indices[t + 2] ?? 0, hits)
            for (let k = 0; k < hits.count; k++) {
                const v = hits.vertices[k] ?? 0
                const dx = (positions[v * 3] ?? 0) - x
                const dy = (positions[v * 3 + 1] ?? 0) - y
                const dz = (positions[v * 3 + 2] ?? 0) - z
                reachSquared = Math.max(reachSquared, dx * dx + dy * dy + dz * dz)
                const gapM = hits.gapsM[k] ?? 0
                if (gapM > atLeastM) {
                    candidates.push(v)
                    boundsM.push(gapM)
                }
            }
        }
        let errorM = atLeastM
        for (;;) {
            // The vertex that could still be furthest off. One on an edge is here once for each triangle it is
            // under, which costs a second look and changes nothing.
            let next = -1
            let mostM = errorM
            for (let k = 0; k < boundsM.length; k++) {
                const boundM = boundsM[k] ?? 0
                if (boundM > mostM) {
                    mostM = boundM
                    next = k
                }
            }
            if (next === -1) {
                return { errorM, reachM: Math.sqrt(reachSquared) }
            }
            errorM = Math.max(errorM, distanceM(positions, indices, candidates[next] ?? 0, mostM))
            // No longer a bound, so it is never picked again.
            boundsM[next] = 0
        }
    }
}
