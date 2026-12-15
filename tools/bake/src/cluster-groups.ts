/**
 * The bookkeeping under the cluster hierarchy (`cluster-hierarchy.ts`, which is the page to read first): which
 * clusters touch, which of them make a group, a group's triangles as one small mesh for the simplifier, and the
 * check on what the simplifier gives back.
 *
 * Everything here is counted on edges, an edge being two vertex indices. That is exact: no level ever makes a
 * vertex, so two triangles meet along an edge exactly when they name the same two indices.
 *
 * Nothing here depends on an order that is not fixed. Where a `Map` is walked, the result does not depend on the
 * order it is walked in: ties are broken by size and then by index.
 */

/** Calls `visit` with the two ends of every triangle's three edges. */
function forEachEdge(indices: Uint32Array, visit: (a: number, b: number) => void): void {
    for (let t = 0; t < indices.length; t += 3) {
        const a = indices[t] ?? 0
        const b = indices[t + 1] ?? 0
        const c = indices[t + 2] ?? 0
        visit(a, b)
        visit(b, c)
        visit(c, a)
    }
}

/**
 * A set of edges, each with the number of the cluster that claimed it first. One open-addressing table, made once
 * for the whole mesh and emptied in constant time for each level. A `Map` keyed by edge does the same job three
 * times slower: 380 ms against 130 ms for the 787,456 edges of the island's level 0, and every level needs them.
 */
export class EdgeTable {
    readonly #lo: Uint32Array
    readonly #hi: Uint32Array
    readonly #owner: Int32Array
    /** A slot is in use when its stamp is the current generation, so `clear` only has to start a new one. */
    readonly #stamp: Uint32Array
    readonly #mask: number
    #generation = 1

    /** Room for every edge of a mesh of `triangles` triangles, even if no two of them shared one. */
    constructor(triangles: number) {
        let size = 1024
        while (size <= triangles * 3) {
            size *= 2
        }
        this.#lo = new Uint32Array(size)
        this.#hi = new Uint32Array(size)
        this.#owner = new Int32Array(size)
        this.#stamp = new Uint32Array(size)
        this.#mask = size - 1
    }

    clear(): void {
        this.#generation += 1
    }

    has(a: number, b: number): boolean {
        return this.#stamp[this.#find(a, b)] === this.#generation
    }

    /** Whoever claimed edge (a, b) first: `owner` itself if nobody had. */
    claim(a: number, b: number, owner: number): number {
        const at = this.#find(a, b)
        if (this.#stamp[at] !== this.#generation) {
            this.#stamp[at] = this.#generation
            this.#lo[at] = Math.min(a, b)
            this.#hi[at] = Math.max(a, b)
            this.#owner[at] = owner
        }
        return this.#owner[at] ?? owner
    }

    /** The slot edge (a, b) is in, or the empty one where it would go. */
    #find(a: number, b: number): number {
        const lo = Math.min(a, b)
        const hi = Math.max(a, b)
        let at = (Math.imul(lo, 0x9e3779b1) ^ Math.imul(hi, 0x85ebca6b)) & this.#mask
        while (this.#stamp[at] === this.#generation && (this.#lo[at] !== lo || this.#hi[at] !== hi)) {
            at = (at + 1) & this.#mask
        }
        return at
    }
}

/**
 * Sort the clusters of one level into groups of neighbors, about `size` to a group. Two clusters are neighbors
 * when they share an edge, and the more edges they share the more they belong together: a group with a short
 * border has few locked vertices, and the simplifier has room to work.
 *
 * Greedy: every cluster starts as a group of one; the smallest group joins the neighbor it shares most edges with,
 * while the two together are within `size`, until nothing joins. Then any group still under `min` may join a
 * neighbor up to `max`: a small group is mostly border.
 *
 * `edges` is emptied and left holding every edge of the level. The groups come back in a fixed order, by their
 * first cluster.
 */
