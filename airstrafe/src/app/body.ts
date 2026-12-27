import { clamp } from '../core/math.ts'
import type { Vec3 } from '../core/math.ts'
import type { Run } from '../core/run.ts'

/** What the player's body does with the run: it leans, it gives on a landing, and it is pushed on by a clean one. */

/** The run came down on a ramp. */
export interface Touchdown {
    /** How fast it went into the face, in units a second. */
    impact: number
    /** It came from another ramp, and not from a hop along this one or from the first drop. */
    isTransfer: boolean
    /** 0 to 1: how much of a transfer's speed was kept. Anything else has none. */
    clean: number
}

/** Off the ramp for less than this is only a tremble. */
const HOP_MS = 100
/** Half of the expert bot's transfers cost less than 2.2 of a hundred, and half of the beginner's more than 4. */
const CLEAN_LOSS = 0.025
const ROUGH_LOSS = 0.07

export interface Feet {
    /** Whether the run begins on a ramp, as one that is taken over in the middle can. */
    begin: (onRamp: boolean) => void
    /** After every step. `velocity` is what it was before the step. */
    after: (run: Run, velocity: Vec3, wallMs: number) => Touchdown | null
    /** On a ramp, as the body has it: a tremble is not the air. */
    isDown: () => boolean
}

export const createFeet = (): Feet => {
    let offMs = HOP_MS
    /** The ramp it left, or null before the first one and after a fall. */
    let left: number | null = null
    return {
        isDown: () => offMs < HOP_MS,
        begin(onRamp) {
            offMs = onRamp ? 0 : HOP_MS
            left = null
        },
        after({ mover, news, course, lineIndex }, velocity, wallMs) {
            if (news === 'fall') {
                offMs = HOP_MS
                left = null
                return null
            }
            if (!mover.onRamp) {
                offMs += wallMs
                return null
            }
            const wasOffMs = offMs
            offMs = 0
            const beside = course.line[lineIndex]
            const from = left
            left = beside === undefined || beside.side === 0 ? left : beside.section
            if (wasOffMs < HOP_MS) {
                return null
            }
            const { x, y, z } = velocity
            const n = mover.rampNormal
            const now = mover.velocity
            const lost = 1 - Math.hypot(now.x, now.y, now.z) / Math.max(1, Math.hypot(x, y, z))
            const isTransfer = from !== null && left !== from
            return {
                isTransfer,
                impact: Math.max(0, -(x * n.x + y * n.y + z * n.z)),
                clean: isTransfer ? clamp((ROUGH_LOSS - lost) / (ROUGH_LOSS - CLEAN_LOSS), 0, 1) : 0,
            }
        },
    }
}

/** Radians into the ramp, for a face that stands upright beside the player. */
const LEAN = 0.115
const CALM_LEAN = 0.075
/** Before a landing the lean has already begun, by this share. */
const READY = 0.3
/** Units the eyes go down for every unit a second into the face, and the most. */
const GIVES = 0.024
const GIVES_MOST = 10
/** Degrees from top to bottom that a clean transfer opens the picture by, of which a good half is seen at once. */
const PUSH = 5
const PUSH_COMES_MS = 70
const PUSH_GOES_MS = 380
const STEP_S = 1 / 240

export interface Body {
    /** A new run, or one that goes on elsewhere. The lean stays and finds its own way. */
    begin: () => void
    land: (touchdown: Touchdown) => void
    /** `onto`: how much the face beside the player looks to the right, -1 to 1. In the air it is the next one's. */
    move: (elapsedMs: number, onto: number, onRamp: boolean) => void
    /** Radians, units and degrees for the camera. */
    now: { roll: number; drop: number; push: number }
}

/** With `isCalm`, for people whom moving pictures make ill, it leans less and does nothing else. */
export const createBody = (isCalm: () => boolean): Body => {
    const now = { roll: 0, drop: 0, push: 0 }
    let rollSpeed = 0
    let dropSpeed = 0
    /** What is left to come of the push. */
    let owed = 0

    return {
        now,
        begin() {
            Object.assign(now, { drop: 0, push: 0 })
            dropSpeed = 0
            owed = 0
        },
        land({ impact, clean }) {
            if (isCalm()) {
                return
            }
            // A spring that is hit: it is deepest a twentieth of a second later, and comes up without a bounce.
            // Hit again on the way down, they have only so much left to give.
            dropSpeed = Math.min(dropSpeed + impact * GIVES * 18 * Math.E, Math.max(0, GIVES_MOST - now.drop) * 18 * Math.E)
            owed = PUSH * clean
        },
        move(elapsedMs, onto, onRamp) {
            const calm = isCalm()
            const goal = -onto * (calm ? CALM_LEAN : LEAN) * (onRamp ? 1 : calm ? 0 : READY)
            const [stiff, damp] = calm ? [115, 21.4] : [110, 15]
            for (let left = Math.min(elapsedMs, 120) / 1000; left > 0; left -= STEP_S) {
                const s = Math.min(left, STEP_S)
                rollSpeed += ((goal - now.roll) * stiff - rollSpeed * damp) * s
                now.roll += rollSpeed * s
                dropSpeed += (-now.drop * 18 * 18 - dropSpeed * 36) * s
                now.drop += dropSpeed * s
            }
            const comes = owed * (1 - Math.exp(-elapsedMs / PUSH_COMES_MS))
            owed -= comes
            now.push = now.push * Math.exp(-elapsedMs / PUSH_GOES_MS) + comes
        },
    }
}
