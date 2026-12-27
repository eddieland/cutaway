import { Matrix4, Quaternion, Vector3 } from 'three'

import { Rng, clamp, lerp, smoothstep } from '../core/rng.ts'
import type { Looks, MouthId } from '../looks/looks.ts'
import type { Build, Frame, Life } from './frame.ts'
import { SIDES, v3, vary } from './frame.ts'
import { Sculpt } from './sdf.ts'

/**
 * The head: skull, cheeks, muzzle, sockets, and where the eyes, mouth, brows and nose go. Lengths are in skull radii
 * until `P` turns them into meters.
 */

export interface EyeSpot {
    at: Vector3
    radius: number
    /** Local +z looks out of the socket and +y is up. */
    turn: Quaternion
    /** -1 to 1: which side of the face, 0 in the middle. */
    side: number
    lidUp: number
    lidLow: number
    brow: number
}

/**
 * The mouth is a cut, not a hole: a curved sheet through the front of the head that ends at two corners. `sheet` gives
 * its height at an angle around a vertical axis inside the muzzle. The skin is split along it, and what is below
 * follows the jaw.
 */
export interface MouthSpot {
    axisZ: number
    /** The corners are at plus and minus this angle. */
    reach: number
    sheet: (angle: number) => number
    /** Points on the skin from its right corner to its left. */
    lips: Vector3[]
    corners: [Vector3, Vector3]
    cornerJoints: [number, number]
    jaw: number
    tongue: number
    /** How far below the cut the jaw reaches. */
    depth: number
}

export interface NoseSpot {
    at: Vector3
    normal: Vector3
    size: number
    kind: 'pad' | 'disc' | 'slits' | 'none'
}

export interface HeadPlan {
    center: Vector3
    radius: number
    wide: number
    eyes: EyeSpot[]
    mouth: MouthSpot
    nose: NoseSpot
    cheeks: [Vector3, Vector3]
    /** A point on the skull and the way out of it. `turn` is around from the front, `up` is above level, in radians. */
    anchor: (turn: number, up: number) => { at: Vector3; normal: Vector3 }
    /** The head's own clay, for things that sit on it. */
    clay: Sculpt
}

interface MouthShape {
    y: number
    axisZ: number
    reach: number
    /** Height of the cut in skull radii, from the middle (0) to a corner (1). */
    curve: (t: number) => number
    /** How far the fold along it goes into the face, in skull radii. */
    crease?: number
}

/** Where the eyes sit over each kind of mouth: around from the front, and up, in radians. */
const EYES: Record<MouthId, [number, number]> = {
    muzzle: [0.5, 0.24],
    button: [0.5, 0.06],
    wide: [0.52, 0.2],
    jowl: [0.5, 0.24],
    tusks: [0.5, 0.24],
    beak: [0.54, 0.2],
    lips: [0.44, 0.02],
}

