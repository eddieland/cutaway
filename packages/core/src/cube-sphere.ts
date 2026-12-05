/**
 * Three ways to lay a grid over a ball, and one way to say how fair each is (E6.19 Small Planet).
 *
 * A cube has six square faces. Push every point of a face out, or pull it in, until it is one unit from the middle,
 * and the six squares cover the sphere with no gap: a point on an edge belongs to two faces, and both send it to the
 * same place. The squares are not treated evenly, though. The middle of a face is nearer the sphere than its
 * corners, so a cell in the middle is blown up more than a cell in a corner. Spacing the grid lines by angle
 * instead of by distance takes most of that away.
 *
 * The third way is a flat map rolled up by longitude and latitude, which is what the cube is for avoiding.
 */

/** For each face: which axis it faces along, and which axes its own u and v run along, each with a sign. */
interface CubeFace {
    readonly axis: number
    readonly sign: number
    readonly uAxis: number
    readonly uSign: number
    readonly vAxis: number
    readonly vSign: number
}

/**
 * +X, -X, +Y, -Y, +Z, -Z. Seen from outside, u runs to the right and v up, with the world's up at the top of the
 * four faces round the middle. Nothing below depends on that choice; a drawing does.
 */
export const CUBE_FACES: readonly CubeFace[] = [
    { axis: 0, sign: 1, uAxis: 2, uSign: -1, vAxis: 1, vSign: 1 },
    { axis: 0, sign: -1, uAxis: 2, uSign: 1, vAxis: 1, vSign: 1 },
    { axis: 1, sign: 1, uAxis: 0, uSign: 1, vAxis: 2, vSign: -1 },
    { axis: 1, sign: -1, uAxis: 0, uSign: 1, vAxis: 2, vSign: 1 },
    { axis: 2, sign: 1, uAxis: 0, uSign: 1, vAxis: 1, vSign: 1 },
    { axis: 2, sign: -1, uAxis: 0, uSign: -1, vAxis: 1, vSign: 1 },
]

/**
 * Where grid line `t` of a face (-1 to 1) falls on the cube. Plain: where it is. Even: the line is placed by angle,
 * so that lines are the same angle apart as seen from the middle of the ball; the tangent turns that angle back
 * into a distance along the face. The two ends are exactly -1 and 1 either way, so an edge is an edge.
 */
export function gridLine(t: number, even: boolean): number {
    if (!even || t === 1 || t === -1) {
        return t
    }
    return Math.sign(t) * Math.tan((Math.abs(t) * Math.PI) / 4)
}

/**
 * The point of the cube at (u, v) of a face, each from -1 to 1: three numbers into `out` at `at`. Each coordinate is
 * one of 1, -1, u, -u, v or -v, with no arithmetic, so the same point reached from two faces is the same to the bit.
 */
export function cubePoint(face: number, u: number, v: number, out: Float32Array | Float64Array, at: number): void {
    const f = CUBE_FACES[face] ?? CUBE_FACES[0]
    if (f === undefined) {
        return
    }
    out[at + f.axis] = f.sign
    out[at + f.uAxis] = f.uSign * u
    out[at + f.vAxis] = f.vSign * v
}

/**
 * The cube's point pushed onto the unit sphere: divide by its distance from the middle. That is the whole mapping.
 * `i` and `j` count grid lines across a face of `n` cells, 0 to n.
 */
export function cubeSpherePoint(
    face: number,
    i: number,
    j: number,
    n: number,
    even: boolean,
    out: Float32Array | Float64Array,
    at: number,
): void {
    // (2i - n) / n and not i / n * 2 - 1: counted from the other end, the first is exactly the negative, and an edge
    // shared by two faces is counted from opposite ends as often as not.
    cubePoint(face, gridLine((2 * i - n) / n, even), gridLine((2 * j - n) / n, even), out, at)
    const x = out[at] ?? 0
    const y = out[at + 1] ?? 0
    const z = out[at + 2] ?? 0
    // The same three numbers arrive in a different order from each face, and a sum of floats depends on its order.
    // Adding the squares smallest first gives every face the same length, and so the same point.
    const xx = x * x
    const yy = y * y
    const zz = z * z
    const low = Math.min(xx, yy, zz)
    const high = Math.max(xx, yy, zz)
    const length = Math.sqrt(low + (xx + yy + zz - low - high) + high)
    out[at] = x / length
    out[at + 1] = y / length
    out[at + 2] = z / length
}

