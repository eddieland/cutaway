import type { Quaternion } from 'three'
import { Vector3 } from 'three'

import { clamp, clamp01, lerp, Rng, smoothstep } from '../core/rng.ts'
import type { Looks } from '../looks/looks.ts'
import type { Channel } from './pose.ts'
import { Sculpt } from './sdf.ts'
import type { BodyState } from './types.ts'

/** What every body plan is made with: joints, limbs, and how age and weight change the proportions. */

export const v3 = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z)

export const SIDES = [1, -1] as const

/** The item at an index that is known to be there. The linter reads indexes as if they could miss. */
export const nth = <T>(list: ArrayLike<T>, i: number): T => list[i]

export interface Joint {
    name: string
    parent: number
    at: Vector3
    /** Rest orientation. Only the eyelids have one: at rest every other joint has the axes of the animal. */
    turn?: Quaternion
}

export type FootStyle = 'paw' | 'pad' | 'hoof' | 'bird' | 'hand'

export interface Toe {
    tip: Vector3
    dir: Vector3
    radius: number
}

export interface LimbStart {
    name: string
    kind: 'leg' | 'arm' | 'wing'
    /** 1 is its own left, which is +x. */
    side: 1 | -1
    front: boolean
    /** When it steps, as a share of the walk cycle. */
    phase: number
    parent: number
    style: FootStyle
    /** Too thin for clay: `addParts` draws it on the same three bones. */
    drawn?: boolean
}

export interface LimbPlan extends LimbStart {
    upper: number
    lower: number
    foot: number
    hip: Vector3
    knee: Vector3
    ankle: Vector3
    radii: [number, number, number]
    toes: Toe[]
}

interface FootSize {
    wide: number
    long: number
    high: number
    toes: number
    /** Radians it turns outward. */
    out?: number
}

/** How age and weight change the proportions, worked out once. */
export interface Life {
    age: number
    girth: number
    /** 1 just hatched, 0 from about half grown. */
    baby: number
    /** 0 until past prime, 1 very old. */
    old: number
    /** Whole-body scale. */
    scale: number
}

/** How the clay of a plan is painted, combed and given a face. */
export interface Figure {
    /** How wide its skull is. */
    wide: number
    /** Which way its pale underside faces. */
    under: [number, number, number]
    /** Which way hair lies on its trunk: along the back, or down an upright body. */
    lie: [number, number, number]
    /** Its belly is in front and its back is behind, and not below and above. */
    frontFirst?: boolean
    /** How much coarser its skin is than that of the others. Above 1 for a large body with a lot of hair. */
    grain?: number
    /** Its stripes are knitted: even rings along its back, from the rump to the crown. How many. */
    rings?: number
    /** Its hips are as pale as its belly, so that they are no holes in it when its legs are in. */
    paleHips?: boolean
    face: FaceSizes
}

/** `snout`, `eyes`, `ears`, and `horns` are factors, and 1 is usual. `up`, `apart`, and `jaw` are radians. */
export interface FaceSizes {
    snout: number
    eyes: number
    /** Radians the eyes sit higher and wider. */
    up: number
    apart: number
    ears: number
    horns: number
    /** How far the jaw drops. */
    jaw: number
    /** Where the corners of a wide mouth are, in skull radii. */
    grin: number
}

export const FACE: FaceSizes = { snout: 1, eyes: 1, up: 0, apart: 0, ears: 1, horns: 1, jaw: 0.52, grin: 0.98 }

/** A part that one number of the pose turns: a door, a lid. Or one that it lets grow out of nothing. */
export interface Hinge {
    joint: number
    channel: Channel
    /** What the number is when the part begins to move, and when it is done. */
    from: number
    to: number
    /** The axis that it turns about, and how many radians. With `size` it grows to its full size, or shrinks
     * to nothing when `from` is more than `to`. */
    axis: 'x' | 'y' | 'z' | 'size'
    by: number
}

/** A wing of cloth: a root at the shoulder and a tip that comes after it. */
export interface WingPlan {
    side: 1 | -1
    joints: [number, number]
    /** The lower one of a pair moves a little later. */
    low: boolean
}