export function buildHead(looks: Looks, life: Life, frame: Frame, b: Build): HeadPlan {
    const { shape, plan } = looks
    const { baby, old, girth } = life
    const rng = new Rng(looks.seed).fork('head')
    const c = frame.skull
    const R = frame.skullM
    const w = frame.figure.wide * vary(shape.round, 0.12)
    const tall = vary(rng.next(), 0.14)
    const bone = frame.head
    const clay = new Sculpt()
    const P = (x: number, y: number, z: number): Vector3 => v3(c.x + x * w * R, c.y + y * R, c.z + z * R)
    const ball = (x: number, y: number, z: number, rx: number, ry: number, rz: number, k: number, roll = 0): void =>
        clay.ball(P(x, y, z), rx * R, ry * R, rz * R, { bone, region: 'head', k: k * R, roll })

    // Skull, crown and cheeks. Weight and babyhood both sit in the cheeks.
    const plump = 1 + girth * 0.12 + baby * 0.08 + (shape.round - 0.5) * 0.2
    if (plan === 'folk') {
        // A bun: wider than it is high, with no chin and no brow.
        ball(0, 0, 0, 1.06, 0.92, 0.96, 0.2)
        ball(0, -0.3, 0.14, 1.02, 0.62, 0.84, 0.3)
    } else {
        ball(0, 0.06, -0.06, w, 0.92 * tall, 0.95, 0.2)
        ball(0, 0.36 * tall, 0.12, 0.72 * w, 0.56, 0.7, 0.3)
    }
    for (const side of SIDES) {
        if (plan === 'folk') {
            ball(1.08 * side, -0.12, -0.04, 0.15, 0.2, 0.12, 0.05, side * -0.2)
        } else {
            ball(0.5 * side, -0.3 - old * 0.14, 0.3, 0.46 * plump, (0.42 + old * 0.06) * plump, 0.46 * plump, 0.28)
        }
    }
    const sizes = frame.figure.face
    const long = lerp(0.1, 0.72, shape.snout) * (1 - baby * 0.45) * sizes.snout
    const mouthShape = MUZZLES[looks.mouth](clay, P, R, bone, long, looks, sizes.grin)

    const nose = noseOn(looks, clay, c, R, mouthShape, long)

    // Eyes.
    const [turn0, up0] = EYES[looks.mouth]
    const count = looks.eyes.count
    const big =
        plan === 'folk'
            ? R * lerp(0.13, 0.2, looks.eyes.size)
            : R * lerp(0.225, 0.35, looks.eyes.size) * (1 + baby * 0.26) * (1 - old * 0.06) * sizes.eyes
    const apart = turn0 + (looks.eyes.spacing - 0.5) * 0.16 + sizes.apart
    const up = up0 + sizes.up
    const spots: { turn: number; up: number; size: number }[] = []
    if (count === 1) {
        spots.push({ turn: 0, up: up + 0.12, size: 1.55 })
    } else {
        spots.push({ turn: apart, up, size: 1 }, { turn: -apart, up, size: 1 })
    }
    if (count === 3) {
        spots.push({ turn: 0, up: up + 0.52, size: 0.72 })
    } else if (count === 4) {
        spots.push({ turn: apart * 1.5, up: up + 0.46, size: 0.62 }, { turn: -apart * 1.5, up: up + 0.46, size: 0.62 })
    }
    const eyes = spots.map((spot, i): EyeSpot => {
        const radius = big * spot.size
        const dir = v3(
            Math.sin(spot.turn) * Math.cos(spot.up),
            Math.sin(spot.up),
            Math.cos(spot.turn) * Math.cos(spot.up),
        )
        const p = clay.skin(c, dir, R * 2.6)
        // Never through each other.
        if (spot.turn !== 0 && Math.abs(p.x) < radius * 1.12) {
            p.x = Math.sign(spot.turn) * radius * 1.12
        }
        const normal = clay.normal(p.x, p.y, p.z, new Vector3(), R * 0.12)
        const out = normal.lerp(v3(0, 0.02, 1), 0.5).normalize()
        const at = p.addScaledVector(out, -radius * 0.42)
        const right = v3(0, 1, 0).cross(out).normalize()
        const above = out.clone().cross(right)
        const turn = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, above, out))
        const browAt = at
            .clone()
            .addScaledVector(above, radius * 1.32)
            .addScaledVector(out, radius * 0.55)
        const tag = `eye-${i}`
        return {
            at,
            radius,
            turn,
            side: Math.sign(spot.turn),
            lidUp: b.joint(`${tag}-lid-upper`, bone, at, turn),
            lidLow: b.joint(`${tag}-lid-lower`, bone, at, turn),
            brow: b.joint(`${tag}-brow`, bone, browAt),
        }
    })
    // Flesh around each eye, and then the socket out of it. A button has no flesh around it.
    for (const eye of plan === 'folk' ? [] : eyes) {
        const out = v3(0, 0, 1).applyQuaternion(eye.turn)
        const above = v3(0, 1, 0).applyQuaternion(eye.turn)
        const mound = eye.at.clone().addScaledVector(out, -eye.radius * 0.3)
        const m = eye.radius * 1.26
        clay.ball(mound, m, m, m, { bone, region: 'head', k: eye.radius * 0.5 })
        const ridge = eye.at
            .clone()
            .addScaledVector(above, eye.radius)
            .addScaledVector(out, eye.radius * 0.1)
        clay.ball(ridge, eye.radius * 0.95, eye.radius * 0.34, eye.radius * 0.5, {
            bone,
            region: 'head',
            k: eye.radius * 0.4,
            roll: -0.25 * eye.side,
        })
    }
    for (const eye of eyes) {
        const hole = eye.radius * 1.05
        clay.ball(eye.at, hole, hole, hole, { bone, carve: true, k: eye.radius * 0.12 })
    }

    const mouth = mouthOn(mouthShape, clay, c, R, frame, b)
    const cheeks = SIDES.map((side) => clay.skin(P(0, -0.2, 0.1), v3(side * 0.86, -0.12, 0.72), R * 2)) as [
        Vector3,
        Vector3,
    ]
    b.clay.lumps.push(...clay.lumps)
    return {
        center: c,
        radius: R,
        wide: w,
        eyes,
        mouth,
        nose,
        cheeks,
        clay,
        anchor: (turn, rise) => {
            const dir = v3(Math.sin(turn) * Math.cos(rise), Math.sin(rise), Math.cos(turn) * Math.cos(rise))
            const at = clay.skin(c, dir, R * 2.4)
            return { at, normal: clay.normal(at.x, at.y, at.z, new Vector3(), R * 0.1) }
        },
    }
}