/**
 * The flat map's way: column `i` of `columns` is a longitude, row `j` of `rows` a latitude, and the point is where
 * those meet on the unit sphere. Column 0 and column `columns` are the same meridian, reached from the sheet's two
 * edges; rows 0 and `rows` are the poles, where a whole row of the sheet lands on one point.
 */
export function latLongPoint(
    i: number,
    j: number,
    columns: number,
    rows: number,
    out: Float32Array | Float64Array,
    at: number,
): void {
    const longitude = (i / columns) * 2 * Math.PI - Math.PI
    const latitude = (j / rows) * Math.PI - Math.PI / 2
    const ring = Math.cos(latitude)
    out[at] = ring * Math.sin(longitude)
    out[at + 1] = Math.sin(latitude)
    out[at + 2] = ring * Math.cos(longitude)
}

/** The area of the flat quad a, b, c, d (in order round it), as its two triangles: what a mesh of it would draw. */
export function quadArea(p: Float32Array | Float64Array, a: number, b: number, c: number, d: number): number {
    return triangleArea(p, a, b, c) + triangleArea(p, a, c, d)
}

function triangleArea(p: Float32Array | Float64Array, a: number, b: number, c: number): number {
    const ux = (p[b] ?? 0) - (p[a] ?? 0)
    const uy = (p[b + 1] ?? 0) - (p[a + 1] ?? 0)
    const uz = (p[b + 2] ?? 0) - (p[a + 2] ?? 0)
    const vx = (p[c] ?? 0) - (p[a] ?? 0)
    const vy = (p[c + 1] ?? 0) - (p[a + 1] ?? 0)
    const vz = (p[c + 2] ?? 0) - (p[a + 2] ?? 0)
    return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
}

/** How evenly a grid covers the ball: its smallest and largest cell, and how many times one goes into the other. */
export interface AreaSpread {
    readonly smallest: number
    readonly largest: number
    /** Largest over smallest: 1 would be perfectly fair. */
    readonly ratio: number
    readonly cells: number
}

const corners = new Float64Array(12)

/**
 * The area of every cell of one cube face of `n` by `n` cells on the unit sphere, row by row into `out`. All six
 * faces are the same, so one is enough.
 */
export function cubeCellAreas(n: number, even: boolean, out: Float32Array): AreaSpread {
    let smallest = Infinity
    let largest = 0
    for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
            cubeSpherePoint(0, i, j, n, even, corners, 0)
            cubeSpherePoint(0, i + 1, j, n, even, corners, 3)
            cubeSpherePoint(0, i + 1, j + 1, n, even, corners, 6)
            cubeSpherePoint(0, i, j + 1, n, even, corners, 9)
            const area = quadArea(corners, 0, 3, 6, 9)
            out[j * n + i] = area
            smallest = Math.min(smallest, area)
            largest = Math.max(largest, area)
        }
    }
    return { smallest, largest, ratio: largest / smallest, cells: n * n * 6 }
}

/** The same for the flat map: every cell of a row is the same size, so one number a row, `rows` of them. */
export function latLongCellAreas(columns: number, rows: number, out: Float32Array): AreaSpread {
    let smallest = Infinity
    let largest = 0
    for (let j = 0; j < rows; j++) {
        latLongPoint(0, j, columns, rows, corners, 0)
        latLongPoint(1, j, columns, rows, corners, 3)
        latLongPoint(1, j + 1, columns, rows, corners, 6)
        latLongPoint(0, j + 1, columns, rows, corners, 9)
        const area = quadArea(corners, 0, 3, 6, 9)
        out[j] = area
        smallest = Math.min(smallest, area)
        largest = Math.max(largest, area)
    }
    return { smallest, largest, ratio: largest / smallest, cells: columns * rows }
}
