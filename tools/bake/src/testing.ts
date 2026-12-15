/**
 * The ruler's question asked the slow way, for the tests of the ruler (`heightfield-error.ts`) and of the hierarchy
 * to hold the fast answers against.
 *
 * Nothing here knows which way the island's cells are cut, or cuts one triangle with another. The island's
 * triangles are taken from its own list of indices, two to a cell as `islandMesh` writes them, and every one near a
 * triangle of the surface is tried against it. Inside and outside are decided in whole numbers of the grid, and
 * every triangle there is gets tried where the ruler looks only near.
 */
import { pointTriangleDistance } from './distance.ts'
import type { Weigh } from './heightfield-error.ts'

/** A heightfield as `islandMesh` makes it: a square grid of vertices, row by row, and its own triangles. */
export interface Heightfield {
    readonly positions: Float32Array
    readonly indices: Uint32Array
}

/** A point of the island's own surface: x, y and z. */
export type GroundPoint = readonly [number, number, number]

/** Triangles over the island's vertices, three indices each. */
export type Triangles = ArrayLike<number>

export interface SlowGround {
    /**
     * The ground under the triangle on vertices `a`, `b` and `c`, as its flat pieces: one for each of the island's
     * own triangles that the triangle passes over or touches, given as the corners of the part under it. A piece
     * that is only touched has one corner or two.
     */
    readonly pieces: (a: number, b: number, c: number) => GroundPoint[][]
    /** The same ground, as the points of a lattice `fine` times as fine as the grid, corners or not. */
    readonly lattice: (a: number, b: number, c: number, fine: number) => GroundPoint[]
    /** How far a point is from the nearest of some triangles, in meters. */
    readonly nearestM: (point: GroundPoint, triangles: Triangles) => number
    /**
     * How near one triangle keeps to all of a flat piece: the furthest of the piece's corners from a triangle, for
     * the triangle of `triangles` that makes that least. In meters, or with `weigh` in meters times each corner's
     * weight.
     */
    readonly heldByOneM: (piece: readonly GroundPoint[], triangles: Triangles, weigh?: Weigh) => number
}

/** A triangle, as three vertices of the island. */
type Corners = readonly [number, number, number]

/** Twice the area of the triangle (ax, ay), (bx, by), (px, py): its sign says which way the three turn. */
function turn(ax: number, ay: number, bx: number, by: number, px: number, py: number): number {
    return (bx - ax) * (py - ay) - (px - ax) * (by - ay)
}

