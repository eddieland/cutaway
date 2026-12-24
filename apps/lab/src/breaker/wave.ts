/**
 * One wave, a mountain high, as a formula.
 *
 * The world here travels with the wave, so the wall of water stands still and the sea runs into its foot. X goes along
 * the crest, Y is up, and Z goes into the wall. A slice across the wave is one curve whose direction turns steadily:
 * flat at the foot, steep at the top, and past vertical it throws a roof over whoever is below. Three numbers a slice
 * (how high, how far it turns, where its foot is) make the whole sea. The graphics card reads the same table the
 * collision reads, so what you see is exactly what you touch.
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
/** z, y, length along the curve, unused: for a wave one meter high. */
export const SLICES = new Float32Array(ROWS * ACROSS * 4)

const DEG = Math.PI / 180

function layFace(row: number, turn: number): readonly [number, number] {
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
        const angle = turn * u ** 1.2 * DEG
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

function layBack(row: number, turn: number, tip: readonly [number, number]): void {
    // The outside of the roof runs beside the inside of it, so it bends about as quickly.
    const whole = SLICES[(row * ACROSS + FACE - 1) * 4 + 2] ?? 1
    let [z, y] = tip
    // Round the thin edge of the lip, over the top, and down a long back.
    const over = Math.max(-24, turn - 180)
    const bendsOver = Math.max(0.35, ((over + 24) / turn) * whole * 1.25)
    const ds = 0.006
    const path: number[] = [z, y]
    let gone = 0
    while (y > 0.004 && gone < 9) {
        const round = Math.min(1, gone / 0.05)
        const settle = Math.min(1, Math.max(0, gone - 0.05) / bendsOver)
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

for (let row = 0; row < ROWS; row++) {
    const turn = TURN_MIN + row * TURN_STEP
    layBack(row, turn, layFace(row, turn))
}

/** Where in the table a turn is, as a row and a fraction. */
export function rowOf(turnDeg: number): number {
    return Math.max(0, Math.min(ROWS - 1.001, (turnDeg - TURN_MIN) / TURN_STEP))
}

export function smooth(from: number, to: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - from) / (to - from)))
    return t * t * (3 - 2 * t)
}

/** A place on the course: where, how high, how far the water turns over before the break is even there. */
type Place = readonly [atM: number, heightM: number, turnDeg: number]

/** The course. Read it like a song: a drop, a short room, a rest, a leap, a room, two leaps, and the long room
 * out. */
const PLACES: readonly Place[] = [
    [-400, 74, 84],
    [0, 78, 84],
    [300, 66, 80],
    [400, 60, 112],
    [510, 54, 262],
    [590, 54, 262],
    [690, 58, 104],
    [820, 48, 68],
    [900, 48, 68],
    [1040, 60, 82],
    [1150, 74, 88],
    [1205, 70, 84],
    [1250, 5, 16],
    [1310, 5, 16],
    [1430, 62, 82],
    [1500, 62, 84],
    [1600, 60, 110],
    [1790, 54, 288],
    [2060, 56, 288],
    [2150, 62, 118],
    [2240, 66, 86],
    [2400, 76, 88],
    [2450, 72, 84],
    [2495, 5, 16],
    [2580, 5, 16],
    [2680, 66, 82],
    [2740, 74, 88],
    [2785, 70, 84],
    [2830, 5, 16],
    [2905, 5, 16],
    [3010, 64, 82],
    [3150, 62, 92],
    [3230, 62, 120],
    [3400, 58, 292],
    [3800, 62, 292],
    [3900, 70, 130],
    [3960, 50, 70],
    [4030, 3, 10],
    [9000, 3, 10],
]
/** Where the wall ends under a rider, and where the next one is tall enough to come down on. */
export const GAPS: readonly (readonly [fromM: number, toM: number])[] = [
    [1205, 1395],
    [2450, 2655],
    [2785, 2985],
]
/** The time stops here, at the open end of the last room. */
export const FINISH_M = 3850
/** This far behind the throwing lip the room has fallen in. */
export const CLOSED_M = 92
/** Where a rider falls in again, and how far behind the break then is. */
export const DROPS = [0, 1010, 1420, 2260, 2660, 2990] as const

/** What the wave is at one place, now. */
export interface Slice {
    heightM: number
    turnDeg: number
    footZ: number
    /** 0 green water, 1 broken to foam. */
    foam: number
}

export function createSlice(): Slice {
    return { heightM: 0, turnDeg: 0, footZ: 0, foam: 0 }
}

function placeAt(x: number, out: Slice): void {
    let i = 1
    while (i < PLACES.length - 1 && (PLACES[i]?.[0] ?? 0) < x) {
        i += 1
    }
    const a = PLACES[i - 1] ?? [0, 1, 10]
    const b = PLACES[i] ?? a
    const t = smooth(a[0], b[0], x)
    out.heightM = a[1] + (b[1] - a[1]) * t
    out.turnDeg = a[2] + (b[2] - a[2]) * t
}

/** The crest is not a ruler: the wall leans in and out as it goes. */
export function footAt(x: number): number {
    return Math.sin(x / 210) * 16 + Math.sin(x / 93 + 1.3) * 5
}

/** The slice at x when the break has come as far as breakX. */
export function sliceAt(x: number, breakX: number, out: Slice): void {
    placeAt(x, out)
    out.footZ = footAt(x)
    const ahead = x - breakX
    const wild = smooth(20, 40, out.heightM)
    // It rises as the break comes near, goes past vertical, throws, and falls in.
    out.heightM *= 0.86 + 0.14 * smooth(500, 60, ahead)
    out.turnDeg += (Math.max(out.turnDeg, 104) - out.turnDeg) * smooth(230, 20, ahead) * wild
    out.turnDeg += (Math.max(out.turnDeg, 280) - out.turnDeg) * smooth(10, -60, ahead) * wild
    const fallen = smooth(-70, -125, ahead)
    out.turnDeg += (96 - out.turnDeg) * fallen * wild
    out.heightM *= 1 - 0.42 * fallen
    out.foam = smooth(-55, -110, ahead)
}

/** One slice's curve in meters, for looking up the nearest point. */
export class Curve {
    readonly z = new Float32Array(ACROSS)
    readonly y = new Float32Array(ACROSS)

    set(slice: Slice): void {
        const at = rowOf(slice.turnDeg)
        const row = Math.floor(at)
        const f = at - row
        const a = row * ACROSS * 4
        const b = a + ACROSS * 4
        for (let i = 0; i < ACROSS; i++) {
            this.z[i] =
                slice.footZ + slice.heightM * ((SLICES[a + i * 4] ?? 0) * (1 - f) + (SLICES[b + i * 4] ?? 0) * f)
            this.y[i] = slice.heightM * ((SLICES[a + i * 4 + 1] ?? 0) * (1 - f) + (SLICES[b + i * 4 + 1] ?? 0) * f)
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
