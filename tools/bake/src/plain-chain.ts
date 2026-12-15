/**
 * E2.8 Near and Far's baseline: the island as a plain LOD chain, in numbers only (D89).
 *
 * The exhibit draws the island from a hierarchy of clusters (`cluster-hierarchy.ts`) and has to say what that buys.
 * The fair thing to compare it with is what E2.6 would do with the same island: simplify it in one piece to a half,
 * a quarter, an eighth and so on, and draw the whole mesh at the coarsest level whose error is within the allowed
 * pixels at the nearest ground. Counting that needs no geometry, only each level's triangles and error. So that
 * table is all this makes: the manifest carries it, and the exhibit feeds it to core's `pickLevel`.
 *
 * Each level's error is measured (`heightfield-error.ts`): no point of the island's ground, at a vertex or between
 * vertices, is further than that from the level's surface. The simplifier's own figure is not used at all. Summed
 * along the chain it is 25 times under the measured error at half the triangles and 3 times under at an eighth, and
 * nearly twice over it at the coarse end.
 *
 * Three choices, each made so that the baseline is as good as a careful bake would make it:
 *
 *   - Every level is made from the one before. D35 made each from the original, because it stored the simplifier's
 *     figure and those figures add up along a chain. A measured error does not care how the level was made, and on
 *     the island the chained levels are the better ones where the comparison is decided: from an eighth of the
 *     triangles down they are off by 7% to 37% less than the same sizes made from the original (22 cm against 30
 *     at 4,095 triangles), and simplifying takes under a quarter of the time. At a quarter they are worse, by 15%.
 *   - Nothing is locked, the rim least of all: locked, its 2,048 edges would be in every level. It is simplified
 *     like the rest, and on the island it still never pulls back from a vertex (the ruler would count it if it did).
 *   - The chain goes on until a level is about one cluster's worth of triangles, which is where the hierarchy ends
 *     too, at its root. A chain that stopped at a thousand would be made to draw a thousand from far off at a
 *     generous allowance, where the hierarchy draws a hundred and a chain can do with fewer.
 */
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'

import type { CutChainEntry } from '@cutaway/core'

import { MAX_TRIANGLES } from './cluster-hierarchy.ts'
import { createHeightfieldRuler } from './heightfield-error.ts'
import type { IslandMesh } from './island.ts'

/** No limit on the simplifier's error: the triangle count decides, and what that cost is measured afterwards. */
const ANY_ERROR = 1e9
/** Errors are kept to a tenth of a millimeter, as E2.6's are. */
const ERRORS_PER_M = 1e4

/**
 * The chain as a table: level 0 is the island itself, with no error, and each level after it has half the triangles
 * of the one before. `mesh` has to be a square grid of heights, as `islandMesh` makes it: the ruler needs one.
 */
export async function bakePlainChain(mesh: IslandMesh): Promise<CutChainEntry[]> {
    await MeshoptSimplifier.ready
    const measure = createHeightfieldRuler(mesh.positions)
    const chain: CutChainEntry[] = [{ triangles: mesh.indices.length / 3, errorM: 0 }]
    let level = mesh.indices
    let errorM = 0
    for (let target = Math.floor(level.length / 6); target >= MAX_TRIANGLES; target = Math.floor(target / 2)) {
        const [simplified] = MeshoptSimplifier.simplify(level, mesh.positions, 3, target * 3, ANY_ERROR)
        if (simplified.length >= level.length) {
            // The simplifier has stopped shedding triangles: the chain ends here.
            break
        }
        level = simplified
        // A level may measure a little under the one before it, since each is made from the last and not from the
        // island. `pickLevel` wants errors that never fall, so the larger is carried forward.
        errorM = Math.max(errorM, Math.round(measure(level) * ERRORS_PER_M) / ERRORS_PER_M)
        chain.push({ triangles: level.length / 3, errorM })
    }
    return chain
}