type Place = (x: number, y: number, z: number) => Vector3
type Muzzle = (clay: Sculpt, P: Place, R: number, bone: number, long: number, looks: Looks, grin: number) => MouthShape

/** Warm ones turn up at the corners and prickly ones do not. */
const smileOf = (looks: Looks): number => 0.1 + looks.temperament.warm * 0.08

const MUZZLES: Record<MouthId, Muzzle> = {
    muzzle: (clay, P, R, bone, long, looks) => {
        const o = { bone, region: 'muzzle' } as const
        const thick = vary(looks.shape.round, 0.3)
        clay.cone(P(0, -0.18, 0.42), P(0, -0.27, 0.68 + long), 0.48 * R, 0.3 * R * thick, {
            ...o,
            k: 0.3 * R,
            stretch: [1.06, 0.86, 1],
        })
        clay.cone(P(0, 0.08, 0.7), P(0, -0.1, 0.76 + long), 0.2 * R, 0.17 * R, { ...o, k: 0.22 * R })
        for (const side of SIDES) {
            clay.ball(P(side * 0.15 * thick, -0.32, 0.74 + long), 0.22 * R * thick, 0.19 * R, 0.24 * R, {
                ...o,
                k: 0.08 * R,
            })
        }
        clay.ball(P(0, -0.52, 0.5 + long * 0.82), 0.25 * R * thick, 0.16 * R, 0.34 * R, { ...o, k: 0.14 * R })
        const smile = smileOf(looks)
        return {
            y: -0.41,
            axisZ: 0.32 + long * 0.55,
            reach: 1.45,
            curve: (t) => 0.05 * (1 - smoothstep(0, 0.14, t)) + (smile + 0.05) * t * t * t,
        }
    },
    button: (clay, P, R, bone, long, looks) => {
        const o = { bone, region: 'muzzle' } as const
        clay.ball(P(0, -0.3, 0.72 + long * 0.25), 0.38 * R, 0.29 * R, 0.33 * R, { ...o, k: 0.26 * R })
        for (const side of SIDES) {
            clay.ball(P(side * 0.13, -0.33, 0.88 + long * 0.25), 0.17 * R, 0.14 * R, 0.16 * R, { ...o, k: 0.09 * R })
        }
        clay.ball(P(0, -0.54, 0.7 + long * 0.15), 0.2 * R, 0.13 * R, 0.2 * R, { ...o, k: 0.12 * R })
        const smile = smileOf(looks)
        return {
            y: -0.43,
            axisZ: 0.25,
            reach: 0.44,
            curve: (t) => 0.06 * (1 - smoothstep(0, 0.4, t)) + smile * t * t,
        }
    },
    wide: (clay, P, R, bone, long, looks, grin) => {
        const o = { bone, region: 'muzzle' } as const
        clay.ball(P(0, -0.3, 0.4 + long * 0.3), 0.84 * R, 0.36 * R, 0.62 * R, { ...o, k: 0.3 * R })
        clay.ball(P(0, -0.54, 0.4 + long * 0.26), 0.66 * R, 0.26 * R, 0.56 * R, { ...o, k: 0.14 * R })
        const smile = smileOf(looks)
        return {
            y: -0.41,
            axisZ: -0.05,
            reach: grin,
            curve: (t) => (smile * 1.7 + 0.05) * t * t + 0.03 * Math.sin(t * 9 + looks.seed) * t,
        }
    },
    jowl: (clay, P, R, bone, long, looks) => {
        const o = { bone, region: 'muzzle' } as const
        clay.cone(P(0, -0.02, 0.55), P(0, -0.16, 0.84 + long * 0.5), 0.32 * R, 0.25 * R, { ...o, k: 0.22 * R })
        clay.ball(P(0, -0.62, 0.52 + long * 0.35), 0.4 * R, 0.21 * R, 0.4 * R, { ...o, k: 0.12 * R })
        for (const side of SIDES) {
            clay.ball(P(side * 0.3, -0.4, 0.66 + long * 0.45), 0.35 * R, 0.33 * R, 0.37 * R, {
                ...o,
                k: 0.09 * R,
                roll: side * 0.3,
            })
        }
        return {
            y: -0.42,
            axisZ: 0.1,
            reach: 1.02,
            curve: (t) => -0.24 * Math.sin(Math.min(1, t * 1.1) * Math.PI * 0.62) + smileOf(looks) * t * t * 0.7,
        }
    },
    tusks: (clay, P, R, bone, long, looks) => {
        const o = { bone, region: 'muzzle' } as const
        clay.cone(P(0, -0.12, 0.46), P(0, -0.2, 0.76 + long * 0.6), 0.45 * R, 0.33 * R, {
            ...o,
            k: 0.26 * R,
            stretch: [1.12, 0.9, 1],
        })
        clay.ball(P(0, -0.52, 0.56 + long * 0.6), 0.45 * R, 0.24 * R, 0.46 * R, { ...o, k: 0.13 * R })
        return {
            y: -0.37,
            axisZ: 0.12 + long * 0.2,
            reach: 1.15,
            curve: (t) => 0.05 - 0.1 * t * t + smileOf(looks) * 0.9 * t ** 4,
        }
    },
    // A person, drawn as simply as the crowd at a meet: a face like a bun, and a nose like a potato. The mouth is one line.
    lips: (clay, P, R, bone, long, looks) => {
        const wide = vary(looks.shape.round, 0.3)
        clay.ball(P(0, -0.13, 1.02 + long * 0.1), 0.2 * R * wide, 0.16 * R, 0.17 * R, {
            bone,
            region: 'head',
            k: 0.03 * R,
        })
        const smile = smileOf(looks)
        return {
            y: -0.42,
            axisZ: 0.1,
            reach: 0.36,
            crease: 0.02,
            curve: (t) => smile * 0.8 * t * t,
        }
    },
    beak: (clay, P, R, bone, long, looks) => {
        const o = { bone, region: 'beak' } as const
        const tip = 0.84 + long * 0.55
        clay.cone(P(0, -0.1, 0.52), P(0, -0.12, tip), 0.42 * R, 0.26 * R, { ...o, k: 0.07 * R, stretch: [1, 0.9, 1] })
        clay.cone(P(0, -0.12, tip), P(0, -0.42, tip + 0.2), 0.25 * R, 0.07 * R, { ...o, k: 0.05 * R })
        clay.cone(P(0, -0.4, 0.5), P(0, -0.46, tip - 0.06), 0.3 * R, 0.14 * R, { ...o, k: 0.06 * R })
        const smile = smileOf(looks)
        return {
            y: -0.33,
            axisZ: 0.36,
            reach: 1.02,
            curve: (t) => -0.13 * (1 - smoothstep(0, 0.3, t)) + (smile + 0.04) * t * t,
        }
    },
}

