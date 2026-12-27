import { pointAhead } from '../core/bot.ts'
import { angleBetween, clamp } from '../core/math.ts'
import { FORWARD, JUMP, LEFT, RIGHT, SKI } from '../core/move.ts'
import type { Run } from '../core/run.ts'

/** Degrees the view turns for each CSS pixel dragged, at a drag speed of 1. */
export const DRAG_DEG_PER_PX = 0.22
/** A thumb swings in an arc, so a turn always drags the view a little up or down. Take most of that away. */
export const DRAG_PITCH_SHARE = 0.45

/** The key that pushes into the ramp under the player, or into the next one while in the air. */
export const strafeToward = (run: Run): number => {
    const { mover, course } = run
    const beside = course.line[run.lineIndex]
    if (mover.onRamp && beside !== undefined) {
        // Not where the line is: a player on the far face needs the other key.
        const face = mover.rampNormal.x * Math.cos(beside.heading) - mover.rampNormal.z * Math.sin(beside.heading)
        return face > 0 ? LEFT : RIGHT
    }
    const next = course.line.slice(run.lineIndex).find((point) => point.side !== 0)
    return next?.side === -1 ? RIGHT : next?.side === 1 ? LEFT : 0
}

/**
 * At the strafe assist Easy has, the view is this heavy when it points at the line, and turns freely from further off.
 * Tuned with the thumb bot, to the least that lets a beginner's thumbs keep up with a beginner's mouse.
 */
const HEAVY = 0.2
const HEAVY_AT_ASSIST = 0.6
const HEAVY_WITHIN = (5 * Math.PI) / 180
const FREE_FROM = (20 * Math.PI) / 180

/**
 * What a drag turns the view by, in radians. A thumb is too coarse to hold a look steady, so on touch the strafe
 * assist steadies it: near the line ahead a drag turns less. It is the same to both sides, and that matters: help that
 * turned more toward the line than away from it let a thumb that only wiggled finish the course. Once the first ramp
 * is touched, on a surf course, and not where the strafe assist is off.
 */
export const helpTurn = (run: Run, yaw: number, turn: number): number => {
    const { mover, course, settings } = run
    if (turn === 0 || settings.ski !== null || run.phase !== 'running' || mover.onGround || mover.rampPiece === null) {
        return turn
    }
    const { x, z } = mover.position
    const speed = Math.hypot(mover.velocity.x, mover.velocity.z)
    const ahead = pointAhead(course.line, run.lineIndex, mover.position, 90 + 0.42 * speed)
    const off = Math.abs(angleBetween(yaw, Math.atan2(x - ahead.x, z - ahead.z)))
    const free = clamp((off - HEAVY_WITHIN) / (FREE_FROM - HEAVY_WITHIN), 0, 1)
    const share = Math.min(1, settings.difficulty.strafeAssist / HEAVY_AT_ASSIST)
    return turn * (1 - (1 - HEAVY) * (1 - free) * share)
}

/** On skis, looking this far off the way you slide leans that way, in radians. */
const LEAN_FROM = 0.06

/** One thumb has no strafe buttons on skis either: the side it looks to is the side the jet pushes to. */
const leanToLook = (run: Run, yaw: number): number => {
    const { x, z } = run.mover.velocity
    const off = Math.hypot(x, z) > 60 ? angleBetween(Math.atan2(-x, -z), yaw) : 0
    return Math.abs(off) < LEAN_FROM ? 0 : off > 0 ? LEFT : RIGHT
}

/** Further than this beside the line, in a gap, the next ramp is off to one side. */
const BESIDE_UNITS = 15

/**
 * The game's own choice of key, for one thumb: on a ramp, into it. In a gap, toward where the next ramp is: holding
 * that ramp's own key too early would push a player who left the last one low into its nose.
 */
const strafeForThumb = (run: Run): number => {
    const inGap = !run.mover.onRamp && run.course.line[run.lineIndex]?.side === 0
    if (inGap && Math.abs(run.astray) > BESIDE_UNITS) {
        return run.astray > 0 ? LEFT : RIGHT
    }
    return strafeToward(run)
}

export interface Hands {
    /** Turn what the fingers hold into the keys for one step. */
    keysFor: (run: Run, held: { keys: number; touching: boolean }, oneThumb: boolean, yaw: number) => number
    reset: () => void
    /** Walk off the start without waiting for a finger: the press that began the run was one. */
    go: () => void
    /** Take over in the middle of a run: whoever was on skis stays on them. */
    carryOn: () => void
    /** Whether that is still ahead. */
    goes: () => boolean
}

/**
 * Touch has no W. On the start platform, any press walks off the edge, and a strafe button already held takes effect
 * in the air. So the first lesson is one button and not three.
 */
export const createHands = (): Hands => {
    let going = false
    let sent = false
    return {
        keysFor(run, { keys, touching }, oneThumb, yaw) {
            if (run.placed !== null && run.phase === 'ready') {
                // Put back at the start by a fall: only a finger that is down now starts again.
                going = sent
            }
            const wants = oneThumb ? touching : keys !== 0
            if (run.settings.ski !== null) {
                going ||= wants
                const held = keys | (oneThumb && going ? SKI | leanToLook(run, yaw) : 0)
                // The jet pushes the way the keys point, and forward is the way to the next gate.
                return held === 0 ? 0 : held | FORWARD
            }
            // The crest of a ramp can be stood on too. Only the platform, before any ramp, is a place to walk.
            if (run.phase === 'ready' || (run.mover.onGround && run.mover.rampPiece === null)) {
                going ||= wants
                return going ? FORWARD | (keys & JUMP) : 0
            }
            going = false
            sent = false
            if (oneThumb) {
                return (keys & JUMP) | strafeForThumb(run)
            }
            return keys & (JUMP | LEFT | RIGHT)
        },
        reset() {
            going = false
            sent = false
        },
        go() {
            sent = true
        },
        carryOn() {
            going = true
        },
        goes: () => sent,
    }
}
