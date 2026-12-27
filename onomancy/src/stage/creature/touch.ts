import { clamp01, damp } from '../core/rng.ts'
import type { Pose } from './pose.ts'
import { hold, rise } from './pose.ts'

/** Seconds from one purr to the next. It is the length of the sound, so that they join. */
const PURR_EVERY_S = 1.72
/** Seconds that an eye is open when something wakes it a little. */
const PEEK_S = 2.4

/**
 * What a hand does to an animal, on top of all else that it does: it adds to a pose and starts no move. Whoever holds
 * the hand sets `patted` and `side`.
 */
export class Touch {
    /** A hand strokes it now. */
    patted = false
    /** Where the hand is: 1 on its left, -1 on its right. */
    side = 0
    /** Seconds of a hand before it gives in. An offended one holds out for a while. */
    pride = 0
    /** How far it has given in, 0 to 1. */
    bliss = 0
    private lean = 0
    private purrIn = 0
    private timeS = 0
    private peekS = PEEK_S
    private peekSide: 1 | -1 = 1

    /** One eye opens, looks, and shuts again. Only a sleeper does this. */
    peek(side: 1 | -1): void {
        this.peekS = 0
        this.peekSide = side
    }

    get peeking(): boolean {
        return this.peekS < PEEK_S
    }

    /** Adds to the pose. True when a purr begins. */
    update(dtS: number, p: Pose, asleep: boolean): boolean {
        this.timeS += dtS
        this.peekS = Math.min(PEEK_S, this.peekS + dtS)
        if (this.patted) {
            this.pride = Math.max(0, this.pride - dtS)
        }
        const holdsOut = this.patted && this.pride > 0
        const gives = this.patted && !holdsOut
        this.bliss = gives ? Math.min(1, this.bliss + dtS * 0.75) : damp(this.bliss, 0, 3.2, dtS)
        this.lean = damp(this.lean, this.patted ? this.side : 0, 3, dtS)
        if (this.peekS < PEEK_S) {
            this.open(p)
        }
        if (holdsOut) {
            // It looks the other way, and it does not move.
            p.headY -= this.side * 0.4
            p.headP -= 0.14
            p.lidL += 0.45
            p.lidR += 0.45
            p.smile -= 0.4
            p.earL -= 0.4
            p.earR -= 0.4
        }
        if (this.bliss > 0.002) {
            this.melt(p, asleep)
        }
        this.purrIn -= dtS
        if (this.bliss < 0.5 || !this.patted) {
            this.purrIn = Math.min(this.purrIn, 0)
            return false
        }
        if (this.purrIn > 0) {
            return false
        }
        this.purrIn = PURR_EVERY_S
        return true
    }

    private melt(p: Pose, asleep: boolean): void {
        const { bliss, lean, timeS } = this
        const on = rise(0, 0.7, bliss)
        const sway = Math.sin(timeS * 2.1) * on
        // Into the hand: the head first, then the weight.
        p.headR -= lean * on * 0.55 - sway * 0.06
        p.headY += lean * on * 0.22
        p.headP -= on * 0.13
        p.reach += on * 0.08
        p.shiftX += lean * on * 0.07
        p.roll -= lean * on * 0.1
        p.smile += on * 0.8
        p.blush += on * 0.5
        p.wag += on * 0.5
        p.puff += on * (0.25 + sway * 0.2)
        // The motor is in all of it.
        p.shiver += rise(0.5, 0.8, bliss) * 0.16
        if (asleep) {
            return
        }
        // The eyes shut last, and slowly.
        const shut = rise(0.2, 0.95, bliss)
        p.lidL += shut * 1.05
        p.lidR += shut * 1.05
        p.lowL += shut * 0.7
        p.lowR += shut * 0.7
        p.browL += on * 0.4
        p.browR += on * 0.4
        p.angle -= on * 0.3
        p.earL -= on * 0.35
        p.earR -= on * 0.35
        p.earDroop += on * 0.45
        p.crouch += on * 0.14
        p.squash += on * 0.025
    }

    private open(p: Pose): void {
        const on = hold(0.02, 0.12, 0.74, 0.98, this.peekS / PEEK_S)
        const left = this.peekSide > 0
        p.lidL -= on * (left ? 1.15 : 0)
        p.lidR -= on * (left ? 0 : 1.15)
        p.lowL -= on * (left ? 0.95 : 0)
        p.lowR -= on * (left ? 0 : 0.95)
        p.browL += on * (left ? 0.9 : -0.3)
        p.browR += on * (left ? -0.3 : 0.9)
        p.earL += on * (left ? 0.9 : 0)
        p.earR += on * (left ? 0 : 0.9)
        p.smile -= on * 0.7
        p.jaw = clamp01(p.jaw - on * 0.2)
    }
}