export interface Frame {
    figure: Figure
    pelvis: number
    spine: number[]
    chest: number
    neck: number[]
    head: number
    /** Middle of the skull, and its radius. */
    skull: Vector3
    skullM: number
    /** Where a tail leaves the body and which way. */
    rump: { at: Vector3; dir: Vector3 }
    /** The bones of a tail that the plan makes from its own clay. */
    tail?: number[]
    /** Chains that hang from a body or stand up on it, and the ring that a skirt hangs from. */
    skirts: number[][]

    skirtRing: { center: Vector3; radius: number; fall: number }
    wings?: WingPlan[]
    hinges?: Hinge[]
    /** How high it floats. Without this it is on the ground. */
    hoverM?: number
    /** One that rolls: the middle of the ball it makes. It turns about this point. */
    ball?: Vector3
    /** How far the burrs on its back and its crown keep the ball off the ground. */
    burrM?: number
    /** The line of the back, front (0) to rear (1): rays that come in from outside. `across` is -1 to 1. */
    backRay: (t: number, across: number) => { from: Vector3; dir: Vector3 }
    /** Where a small thing on its head sits, when that is not the top of its skull. */
    perch?: { at: Vector3; up: Vector3; bone?: number }
    /** How far to one side of its crown such a thing sits, when leaves grow on the crown. */
    beside?: number
    /** Pelvis to skull, for patterns that follow the body. */
    path: Vector3[]
    /** Typical radius of the trunk. */
    torsoM: number
}

export function lifeOf(state: BodyState, looks: Looks): Life {
    const age = clamp01(state.age)
    return {
        age,
        girth: clamp(state.girth, -1, 1),
        baby: 1 - smoothstep(0, 0.5, age),
        old: smoothstep(0.72, 1, age),
        scale: looks.shape.size * lerp(0.4, 1, smoothstep(-0.12, 0.62, age)) * (1 - smoothstep(0.72, 1, age) * 0.04),
    }
}

/** Which of a few outlines a word gives to one part of its creature. Each part has dice of its own. */
export const kindOf = <T>(looks: Looks, part: string, kinds: readonly T[]): T =>
    new Rng(looks.seed).fork(part).pick(kinds)

/** 0.5 is the plan's own proportion; `swing` is the whole range around it. */
export const vary = (value: number, swing: number): number => 1 + (value - 0.5) * swing

/** Joints, clay and limbs, as they are being put together. */
export class Build {
    readonly joints: Joint[] = []
    readonly clay = new Sculpt()
    readonly limbs: LimbPlan[] = []

    joint(name: string, parent: number, at: Vector3, turn?: Quaternion): number {
        this.joints.push(turn ? { name, parent, at: at.clone(), turn } : { name, parent, at: at.clone() })
        return this.joints.length - 1
    }

    limb(
        o: LimbStart,
        hip: Vector3,
        knee: Vector3,
        ankle: Vector3,
        radii: [number, number, number],
        foot: FootSize,
    ): LimbPlan {
        const upper = this.joint(`${o.name}-upper`, o.parent, hip)
        const lower = this.joint(`${o.name}-lower`, upper, knee)
        const end = this.joint(`${o.name}-foot`, lower, ankle)
        const [r0, r1, r2] = radii
        const limb: LimbPlan = { ...o, upper, lower, foot: end, hip, knee, ankle, radii, toes: [] }
        if (o.drawn) {
            this.limbs.push(limb)
            return limb
        }
        this.clay.cone(hip, knee, r0, r1, { bone: upper, region: 'limb', k: r0 * 0.7 })
        this.clay.cone(knee, ankle, r1, r2, { bone: lower, region: 'limb', k: r1 * 0.5 })
        if (o.kind === 'leg') {
            this.footOn(limb, foot)
        } else if (o.kind === 'arm') {
            this.handOn(limb, foot)
        } else {
            this.wingOn(limb, foot)
        }
        this.limbs.push(limb)
        return limb
    }

