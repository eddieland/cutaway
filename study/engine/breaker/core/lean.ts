/**
 * Riding by leaning, for a phone that is tilted. With a mouse the eyes steer and a key presses into the wall. Here one
 * lean does both, as on a real board: it is the angle of the board on the water, however steep the water stands.
 *
 * A level phone does not press, so the board slowly slides down. A little lean holds the line, more climbs, and a lean
 * away drops. The wave and the wind are the same as for a mouse, since `stepRider` moves the rider in both.
 * The hands are different, and have to be: a push sideways to the eyes, which is what a mouse gives, does
 * next to
 * nothing where the wall is upright, and a wrist that cannot be seen to work there loses the board.
 */
import { GRAVITY, STEP_S, stepRider } from './rider.ts'
import type { Hands, Rider } from './rider.ts'
import { createSlice, wallAt, sliceAt, smooth } from './wave.ts'

/** The angle of the board on the wall at a full lean, and how far it hangs down with none, in radians. */
const FULL = 1.05
const HANG = 0.12
/** How quickly the board turns to where the lean says, in 1/s, and the most it turns, in rad/s. */
const QUICK = 7
const TURN = 2
/** The same in the air, where there is no water to turn against. */
const AIR_FULL = 0.5
const AIR_TURN = 0.5
/** A lean past this means it: over the lip and into the air. */
const OVER = 0.8
/** What is left of a climb at the lip when the lean does not mean it. */
const SLOWED = 0.5

/**
 * How much harder the break runs after whoever gets away from it, in m/s, and from how far. A lean loses the wall less
 * often than a mouse does, so it can bear the break at its neck, and there the water is quickest. Without this the
 * break was 294 m behind on average and out of the picture; with it 139 m, and the same hands still get home.
 */
const CHASE = 20
const NEAR = 60

const slice = createSlice()
const free: Hands = { side: 0, ahead: 0, yaw: 0 }

/** Which way the wall runs here, as the eyes would have to be turned to look along it. */
export const alongAt = (x: number): number => Math.atan2(wallAt(x + 40) - wallAt(x - 5), 45)

/** The angle on the wall that a lean asks for. Near the lip the board runs along it, unless the lean says over. */
function climbOf(rider: Rider, lean: number): number {
    sliceAt(rider.x, rider.breakX, slice)
    // Under a roof there is no over: up there the water only throws you back.
    const room = smooth(115, 135, slice.turnDeg)
    const means = smooth(OVER, 0.95, lean) * (1 - room)
    const climb = lean * FULL - HANG
    // The lip slows a climb down and does not stop it: a hand that never eases off still goes over the back.
    const least = Math.max(0, climb) * SLOWED * (1 - room)
    const most = Math.min(climb, Math.max(least, (0.86 - 0.12 * room - rider.up) * 4))
    return climb + (most - climb) * (1 - means)
}

const toward = (from: number, to: number, most: number): number => {
    const off = Math.atan2(Math.sin(to - from), Math.cos(to - from))
    return Math.max(-most, Math.min(most, off * QUICK)) * STEP_S
}

/** Turn the path on the water, as a rail does: it costs no speed and gives none. */
function carve(rider: Rider, lean: number): void {
    const { nx, ny, nz, vx, vy, vz } = rider
    // Along the crest on this water, and up it.
    const along = alongAt(rider.x)
    let [ax, ay, az] = [Math.cos(along), 0, Math.sin(along)]
    const off = ax * nx + az * nz
    ax -= nx * off
    ay -= ny * off
    az -= nz * off
    const long = Math.max(0.1, Math.hypot(ax, ay, az))
    ax /= long
    ay /= long
    az /= long
    const [ux, uy, uz] = [ay * nz - az * ny, az * nx - ax * nz, ax * ny - ay * nx]
    const on = vx * ax + vy * ay + vz * az
    const up = vx * ux + vy * uy + vz * uz
    // Gravity bends the path down the wall. The rail carries that, or the same lean would mean another angle on every
    // wall, and one lean would hold the board all by itself at the height where the two cancel out.
    const angle = Math.atan2(up, on)
    const sag = (GRAVITY * (uy * Math.cos(angle) - ay * Math.sin(angle))) / Math.max(20, Math.hypot(on, up))
    const turn = toward(angle, climbOf(rider, lean), TURN) + sag * STEP_S
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
    const [onNow, upNow] = [on * cos - up * sin - on, up * cos + on * sin - up]
    rider.vx += ax * onNow + ux * upNow
    rider.vy += ay * onNow + uy * upNow
    rider.vz += az * onNow + uz * upNow
}

/**
 * The sea in front of the wave is flat, and carries. Out there, below a roof, the nearest point of the curve is the lip
 * high above, so `stepRider` does not know of any water: whoever drops too far would fall through the sea.
 * Now the board skates on it, loses its speed, and the ride is lost as "too slow, too low" unless the lean
 * leads back in time.
 */
function floatOn(rider: Rider): void {
    if (rider.y < 0) {
        Object.assign(rider, { y: 0, vy: Math.max(0, rider.vy), nx: 0, ny: 1, nz: 0, contact: 1, up: 0, airS: 0 })
    }
}

/** One step of a ride by leaning: -1 away from the wall, 1 into it. */
export function stepLeaning(rider: Rider, lean: number): void {
    if (rider.contact > 0.6) {
        carve(rider, lean)
    } else {
        const turn = toward(Math.atan2(rider.vz, rider.vx), alongAt(rider.x) + lean * AIR_FULL, AIR_TURN)
        const { vx, vz } = rider
        rider.vx = vx * Math.cos(turn) - vz * Math.sin(turn)
        rider.vz = vz * Math.cos(turn) + vx * Math.sin(turn)
    }
    stepRider(rider, free)
    floatOn(rider)
    const far = rider.x - rider.breakX
    rider.breakX += CHASE * smooth(NEAR, NEAR + 120, far) * STEP_S
}
