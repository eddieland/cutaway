/**
 * The track: a closed line of points, and a grid that answers "how far is the edge of the road, and how far round
 * the track is this?" for any place at once. Script and the compute shader read the same grid, so a track drawn by
 * hand costs the crowd no more than any other.
 */

/** The land, in meters, centered on the origin; the grid has one point a meter. */
export const LAND_W_M = 128
export const LAND_H_M = 88
export const GRID_W = LAND_W_M + 1
export const GRID_H = LAND_H_M + 1
export const HALF_ROAD_M = 5
/** Points kept along the center line. */
export const LINE_POINTS = 256
/** The center line stays this far inside the land, so the road's edge and the sensors never leave the grid. */
const MARGIN_M = 9

/** The track the wing opens on: corners as x, z in meters. Fast bends first, then two hairpins, one each way. */
export const OPENING_CORNERS: readonly number[] = [
    -52, -10, -46, -30, -22, -34, 0, -24, 22, -34, 46, -32, 53, -14, 40, 0, 18, 2, 14, 14, 30, 20, 50, 20, 52, 34, 24,
    35, -4, 34, -20, 20, -24, 6, -36, 8, -38, 28, -52, 26,
]

export interface Track {
    readonly corners: readonly number[]
    /** x, z of each point of the center line, evenly spaced round the loop. */
    readonly line: Float32Array
    /**
     * Two numbers a grid point: meters to the edge of the road (positive on the road, negative off it), and how far
     * round the track the nearest piece of road is, in meters.
     */
    readonly grid: Float32Array
    readonly lengthM: number
    readonly startX: number
    readonly startZ: number
    readonly startHeading: number
}

/** Smooth a closed loop of x, z pairs into `LINE_POINTS` evenly spaced points: a Catmull-Rom curve, then a ruler. */
function roundTheLoop(corners: readonly number[]): { line: Float32Array; lengthM: number } {
    const n = corners.length / 2
    const fine: number[] = []
    const at = (i: number, axis: number): number => corners[(((i % n) + n) % n) * 2 + axis] ?? 0
    const perCorner = Math.ceil(2048 / n)
    for (let i = 0; i < n; i++) {
        for (let s = 0; s < perCorner; s++) {
            const t = s / perCorner
            for (let axis = 0; axis < 2; axis++) {
                const [a, b, c, d] = [at(i - 1, axis), at(i, axis), at(i + 1, axis), at(i + 2, axis)]
                const curve =
                    2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3
                fine.push(curve / 2)
            }
        }
    }
    const count = fine.length / 2
    const x = (i: number): number => fine[(i % count) * 2] ?? 0
    const z = (i: number): number => fine[(i % count) * 2 + 1] ?? 0
    let lengthM = 0
    for (let i = 0; i < count; i++) {
        lengthM += Math.hypot(x(i + 1) - x(i), z(i + 1) - z(i))
    }
    const line = new Float32Array(LINE_POINTS * 2)
    let walked = 0
    let i = 0
    for (let p = 0; p < LINE_POINTS; p++) {
        const want = (p / LINE_POINTS) * lengthM
        let step = Math.hypot(x(i + 1) - x(i), z(i + 1) - z(i))
        while (walked + step < want && i < count) {
            walked += step
            i += 1
            step = Math.hypot(x(i + 1) - x(i), z(i + 1) - z(i))
        }
        const t = step > 0 ? (want - walked) / step : 0
        line[p * 2] = x(i) + (x(i + 1) - x(i)) * t
        line[p * 2 + 1] = z(i) + (z(i + 1) - z(i)) * t
    }
    return { line, lengthM }
}

/** Lay a road along a closed loop of corners, x and z in meters. */
export function layTrack(corners: readonly number[]): Track {
    const kept = corners.map((value, i) => {
        const limit = (i % 2 === 0 ? LAND_W_M : LAND_H_M) / 2 - MARGIN_M
        return Math.min(limit, Math.max(-limit, value))
    })
    const { line, lengthM } = roundTheLoop(kept)
    const grid = new Float32Array(GRID_W * GRID_H * 2)
    for (let row = 0; row < GRID_H; row++) {
        for (let column = 0; column < GRID_W; column++) {
            const px = column - LAND_W_M / 2
            const pz = row - LAND_H_M / 2
            let nearest = Infinity
            let along = 0
            for (let p = 0; p < LINE_POINTS; p++) {
                const q = (p + 1) % LINE_POINTS
                const ax = line[p * 2] ?? 0
                const az = line[p * 2 + 1] ?? 0
                const dx = (line[q * 2] ?? 0) - ax
                const dz = (line[q * 2 + 1] ?? 0) - az
                const t = Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)))
                const away = (px - ax - dx * t) ** 2 + (pz - az - dz * t) ** 2
                if (away < nearest) {
                    nearest = away
                    along = ((p + t) / LINE_POINTS) * lengthM
                }
            }
            const cell = (row * GRID_W + column) * 2
            grid[cell] = HALF_ROAD_M - Math.sqrt(nearest)
            grid[cell + 1] = along
        }
    }
    const startX = line[0] ?? 0
    const startZ = line[1] ?? 0
    return {
        corners: kept,
        line,
        grid,
        lengthM,
        startX,
        startZ,
        startHeading: Math.atan2((line[5] ?? 0) - startZ, (line[4] ?? 0) - startX),
    }
}

