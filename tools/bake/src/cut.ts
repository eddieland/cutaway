/**
 * E2.8 Near and Far's baked file: the island (`island.ts`) and the hierarchy of clusters over it
 * (`cluster-hierarchy.ts`).
 *
 * Files, beside the other baked assets:
 *   cut.json               the manifest: counts, the lengths of the runs, each level's clusters and error, and
 *                          the same island as a plain LOD chain, a table of triangles and error that the exhibit
 *                          compares itself with (`plain-chain.ts`). The chain's geometry is not kept. Both sets of
 *                          errors are measured against the island, with one ruler (`heightfield-error.ts`).
 *   cut-<hash>/island.bin  five runs end to end, stored as one gzip stream:
 *                          positions three f32 per vertex, in meters; every level indexes them
 *                          clusters  four u32 each: vertex offset, triangle byte offset, level, triangle count
 *                          bounds    twenty f32 each: cull sphere, normal cone, own sphere, parent sphere, then
 *                                    own error, parent error, level, parent level
 *                          vertices  u32 each: the clusters' vertices, as indices into the positions
 *                          triangles three u8 each: a cluster's triangles, as indices into its vertices; the run
 *                                    padded to a multiple of four bytes so the GPU can read it as u32 words
 *
 * Why the bake compresses. The runs are 10.6 MB, five times E2.7's moon at one cluster size, and the host sends a
 * binary file as it is stored (D46). gzip takes more than half of it away, and a browser inflates gzip itself, with
 * `DecompressionStream`: no decompressor is added to the app. The file's name does not end in .gz, so that no server
 * answers with a `Content-Encoding` and has the browser inflate it once already.
 *
 * The directory is named after a hash of the runs before they are compressed: the name should follow the content,
 * not the version of zlib that packed it.
 */
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'

import type { CutManifest } from '@cutaway/core'

import { MAX_TRIANGLES, buildClusterHierarchy } from './cluster-hierarchy.ts'
import { ISLAND_CELLS, ISLAND_CELL_M, islandMesh } from './island.ts'
import { bakePlainChain } from './plain-chain.ts'

const CUT_FILE = 'island.bin'
/** zlib's most thorough setting. The island is baked once a build and downloaded by every visitor. */
const GZIP_LEVEL = 9

/** The file of the bake, by name, and the manifest that describes it. `cells` is the island's size, for tests. */
export async function bakeCut(
    cells = ISLAND_CELLS,
): Promise<{ manifest: CutManifest; files: Map<string, Uint8Array> }> {
    const mesh = islandMesh(cells)
    const hierarchy = await buildClusterHierarchy(mesh)
    const runs = [mesh.positions, hierarchy.clusters, hierarchy.bounds, hierarchy.vertices, hierarchy.triangles].map(
        (run) => new Uint8Array(run.buffer, run.byteOffset, run.byteLength),
    )
    const bytes = new Uint8Array(runs.reduce((sum, run) => sum + run.length, 0))
    let at = 0
    for (const run of runs) {
        bytes.set(run, at)
        at += run.length
    }
    const wire = gzipSync(bytes, { level: GZIP_LEVEL })
    const manifest: CutManifest = {
        version: 1,
        dir: `cut-${createHash('sha256').update(bytes).digest('hex').slice(0, 8)}/`,
        file: CUT_FILE,
        encoding: 'gzip',
        sizeM: cells * ISLAND_CELL_M,
        vertexCount: mesh.positions.length / 3,
        triangleCount: mesh.indices.length / 3,
        clusterCount: hierarchy.clusterCount,
        maxTriangles: MAX_TRIANGLES,
        vertexRefs: hierarchy.vertices.length,
        triangleBytes: hierarchy.triangles.length,
        bytes: bytes.length,
        wireBytes: wire.length,
        levels: hierarchy.levels,
        chain: await bakePlainChain(mesh),
    }
    return { manifest, files: new Map([[CUT_FILE, wire]]) }
}
