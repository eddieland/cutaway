/**
 * What a phone says about how it is held, turned into a lean. No page here: readings go in, numbers come out, so that
 * bots can hold a phone too.
 *
 * Everything is measured from the way the phone was held at the start, its middle. A lean is what two hands do with a
 * phone: turn it like a wheel, or, the flatter it lies, push one edge down. Both count in full, and turning around on a
 * chair counts as neither. Lying on your back there is no edge to push down, and the wheel is all there is.
 */

/** Degrees, as `deviceorientation` gives them, and the angle of `screen.orientation`. */
export interface Reading {
    readonly alpha: number
    readonly beta: number
    readonly gamma: number
    readonly screen: number
}

/** x, y, z, w. */
type Turn = readonly [number, number, number, number]
type Three = readonly [number, number, number]

const DEG = Math.PI / 180
/** Half a hand's own wobble: less than this off the middle is no lean at all. */
export const DEAD_DEG = 1.2
/** How far a wrist leans for all of it. The middle one is about what a hand does without the elbow. */
export const FEELS = { calm: 27, normal: 19, quick: 13 } as const
export type Feel = keyof typeof FEELS

/** The most the view follows, in radians. */
const ROLL_MOST = 0.45
const TIP_MOST = 0.42
/** How quickly the middle follows the hand while it is being set. */
const SETTLE = 9
/** The filter: slow for a hand that holds still, out of the way for one that moves. In Hz, and Hz for each rad/s. */
const STILL_HZ = 1.6
const MOVING = 6
const SPEED_HZ = 2.5

const times = (a: Turn, b: Turn): Turn => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]
const back = (q: Turn): Turn => [-q[0], -q[1], -q[2], q[3]]
const about = (axis: 0 | 1 | 2, angle: number): Turn => {
    const s = Math.sin(angle / 2)
    return [axis === 0 ? s : 0, axis === 1 ? s : 0, axis === 2 ? s : 0, Math.cos(angle / 2)]
}
const turned = (q: Turn, [x, y, z]: Three): Three => {
    const [a, b, c] = times(times(q, [x, y, z, 0]), back(q))
    return [a, b, c]
}
const dot = (a: Three, b: Three): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const within = (most: number, x: number): number => Math.max(-most, Math.min(most, x))

/** The turn that takes the screen, as it is being read, to the room. The room's z is up. */
export function turnOf({ alpha, beta, gamma, screen }: Reading): Turn {
    const held = times(times(about(2, alpha * DEG), about(0, beta * DEG)), about(1, gamma * DEG))
    return times(held, about(2, -screen * DEG))
}

/** The one-euro filter (Casiez and others, 2012): it opens up as the hand speeds up, so a flick is not late. */
class Steady {
    value = 0
    private speed = 0

    step(to: number, dtS: number): number {
        const share = (hz: number): number => 1 - Math.exp(-2 * Math.PI * hz * dtS)
        this.speed += ((to - this.value) / Math.max(dtS, 1e-3) - this.speed) * share(SPEED_HZ)
        this.value += (to - this.value) * share(STILL_HZ + MOVING * Math.abs(this.speed))
        return this.value
    }
}

export class Tilt {
    /** -1 away from the wall, 1 into it. */
    lean = 0
    /** For the view, in radians: how far the phone is turned like a wheel to the right, and its top edge toward you. */
    roll = 0
    tip = 0
    feel: Feel = 'normal'
    private now: Turn | null = null
    private middle: Turn | null = null
    private settleS = 0
    private readonly rolls = new Steady()
    private readonly tips = new Steady()

    /** True once the phone has said something. */
    get isFelt(): boolean {
        return this.now !== null
    }

    /** Take a reading. Those with holes in them, which a computer without a sensor sends, are left out. */
    read(alpha: number | null, beta: number | null, gamma: number | null, screen: number): void {
        if (beta === null || gamma === null || !Number.isFinite(beta + gamma + (alpha ?? 0))) {
            return
        }
        this.now = turnOf({ alpha: alpha ?? 0, beta, gamma, screen })
    }

    /** From here on, the way the phone is held is the middle. For `forS` it goes on following the hand. */
    setMiddle(forS: number): void {
        this.middle = this.now
        this.settleS = forS
    }

    step(dtS: number): void {
        const { now } = this
        if (now === null || dtS <= 0) {
            return
        }
        if (this.middle === null || this.settleS > 0) {
            this.settleS -= dtS
            this.middle = between(this.middle ?? now, now, 1 - Math.exp(-dtS * SETTLE))
        }
        const [roll, tip] = apart(this.middle, now)
        this.roll = within(ROLL_MOST, this.rolls.step(within(1, roll), dtS))
        this.tip = within(TIP_MOST, this.tips.step(within(1, tip), dtS))
        const dead = DEAD_DEG * DEG
        const past = Math.max(0, Math.abs(this.rolls.value) - dead) / (FEELS[this.feel] * DEG - dead)
        this.lean = Math.sign(this.rolls.value) * Math.min(1, past)
    }
}

/** A share of the way from one turn to another near it. */
function between(from: Turn, to: Turn, share: number): Turn {
    const near = from[0] * to[0] + from[1] * to[1] + from[2] * to[2] + from[3] * to[3] < 0 ? -share : share
    const mix = (i: 0 | 1 | 2 | 3): number => from[i] * (1 - share) + to[i] * near
    const [x, y, z, w] = [mix(0), mix(1), mix(2), mix(3)]
    const long = Math.hypot(x, y, z, w)
    return [x / long, y / long, z / long, w / long]
}

/** How far the phone has been leaned and tipped since the middle, in radians. */
function apart(middle: Turn, now: Turn): readonly [roll: number, tip: number] {
    // Split into a turn of the whole person around the room's upright, and the rest, which gravity sees.
    const all = times(now, back(middle))
    const long = Math.hypot(all[2], all[3])
    const spin: Turn = long < 1e-6 ? [0, 0, 0, 1] : [0, 0, all[2] / long, all[3] / long]
    const [x, y, z, w] = times(back(spin), all)
    const half = Math.hypot(x, y, z)
    const size = half < 1e-9 ? 2 : (2 * Math.atan2(half, Math.abs(w)) * (w < 0 ? -1 : 1)) / half
    const rest = turned(back(middle), [x * size, y * size, z * size])
    const around = 2 * Math.atan2(spin[2] * (spin[3] < 0 ? -1 : 1), Math.abs(spin[3]))

    const up = turned(back(middle), [0, 0, 1])
    const flat = Math.max(0, up[2])
    const upright = Math.hypot(up[0], up[1])
    const most = Math.max(flat, upright)
    const axis: Three = [0, flat / most, -upright / most]
    // Lying on your back, gravity does not see the wheel: there, and only there, the turn around the upright is it.
    return [dot(axis, rest) + (up[2] < 0 ? dot(axis, up) * around : 0), rest[0] + up[0] * around]
}
