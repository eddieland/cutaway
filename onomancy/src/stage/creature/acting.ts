import type { Temperament } from '../looks/looks.ts'
import type { Pose } from './pose.ts'
import { arc, hold } from './pose.ts'
import type { ActionId, VoiceKind } from './types.ts'

/** What every move is written with: the moment it plays in, and the gestures that many of them share. */

/** Small things it does by itself when nobody asks. */
export type FidgetId =
    | 'shift'
    | 'tilt'
    | 'air'
    | 'behind'
    | 'tall'
    | 'away'
    | 'hops'
    | 'huff'
    | 'stretch'
    | 'paw'
    | 'lick'
export type MoveId = ActionId | FidgetId

/** What a move knows while it runs. `u` goes from 0 to 1. A move only adds to `pose`. */
export interface Moment {
    u: number
    /** Seconds since it began: for shaking and trembling, whose pace does not depend on the move's length. */
    t: number
    pose: Pose
    /** How large it acts, about 0.7 to 1.35. */
    big: number
    /** The side it favors this time. */
    side: 1 | -1
    temper: Temperament
    /** 0 newborn, 1 old. Few moves need it: a small one has less way to go before its nose is in the grass. */
    age: number
    /** Stands on two legs, or on none. */
    upright: boolean
    /** Scratches itself with a hand and not with a hind foot. */
    handy: boolean
    voice: (at: number, kind: VoiceKind, strength: number) => void
    /** A foot that comes down hard. Before 0 is every foot. */
    thud: (at: number, foot: number, weight: number) => void
}

export interface Move {
    /** Seconds, at an even temper. */
    lengthS: number
    /** When a blow lands or a jump peaks, 0 to 1: for a caller who needs something else to happen then. */
    beat: number
    /** Seconds it stays in its last pose when nobody asks for anything else. */
    staysS?: number
    play: (m: Moment) => void
}

/** Lifts one front paw, hand or wing. */
export function paw(p: Pose, side: 1 | -1, out: number, up: number, ahead: number): void {
    if (side > 0) {
        p.foreLx += out
        p.foreLy += up
        p.foreLz += ahead
    } else {
        p.foreRx += out
        p.foreRy += up
        p.foreRz += ahead
    }
}

export function heel(p: Pose, side: 1 | -1, out: number, up: number, ahead: number): void {
    if (side > 0) {
        p.hindLx += out
        p.hindLy += up
        p.hindLz += ahead
    } else {
        p.hindRx += out
        p.hindRy += up
        p.hindRz += ahead
    }
}

export function both(p: Pose, out: number, up: number, ahead: number): void {
    paw(p, 1, out, up, ahead)
    paw(p, -1, out, up, ahead)
}

export function lids(p: Pose, upper: number, lower: number): void {
    p.lidL += upper
    p.lidR += upper
    p.lowL += lower
    p.lowR += lower
}

export function brows(p: Pose, raise: number, angle: number): void {
    p.browL += raise
    p.browR += raise
    p.angle += angle
}

export function ears(p: Pose, x: number): void {
    p.earL += x
    p.earR += x
}

/** Crouch, fly, land, and settle. `a` to `b` is the time in the air. */
export function jump(m: Moment, a: number, b: number, high: number, wind = 0.1): void {
    const { pose: p, u, big } = m
    const down = hold(a - wind, a - wind * 0.35, a - wind * 0.15, a + 0.02, u)
    const land = hold(b - 0.01, b + 0.03, b + 0.05, b + 0.17, u)
    const air = arc(a, b, u)
    p.hop += air * high * big
    p.crouch += (down * 0.5 + land * 0.6) * Math.min(1.2, 0.5 + high * 2)
    p.squash += down * 0.1 + land * 0.16 - hold(a - 0.01, a + 0.03, a + 0.06, b, u) * 0.14
    p.flare += air
    ears(p, -down * 0.5 + arc(a + (b - a) * 0.4, b + 0.05, u) * 0.9 - land * 0.5)
    m.thud(b, -1, Math.min(1, 0.35 + high * 1.6))
}

/** Front down, rump up, everything as long as it goes. */
export function stretchOut(m: Moment, on: number): void {
    const { pose: p } = m
    if (m.upright) {
        both(p, on * 0.4, on * 1.7, on * 0.2)
        p.crouch -= on * 0.25
        p.squash -= on * 0.08
        p.headP -= on * 0.4
    } else {
        p.pitch += on * 0.36
        p.crouch += on * 0.2
        both(p, on * 0.1, 0, on * 0.6)
        p.headP -= on * 0.3
    }
    p.puff += on * 0.6
    p.jaw += on * 0.75
    p.tongue += on * 0.7
    p.tailUp += on * 1.1
    ears(p, -on * 0.7)
}

export function fierce(p: Pose, on: number): void {
    lids(p, on * 0.2, on * 0.4)
    brows(p, -on * 0.5, on * 1.1)
    p.smile -= on * 0.7
    p.pupil -= on * 0.2
    ears(p, -on * 0.9)
    p.tailUp += on * 0.5
}