export function createSlowGround(mesh: Heightfield): SlowGround {
    const p = mesh.positions
    const side = Math.round(Math.sqrt(p.length / 3))
    const cells = side - 1
    const column = (v: number): number => v % side
    const row = (v: number): number => Math.floor(v / side)
    const at = (index: number): number => p[index] ?? 0
    /** The island's triangle `half` (0 or 1) of cell (i, j), as three vertices. */
    const islandTriangle = (i: number, j: number, half: number): Corners => {
        const first = (j * cells + i) * 6 + half * 3
        return [mesh.indices[first] ?? 0, mesh.indices[first + 1] ?? 0, mesh.indices[first + 2] ?? 0]
    }
    /**
     * The shares of three corners in a point, times twice the triangle's area on a grid `unit` times as fine as
     * the island's, or null for a point outside the triangle or a triangle standing on edge.
     */
    const shares = (of: Corners, unit: number, x: number, y: number): Corners | null => {
        const [a, b, c] = of
        const ax = column(a) * unit
        const ay = row(a) * unit
        const bx = column(b) * unit
        const by = row(b) * unit
        const cx = column(c) * unit
        const cy = row(c) * unit
        const area = turn(ax, ay, bx, by, cx, cy)
        const sign = Math.sign(area)
        const wa = sign * turn(bx, by, cx, cy, x, y)
        const wb = sign * turn(cx, cy, ax, ay, x, y)
        const wc = sign * turn(ax, ay, bx, by, x, y)
        return area !== 0 && wa >= 0 && wb >= 0 && wc >= 0 ? [wa, wb, wc] : null
    }
    /** The island's triangles in the cells that a triangle's rectangle on the grid touches, each with its cell. */
    const groundRound = function* groundRound(over: Corners): Generator<[Corners, number, number]> {
        const columns = over.map((v) => column(v))
        const rows = over.map((v) => row(v))
        for (let j = Math.max(0, Math.min(...rows) - 1); j <= Math.min(cells - 1, Math.max(...rows)); j++) {
            for (let i = Math.max(0, Math.min(...columns) - 1); i <= Math.min(cells - 1, Math.max(...columns)); i++) {
                yield [islandTriangle(i, j, 0), i, j]
                yield [islandTriangle(i, j, 1), i, j]
            }
        }
    }
    /** Adds to `found` the place where the island's edge from vertex `from` to `to` meets the edge from `q` to `r`. */
    const meeting = (from: number, to: number, q: number, r: number, found: GroundPoint[]): void => {
        const fx = column(to) - column(from)
        const fy = row(to) - row(from)
        const gx = column(r) - column(q)
        const gy = row(r) - row(q)
        // 0 for two edges that run the same way: they meet nowhere, or along a stretch whose ends are vertices of
        // the island.
        const across = fx * gy - fy * gx
        // How far along each edge the meeting is, times `across`.
        const alongGround = (column(q) - column(from)) * gy - (row(q) - row(from)) * gx
        const alongOver = (column(q) - column(from)) * fy - (row(q) - row(from)) * fx
        const within = (part: number): boolean => part * across >= 0 && Math.abs(part) <= Math.abs(across)
        if (across === 0 || !within(alongGround) || !within(alongOver)) {
            return
        }
        const s = alongGround / across
        found.push([
            at(from * 3) + s * (at(to * 3) - at(from * 3)),
            at(from * 3 + 1) + s * (at(to * 3 + 1) - at(from * 3 + 1)),
            at(from * 3 + 2) + s * (at(to * 3 + 2) - at(from * 3 + 2)),
        ])
    }

    const pieces = (a: number, b: number, c: number): GroundPoint[][] => {
        const over: Corners = [a, b, c]
        const found: GroundPoint[][] = []
        if (turn(column(a), row(a), column(b), row(b), column(c), row(c)) === 0) {
            return found
        }
        for (const [ground] of groundRound(over)) {
            // The corners of what two triangles share, seen from above: the corners of each that are in the other,
            // and the places where their edges meet. The triangle's own corners are vertices of the island, so one
            // that is in the island's triangle is a corner of it and is counted there.
            const piece: GroundPoint[] = []
            for (const v of ground) {
                if (shares(over, 1, column(v), row(v)) !== null) {
                    piece.push([at(v * 3), at(v * 3 + 1), at(v * 3 + 2)])
                }
            }
            for (let e = 0; e < 9; e++) {
                const f = Math.floor(e / 3)
                meeting(ground[e % 3] ?? 0, ground[(e + 1) % 3] ?? 0, over[f] ?? 0, over[(f + 1) % 3] ?? 0, piece)
            }
            if (piece.length > 0) {
                found.push(piece)
            }
        }
        return found
    }

    const lattice = (a: number, b: number, c: number, fine: number): GroundPoint[] => {
        const over: Corners = [a, b, c]
        const found: GroundPoint[] = []
        for (const [ground, i, j] of groundRound(over)) {
            for (let k = 0; k < (fine + 1) * (fine + 1); k++) {
                const x = i * fine + (k % (fine + 1))
                const y = j * fine + Math.floor(k / (fine + 1))
                const inGround = shares(ground, fine, x, y)
                if (inGround === null || shares(over, fine, x, y) === null) {
                    continue
                }
                // The point of the island's triangle over this lattice point: its corners, by their shares.
                const total = inGround[0] + inGround[1] + inGround[2]
                const blend = (axis: number): number =>
                    ground.reduce((sum, v, corner) => sum + at(v * 3 + axis) * (inGround[corner] ?? 0), 0) / total
                found.push([blend(0), blend(1), blend(2)])
            }
        }
        return found
    }

    const toTriangleM = (point: GroundPoint, a: number, b: number, c: number): number =>
        pointTriangleDistance(
            point[0],
            point[1],
            point[2],
            at(a * 3),
            at(a * 3 + 1),
            at(a * 3 + 2),
            at(b * 3),
            at(b * 3 + 1),
            at(b * 3 + 2),
            at(c * 3),
            at(c * 3 + 1),
            at(c * 3 + 2),
        )

    const nearestM = (point: GroundPoint, triangles: Triangles): number => {
        let leastM = Infinity
        for (let t = 0; t < triangles.length; t += 3) {
            leastM = Math.min(
                leastM,
                toTriangleM(point, triangles[t] ?? 0, triangles[t + 1] ?? 0, triangles[t + 2] ?? 0),
            )
        }
        return leastM
    }

    const heldByOneM = (piece: readonly GroundPoint[], triangles: Triangles, weigh?: Weigh): number => {
        const weights = piece.map((corner) => (weigh === undefined ? 1 : weigh(...corner)))
        let least = Infinity
        for (let t = 0; t < triangles.length; t += 3) {
            // The furthest corner from this triangle, or the first one found that is too far for the triangle to be
            // the nearest: every triangle there is gets tried, and there are many.
            let furthest = 0
            for (let k = 0; k < piece.length && furthest < least; k++) {
                const awayM = toTriangleM(
                    piece[k] ?? [0, 0, 0],
                    triangles[t] ?? 0,
                    triangles[t + 1] ?? 0,
                    triangles[t + 2] ?? 0,
                )
                furthest = Math.max(furthest, awayM * (weights[k] ?? 0))
            }
            least = Math.min(least, furthest)
        }
        return least
    }

    return { pieces, lattice, nearestM, heldByOneM }
}
