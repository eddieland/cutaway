import type { Move } from './acting.ts'
import type { Pose } from './pose.ts'
import { arc, hold, swing } from './pose.ts'
import type { FolkActionId } from './types.ts'

/** What a person does with their hands and face while they talk. An animal can do these too, and looks silly. */

function hand(p: Pose, side: 1 | -1, out: number, up: number, ahead: number): void {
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

export const FOLK_MOVES: Record<FolkActionId, Move> = {
    /** One hand turns over in front of the waistcoat, and the other joins in. */
    talk: {
        lengthS: 2.6,
        beat: 0.3,
        play: ({ pose: p, u, side, t }) => {
            const on = hold(0.03, 0.16, 0.76, 1, u)
            const other = hold(0.38, 0.5, 0.78, 1, u)
            const beat = Math.sin(t * 6.4)
            hand(p, side, 0.12 * on, (0.62 + beat * 0.12) * on, 0.5 * on)
            hand(p, side > 0 ? -1 : 1, 0.12 * other, (0.52 - beat * 0.12) * other, 0.46 * other)
            p.headP += Math.sin(t * 5.1) * 0.06 * on
            p.headR += side * 0.1 * on - side * 0.16 * other
            p.shiftX -= side * 0.02 * on
            p.browL += (0.3 + 0.3 * beat) * on
            p.browR += (0.3 + 0.3 * beat) * on
            p.smile += 0.3 * on
        },
    },
    wave: {
        lengthS: 2.4,
        beat: 0.35,
        play: ({ pose: p, u, side, voice }) => {
            const on = hold(0.05, 0.2, 0.8, 1, u)
            hand(p, side, 0.3 * on + swing(0.2, 0.86, 3, u) * 0.34, 1.72 * on, 0.22 * on)
            p.roll -= side * 0.06 * on
            p.headR += side * 0.16 * on
            p.crouch -= 0.12 * on
            p.smile += 0.9 * on
            p.jaw += arc(0.12, 0.4, u) * 0.4
            p.browL += 0.6 * on
            p.browR += 0.6 * on
            p.lowL += 0.3 * on
            p.lowR += 0.3 * on
            voice(0.14, 'hello', 0.6)
        },
    },
    /** An arm out to her left, which is the right of the picture: over there. */
    point: {
        lengthS: 2.6,
        beat: 0.3,
        play: ({ pose: p, u }) => {
            const side = 1
            const on = hold(0.05, 0.2, 0.78, 1, u)
            hand(p, side, 0.9 * on, (1.12 + arc(0.2, 0.36, u) * 0.12) * on, 0.5 * on)
            p.twist += side * 0.16 * on
            p.headR -= side * 0.08 * on
            p.shiftX += side * 0.03 * on
            p.browL += 0.4 * on
            p.browR += 0.4 * on
            p.smile += 0.25 * on
        },
    },
    /** Both hands up, both shoulders up, and one side of the mouth. */
    shrug: {
        lengthS: 2,
        beat: 0.4,
        play: ({ pose: p, u, side, voice }) => {
            const on = hold(0.08, 0.26, 0.6, 0.95, u)
            hand(p, 1, 0.5 * on, 0.72 * on, 0.35 * on)
            hand(p, -1, 0.5 * on, 0.72 * on, 0.35 * on)
            p.puff += 0.7 * on
            p.neckP += 0.12 * on
            p.headR += side * 0.26 * on
            p.browL += 0.9 * on
            p.browR += 0.9 * on
            p.smirk += side * 0.5 * on
            p.lidL += 0.25 * on
            p.lidR += 0.25 * on
            voice(0.24, 'sigh', 0.3)
        },
    },
    nod: {
        lengthS: 1.7,
        beat: 0.3,
        play: ({ pose: p, u }) => {
            const on = hold(0.03, 0.14, 0.8, 1, u)
            p.headP += on * 0.06 + (arc(0.08, 0.36, u) * 0.3 + arc(0.4, 0.66, u) * 0.22)
            p.lidL += on * 0.3
            p.lidR += on * 0.3
            p.lowL += on * 0.3
            p.lowR += on * 0.3
            p.smile += on * 0.7
        },
    },
    /** Hands on the belt, chin down, and one eyebrow with an opinion. */
    hips: {
        lengthS: 2.8,
        beat: 0.4,
        play: ({ pose: p, u, side }) => {
            const on = hold(0.05, 0.2, 0.82, 1, u)
            hand(p, 1, -0.16 * on, 0.3 * on, 0.3 * on)
            hand(p, -1, -0.16 * on, 0.3 * on, 0.3 * on)
            p.wide += 0.15 * on
            p.headP += 0.08 * on
            p.headR += side * 0.18 * on
            p.browL += on * (side > 0 ? 1 : -0.35)
            p.browR += on * (side > 0 ? -0.35 : 1)
            p.lidL += on * (side > 0 ? 0 : 0.32)
            p.lidR += on * (side > 0 ? 0.32 : 0)
            p.smirk += side * 0.55 * on
            p.smile += 0.25 * on
        },
    },
    /** One hand holds a page that nobody else sees, and the other one writes on it. */
    write: {
        lengthS: 3,
        beat: 0.5,
        play: ({ pose: p, u, t }) => {
            const on = hold(0.06, 0.18, 0.84, 1, u)
            hand(p, 1, -0.25 * on, 0.4 * on, 0.62 * on)
            hand(p, -1, -0.3 * on + Math.sin(t * 13) * 0.05 * on, (0.5 + Math.sin(t * 26) * 0.02) * on, 0.66 * on)
            p.headP += 0.42 * on
            p.gazeY -= 0.5 * on
            p.gazeOn += on
            p.browL -= 0.25 * on
            p.browR -= 0.25 * on
        },
    },
}
