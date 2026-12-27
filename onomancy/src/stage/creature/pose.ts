import { smoothstep } from '../core/rng.ts'

/**
 * How it stands, as plain numbers that mean the same thing on every plan. Moods, moves and fidgets only add to these;
 * a spring on each number does the rest, so nothing pops, everything overshoots a little, and the head arrives after
 * the body. The value here is that spring's frequency in Hz. 0 is no spring: the number goes straight to the body.
 *
 * Angles are radians and follow the rig: pitch tips forward and down, yaw turns to its left, roll leans to its right.
 */
export const CHANNELS = {
    /** 0 stands, 1 has its belly on the ground, below 0 is on its toes. */
    crouch: 4.2,
    /** 1 sits down. */
    sit: 2.2,
    /** 1 has its mouth on the ground in front of it. */
    bow: 3,
    /** Leans over its planted feet, in body heights. */
    shiftX: 3.4,
    shiftZ: 4.2,
    pitch: 4.6,
    yaw: 4,
    roll: 6,
    /** The back: arched forward, curved to its left, twisted. */
    bend: 4,
    side: 3.4,
    twist: 6,
    puff: 3,
    /** Feet wider apart, in leg lengths. */
    wide: 4,
    /** All of it, feet too, in body heights and radians. */
    hop: 0,
    hopX: 0,
    hopZ: 0,
    spin: 0,
    tipRoll: 0,
    tipPitch: 0,
    /** Above 0 is low and wide. */
    squash: 7,
    /** The neck and the head, against the horizon and not against the body. */
    neckP: 3.6,
    headP: 4.4,
    headY: 4,
    headR: 3.6,
    /** The neck reaches out, in head sizes. */
    reach: 4,
    /** Where each foot, hand or wing tip goes from its place, in leg lengths: outward, up, ahead. */
    foreLx: 6,
    foreLy: 6,
    foreLz: 6,
    foreRx: 6,
    foreRy: 6,
    foreRz: 6,
    hindLx: 6,
    hindLy: 6,
    hindLz: 6,
    hindRx: 6,
    hindRy: 6,
    hindRz: 6,
    /** -1 flat back, 1 pricked. */
    earL: 5,
    earR: 5,
    /** Ears hang out to the sides. */
    earDroop: 3,
    tailUp: 3.4,
    tailSide: 3.4,
    tailCurl: 3,
    wag: 3,
    /** 1 is all of it hidden: in a ball, in a shell, or under the ground. `Manner.tuck` says how a plan hides. */
    tuck: 4,
    /** A long body draws itself together (above 0) or lies out straight, in radians. */
    arch: 5,
    /** Skirts and leaves open away from the body. Below 0 they close. */
    flare: 3,
    /** A trunk: 1 curls it up and over its head, -1 rolls it in under its chin. */
    trunk: 3.2,
    /** 1 beats its wings as fast as it can. */
    flap: 5,
    /** The face, as `Face` in body.ts has it. */
    lidL: 9,
    lidR: 9,
    lowL: 8,
    lowR: 8,
    gazeX: 12,
    gazeY: 12,
    /** 1 when a move says where the eyes go. */
    gazeOn: 7,
    pupil: 4,
    browL: 7,
    browR: 6,
    angle: 6,
    smile: 5,
    /** Its left corner up and its right one down. */
    smirk: 5,
    jaw: 9,
    tongue: 5,
    blush: 1.5,
    shiver: 4,
} as const

export type Channel = keyof typeof CHANNELS
/** `values` holds the same numbers in the order of `CHANNELS`, so that a loop over all of them makes no garbage. */
export type Pose = Record<Channel, number> & { readonly values: Float64Array }

const NAMES = Object.keys(CHANNELS) as Channel[]
const RATES = Float64Array.from(NAMES, (name) => CHANNELS[name] * Math.PI * 2)
const DAMPING = 0.66
const STEP_S = 1 / 100

class Numbers {
    readonly values = new Float64Array(NAMES.length)
}
for (const [i, name] of NAMES.entries()) {
    Object.defineProperty(Numbers.prototype, name, {
        get(this: Numbers) {
            return this.values[i]
        },
        set(this: Numbers, x: number) {
            this.values[i] = x
        },
    })
}

export const newPose = (): Pose => new Numbers() as Pose

export function clearPose(pose: Pose): void {
    pose.values.fill(0)
}

export function addPose(to: Pose, from: Pose, weight: number): void {
    const a = to.values
    const b = from.values
    for (let i = 0; i < a.length; i++) {
        a[i] += (b[i] ?? 0) * weight
    }
}

/** Follows a target pose, one spring for each number. */
export class PoseSpring {
    readonly now: Pose = newPose()
    private readonly speed = new Float64Array(NAMES.length)

    update(target: Pose, dtS: number): void {
        const steps = Math.max(1, Math.ceil(dtS / STEP_S))
        const h = dtS / steps
        const { values } = this.now
        for (let i = 0; i < values.length; i++) {
            const rate = RATES[i] ?? 0
            const goal = target.values[i] ?? 0
            if (rate === 0) {
                values[i] = goal
                continue
            }
            let x = values[i] ?? 0
            let v = this.speed[i] ?? 0
            for (let s = 0; s < steps; s++) {
                v += (rate * rate * (goal - x) - 2 * DAMPING * rate * v) * h
                x += v * h
            }
            values[i] = x
            this.speed[i] = v
        }
    }

    /** A knock: changes the speed of one number, and the spring brings it back. */
    kick(name: Channel, speed: number): void {
        this.speed[NAMES.indexOf(name)] += speed
    }
}

/** One number on a spring, for the things that are not in a pose. */
export class Spring {
    x = 0
    v = 0

    update(target: number, hz: number, damping: number, dtS: number): number {
        const rate = hz * Math.PI * 2
        const steps = Math.max(1, Math.ceil(dtS / STEP_S))
        const h = dtS / steps
        for (let s = 0; s < steps; s++) {
            this.v += (rate * rate * (target - this.x) - 2 * damping * rate * this.v) * h
            this.x += this.v * h
        }
        return this.x
    }
}

/** 0 before `a`, 1 after `b`, soft at both ends. */
export const rise = (a: number, b: number, u: number): number => smoothstep(a, b, u)
/** Up from `a` to `b`, stays, and down from `c` to `d`. */
export const hold = (a: number, b: number, c: number, d: number, u: number): number =>
    smoothstep(a, b, u) * (1 - smoothstep(c, d, u))
/** A throw: 0 at `a`, 1 half way, 0 at `b`. */
export const arc = (a: number, b: number, u: number): number => {
    const x = (u - a) / (b - a)
    return x <= 0 || x >= 1 ? 0 : 4 * x * (1 - x)
}
/** A swing around 0 that starts and ends quietly. */
export const swing = (a: number, b: number, times: number, u: number): number => {
    const x = (u - a) / (b - a)
    return x <= 0 || x >= 1 ? 0 : Math.sin(x * times * Math.PI * 2) * Math.min(1, x * 6, (1 - x) * 5)
}
