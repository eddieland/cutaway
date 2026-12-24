/**
 * The rider: a point that slides without friction.
 *
 * Pressing toward the wall is a small push, sideways to where you look, while you do not already move that way.
 * On a steep face that push holds you up, and turning your eyes turns your path: look into the wall and you climb, look
 * away and you fall. That is the whole of the steering. Height is speed, and the water is quickest just ahead of the
 * break.
 */
import { ACROSS, Curve, FACE, FINISH_M, createSlice, sliceAt, smooth } from './wave.ts'

export const STEP_S = 1 / 120
export const GRAVITY = 15
/** Sideways speed a push can give, in m/s. */
const PUSH_CAP = 1.1
const PUSH_STEP = 0.9
/** The push of the pocket, in m/s2, and the drag that makes 88 m/s its end. */
const POCKET = 19
const DRAG = POCKET / 88 ** 2
export const EYE_M = 1.5

export interface Rider {
    x: number
    y: number
    z: number
    vx: number
    vy: number
    vz: number
    /** Seconds since the first drop, and whether the time still runs. */
    timeS: number
    /** How far the break has come. */
    breakX: number
    /** Seconds in which the break holds its breath: the first drop starts close to it. */
    graceS: number
    /** 1 on the water, fading in the air. */
    contact: number
    /** Where on the curve: 0 the foot, 1 the lip, above it the back. */
    up: number
    /** The water's normal where the rider last touched it. */
    nx: number
    ny: number
    nz: number
    /** How hard the last landing was, in m/s; the page takes it and sets it back to 0. */
    landed: number
    airS: number
    /** Seconds spent where the wave has already gone by, or on the flat with no speed. */
    lostS: number
    /** 1 deep in the room under the lip. */
    inside: number
    state: 'riding' | 'swallowed' | 'lost' | 'home'
}

/** What the hands do: strafe -1 (away) to 1 (into the wall), forward, and where the eyes look, radians to the right. */
export interface Hands {
    side: number
    ahead: number
    yaw: number
}

export function createRider(): Rider {
    return {
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        timeS: 0,
        breakX: 0,
        graceS: 0,
        contact: 0,
        up: 0,
        nx: 0,
        ny: 1,
        nz: 0,
        landed: 0,
        airS: 0,
        lostS: 0,
        inside: 0,
        state: 'riding',
    }
}

const slice = createSlice()
const slice2 = createSlice()
const curve = new Curve()
const curve2 = new Curve()

/** Put the rider in the air over the face, already falling, with the break a safe way behind. */
export function dropIn(rider: Rider, x: number): void {
    rider.breakX = x - 215
    sliceAt(x + 70, rider.breakX, slice)
    curve.set(slice)
    // Over a place two thirds up, a second and a half of falling away from it.
    const k = FACE * 0.66
    Object.assign(rider, {
        x,
        y: curve.yAt(k) + 34,
        z: curve.zAt(k) - 9,
        vx: 46,
        vy: -8,
        vz: 3,
        contact: 0,
        up: 0.6,
        landed: 0,
        airS: 0,
        lostS: 0,
        inside: 0,
        graceS: 0,
        state: 'riding',
    })
}

/** The very first drop: over the shoulder of the break itself, which then lets you get away. */
export function dropFirst(rider: Rider): void {
    dropIn(rider, 0)
    rider.timeS = 0
    rider.breakX = -118
    rider.graceS = 2.2
}

/** How fast the break runs along the crest at a place, in m/s. */
export function paceAt(x: number): number {
    return 48 + 5 * smooth(300, 1500, x) + 5 * smooth(2300, 3300, x)
}

