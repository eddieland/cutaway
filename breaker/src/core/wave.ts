/**
 * One wave, a mountain high, as a formula.
 *
 * The world here travels with the wave, so the wall of water stands still and the sea runs into its foot. X goes along
 * the crest, Y is up, and Z goes into the wall. A slice across the wave is a curve that starts flat at the foot and
 * turns upward, and past vertical it throws a roof over whoever is below. There are four such curves (`SHAPES`), and a
 * few numbers a slice (how high, how wide, how far it turns, which curve, where it stands) make the whole sea. The
 * graphics card reads the same table the collision reads, so what you see is exactly what you touch.
 *
 * How steep the wall looks from the board depends on the curve and on the turn, never on the height: a stretch that
 * should look different needs another curve, another width or another heading, and not only more meters.
 */

/** Points from the foot to the lip. */
export const FACE = 97
/** Points from the lip over the top and down the back. */
export const BACK = 56
export const ACROSS = FACE + BACK
const TURN_MIN = 6
const TURN_STEP = 4
/** One curve for every four degrees of turn. */
export const ROWS = 80
/**
 * The curves. `bowl` turns steadily. `slab` is a square with round corners: a flat apron, a sudden wall, a flat roof.
 * `ledge` has two storeys with a shelf between them. `hill` is steepest in its lower half and rounds off at the top.
 */
export const SHAPES = ['bowl', 'slab', 'ledge', 'hill'] as const
export type Shape = (typeof SHAPES)[number]
/** z, y, length along the curve, unused: for a wave one meter high. The rows of one shape after those of another. */
export const SLICES = new Float32Array(SHAPES.length * ROWS * ACROSS * 4)

const DEG = Math.PI / 180

const bell = (x: number, middle: number, wide: number): number => Math.exp(-(((x - middle) / wide) ** 2))

/** Which way the water points, in degrees, at a share `u` of the way from the foot to the lip. */
function angleOf(shape: Shape, turn: number, u: number): number {
    const even = turn * u ** 1.2
    if (shape === 'slab') {
        // Slow to turn at 90 and 180 degrees, a little at the foot, and quick between them.
        return even - (((0.4 + 0.46 * smooth(20, 80, even)) / 4) * Math.sin(4 * even * DEG)) / DEG
    }
    // Once it throws, every other wave is a bowl.
    const own = 1 - smooth(96, 150, turn)
    if (shape === 'ledge') {
        return even + own * Math.min(1, turn / 80) * (34 * bell(u, 0.26, 0.12) - 40 * bell(u, 0.53, 0.12))
    }
    if (shape === 'hill') {
        return even + own * (turn * Math.sin(Math.PI * u ** 0.75) - even)
    }
    return even
}

function layFace(shape: Shape, row: number, turn: number): readonly [number, number] {
    const steps = 768
    let z = 0
    let y = 0
    let top = 0
    const zs: number[] = []
    const ys: number[] = []
    for (let i = 0; i <= steps; i++) {
        const u = i / steps
        if (i % (steps / (FACE - 1)) === 0) {
            zs.push(z)
            ys.push(y)
        }
        const angle = angleOf(shape, turn, u) * DEG
        z += Math.cos(angle) / steps
        y += Math.sin(angle) / steps
        top = Math.max(top, y)
    }
    let length = 0
    for (let i = 0; i < FACE; i++) {
        const at = (row * ACROSS + i) * 4
        SLICES[at] = (zs[i] ?? 0) / top
        SLICES[at + 1] = (ys[i] ?? 0) / top
        SLICES[at + 2] = length
        length += 1 / (FACE - 1) / top
    }
    return [(zs.at(-1) ?? 0) / top, (ys.at(-1) ?? 0) / top]
}