function noseOn(looks: Looks, clay: Sculpt, c: Vector3, R: number, mouth: MouthShape, long: number): NoseSpot {
    const at = (y: number, x = 0): Vector3 =>
        clay.skin(v3(c.x, c.y + y * R, c.z + mouth.axisZ * R), v3(x, 0, 1), R * 2.2)
    const make = (kind: NoseSpot['kind'], y: number, size: number): NoseSpot => {
        const p = at(y)
        return { at: p, normal: clay.normal(p.x, p.y, p.z, new Vector3(), R * 0.08), size: size * R, kind }
    }
    if (looks.mouth === 'lips') {
        return make('none', -0.14, 0.14)
    }
    if (looks.mouth === 'button') {
        return make('pad', -0.17, 0.105)
    }
    if (looks.mouth === 'jowl') {
        return make('pad', -0.1, 0.19)
    }
    if (looks.mouth === 'muzzle') {
        return make('pad', -0.13, clamp(0.2 - long * 0.07, 0.13, 0.19))
    }
    if (looks.mouth === 'tusks') {
        return make('disc', -0.13, 0.2)
    }
    return make('slits', looks.mouth === 'beak' ? 0.03 : -0.1, looks.mouth === 'beak' ? 0.13 : 0.2)
}

function mouthOn(m: MouthShape, clay: Sculpt, c: Vector3, R: number, frame: Frame, b: Build): MouthSpot {
    const axisZ = c.z + m.axisZ * R
    const sheet = (angle: number): number => c.y + (m.y + m.curve(clamp(Math.abs(angle) / m.reach, 0, 1.25))) * R
    const lip = (angle: number): Vector3 =>
        clay.skin(v3(c.x, sheet(angle), axisZ), v3(Math.sin(angle), 0, Math.cos(angle)), R * 2.2)
    const steps = 32
    const lips = Array.from({ length: steps + 1 }, (_, i) => lip(((i / steps) * 2 - 1) * m.reach))
    // A soft crease along it, so that a shut mouth still reads.
    for (let i = 0; i < steps; i += 2) {
        clay.cone(lips[i], lips[i + 2], 0.03 * R, 0.03 * R, {
            bone: frame.head,
            region: 'head',
            carve: true,
            k: (m.crease ?? 0.085) * R,
        })
    }
    const corners: [Vector3, Vector3] = [lips[0], lips[steps]]
    const pivotZ = Math.min(corners[0].z - 0.12 * R, axisZ)
    const jaw = b.joint('jaw', frame.head, v3(c.x, (corners[0].y + corners[1].y) / 2, pivotZ))
    const tongue = b.joint('tongue', jaw, v3(c.x, sheet(0) - 0.05 * R, axisZ))
    return {
        axisZ,
        reach: m.reach,
        sheet,
        lips,
        corners,
        cornerJoints: [b.joint('mouth-right', frame.head, corners[0]), b.joint('mouth-left', frame.head, corners[1])],
        jaw,
        tongue,
        depth: R * 0.95,
    }
}