    private footOn(limb: LimbPlan, foot: FootSize): void {
        const { clay } = this
        const bird = limb.style === 'bird'
        const out = (foot.out ?? 0.15) * limb.side
        const ahead = v3(Math.sin(out), 0, Math.cos(out))
        const across = v3(ahead.z, 0, -ahead.x)
        const middle = limb.ankle.clone().addScaledVector(ahead, foot.long * 0.38)
        middle.y = foot.high * 0.86
        clay.ball(middle, foot.wide, foot.high, foot.long, {
            bone: limb.foot,
            region: 'foot',
            k: limb.radii[2] * 0.8,
        })
        for (let i = 0; i < foot.toes; i++) {
            const s = foot.toes === 1 ? 0 : (i / (foot.toes - 1)) * 2 - 1
            const radius = (bird ? 0.42 : 0.92 / Math.max(2, foot.toes)) * foot.wide
            const dir = ahead
                .clone()
                .addScaledVector(across, s * (bird ? 0.62 : 0.34))
                .normalize()
            const tip = middle
                .clone()
                .addScaledVector(across, s * foot.wide * 0.62)
                .addScaledVector(dir, foot.long * (bird ? 1.45 : 0.86) * (1 - 0.16 * s * s))
            tip.y = radius * 0.82
            const root = middle.clone().addScaledVector(across, s * foot.wide * 0.5)
            root.y = foot.high * 0.7
            clay.cone(root, tip, radius * 0.95, radius, { bone: limb.foot, region: 'foot', k: radius * 0.42 })
            limb.toes.push({ tip, dir, radius })
        }
    }

    /** A mitten: a palm, fat fingers, and a thumb toward the middle. */
    private handOn(limb: LimbPlan, foot: FootSize): void {
        const { clay } = this
        const { ankle, knee, side } = limb
        const down = ankle.clone().sub(knee).normalize()
        const palm = ankle.clone().addScaledVector(down, foot.long * 0.35)
        const bone = limb.foot
        clay.ball(palm, foot.wide * 0.82, foot.wide, foot.wide * 0.95, {
            bone,
            region: 'foot',
            k: limb.radii[2] * 0.8,
        })
        for (let i = 0; i < foot.toes; i++) {
            const s = foot.toes === 1 ? 0 : (i / (foot.toes - 1)) * 2 - 1
            const radius = foot.wide * 0.4
            const dir = down
                .clone()
                .add(v3(-side * 0.18, 0, s * 0.45 + 0.12))
                .normalize()
            const root = palm.clone().add(v3(0, 0, s * foot.wide * 0.55))
            const tip = root.clone().addScaledVector(dir, foot.long * (0.95 - 0.12 * Math.abs(s)))
            clay.cone(root, tip, radius, radius * 0.9, { bone, region: 'foot', k: radius * 0.4 })
            limb.toes.push({ tip, dir, radius })
        }
        const thumb = palm.clone().add(v3(-side * foot.wide * 0.7, 0, foot.wide * 0.65))
        clay.cone(palm, thumb, foot.wide * 0.42, foot.wide * 0.34, { bone, region: 'foot', k: 0.02 })
    }

    /** A stub wing: a flat pad and three blunt fingers of it, folded back. */
    private wingOn(limb: LimbPlan, foot: FootSize): void {
        const { clay } = this
        const { hip, ankle, side } = limb
        const back = ankle.clone().sub(hip).normalize()
        const middle = hip.clone().lerp(ankle, 0.45)
        clay.ball(middle, foot.wide * 0.55, foot.high, foot.long, {
            bone: limb.upper,
            region: 'limb',
            k: 0.05,
            pitch: 0.3,
        })
        for (let i = 0; i < 3; i++) {
            const root = middle.clone().add(v3(0, foot.high * (0.4 - i * 0.45), 0))
            const tip = root
                .clone()
                .addScaledVector(back, foot.long * (1.5 - i * 0.28))
                .add(v3(side * 0.03, 0.03 - 0.03 * i, 0))
            clay.cone(root, tip, foot.high * 0.42, foot.high * 0.2, {
                bone: [limb.lower, limb.foot],
                region: 'limb',
                k: 0.02,
                stretch: [0.6, 1, 1],
            })
        }
    }
}