function touch(rider: Rider, step: number): void {
    sliceAt(rider.x, rider.breakX, slice)
    curve.set(slice)
    const k = curve.nearest(rider.z, rider.y)
    const pz = curve.zAt(k)
    const py = curve.yAt(k)
    rider.up = k / (FACE - 1)
    // Two directions on the water: across the slice, and along the crest to the next one.
    const a = Math.min(ACROSS - 1.5, Math.max(0, k - 0.5))
    const tz = curve.zAt(a + 1) - curve.zAt(a)
    const ty = curve.yAt(a + 1) - curve.yAt(a)
    sliceAt(rider.x + 0.6, rider.breakX, slice2)
    curve2.set(slice2)
    const lz = (curve2.zAt(k) - pz) / 0.6
    const ly = (curve2.yAt(k) - py) / 0.6
    // The normal, out of the water: the hollow side of the curve.
    let nx = ly * tz - lz * ty
    let ny = tz
    let nz = -ty
    nx = -nx
    const long = Math.hypot(nx, ny, nz)
    nx /= long
    ny /= long
    nz /= long
    let gap = (rider.y - py) * ny + (rider.z - pz) * nz
    // Past the foot the sea is flat.
    if (k < 0.02 && rider.z < pz) {
        nx = 0
        ny = 1
        nz = 0
        gap = rider.y
    }
    rider.inside = smooth(120, 190, slice.turnDeg) * smooth(0.98, 0.7, Math.abs(rider.up - 0.45) + 0.3)
    if (gap > 0.35 || gap < -6) {
        rider.contact = Math.max(0, rider.contact - step * 7)
        rider.airS += step
        return
    }
    if (gap < 0) {
        rider.x -= nx * gap
        rider.y -= ny * gap
        rider.z -= nz * gap
    }
    // How fast the water itself moves outward here, as the wave rises and throws.
    sliceAt(rider.x, rider.breakX + paceAt(rider.breakX) * 0.05, slice2)
    curve2.set(slice2)
    const out = ((curve2.yAt(k) - py) * ny + (curve2.zAt(k) - pz) * nz) / 0.05
    const into = rider.vx * nx + rider.vy * ny + rider.vz * nz - Math.max(-12, Math.min(12, out))
    if (into < 0) {
        const before = Math.hypot(rider.vx, rider.vy, rider.vz)
        rider.vx -= nx * into
        rider.vy -= ny * into
        rider.vz -= nz * into
        // Sliding water turns a fall into speed. Only a belly flop costs.
        const after = Math.max(1, Math.hypot(rider.vx, rider.vy, rider.vz))
        const kept = Math.min(before, after + Math.max(0, before - after) * (into < -26 ? 0.55 : 0.96))
        rider.vx *= kept / after
        rider.vy *= kept / after
        rider.vz *= kept / after
        if (rider.airS > 0.25) {
            rider.landed = Math.max(rider.landed, -into)
        }
        rider.airS = 0
    }
    if (gap < 0.15) {
        rider.contact = 1
    }
    rider.nx = nx
    rider.ny = ny
    rider.nz = nz
}

/** The pocket: full from deep under the lip to a little ahead of it, and little left far out. */
export function pocketAt(aheadM: number): number {
    return 0.16 + 0.84 * smooth(300, 40, aheadM)
}

/**
 * Holding on is enough: near an open lip, or in the air just over it, whoever presses into the wall without looking
 * into it is kept on this side of the wave. Looking into the wall is how you say that you mean to go over.
 */
function guardLip(rider: Rider, hands: Hands, step: number): number {
    if (hands.side <= 0 || slice.turnDeg > 125) {
        return 0
    }
    const into = hands.yaw - Math.atan2(rider.vz, Math.max(1, rider.vx))
    if (slice.heightM < 40) {
        // Between two peaks: the same promise, kept in the air. The next face is where the last one was.
        const over = rider.z + rider.vz * 0.5 - (slice.footZ + 32)
        const held = smooth(0.6, 0.35, into) * smooth(0, 4, over)
        rider.vz -= Math.min(50, Math.max(0, over) * 9) * held * step
        return held
    }
    const lipY = curve.y[FACE - 1] ?? 0
    const lipZ = curve.z[FACE - 1] ?? 0
    const held = smooth(0.42, 0.2, into) * smooth(lipY * 0.72, lipY * 0.98, rider.y)
    if (held > 0 && rider.up < 1.4) {
        const high = smooth(lipY * 0.86, lipY * 0.97, rider.y)
        rider.vy -= (Math.max(0, rider.vy) * 5.5 + high * 24) * held * step
        const over = rider.z + rider.vz * 0.35 - (lipZ - 2.5)
        if (over > 0) {
            rider.vz -= Math.min(60, over * 14) * held * step
        }
        return held * high
    }
    return 0
}