export function groupNeighbors<T extends { readonly corners: Uint32Array }>(
    clusters: readonly T[],
    edges: EdgeTable,
    size: number,
    min: number,
    max: number,
): T[][] {
    // shared[g]: each neighbor of group g, and how many edges the two share.
    const shared = clusters.map(() => new Map<number, number>())
    const add = (g: number, h: number, count: number): void => {
        const of = shared[g]
        of?.set(h, (of.get(h) ?? 0) + count)
    }
    edges.clear()
    clusters.forEach((cluster, c) => {
        forEachEdge(cluster.corners, (a, b) => {
            const first = edges.claim(a, b, c)
            if (first !== c) {
                add(c, first, 1)
                add(first, c, 1)
            }
        })
    })
    // members[g] is empty once g has joined another group.
    const members = clusters.map((_, c) => [c])
    const sizeOf = (g: number): number => members[g]?.length ?? 0

    const join = (g: number, h: number): void => {
        for (const [k, count] of shared[h] ?? []) {
            if (k !== g) {
                add(g, k, count)
                add(k, g, count)
            }
            shared[k]?.delete(h)
        }
        shared[h]?.clear()
        members[g]?.push(...(members[h] ?? []))
        members[h] = []
    }
    /** Each group under `below`, smallest first, joins its best neighbor if the two fit in `limit`. */
    const round = (limit: number, below: number): boolean => {
        const small = members.flatMap((group, g) => (group.length > 0 && group.length < below ? [g] : []))
        small.sort((g, h) => sizeOf(g) - sizeOf(h) || g - h)
        let joined = false
        for (const g of small) {
            if (sizeOf(g) === 0 || sizeOf(g) >= below) {
                continue
            }
            let best = -1
            let bestCount = 0
            for (const [h, count] of shared[g] ?? []) {
                const better =
                    count > bestCount ||
                    (count === bestCount && (sizeOf(h) < sizeOf(best) || (sizeOf(h) === sizeOf(best) && h < best)))
                if (sizeOf(g) + sizeOf(h) <= limit && better) {
                    best = h
                    bestCount = count
                }
            }
            if (best !== -1) {
                join(g, best)
                joined = true
            }
        }
        return joined
    }
    let joining = true
    while (joining) {
        joining = round(size, size)
    }
    joining = true
    while (joining) {
        joining = round(max, min)
    }
    return members
        .filter((group) => group.length > 0)
        .map((group) => group.toSorted((a, b) => a - b))
        .toSorted((a, b) => (a[0] ?? 0) - (b[0] ?? 0))
        .map((group) => group.flatMap((c) => clusters[c] ?? []))
}

/** A group's triangles as one small mesh of their own, which is what the simplifier and the clusterizer are given. */
export interface MergedGroup {
    /** Three per triangle, into the group's own vertices. */
    readonly indices: Uint32Array
    readonly positions: Float32Array
    /** Each of the group's vertices, as an index into the whole mesh. */
    readonly toMesh: Uint32Array
}

/**
 * Returns the function that merges clusters into a `MergedGroup`. The vertices are compacted to the group because
 * meshoptimizer's wrappers copy the whole position buffer into WebAssembly on every call, and there are thousands of
 * calls: with the mesh's own 263,169 vertices each time, the copying would be most of the bake.
 */
export function createGroupMerger(positions: Float32Array): (members: readonly Uint32Array[]) => MergedGroup {
    // Each mesh vertex's number in the group being merged, or -1; put back to -1 before returning.
    const localOf = new Int32Array(positions.length / 3).fill(-1)
    return (members) => {
        const indices = new Uint32Array(members.reduce((sum, corners) => sum + corners.length, 0))
        const toMesh: number[] = []
        let at = 0
        for (const corners of members) {
            for (const v of corners) {
                if (localOf[v] === -1) {
                    localOf[v] = toMesh.length
                    toMesh.push(v)
                }
                indices[at++] = localOf[v] ?? 0
            }
        }
        const local = new Float32Array(toMesh.length * 3)
        toMesh.forEach((v, l) => {
            local.set(positions.subarray(v * 3, v * 3 + 3), l * 3)
            localOf[v] = -1
        })
        return { indices, positions: local, toMesh: new Uint32Array(toMesh) }
    }
}

