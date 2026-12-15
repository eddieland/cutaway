/**
 * E2.8 Near and Far's model: an island, one mesh of 524,288 triangles, 153.6 m across with a vertex every 0.3 m.
 *
 * Why not E2.7's moon. A cluster hierarchy pays off when one view holds very different distances, and from the
 * moon's orbit everything is at nearly one distance. Standing on an island, the same mesh runs from the ground at
 * your feet to the far shore, so one frame needs every level at once (D89).
 *
 * It is made here, not loaded: a square grid of heights with its diagonals alternating, a dome with hills, half a
 * meter of roughness, and six seeded craters with the moon's profile. The same seed always gives the same island.
 */
import { createRng, fractalNoise2 } from '@cutaway/core'

export const ISLAND_SEED = 7
/** Cells along a side: two triangles a cell. */
export const ISLAND_CELLS = 512
export const ISLAND_CELL_M = 0.3

export interface IslandMesh {
    readonly positions: Float32Array
    readonly indices: Uint32Array
}

/**
 * The height of an island `sizeM` across at a point, y up, the origin at its center. The island's shape grows with
 * the world; its roughness and nothing else is in meters, so a small island for a test is as rough as the baked one.
 */
export function islandHeight(sizeM: number, seed = ISLAND_SEED): (x: number, z: number) => number {
    const rng = createRng(seed)
    const craters: { x: number; z: number; radiusM: number; depthM: number }[] = []
    for (let i = 0; i < 6; i++) {
        const angle = rng.next() * Math.PI * 2
        const reachM = (0.08 + rng.next() * 0.24) * sizeM
        // The first is the largest, and its size is fixed: a crater big enough to stand in.
        const radiusM = i === 0 ? 0.07 * sizeM : (0.03 + rng.next() * 0.035) * sizeM
        craters.push({ x: Math.cos(angle) * reachM, z: Math.sin(angle) * reachM, radiusM, depthM: radiusM * 0.22 })
    }
    return (x, z) => {
        // 1 inland, falling smoothly to 0 just short of the square's edge: the shore is flat ground at sea level.
        const inland = Math.min(1, Math.max(0, (0.97 - Math.hypot(x, z) / (sizeM / 2)) / 0.6))
        const mask = inland * inland * (3 - 2 * inland)
        const hills = fractalNoise2(seed, (x / sizeM) * 5 + 3, (z / sizeM) * 5, 4, 0.5)
        let heightM = mask * (0.05 * sizeM + 0.035 * sizeM * hills)
        // Features of 8, 4, 2 and 1 m: what the near ground needs its triangles for.
        heightM += (0.25 + 0.75 * mask) * 0.5 * fractalNoise2(seed + 101, x / 8, z / 8, 4, 0.45)
        for (const crater of craters) {
            // 0 at the crater's center, 1 at its rim: a smooth bowl, then a low lip that fades just outside.
            const u = Math.hypot(x - crater.x, z - crater.z) / crater.radiusM
            if (u < 1.125) {
                const bowl = (1 - u * u) ** 2
                heightM +=
                    u < 1
                        ? -crater.depthM * bowl + crater.depthM * 0.3 * u ** 4
                        : crater.depthM * 0.3 * Math.max(0, 1 - (u - 1) * 8)
            }
        }
        return heightM
    }
}

/**
 * The island as a mesh: `cells` by `cells` squares of `cellM`, two triangles each, centered on the origin. Vertex
 * `j * (cells + 1) + i` is column i of row j, so the rim is the first and last of each. Positions in meters.
 */
export function islandMesh(cells = ISLAND_CELLS, cellM = ISLAND_CELL_M, seed = ISLAND_SEED): IslandMesh {
    const sizeM = cells * cellM
    const height = islandHeight(sizeM, seed)
    const side = cells + 1
    const positions = new Float32Array(side * side * 3)
    for (let j = 0; j < side; j++) {
        for (let i = 0; i < side; i++) {
            const x = i * cellM - sizeM / 2
            const z = j * cellM - sizeM / 2
            positions.set([x, height(x, z), z], (j * side + i) * 3)
        }
    }
    const indices = new Uint32Array(cells * cells * 6)
    for (let j = 0; j < cells; j++) {
        for (let i = 0; i < cells; i++) {
            const a = j * side + i
            const b = a + 1
            const c = a + side
            const d = c + 1
            // The diagonal turns from one cell to the next, so the grid has no grain for a simplifier to follow.
            indices.set((i + j) % 2 === 1 ? [a, c, b, b, c, d] : [a, c, d, a, d, b], (j * cells + i) * 6)
        }
    }
    return { positions, indices }
}
