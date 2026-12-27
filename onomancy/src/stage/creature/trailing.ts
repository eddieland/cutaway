import type { Bone } from 'three'
import { Vector3 } from 'three'

import { clamp, lerp } from '../core/rng.ts'
import type { Body } from './body.ts'
import type { Pose } from './pose.ts'
import { Spring } from './pose.ts'

interface Chain {
    bones: Bone[]
    pitch: Spring[]
    yaw: Spring[]
}

const AHEAD = { x: 0, z: 1, down: 1 }
const at = new Vector3()
const axis = new Vector3()

const chain = (bones: Bone[]): Chain => ({
    bones,
    pitch: bones.map(() => new Spring()),
    yaw: bones.map(() => new Spring()),
})

/** Lifts a tip that is under `lowM`, and lets it down again later. */
const off = (lift: number, tip: Bone, lowM: number, dtS: number): number =>
    clamp(lift + clamp(lowM - tip.matrixWorld.elements[13], -0.08, 0.3) * dtS * 30, 0, 1.3)

/** Ears, tail and skirts: nobody moves them on purpose for long. They are thrown about by what they hang from. */
export class Trailing {
    private readonly odd: number
    private body: Body | null = null
    private ears: Chain[] = []
    private tail: Chain = { bones: [], pitch: [], yaw: [] }
    private skirts: Chain[] = []
    /** Which way each skirt hangs, seen from above, and whether it stands up (-1) and does not hang (1). */
    private readonly outward: { x: number; z: number; down: number; opens: number }[] = []
    private wings: { root: Bone; tip: Bone; side: 1 | -1; low: boolean; late: Spring }[] = []
    private beat = 0
    private readonly headAt = new Vector3()
    private readonly headSpeed = new Vector3()
    private readonly hipAt = new Vector3()
    private readonly hipSpeed = new Vector3()
    private readonly push = new Vector3()
    private fresh = true
    /** What it takes to keep the tail and each skirt out of the ground. */
    private tailLift = 0
    private readonly skirtLift: number[] = []

    constructor(seed: number) {
        this.odd = seed % 7
    }

    bind(body: Body): void {
        this.body = body
        this.ears = body.ears.map((bones) => chain(bones))
        this.tail = chain(body.tail)
        this.skirts = body.skirts.map((bones) => chain(bones))
        this.outward.length = 0
        for (const bones of body.skirts) {
            const from = body.rest.get(bones[0]) ?? bones[0].position
            const long = Math.hypot(from.x, from.z) || 1
            const next = bones[1] ? (body.rest.get(bones[1]) ?? from) : from
            const way = {
                x: from.x / long,
                z: from.z / long,
                down: next.y > 0 ? -1 : 1,
                opens: 1,
            }
            // One right above its parent leans back and forth, and has no way to open.
            this.outward.push(Math.hypot(from.x, from.z) > 1e-4 ? way : { ...way, z: 1, opens: 0 })
        }
        this.wings = body.wings.map((wing) => ({ ...wing, late: new Spring() }))
        this.fresh = true
    }

    update(dtS: number, p: Pose, t: number, heading: number, speed: number, groundM: number): void {
        const { body } = this
        if (!body) {
            return
        }
        const tall = body.size.heightM
        this.thrown(body.head, this.headAt, this.headSpeed, dtS, heading)
        const jerkY = clamp(this.push.y / tall, -1.2, 1.2)
        const jerkZ = clamp(this.push.z / tall, -1.2, 1.2)
        const jerkX = clamp(this.push.x / tall, -1.2, 1.2)
        for (let i = 0; i < this.ears.length; i++) {
            const ear = this.ears[i]
            const side = i === 0 ? 1 : -1
            const perk = clamp(side > 0 ? p.earL : p.earR, -1.35, 1.3)
            const back = perk < 0 ? perk * 0.62 : perk * 0.24
            const flick = Math.max(0, Math.sin(t * (1.3 + i * 0.17) + this.odd + i * 2.4) - 0.965) * 22
            const out = clamp(p.earDroop, -0.2, 1) * 0.75 + (perk < 0 ? -perk * 0.22 : -perk * 0.12)
            for (let j = 0; j < ear.bones.length; j++) {
                ear.pitch[j].v -= jerkZ * 7 + jerkY * 5
                ear.yaw[j].v += jerkX * side * 6 + jerkY * 5
                const hz = j === 0 ? 4.4 : 3
                ear.pitch[j].update(back * (j === 0 ? 1 : 0.55) - flick * 0.4, hz, 0.3, dtS)
                ear.yaw[j].update(out * (j === 0 ? 1 : 0.8) + flick * 0.25, hz, 0.3, dtS)
                ear.bones[j].rotation.set(
                    clamp(ear.pitch[j].x, -1.1, 0.6),
                    0,
                    -side * clamp(ear.yaw[j].x, -0.4, 1.3),
                    'YXZ',
                )
            }
        }

        const last = body.tail.at(-1)
        if (last) {
            this.tailLift = off(this.tailLift, last, groundM + tall * 0.07, dtS)
        }
        for (let i = 0; i < body.skirts.length; i++) {
            const bones = body.skirts[i]
            const end = bones.at(-1)
            if (end && this.outward[i]?.down === 1) {
                this.skirtLift[i] = off(this.skirtLift[i] ?? 0, end, groundM + tall * 0.12, dtS)
            }
        }
        this.thrown(body.pelvis, this.hipAt, this.hipSpeed, dtS, heading)
        const upM = clamp(this.push.y / tall, -1.2, 1.2)
        const sideM = clamp(this.push.x / tall, -1.2, 1.2)
        const aheadM = clamp(this.push.z / tall, -1.2, 1.2)
        this.wagTail(dtS, p, t, upM, sideM)
        this.swirl(dtS, p, t, speed / tall, upM, aheadM)
        this.flap(dtS, p, t)
    }