export function stepRider(rider: Rider, hands: Hands): void {
    const step = STEP_S
    rider.timeS += step
    const far = rider.x - rider.breakX
    // The break never waits, and does not let itself be forgotten.
    rider.breakX += paceAt(rider.breakX) * (1 + 0.5 * smooth(260, 800, far)) * (rider.graceS > 0 ? 0.1 : 1) * step
    rider.graceS = Math.max(0, rider.graceS - step)

    const cos = Math.cos(hands.yaw)
    const sin = Math.sin(hands.yaw)
    const wet = rider.contact > 0.6
    if (hands.side !== 0 || hands.ahead !== 0) {
        // Where the push goes: sideways to the eyes. Forward alone does a little, so that no key is dead.
        const long = Math.hypot(hands.side, hands.ahead * 0.35)
        let ax = (cos * hands.ahead * 0.35 - sin * hands.side) / long
        let ay = 0
        let az = (sin * hands.ahead * 0.35 + cos * hands.side) / long
        const has = rider.vx * ax + rider.vz * az
        const held = guardLip(rider, hands, step)
        const cap = PUSH_CAP * (1 - held * 1.5)
        const add = Math.min(PUSH_STEP, Math.max(0, cap - has)) * Math.min(1, long)
        if (wet) {
            const into = ax * rider.nx + az * rider.nz
            ax -= rider.nx * into
            ay -= rider.ny * into
            az -= rider.nz * into
        }
        const before = Math.hypot(rider.vx, rider.vy, rider.vz)
        rider.vx += ax * add
        rider.vy += ay * add
        rider.vz += az * add
        // A push turns the path. It may add speed, but a turn never eats it.
        const after = Math.hypot(rider.vx, rider.vy, rider.vz)
        if (after < before && after > 1) {
            rider.vx *= before / after
            rider.vy *= before / after
            rider.vz *= before / after
        }
    }
    rider.vy -= GRAVITY * step
    const speed = Math.hypot(rider.vx, rider.vy, rider.vz)
    if (wet && speed > 0.1) {
        const steep = Math.sqrt(Math.max(0, 1 - Math.max(0, rider.ny) ** 2))
        const flat = smooth(0.35, 0.12, steep) * smooth(12, 4, rider.y)
        const slope = Math.max(steep, rider.inside)
        const gain = POCKET * Math.max(pocketAt(far), rider.inside) * slope * (rider.up < 1.02 ? 1 : 0)
        const pull = (gain * 0.4 - DRAG * speed * speed - flat * (1 - rider.inside) * (4 + speed * 0.35)) * step
        // Most of the push is along the crest, whichever way the board points: the wave runs that way too.
        const on = gain * 0.6 * step
        rider.vx += on * (1 - rider.nx * rider.nx)
        rider.vy -= on * rider.nx * rider.ny
        rider.vz -= on * rider.nx * rider.nz
        rider.vx += (rider.vx / speed) * pull
        rider.vy += (rider.vy / speed) * pull
        rider.vz += (rider.vz / speed) * pull
    }
    rider.x += rider.vx * step
    rider.y += rider.vy * step
    rider.z += rider.vz * step
    touch(rider, step)

    const gone = rider.up > 1.05 && rider.contact > 0.5
    const stuck = speed < 14 && wet
    rider.lostS = gone || stuck ? rider.lostS + step : Math.max(0, rider.lostS - step * 2)
    if (rider.x >= FINISH_M) {
        rider.state = 'home'
    } else if (rider.x < rider.breakX - 92) {
        rider.state = 'swallowed'
    } else if (rider.lostS > 1.3) {
        rider.state = 'lost'
    }
}
