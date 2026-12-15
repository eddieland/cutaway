/**
 * The proof that what was chosen is one surface: a count of its open edges. Not the rule (technique.ts), but what
 * the rule's claim, "no crack", is held to: by the tests in Node, and by the self-check on the lists the GPU
 * filled, read back (index.ts).
 *
 * The tests are in technique.test.ts, on the cuts the rule makes there.
 */
import {
    CUT_CLUSTER_STRIDE,
    CUT_CLUSTER_TRIANGLES,
    CUT_CLUSTER_TRIANGLE_OFFSET,
    CUT_CLUSTER_VERTEX_OFFSET,
} from '@cutaway/core'
import type { CutIsland } from '@cutaway/core'

/**
 * How many edges of a set of clusters have a triangle on one side only, the island's rim not counted. 0 means the
 * clusters make one closed surface; an open edge is the lip of a hole, or of a patch drawn at two levels at once.
 * `cut` lists the clusters, in any order: every cluster that was chosen, drawn or culled. `side` is the island's
 * cells along an edge: its vertices are a square grid, `side + 1` each way, row by row.
 *
 * No level ever makes a vertex, so an edge is known by the two vertices it joins, whatever levels the triangles
 * on either side of it come from. Each edge gets a slot in a table, found by hashing those two numbers, and the
 * slot counts the triangles that use it.
 *
 * This is for a self-check and for when a switch changes, not for every frame: it allocates the table.
 */
export function openEdges(island: CutIsland, side: number, cut: Uint32Array): number {
    const { clusters, vertices, triangleWords } = island
    let triangles = 0
    for (const cluster of cut) {
        triangles += clusters[cluster * CUT_CLUSTER_STRIDE + CUT_CLUSTER_TRIANGLES] ?? 0
    }
    // Three edges a triangle at most, and a table that is never more than three quarters full.
    let slots = 1024
    while (slots < triangles * 4) {
        slots *= 2
    }
    const low = new Uint32Array(slots)
    const high = new Uint32Array(slots)
    const uses = new Uint8Array(slots)
    const corner = [0, 0, 0]
    for (const cluster of cut) {
        const c = cluster * CUT_CLUSTER_STRIDE
        const firstVertex = clusters[c + CUT_CLUSTER_VERTEX_OFFSET] ?? 0
        const firstByte = clusters[c + CUT_CLUSTER_TRIANGLE_OFFSET] ?? 0
        const count = clusters[c + CUT_CLUSTER_TRIANGLES] ?? 0
        for (let t = 0; t < count; t++) {
            // A corner is one byte, four bytes to a word: which of the cluster's own vertices it is.
            for (let k = 0; k < 3; k++) {
                const byte = firstByte + t * 3 + k
                const local = ((triangleWords[byte >> 2] ?? 0) >>> ((byte & 3) * 8)) & 255
                corner[k] = vertices[firstVertex + local] ?? 0
            }
            for (let k = 0; k < 3; k++) {
                const from = corner[k] ?? 0
                const to = corner[(k + 1) % 3] ?? 0
                const a = Math.min(from, to)
                const b = Math.max(from, to)
                // Start at the edge's hash and walk on past slots that other edges hold.
                let slot = (Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca6b)) & (slots - 1)
                while ((uses[slot] ?? 0) > 0 && (low[slot] !== a || high[slot] !== b)) {
                    slot = (slot + 1) & (slots - 1)
                }
                low[slot] = a
                high[slot] = b
                // Twice or more is all the same here.
                uses[slot] = Math.min(2, (uses[slot] ?? 0) + 1)
            }
        }
    }
    const row = side + 1
    const onRim = (vertex: number): boolean => {
        const i = vertex % row
        const j = Math.floor(vertex / row)
        return i === 0 || j === 0 || i === side || j === side
    }
    let open = 0
    for (let slot = 0; slot < slots; slot++) {
        // An edge with one triangle is the island's rim when both its ends are on the rim; anywhere else it is open.
        if (uses[slot] === 1 && !(onRim(low[slot] ?? 0) && onRim(high[slot] ?? 0))) {
            open += 1
        }
    }
    return open
}
