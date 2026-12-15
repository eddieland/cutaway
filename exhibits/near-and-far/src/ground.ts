/**
 * The island as ground: how far an eye is from it, and how high it is under a point. Neither is the rule
 * (technique.ts). The first is what "Level per part" off judges the whole island from, every frame; the second
 * keeps the camera's target on the ground.
 *
 * The island is a square grid of heights: `side` cells along each edge, vertex (i, j) at index j * (side + 1) + i,
 * y up, centered on the origin. `positions` holds x, y, z for each.
 *
 * The tests are in technique.test.ts, on the island that file builds.
 */

/** The coarse pass of `nearestGroundM` looks at every fourth vertex each way. */
const COARSE = 4
/** Its fine pass looks at every vertex this many cells either side of the best coarse one. */
const FINE = 16

/** The square of the distance from an eye to the vertex whose x is at `at`. */
function squaredM(positions: Float32Array, at: number, eyeX: number, eyeY: number, eyeZ: number): number {
    const dx = (positions[at] ?? 0) - eyeX
    const dy = (positions[at + 1] ?? 0) - eyeY
    const dz = (positions[at + 2] ?? 0) - eyeZ
    return dx ** 2 + dy ** 2 + dz ** 2
}

/**
 * How far the eye is from the nearest ground: what `pickOneLevel` judges the whole island from. Two passes and no
 * allocation: every fourth vertex each way, then every vertex round the best of those.
 *
 * How good the answer is. It is the distance to a vertex, so it is never under the distance to the nearest one. It
 * is over when the coarse pass steps across the bump that is really nearest and settles somewhere else. On the
 * baked island, from 24,000 eyes, that was 4 eyes in 1,000, by 12 cm at worst, 1% of the distance; it cannot be
 * by more than a vertex is from the coarse vertex nearest it, 1.3 m there. The nearest vertex is itself further
 * than the nearest point of a triangle, by under cell² / (4 × distance) on level ground: 1.3 cm from 1.7 m above
 * 0.3 m cells, and less from higher up.
 */
export function nearestGroundM(positions: Float32Array, side: number, eye: ArrayLike<number>): number {
    const row = side + 1
    const eyeX = eye[0] ?? 0
    const eyeY = eye[1] ?? 0
    const eyeZ = eye[2] ?? 0
    let best = Infinity
    let bestI = 0
    let bestJ = 0
    for (let j = 0; j <= side; j += COARSE) {
        for (let i = 0; i <= side; i += COARSE) {
            const squared = squaredM(positions, (j * row + i) * 3, eyeX, eyeY, eyeZ)
            if (squared < best) {
                best = squared
                bestI = i
                bestJ = j
            }
        }
    }
    const lastI = Math.min(side, bestI + FINE)
    const lastJ = Math.min(side, bestJ + FINE)
    for (let j = Math.max(0, bestJ - FINE); j <= lastJ; j++) {
        for (let i = Math.max(0, bestI - FINE); i <= lastI; i++) {
            best = Math.min(best, squaredM(positions, (j * row + i) * 3, eyeX, eyeY, eyeZ))
        }
    }
    return Math.sqrt(best)
}

/**
 * The ground's height under a point, for a camera that must stay above it: the four heights of the cell the point
 * is over, blended by where it is in the cell. A point beyond the shore gets the height of the nearest shore. The
 * blend is not quite the triangles, which fold along each cell's diagonal: on the baked island it is within 5 cm.
 */
export function groundHeightM(positions: Float32Array, side: number, x: number, z: number): number {
    const row = side + 1
    // Vertex (0, 0) is the corner with the least x and z, and vertex (side, 0) is the far end of its row.
    const leastX = positions[0] ?? 0
    const leastZ = positions[2] ?? 0
    const cellM = ((positions[side * 3] ?? 0) - leastX) / side
    const u = Math.min(side, Math.max(0, (x - leastX) / cellM))
    const v = Math.min(side, Math.max(0, (z - leastZ) / cellM))
    const i = Math.min(side - 1, Math.floor(u))
    const j = Math.min(side - 1, Math.floor(v))
    const s = u - i
    const t = v - j
    // The y of vertex (i, j); the next vertex along the row is 3 further on, and the next row is `row * 3`.
    const at = (j * row + i) * 3 + 1
    const near = (positions[at] ?? 0) * (1 - s) + (positions[at + 3] ?? 0) * s
    const far = (positions[at + row * 3] ?? 0) * (1 - s) + (positions[at + row * 3 + 3] ?? 0) * s
    return near * (1 - t) + far * t
}