/** Meters to the edge of the road at a place, blended between the four grid points round it. Negative off the road. */
export function roomAt(track: Track, x: number, z: number): number {
    const gx = Math.min(GRID_W - 1.001, Math.max(0, x + LAND_W_M / 2))
    const gz = Math.min(GRID_H - 1.001, Math.max(0, z + LAND_H_M / 2))
    const column = Math.floor(gx)
    const row = Math.floor(gz)
    const fx = gx - column
    const fz = gz - row
    const cell = (row * GRID_W + column) * 2
    const { grid } = track
    const near = (grid[cell] ?? 0) * (1 - fx) + (grid[cell + 2] ?? 0) * fx
    const far = (grid[cell + GRID_W * 2] ?? 0) * (1 - fx) + (grid[cell + GRID_W * 2 + 2] ?? 0) * fx
    return near * (1 - fz) + far * fz
}

/** How far round the track a place is, in meters: the nearest grid point's answer. */
export function alongAt(track: Track, x: number, z: number): number {
    const column = Math.min(GRID_W - 1, Math.max(0, Math.floor(x + LAND_W_M / 2 + 0.5)))
    const row = Math.min(GRID_H - 1, Math.max(0, Math.floor(z + LAND_H_M / 2 + 0.5)))
    return track.grid[(row * GRID_W + column) * 2 + 1] ?? 0
}

/** Corners a hand-drawn track is kept as: few enough that a shaky hand still makes a smooth road. */
const DRAWN_CORNERS = 20
/** The shortest loop worth driving. */
const SHORTEST_M = 120

/**
 * A finger's stroke, x and z pairs, as the corners of a track: closed, evenly spaced and rounded off a little. Null
 * when the stroke is too short to be a loop.
 */
export function cornersFromStroke(stroke: readonly number[]): number[] | null {
    const n = stroke.length / 2
    if (n < 8) {
        return null
    }
    const x = (i: number): number => stroke[(i % n) * 2] ?? 0
    const z = (i: number): number => stroke[(i % n) * 2 + 1] ?? 0
    const walked = [0]
    for (let i = 1; i <= n; i++) {
        walked.push((walked[i - 1] ?? 0) + Math.hypot(x(i) - x(i - 1), z(i) - z(i - 1)))
    }
    const lengthM = walked[n] ?? 0
    if (lengthM < SHORTEST_M) {
        return null
    }
    let even: number[] = []
    let i = 0
    for (let corner = 0; corner < DRAWN_CORNERS; corner++) {
        const want = (corner / DRAWN_CORNERS) * lengthM
        while (i < n - 1 && (walked[i + 1] ?? 0) < want) {
            i += 1
        }
        const step = (walked[i + 1] ?? 0) - (walked[i] ?? 0)
        const t = step > 0 ? (want - (walked[i] ?? 0)) / step : 0
        even.push(x(i) + (x(i + 1) - x(i)) * t, z(i) + (z(i + 1) - z(i)) * t)
    }
    // Pull each corner a little towards its neighbors, so that no turn is tighter than a car can make.
    const size = even.length
    even = even.map((value, at) => {
        const before = even[(at + size - 2) % size] ?? 0
        const after = even[(at + 2) % size] ?? 0
        return value * 0.6 + (before + after) * 0.2
    })
    return even
}

/** Half a meter is as finely as a link remembers a corner: two letters a number. */
const LINK_STEPS_PER_M = 2

/** Corners as text for a link. */
export function encodeCorners(corners: readonly number[]): string {
    return corners
        .map((value) =>
            Math.round((value + LAND_W_M / 2) * LINK_STEPS_PER_M)
                .toString(36)
                .padStart(2, '0'),
        )
        .join('')
}

/** And back. Null if the text is not a track. */
export function decodeCorners(text: string): number[] | null {
    if (text.length < 24 || text.length % 4 !== 0 || !/^[\da-z]+$/u.test(text)) {
        return null
    }
    const corners: number[] = []
    for (let i = 0; i < text.length; i += 2) {
        corners.push(Number.parseInt(text.slice(i, i + 2), 36) / LINK_STEPS_PER_M - LAND_W_M / 2)
    }
    return corners
}
