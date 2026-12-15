/**
 * A ruler for E2.8's island: how far a simplified surface is from the island it was made from, in meters, measured
 * and not taken from the simplifier (D89).
 *
 * Why measure. meshoptimizer returns an error figure with every simplification, and E2.6's chains store it as it
 * comes (D35). It is an estimate. For the island simplified in one piece it is far under the truth at the fine end
 * (the half-size level reports 0.2 cm and is off by 4.7), and E2.8 compares two ways of simplifying one island, so
 * both are held to one ruler: this one.
 *
 * What it measures. For every vertex of the island, the distance to the nearest point of the surface. The answer is
 * the largest. The surfaces measured here are all made of the island's own vertices, so a vertex the surface still
 * uses is at no distance, and the vertices it dropped are where it is off.
 *
 * How. The island is a heightfield on a square grid, which makes two shortcuts possible:
 *
 *   1. Lay every triangle of the surface over the grid and note how far above or below each vertex it passes. That
 *      vertical gap is never less than the distance (on a slope the nearest point is nearer than the point straight
 *      up), so it is an upper bound for every vertex at once, at the price of drawing the surface once. A vertex's
 *      place on the grid is two whole numbers, so "inside this triangle" is decided without rounding.
 *   2. Work out the distance itself only where it can matter: for the vertex with the largest bound, then the next,
 *      until no bound left is above the largest distance found. On the island that is a few dozen vertices of a
 *      quarter of a million. Each costs one pass over the surface's triangles, skipping those too far away across
 *      the ground to be nearer than the gap.
 *
 * A vertex nothing passes over (the surface's rim has pulled back from it) has no gap and so no bound: its distance
 * is found by trying every triangle. None of the island's chain or of its cuts has such a vertex; the case is kept
 * because a ruler that silently skipped them would report a missing shore as no error at all.
 *
 * What it does not see. Only vertices are measured. Between them the island's own triangles are flat, and a
 * simplified surface can differ there without differing at any vertex: a cell whose diagonal was turned agrees at
 * all four corners and not in the middle. On the island a grid twice as fine (the vertices, the middles of the edges
 * and of the cells) finds up to 22% more gap under the four finest levels of a chain and 2% at most under the rest,
 * and under a cut seen from the ground an eighth more in view at a pixel allowed. Both sides of the exhibit's
 * comparison are measured at the vertices, so neither gains by it.
 */
import { pointTriangleDistance } from './distance.ts'

/**
 * A ruler over a heightfield: `positions` are the vertices of a square grid, row by row, as `islandMesh` makes them.
 *
 * The function it returns measures one surface, given as triangles over those vertices: the largest distance from
 * any vertex to the surface, in meters. With `weights`, one per vertex, it is the largest of distance times weight:
 * pixels per radian over a vertex's distance from an eye makes that the largest error on that eye's screen, in
 * pixels.
 */
export function createHeightfieldRuler(
    positions: Float32Array,
): (indices: Uint32Array, weights?: Float32Array) => number {
    const count = positions.length / 3
    const side = Math.round(Math.sqrt(count))
    if (side * side !== count) {
        throw new Error(`${count} vertices are not a square grid`)
    }
    /** Per vertex: how far above or below it the surface passes. Infinity where it does not. */
    const gapsM = new Float64Array(count)
    /** Per vertex: the most it can count for. Its gap times its weight, until its distance has been worked out. */
    const bounds = new Float64Array(count)

    /** Step 1: every vertex's gap to the surface. */
    function layOver(indices: Uint32Array): void {
        gapsM.fill(Infinity)
        for (let t = 0; t < indices.length; t += 3) {
            const a = indices[t] ?? 0
            const b = indices[t + 1] ?? 0
            const c = indices[t + 2] ?? 0
            // A vertex the surface uses is on it.
            gapsM[a] = 0
            gapsM[b] = 0
            gapsM[c] = 0
            const ai = a % side
            const aj = (a - ai) / side
            const bi = b % side
            const bj = (b - bi) / side
            const ci = c % side
            const cj = (c - ci) / side
            // Twice the triangle's area on the grid. Negative for one seen from below, and 0 for three vertices in
            // a row, which the simplifier does make: a triangle standing on edge, with nothing under it.
            const area = (bi - ai) * (cj - aj) - (ci - ai) * (bj - aj)
            if (area === 0) {
                continue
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
            const lastJ = Math.max(aj, bj, cj)
            for (let j = Math.min(aj, bj, cj); j <= lastJ; j++) {
                // The share each corner has in grid point (i, j), times the area: all three at least 0 inside the
                // triangle and on its edges.
                let wa = sign * ((bi - firstI) * (cj - j) - (ci - firstI) * (bj - j))
                let wb = sign * ((ci - firstI) * (aj - j) - (ai - firstI) * (cj - j))
                for (let i = firstI; i <= lastI; i++) {
                    const wc = twiceArea - wa - wb
                    if (wa >= 0 && wb >= 0 && wc >= 0) {
                        const v = j * side + i
                        const surfaceY = (wa * ya + wb * yb + wc * yc) / twiceArea
                        const gapM = Math.abs(surfaceY - (positions[v * 3 + 1] ?? 0))
                        // The smallest, where a folded surface passes over a vertex more than once.
                        gapsM[v] = Math.min(gapsM[v] ?? 0, gapM)
                    }
                    wa += stepA
                    wb += stepB
                }
            }
        }
    }

    /** Step 2, for one vertex: its distance to the nearest point of the surface. */
    function distanceM(indices: Uint32Array, v: number): number {
        const x = positions[v * 3] ?? 0
        const y = positions[v * 3 + 1] ?? 0
        const z = positions[v * 3 + 2] ?? 0
        // The nearest point is no further away than the point straight above or below, so no further across the
        // ground either. Infinity for a vertex nothing passes over: every triangle is tried.
        const reachM = gapsM[v] ?? Infinity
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

    return (indices, weights) => {
        layOver(indices)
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
            const exact = distanceM(indices, next) * (weights === undefined ? 1 : (weights[next] ?? 0))
            // No longer a bound, so it is never picked again: it is at most the largest, from here on.
            bounds[next] = exact
            largest = Math.max(largest, exact)
        }
    }
}