function layBack(shape: Shape, row: number, turn: number, tip: readonly [number, number]): void {
    // A hill has no thin edge to go round. A slab bends at once, and its outside has to stay clear of that corner.
    const edge = shape === 'hill' && turn < 96 ? 0.5 : shape === 'slab' ? 0.08 : 0.05
    // The outside of the roof runs beside the inside of it, so it bends about as quickly.
    const whole = SLICES[(row * ACROSS + FACE - 1) * 4 + 2] ?? 1
    let [z, y] = tip
    // Round the thin edge of the lip, over the top, and down a long back.
    const over = Math.max(-24, turn - 180)
    const bendsOver = Math.max(0.35, ((over + 24) / Math.max(6, turn)) * whole * (shape === 'slab' ? 1.7 : 1.25))
    const ds = 0.006
    const path: number[] = [z, y]
    let gone = 0
    while (y > 0.004 && gone < 9) {
        const round = Math.min(1, gone / edge)
        const settle = Math.min(1, Math.max(0, gone - edge) / bendsOver)
        const back = -24 * (settle < 1 ? 1 : Math.min(1, y / 0.3))
        const angle = turn + (over - turn) * round + (Math.min(back, 0) - over) * settle * round
        z += Math.cos(angle * DEG) * ds
        y += Math.sin(angle * DEG) * ds
        gone += ds
        path.push(z, y)
    }
    const points = path.length / 2
    let length = SLICES[(row * ACROSS + FACE - 1) * 4 + 2] ?? 0
    for (let i = 0; i < BACK; i++) {
        // Close together at the lip, far apart down the back.
        const along = ((i + 1) / BACK) ** 2.2 * (points - 1)
        const k = Math.min(points - 2, Math.floor(along))
        const f = along - k
        const at = (row * ACROSS + FACE + i) * 4
        const pz = (path[k * 2] ?? 0) * (1 - f) + (path[k * 2 + 2] ?? 0) * f
        const py = (path[k * 2 + 1] ?? 0) * (1 - f) + (path[k * 2 + 3] ?? 0) * f
        length += Math.hypot(pz - (SLICES[at - 4] ?? 0), py - (SLICES[at - 3] ?? 0))
        SLICES[at] = pz
        SLICES[at + 1] = Math.max(0, py)
        SLICES[at + 2] = length
    }
}

/**
 * Every curve hangs from the point a little above its middle, where one rides. So the foot and the lip may go in and out
 * as they like from slice to slice, and the line under the board stays smooth.
 */
export const HANGS = Math.round(FACE * 0.55)
function hang(row: number): void {
    const middle = SLICES[(row * ACROSS + HANGS) * 4] ?? 0
    for (let i = 0; i < ACROSS; i++) {
        const at = (row * ACROSS + i) * 4
        SLICES[at] = (SLICES[at] ?? 0) - middle
    }
}

for (const [i, shape] of SHAPES.entries()) {
    for (let row = 0; row < ROWS; row++) {
        const turn = TURN_MIN + row * TURN_STEP
        const tip = layFace(shape, i * ROWS + row, turn)
        layBack(shape, i * ROWS + row, angleOf(shape, turn, 1), tip)
        hang(i * ROWS + row)
    }
}

/** Where in the table a turn is, as a row and a fraction. */
export function rowOf(turnDeg: number): number {
    return Math.max(0, Math.min(ROWS - 1.001, (turnDeg - TURN_MIN) / TURN_STEP))
}

export function smooth(from: number, to: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - from) / (to - from)))
    return t * t * (3 - 2 * t)
}

/**
 * A place on the course: where, how high, how far the water turns over before the break is even there, how wide the
 * wave is for its height, how uneven, and which curve it has.
 */
type Place = readonly [atM: number, heightM: number, turnDeg: number, wide: number, rough: number, shape: Shape]

const FLAT: Place = [9000, 3, 10, 1, 0, 'bowl']

/**
 * The course, in seven stretches. Read it like a song: a mountain to fall down, low hills to run over, a square room, a
 * leap out of its mouth, a wall of two storeys, three teeth with a leap between each, a bay that bends around you, and
 * the long room out.
 */