    private wagTail(dtS: number, p: Pose, t: number, jerkY: number, jerkX: number): void {
        const { tail } = this
        const n = tail.bones.length
        const wag = clamp(p.wag, 0, 1.8)
        const up = clamp(p.tailUp, -1.3, 1.6)
        const beat = t * (4 + wag * 11)
        for (let j = 0; j < n; j++) {
            const share = j === 0 ? 0.55 : 0.75 / Math.max(1, n - 1)
            const lazy = Math.sin(t * 1.15 + this.odd - j * 0.85) * 0.14
            // Each joint lets the one before it go first.
            const drag = j === 0 ? 0 : tail.yaw[j - 1].v * -0.028
            tail.yaw[j].v -= jerkX * 7
            tail.pitch[j].v -= jerkY * 6
            tail.yaw[j].update(
                (-p.tailSide * 0.7 + Math.sin(beat - j * 0.8) * wag * 0.42) * share * 1.2 + lazy + drag,
                lerp(4.2, 2.8, j / Math.max(1, n)),
                0.32,
                dtS,
            )
            tail.pitch[j].update(
                up * 0.62 * share + this.tailLift * share + p.tailCurl * 0.16 + Math.sin(t * 0.8 - j * 0.7) * 0.05,
                lerp(3.8, 2.6, j / Math.max(1, n)),
                0.32,
                dtS,
            )
            tail.bones[j].rotation.set(clamp(tail.pitch[j].x, -0.8, 0.9), clamp(tail.yaw[j].x, -0.9, 0.9), 0, 'YXZ')
        }
    }

    private swirl(dtS: number, p: Pose, t: number, pace: number, jerkY: number, jerkZ: number): void {
        for (let i = 0; i < this.skirts.length; i++) {
            const skirt = this.skirts[i]
            const { x, z, down, opens } = this.outward[i] ?? AHEAD
            const raised = this.skirtLift[i] ?? 0
            for (let j = 0; j < skirt.bones.length; j++) {
                const wave = Math.sin(t * 2.1 - j * 1.1 + i * 0.9) * (0.05 + j * 0.05)
                const open = p.flare * opens * (j === 0 ? 0.42 : 0.3) - z * pace * 0.34 + wave + raised
                const lift = skirt.pitch[j]
                lift.v += -jerkY * down * 5 - jerkZ * z * 5
                lift.update(open, 2.4 - j * 0.45, 0.4, dtS)
                const swirlBy = skirt.yaw[j].update(Math.sin(t * 1.4 + i * 1.7 - j) * 0.07, 2, 0.5, dtS)
                axis.set(x * swirlBy - z, 0, z * swirlBy + x)
                skirt.bones[j].quaternion.setFromAxisAngle(axis.normalize(), down * clamp(lift.x, -0.45, 0.6 - j * 0.1))
            }
        }
    }

    /** Wings go where the hands of others go: up, ahead, and out. Between two beats they never quite close. */
    private flap(dtS: number, p: Pose, t: number): void {
        const { wings } = this
        if (wings.length === 0) {
            return
        }
        const fast = clamp(p.flap, 0, 1.3)
        this.beat += dtS * (1.5 + fast * 30)
        for (const wing of wings) {
            const { root, tip, side, low, late } = wing
            const up = side > 0 ? p.foreLy : p.foreRy
            const ahead = side > 0 ? p.foreLz : p.foreRz
            const out = side > 0 ? p.foreLx : p.foreRx
            const stroke = Math.sin(this.beat - (low ? 0.7 : 0)) * (0.07 + fast * 0.62)
            const swing = clamp(ahead * 1.15 + out * 0.3 + fast * 0.25 + stroke, -0.8, 2.1)
            const bend = late.update(swing, 3.2, 0.35, dtS) - swing
            root.rotation.set(
                0,
                -side * swing,
                side * clamp(up * (low ? 0.5 : 0.8) + fast * 0.12 + Math.sin(t * 0.9 + side) * 0.03, -0.7, 1.1),
                'YXZ',
            )
            tip.rotation.set(0, -side * clamp(bend * 0.55, -0.6, 0.6), side * up * 0.15)
        }
    }

    /** How much faster it goes than a moment ago, in the animal's own directions: `push`. */
    private thrown(bone: Bone, was: Vector3, speed: Vector3, dtS: number, heading: number): void {
        at.setFromMatrixPosition(bone.matrixWorld)
        if (this.fresh || at.distanceToSquared(was) > 1) {
            was.copy(at)
            speed.set(0, 0, 0)
            this.push.set(0, 0, 0)
            if (bone === this.body?.pelvis) {
                this.fresh = false
            }
            return
        }
        const vx = (at.x - was.x) / dtS
        const vy = (at.y - was.y) / dtS
        const vz = (at.z - was.z) / dtS
        const dx = vx - speed.x
        const dz = vz - speed.z
        const cos = Math.cos(heading)
        const sin = Math.sin(heading)
        this.push.set(dx * cos - dz * sin, vy - speed.y, dx * sin + dz * cos)
        speed.set(vx, vy, vz)
        was.copy(at)
    }
}
