import { clamp, copyInto, cosSteps, dot, flatLength, horizontalSpeed, radiansFromSteps, sinSteps, vec } from './math.ts'
import type { Vec3 } from './math.ts'
import { steppingOf } from './settings.ts'
import type { Settings } from './settings.ts'
import { shallowest, sweep } from './world.ts'
import type { Brush, Hit, Hull } from './world.ts'

/** The keys, as bits. */
export const FORWARD = 1
export const BACK = 2
export const LEFT = 4
export const RIGHT = 8
export const JUMP = 16
/** Skis and jetpack only. */
export const SKI = 32
export const JET = 64
/** Back to the last checkpoint. An input like any other, so that a replay goes back too. */
export const RESPAWN = 128

/** One step's input: where the view points (whole steps of a turn) and which keys are down. */
export interface Input {
    yaw: number
    keys: number
}

export interface Mover {
    position: Vec3
    velocity: Vec3
    onGround: boolean
    jumpHeld: boolean
    /** What is left for the jetpack. */
    energy: number
    jetting: boolean
    /** Time left of the slowness a jump causes, under `jumpFatigue`. */
    fatigueMs: number
    /** Rose through the air at the end of the last step, off anything walkable. */
    rising: boolean
    /** What happened in the last step, for the HUD, the sound, the bot and the tests. */
    onRamp: boolean
    /** The normal of the last ramp face touched. */
    rampNormal: Vec3
    /** The ramp piece last touched. */
    rampPiece: Brush | null
    /** Speed lost to the last step's collisions. */
    impact: number
    event: 'none' | 'jump' | 'land' | 'edgebug' | 'rampbug'
}

export const createMover = (at: Vec3): Mover => ({
    position: vec(at.x, at.y, at.z),
    velocity: vec(0, 0, 0),
    onGround: false,
    jumpHeld: false,
    energy: 0,
    jetting: false,
    fatigueMs: 0,
    rising: false,
    onRamp: false,
    rampNormal: vec(0, 1, 0),
    rampPiece: null,
    impact: 0,
    event: 'none',
})

const FATIGUE_MS = 1315.79
const FATIGUE_PER_MS = 0.000_19
const HOP_LIMIT = 1.2
const HOP_KEPT = 0.8
const GROUND_PROBE = 2
const MAX_BUMPS = 8
const MAX_PLANES = 4
/** How often crossing a seam goes wrong under `rampBug`. Tuned, not sourced. */
const RAMP_BUG_ODDS = 1 / 1500
/** Degrees per second that full strafe assist can bend your path. */
const ASSIST_TURN_DEG = 100

/** Take away the part of a velocity that goes into a surface. What is left runs along it. */
export const clip = (v: Vec3, normal: Vec3, out: Vec3): void => {
    const into = Math.min(0, dot(v, normal))
    out.x = v.x - normal.x * into
    out.y = v.y - normal.y * into
    out.z = v.z - normal.z * into
}

/**
 * Push toward `wish`, but only until the speed measured along `wish` reaches `cap`. That one line is surfing: push at
 * a right angle to your flight and the speed along the push is always near zero, so there is always room for more.
 */
export const pushToward = (v: Vec3, wish: Vec3, cap: number, most: number): void => {
    const room = cap - dot(v, wish)
    if (room <= 0) {
        return
    }
    const push = Math.min(room, most)
    v.x += wish.x * push
    v.z += wish.z * push
}

/** The way the keys push, flat and of length 1. False when they push nowhere. */
export const readWish = (input: Input, out: Vec3): boolean => {
    const forward = Number((input.keys & FORWARD) !== 0) - Number((input.keys & BACK) !== 0)
    const side = Number((input.keys & RIGHT) !== 0) - Number((input.keys & LEFT) !== 0)
    const sin = sinSteps(input.yaw)
    const cos = cosSteps(input.yaw)
    out.x = -sin * forward + cos * side
    out.z = -cos * forward - sin * side
    const length = flatLength(out.x, out.z)
    if (length === 0) {
        return false
    }
    out.x /= length
    out.z /= length
    return true
}

export interface World {
    brushes: readonly Brush[]
}