/**
 * The first half of the fold guard. Now and then the simplifier returns two triangles on the same three vertices,
 * back to back: a flap, left where it flattened a spike. A flap is surface with no area, and each of its edges
 * carries two triangles too many. Both triangles go; what is left is closed along the same edges as before.
 */
export function withoutFlaps(indices: Uint32Array, vertexCount: number): Uint32Array {
    const seen = new Map<number, number>()
    const flaps = new Set<number>()
    for (let t = 0; t < indices.length; t += 3) {
        const a = indices[t] ?? 0
        const b = indices[t + 1] ?? 0
        const c = indices[t + 2] ?? 0
        // The three indices in rising order, as one number: the same for a triangle and its twin.
        const lo = Math.min(a, b, c)
        const hi = Math.max(a, b, c)
        const key = (lo * vertexCount + (a + b + c - lo - hi)) * vertexCount + hi
        const twin = seen.get(key)
        if (twin === undefined) {
            seen.set(key, t)
        } else {
            flaps.add(twin).add(t)
            seen.delete(key)
        }
    }
    if (flaps.size === 0) {
        return indices
    }
    const kept = new Uint32Array(indices.length - flaps.size * 3)
    let at = 0
    for (let t = 0; t < indices.length; t += 3) {
        if (!flaps.has(t)) {
            kept.set(indices.subarray(t, t + 3), at)
            at += 3
        }
    }
    return kept
}

/**
 * The second half of the fold guard: would this group's simplified triangles lie on top of the surface round it?
 *
 * Locking a group's border keeps its vertices where they are, and says nothing about new edges between them. The
 * simplifier may join two locked vertices with an edge the group did not have, a chord across one of its corners.
 * If a neighboring group has that edge already, or its own result makes the same chord, both groups have triangles
 * on it and the surface is folded there: one edge, four triangles. So a result is refused when
 *
 *   - any of its edges carries more than two triangles,
 *   - it puts more triangles on an edge of its border than the group had there, or
 *   - it makes a chord that the level, or a result accepted before it, already has.
 *
 * `simplified` is the group's triangles after simplifying, `lock` marks its border vertices, and `edges` holds every
 * edge of the level. When the result is accepted its chords are added to `edges`, so that no later group of the
 * level makes them again. Tested on five models in the spike (D89), not proven.
 */
export function folds(group: MergedGroup, simplified: Uint32Array, lock: Uint8Array, edges: EdgeTable): boolean {
    const n = lock.length
    const key = (a: number, b: number): number => Math.min(a, b) * n + Math.max(a, b)
    const count = (indices: Uint32Array): Map<number, number> => {
        const uses = new Map<number, number>()
        forEachEdge(indices, (a, b) => {
            uses.set(key(a, b), (uses.get(key(a, b)) ?? 0) + 1)
        })
        return uses
    }
    const had = count(group.indices)
    const chords: [number, number][] = []
    for (const [edge, uses] of count(simplified)) {
        const a = Math.floor(edge / n)
        const b = edge % n
        const onBorder = lock[a] === 1 && lock[b] === 1
        const usedBefore = had.get(edge) ?? 0
        const ends: [number, number] = [group.toMesh[a] ?? 0, group.toMesh[b] ?? 0]
        const isChord = onBorder && usedBefore === 0
        if (uses > 2 || (onBorder && !isChord && uses > usedBefore) || (isChord && edges.has(...ends))) {
            return true
        }
        if (isChord) {
            chords.push(ends)
        }
    }
    for (const [a, b] of chords) {
        // Nobody's edge (-1): it is in the table only to be found.
        edges.claim(a, b, -1)
    }
    return false
}