const PLACES: readonly Place[] = [
    // The mountain: huge, dark and nearly smooth.
    [-500, 96, 86, 1, 0.2, 'bowl'],
    [0, 104, 86, 1, 0.2, 'bowl'],
    [260, 96, 80, 1.05, 0.3, 'bowl'],
    // It lies down into low hills, one after the other, that you can see over.
    [500, 38, 54, 1.25, 0, 'hill'],
    [575, 20, 46, 1.35, 0, 'hill'],
    [650, 38, 54, 1.2, 0, 'hill'],
    [725, 19, 46, 1.35, 0, 'hill'],
    [800, 37, 54, 1.2, 0, 'hill'],
    [875, 18, 46, 1.35, 0, 'hill'],
    [950, 34, 56, 1.2, 0, 'hill'],
    [1020, 24, 60, 1.2, 0, 'hill'],
    // The slab stands up out of them all at once, and is a square room.
    [1130, 52, 92, 1, 0, 'slab'],
    [1220, 50, 200, 1, 0, 'slab'],
    [1290, 46, 236, 1.15, 0, 'slab'],
    [1550, 46, 236, 1.15, 0, 'slab'],
    // Its mouth opens on nothing.
    [1640, 54, 100, 1, 0, 'slab'],
    [1690, 54, 92, 1, 0, 'slab'],
    [1735, 5, 16, 1, 0, 'bowl'],
    [1790, 5, 16, 1, 0, 'bowl'],
    // Two storeys, and the shelf between them.
    [1910, 74, 80, 1.15, 0.2, 'ledge'],
    [2050, 84, 84, 1.1, 0.7, 'ledge'],
    [2180, 70, 76, 1.25, 0.6, 'ledge'],
    // Three teeth: out of a saddle, alone between two leaps, and down into the bay.
    [2305, 34, 62, 1.15, 0, 'ledge'],
    [2420, 88, 90, 0.9, 0, 'bowl'],
    [2435, 88, 90, 0.9, 0, 'bowl'],
    [2480, 5, 16, 1, 0, 'bowl'],
    [2560, 5, 16, 1, 0, 'bowl'],
    [2680, 88, 90, 0.85, 0, 'bowl'],
    [2740, 80, 88, 0.85, 0, 'bowl'],
    [2790, 5, 16, 1, 0, 'bowl'],
    [2870, 5, 16, 1, 0, 'bowl'],
    [2985, 78, 84, 0.95, 0, 'bowl'],
    // The bay lies back, low and long, until it closes over you.
    [3110, 42, 58, 1.3, 0.2, 'bowl'],
    [3340, 44, 60, 1.35, 0.3, 'bowl'],
    [3500, 62, 86, 1.1, 0, 'bowl'],
    // The long room out.
    [3620, 64, 286, 1, 0, 'bowl'],
    [4150, 74, 286, 1.1, 0, 'bowl'],
    [4250, 78, 130, 1, 0, 'bowl'],
    [4310, 50, 70, 1, 0, 'bowl'],
    [4380, 3, 10, 1, 0, 'bowl'],
    FLAT,
]
/**
 * Which way the wall runs: how far it goes over, for each meter along. Below 0 it comes toward you. Before every gap it
 * bends toward you, so that the hole and the next peak come out from behind it seconds before the edge.
 */
const BENDS: readonly (readonly [atM: number, heading: number])[] = [
    [-600, 0],
    [200, 0],
    [700, 0.18],
    [1000, 0.16],
    [1200, 0.14],
    [1650, -0.1],
    [1900, -0.06],
    [2150, 0.16],
    [2280, 0.1],
    [2580, -0.2],
    [2820, -0.38],
    [2960, -0.22],
    [3340, -0.5],
    [3650, -0.5],
    [4250, -0.2],
    [4400, -0.2],
]
/** Where the wall ends under a rider, and where the next one is tall enough to come down on. */
export const GAPS: readonly (readonly [fromM: number, toM: number])[] = [
    [1692, 1880],
    [2435, 2650],
    [2745, 2960],
]
/** The time stops here, at the open end of the last room. */
export const FINISH_M = 4200
/** This far behind the throwing lip the room has fallen in. */
export const CLOSED_M = 92
/** Where a rider falls in again, and how far behind the break then is. */
export const DROPS = [0, 540, 930, 1900, 2290, 2640, 2975, 3290] as const