/** The movement step, with its scratch space. One per simulation; it holds no state between steps. */
export const createStepper = (world: World, settings: Settings): ((mover: Mover, input: Input) => void) => {
    const { engine, faults, difficulty } = settings
    const { stepMs } = steppingOf(settings)
    const dt = stepMs / 1000
    const hull: Hull = { radius: engine.hullRadius, height: engine.hullHeight }
    const hit: Hit = { fraction: 1, plane: null, brush: null, stuck: false }
    const wish = vec(0, 0, 0)
    const target = vec(0, 0, 0)
    const entry = vec(0, 0, 0)
    const trial = vec(0, 0, 0)
    const normals = Array.from({ length: MAX_PLANES }, () => vec(0, 0, 0))
    /** Set by `slide`: the highest walkable floor touched this step. */
    let touchedFloor = false
    /** How fast the step began falling. */
    let fallSpeed = 0

    const jump = (mover: Mover): void => {
        const v = mover.velocity
        if (faults.hopSpeedCut) {
            const speed = Math.sqrt(dot(v, v))
            const limit = HOP_LIMIT * engine.runSpeed
            if (speed > limit) {
                const keep = (limit / speed) * HOP_KEPT
                v.x *= keep
                v.y *= keep
                v.z *= keep
            }
        }
        const tired = faults.jumpFatigue ? 1 - mover.fatigueMs * FATIGUE_PER_MS : 1
        v.y = engine.jumpSpeed * tired
        if (faults.jumpFatigue) {
            mover.fatigueMs = FATIGUE_MS
        }
        mover.onGround = false
        mover.event = 'jump'
    }

    const walk = (mover: Mover, wishSpeed: number): void => {
        const v = mover.velocity
        v.y = 0
        const speed = horizontalSpeed(v)
        if (speed > 0) {
            const drop = Math.max(speed, engine.stopSpeed) * engine.friction * dt
            const keep = Math.max(0, speed - drop) / speed
            v.x *= keep
            v.z *= keep
        }
        pushToward(v, wish, wishSpeed, engine.groundAccelerate * wishSpeed * dt)
        if (faults.jumpFatigue && mover.fatigueMs > 0) {
            const tired = 1 - mover.fatigueMs * FATIGUE_PER_MS
            v.x *= tired
            v.z *= tired
        }
    }

    const fly = (mover: Mover, input: Input, wishSpeed: number): void => {
        const v = mover.velocity
        const sides = input.keys & (LEFT | RIGHT)
        const strafing = sides === LEFT || sides === RIGHT
        const speed = horizontalSpeed(v)
        if (difficulty.strafeAssist > 0 && strafing && speed > engine.airSpeedCap) {
            // Bend the path toward the view, by a set angle at most, and keep the speed.
            const lookX = -sinSteps(input.yaw)
            const lookZ = -cosSteps(input.yaw)
            const across = (v.x * lookZ - v.z * lookX) / speed
            const along = (v.x * lookX + v.z * lookZ) / speed
            if (along > 0) {
                const most = radiansFromSteps((ASSIST_TURN_DEG / 360) * 65_536) * dt * difficulty.strafeAssist
                const bend = clamp(across, -most, most)
                const { x, z } = v
                v.x = x - z * bend
                v.z = z + x * bend
                const keep = speed / horizontalSpeed(v)
                v.x *= keep
                v.z *= keep
            }
        }
        const quarter = faults.quarterPush && mover.rising ? 0.25 : 1
        const most = difficulty.airAccelerate * wishSpeed * dt * quarter
        pushToward(v, wish, Math.min(wishSpeed, engine.airSpeedCap), most)
    }

    /** Put the hull just outside a brush it has sunk into, by the nearest face. */
    const liftOut = (mover: Mover, brush: Brush): void => {
        const { plane, depth } = shallowest(brush, mover.position, hull)
        if (plane === null) {
            return
        }
        const push = depth + 1 / 32
        mover.position.x += plane.n.x * push
        mover.position.y += plane.n.y * push
        mover.position.z += plane.n.z * push
        clip(mover.velocity, plane.n, trial)
        copyInto(mover.velocity, trial)
    }

    const touchRamp = (mover: Mover, brush: Brush, normal: Vec3): void => {
        const crossed = mover.rampPiece !== null && mover.rampPiece !== brush && mover.rampPiece.name === brush.name
        mover.rampPiece = brush
        mover.onRamp = true
        copyInto(mover.rampNormal, normal)
        if (!faults.rampBug || !crossed) {
            return
        }
        // Not the engine's own rounding, which this core does not have: the same symptom, as rare, and as blind.
        const noise = (Math.abs(mover.position.x) * 12.9898 + Math.abs(mover.position.z) * 78.233) * 43.7585
        if (noise - Math.floor(noise) < RAMP_BUG_ODDS) {
            mover.velocity.x = 0
            mover.velocity.z = 0
            copyInto(entry, mover.velocity)
            mover.event = 'rampbug'
        }
    }

    /** Move through the world for one step, sliding along what is hit. */
    const slide = (mover: Mover): void => {
        const v = mover.velocity
        copyInto(entry, v)
        fallSpeed = -v.y
        const speedBefore = Math.sqrt(dot(v, v))
        let left = 1
        let held = 0
        for (let bump = 0; bump < MAX_BUMPS && left > 0 && held < MAX_PLANES; bump += 1) {
            target.x = mover.position.x + v.x * dt * left
            target.y = mover.position.y + v.y * dt * left
            target.z = mover.position.z + v.z * dt * left
            sweep(world.brushes, mover.position, target, hull, hit)
            if (hit.stuck && hit.brush !== null) {
                liftOut(mover, hit.brush)
                continue
            }
            if (hit.fraction > 0) {
                mover.position.x += (target.x - mover.position.x) * hit.fraction
                mover.position.y += (target.y - mover.position.y) * hit.fraction
                mover.position.z += (target.z - mover.position.z) * hit.fraction
                copyInto(entry, v)
                held = 0
            }
            if (hit.plane === null) {
                break
            }
            left *= 1 - hit.fraction
            if (hit.brush !== null && hit.plane.kind === 'seam') {
                // The end of the next ramp piece stands a hair proud where a ramp turns. Step onto its face.
                liftOut(mover, hit.brush)
                continue
            }
            const normal = hit.plane.n
            if (normal.y >= engine.walkableNormalY) {
                touchedFloor = true
            } else if (hit.brush?.kind === 'ramp' && normal.y > 0.05) {
                touchRamp(mover, hit.brush, normal)
            }
            const slot = normals[held]
            if (slot === undefined) {
                break
            }
            copyInto(slot, normal)
            held += 1
            resolve(v, held)
        }
        mover.impact = Math.max(0, speedBefore - Math.sqrt(dot(v, v)))
    }

    /** Find a velocity that goes into none of the surfaces held: along one, else down the crease of two, else none. */
    const resolve = (v: Vec3, held: number): void => {
        for (let i = 0; i < held; i += 1) {
            const normal = normals[i]
            if (normal === undefined) {
                continue
            }
            clip(entry, normal, trial)
            if (normals.every((other, j) => j >= held || dot(trial, other) >= -1e-6)) {
                copyInto(v, trial)
                return
            }
        }
        const [a, b] = normals
        if (held === 2 && a !== undefined && b !== undefined) {
            trial.x = a.y * b.z - a.z * b.y
            trial.y = a.z * b.x - a.x * b.z
            trial.z = a.x * b.y - a.y * b.x
            const length = Math.sqrt(dot(trial, trial))
            if (length > 1e-6) {
                const along = dot(entry, trial) / (length * length)
                v.x = trial.x * along
                v.y = trial.y * along
                v.z = trial.z * along
                return
            }
        }
        v.x = 0
        v.y = 0
        v.z = 0
    }

    /** Decide whether there is ground underfoot, and land on it. */
    const settle = (mover: Mover, wasOnGround: boolean): void => {
        const v = mover.velocity
        let ground = false
        if (v.y <= engine.leaveGroundSpeed) {
            copyInto(target, mover.position)
            target.y -= GROUND_PROBE
            sweep(world.brushes, mover.position, target, hull, hit)
            ground = hit.plane !== null && hit.plane.n.y >= engine.walkableNormalY
        }
        if (ground && hit.plane !== null) {
            if (!wasOnGround && !touchedFloor && !faults.landingLuck) {
                // The engines only do this when the step happens to end in contact. Do it every time it helps.
                clip(v, hit.plane.n, trial)
                if (horizontalSpeed(trial) > horizontalSpeed(v)) {
                    copyInto(v, trial)
                }
            }
            mover.position.y += (target.y - mover.position.y) * hit.fraction
            v.y = 0
        } else if (touchedFloor && !wasOnGround) {
            if (faults.edgeBug) {
                mover.event = fallSpeed > 0 ? 'edgebug' : mover.event
            } else {
                ground = true
            }
        }
        if (ground && !wasOnGround) {
            mover.event = 'land'
        }
        mover.onGround = ground
        mover.rising = !ground && v.y > 0
    }

    return (mover, input) => {
        const v = mover.velocity
        const wasOnGround = mover.onGround
        mover.event = 'none'
        mover.onRamp = false
        touchedFloor = false
        const wishSpeed = readWish(input, wish) ? engine.runSpeed : 0
        const jumping = (input.keys & JUMP) !== 0
        // Gravity goes on in two halves, one each side of the move, so the path is right at any tick rate.
        const halfFall = difficulty.gravity * dt * 0.5
        const jumps = mover.onGround && jumping && (!mover.jumpHeld || engine.autoHop)
        if (jumps) {
            jump(mover)
        }
        mover.jumpHeld = jumping
        if (mover.onGround) {
            walk(mover, wishSpeed)
        } else {
            v.y -= halfFall
            fly(mover, input, wishSpeed)
        }
        v.x = clamp(v.x, -engine.maxVelocity, engine.maxVelocity)
        v.y = clamp(v.y, -engine.maxVelocity, engine.maxVelocity)
        v.z = clamp(v.z, -engine.maxVelocity, engine.maxVelocity)
        slide(mover)
        if (!mover.onGround) {
            v.y -= halfFall
        }
        settle(mover, wasOnGround && !jumps)
        mover.fatigueMs = Math.max(0, mover.fatigueMs - stepMs)
    }
}