/** What the wave is at one place, now. */
export interface Slice {
    heightM: number
    turnDeg: number
    /** Across, for its height: 1 as the curve is, more and it lies back. */
    wide: number
    /** Where the middle of the wall is. */
    wallZ: number
    /** Two curves, as places in `SHAPES`, and how much there is of the second. */
    shape: number
    shape2: number
    mix: number
    /** 0 green water, 1 broken to foam. */
    foam: number
}

export function createSlice(): Slice {
    return { heightM: 0, turnDeg: 0, wide: 1, wallZ: 0, shape: 0, shape2: 0, mix: 0, foam: 0 }
}

function placeAt(x: number, out: Slice): void {
    let i = 1
    while (i < PLACES.length - 1 && (PLACES[i]?.[0] ?? 0) < x) {
        i += 1
    }
    const a = PLACES[i - 1] ?? FLAT
    const b = PLACES[i] ?? a
    const t = smooth(a[0], b[0], x)
    out.shape = SHAPES.indexOf(a[5])
    out.shape2 = SHAPES.indexOf(b[5])
    out.mix = out.shape === out.shape2 ? 0 : t
    // Uneven by itself: slow swells of the crest, quicker changes at the lip. No two of them keep step.
    const rough = a[4] + (b[4] - a[4]) * t
    const swell = Math.sin(x / 47 + 0.6) * 0.6 + Math.sin(x / 29 + 2.1) * 0.4
    const lip = Math.sin(x / 38 + 4) * 0.6 + Math.sin(x / 21.7) * 0.4
    const turn = a[2] + (b[2] - a[2]) * t
    out.heightM = (a[1] + (b[1] - a[1]) * t) * (1 + rough * 0.09 * swell)
    out.turnDeg = turn + rough * lip * 24 * smooth(150, 115, turn)
    out.wide = (a[3] + (b[3] - a[3]) * t) * (1 - rough * 0.07 * swell)
}

/** The heading of the wall at each of `BENDS`, added up: where the wall is there. */
const BEND_Z: number[] = []
for (const [i, [at, heading]] of BENDS.entries()) {
    const [before, was] = BENDS[i - 1] ?? [at, heading]
    BEND_Z.push((BEND_Z[i - 1] ?? 0) + ((was + heading) / 2) * (at - before))
}

/** The bend that ends at or after a place, by number. */
function bendAt(x: number): number {
    let i = 1
    while (i < BENDS.length - 1 && (BENDS[i]?.[0] ?? 0) < x) {
        i += 1
    }
    return i
}

/** Which way the wall runs at a place, without its sway: how far it goes over for each meter along. */
export function headingAt(x: number): number {
    const i = bendAt(x)
    const [from, was] = BENDS[i - 1] ?? [0, 0]
    const [to, heading] = BENDS[i] ?? [1, 0]
    return was + (heading - was) * smooth(from, to, x)
}

/** The crest is not a ruler: the wall bends toward you and away, and sways a little as it goes. */
export function wallAt(x: number): number {
    const sway = Math.sin(x / 210) * 8 + Math.sin(x / 93 + 1.3) * 4
    const i = bendAt(x)
    const [from, was] = BENDS[i - 1] ?? [0, 0]
    const [to, heading] = BENDS[i] ?? [1, 0]
    const long = to - from
    const t = Math.max(0, Math.min(1, (x - from) / long))
    // The heading goes from one to the next as `smooth` does; this is that, added up.
    const bent = was * t + (heading - was) * (t ** 3 - t ** 4 / 2)
    return sway + (BEND_Z[i - 1] ?? 0) + bent * long + Math.max(0, x - to) * heading + Math.min(0, x - from) * was
}

/** The slice at x when the break has come as far as breakX. */
export function sliceAt(x: number, breakX: number, out: Slice): void {
    placeAt(x, out)
    out.wallZ = wallAt(x)
    const ahead = x - breakX
    // A low hill stays round until the break is there. Only where the wave is all but gone does nothing throw.
    const wild = smooth(20, 40, out.heightM)
    const throws = smooth(10, 24, out.heightM)
    // It rises as the break comes near, goes past vertical, throws, and falls in.
    out.heightM *= 0.86 + 0.14 * smooth(500, 60, ahead)
    const near = smooth(230, 20, ahead) * wild
    out.turnDeg += (Math.max(out.turnDeg, 104) - out.turnDeg) * near
    out.wide += (Math.min(out.wide, 1) - out.wide) * near
    out.turnDeg += (Math.max(out.turnDeg, 280) - out.turnDeg) * smooth(10, -60, ahead) * throws
    const fallen = smooth(-70, -125, ahead)
    out.turnDeg += (96 - out.turnDeg) * fallen * throws
    out.heightM *= 1 - 0.42 * fallen
    out.foam = smooth(-55, -110, ahead)
}

/** One slice's curve in meters, for looking up the nearest point. */
export class Curve {
    readonly z = new Float32Array(ACROSS)
    readonly y = new Float32Array(ACROSS)

    set({ turnDeg, heightM, wide, wallZ, shape, shape2, mix }: Slice): void {
        const at = rowOf(turnDeg)
        const row = Math.floor(at)
        const f = at - row
        const across = heightM * wide
        const a = (shape * ROWS + row) * ACROSS * 4
        const c = (shape2 * ROWS + row) * ACROSS * 4
        const next = ACROSS * 4
        for (let i = 0; i < ACROSS * 4; i += 4) {
            let z = (SLICES[a + i] ?? 0) * (1 - f) + (SLICES[a + next + i] ?? 0) * f
            let y = (SLICES[a + i + 1] ?? 0) * (1 - f) + (SLICES[a + next + i + 1] ?? 0) * f
            if (mix > 0) {
                z += ((SLICES[c + i] ?? 0) * (1 - f) + (SLICES[c + next + i] ?? 0) * f - z) * mix
                y += ((SLICES[c + i + 1] ?? 0) * (1 - f) + (SLICES[c + next + i + 1] ?? 0) * f - y) * mix
            }
            this.z[i / 4] = wallZ + across * z
            this.y[i / 4] = heightM * y
        }
    }

    /** z and y at a fractional index. */
    zAt(k: number): number {
        const i = Math.min(ACROSS - 2, Math.floor(k))
        return (this.z[i] ?? 0) + ((this.z[i + 1] ?? 0) - (this.z[i] ?? 0)) * (k - i)
    }

    yAt(k: number): number {
        const i = Math.min(ACROSS - 2, Math.floor(k))
        return (this.y[i] ?? 0) + ((this.y[i + 1] ?? 0) - (this.y[i] ?? 0)) * (k - i)
    }

    /** The fractional index of the nearest point. */
    nearest(z: number, y: number): number {
        let best = Infinity
        let at = 0
        for (let i = 0; i < ACROSS - 1; i++) {
            const az = this.z[i] ?? 0
            const ay = this.y[i] ?? 0
            const bz = (this.z[i + 1] ?? 0) - az
            const by = (this.y[i + 1] ?? 0) - ay
            const long = bz * bz + by * by
            const f = long < 1e-9 ? 0 : Math.max(0, Math.min(1, ((z - az) * bz + (y - ay) * by) / long))
            const dz = az + bz * f - z
            const dy = ay + by * f - y
            const d = dz * dz + dy * dy
            if (d < best) {
                best = d
                at = i + f
            }
        }
        return at
    }
}
