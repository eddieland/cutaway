import type { Object3D } from 'three'
import { Matrix4, Quaternion, Vector3 } from 'three'

import { clamp01, damp, lerp, smoothstep } from '../core/rng.ts'
import type { Limb } from './body.ts'
import type { Pose } from './pose.ts'
import type { Rig } from './rig.ts'
import { bendLimb, headingOf } from './rig.ts'

export interface Stride {
    pose: Pose
    root: Object3D
    tip: Object3D
    heading: number
    speed: number
    turnRate: number
    cycle: number
    /** 1 is its own walk. */
    pace: number
    stomp: number
    groundAt: (x: number, z: number) => number
    onStep: ((foot: number, weight: number) => void) | null
}

interface Foot {
    limb: Limb
    index: number
    phase: number
    /** Where it stands in the world, at ankle height above the ground. */
    at: Vector3
    from: Vector3
    yaw: number
    fromYaw: number
    /** 0 to 1 through a step, or below 0 when it stands. */
    step: number
    stepS: number
    walking: boolean
    /** Radians the toes point down. */
    dip: number
}

const goal = new Vector3()
const home = new Vector3()
const loose = new Vector3()
const mover = new Matrix4()
const flat = new Quaternion()
const whole = new Quaternion()
const dip = new Quaternion()
const ACROSS = new Vector3(1, 0, 0)
const wrap = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))

/** Feet that stay where they were put down until it is their turn. */
export class Feet {
    count = 0
    private rig: Rig | null = null
    private feet: Foot[] = []
    private arms: Limb[] = []
    private fresh = true
    /** 0 on the ground, 1 when the whole animal is off it. */
    private air = 0
    private stillS = 0

    bind(rig: Rig): void {
        this.rig = rig
        this.fresh = true
        this.air = 0
        const legs = rig.body.limbs.filter((limb) => limb.kind === 'leg')
        this.arms = rig.body.limbs.filter((limb) => limb.kind !== 'leg')
        this.count = legs.length
        this.feet = legs.map((limb, index) => {
            const bound = limb.front ? 0.5 : 0
            return {
                limb,
                index,
                phase: rig.manner.bounds ? bound + (limb.side > 0 ? 0 : 0.06) : limb.phase,
                at: new Vector3(),
                from: new Vector3(),
                yaw: 0,
                fromYaw: 0,
                step: -1,
                stepS: 0.25,
                walking: false,
                dip: 0,
            }
        })
    }

    update(dtS: number, s: Stride): void {
        const { rig, feet } = this
        if (!rig) {
            return
        }
        const { pose, tip, root } = s
        const { manner, legM } = rig
        const tall = rig.body.size.heightM
        const up =
            pose.hop * tall > 0.012 ||
            Math.abs(pose.tipRoll) + Math.abs(pose.tipPitch) > 0.06 ||
            (manner.tuck !== undefined && pose.tuck > 0.25)
        this.air = up ? Math.min(1, this.air + dtS / 0.05) : Math.max(0, this.air - dtS / 0.07)
        const walks = s.speed > 0.03
        this.stillS = walks || Math.abs(s.turnRate) > 0.15 ? 0 : this.stillS + dtS
        const facing = s.heading + pose.spin
        mover.copy(root.matrixWorld)
        let stepping = 0
        for (const foot of feet) {
            stepping += foot.step >= 0 ? 1 : 0
        }

        let worst: Foot | null = null
        let worstBy = this.stillS > 0.25 ? 0.07 : 0.2
        for (const foot of feet) {
            this.homeOf(foot.limb, s, home)
            if (this.fresh || this.air >= 1) {
                foot.at.copy(home)
                foot.yaw = facing
                foot.step = -1
                foot.dip = damp(foot.dip, this.fresh ? 0 : 0.5, 10, dtS)
                continue
            }
            const swingPart = 1 - manner.duty + Math.min(0.1, Math.max(0, s.pace - 1) * 0.12)
            if (walks) {
                const t = (s.cycle + foot.phase) % 1
                if (t < swingPart) {
                    if (foot.step < 0 || !foot.walking) {
                        lift(foot)
                        foot.walking = true
                    }
                    foot.step = Math.max(foot.step, t / swingPart)
                } else if (foot.walking && foot.step >= 0) {
                    land(foot, s)
                }
            } else if (foot.walking && foot.step >= 0) {
                // It stopped with this foot in the air. The step ends by itself.
                foot.walking = false
                foot.stepS = 0.24
            }
            if (foot.step < 0) {
                const by =
                    Math.hypot(home.x - foot.at.x, home.z - foot.at.z) / legM + Math.abs(wrap(facing - foot.yaw)) * 0.3
                if (!walks && by > worstBy) {
                    worstBy = by
                    worst = foot
                }
                foot.at.y = s.groundAt(foot.at.x, foot.at.z) + foot.limb.ankle.y
                foot.dip = damp(foot.dip, 0, 18, dtS)
                continue
            }
            if (!foot.walking) {
                foot.step += dtS / foot.stepS
                if (foot.step >= 1) {
                    foot.at.copy(home)
                    land(foot, s)
                    continue
                }
            }
            // It comes down ahead of where it belongs, by half of what the body will travel over it.
            const k = foot.step
            const ease = smoothstep(0.04, 0.94, k)
            const ahead = foot.walking
                ? rig.travelM * 0.5 * Math.min(1.3, 0.35 + s.pace * 0.65) * Math.min(1, s.speed * 4)
                : 0
            goal.set(home.x + Math.sin(s.heading) * ahead, 0, home.z + Math.cos(s.heading) * ahead)
            foot.at.x = lerp(foot.from.x, goal.x, ease)
            foot.at.z = lerp(foot.from.z, goal.z, ease)
            const height = manner.lift * legM * (foot.walking ? Math.min(1.3, 0.55 + s.pace * 0.4) : 0.55)
            const ground = s.groundAt(foot.at.x, foot.at.z)
            foot.at.y = ground + foot.limb.ankle.y + Math.sin(Math.PI * k ** 0.8) * height
            foot.yaw = foot.fromYaw + wrap(facing - foot.fromYaw) * ease
            foot.dip = Math.sin(k * Math.PI * 1.5) * 0.65 * (k < 0.667 ? 1 : 0.5)
        }
        this.fresh = false
        const most = feet.length > 4 ? 2 : 1
        if (worst && stepping < most) {
            lift(worst)
            worst.walking = false
            worst.stepS = 0.2 + 0.06 * tall
        }

        const { air } = this
        tip.getWorldQuaternion(whole)
        for (const foot of feet) {
            const { limb } = foot
            const front = limb.front ? 1 : 0
            const left = limb.side > 0
            const middle = limb.name.startsWith('mid')
            const f = middle ? 0.35 : front
            const h = middle ? 0.35 : 1 - front
            const x = ((left ? pose.foreLx : pose.foreRx) * f + (left ? pose.hindLx : pose.hindRx) * h) * legM
            const y = ((left ? pose.foreLy : pose.foreRy) * f + (left ? pose.hindLy : pose.hindRy) * h) * legM
            const z =
                ((left ? pose.foreLz : pose.foreRz) * f + (left ? pose.hindLz : pose.hindRz) * h) * legM +
                pose.sit * rig.manner.sitFeet * legM
            const out = x * limb.side
            // Up in the air the feet go with the body.
            loose.copy(limb.ankle)
            loose.x += out
            loose.y += Math.max(-limb.ankle.y * 0.2, y)
            loose.z += z
            if (manner.tuck) {
                loose.lerp(limb.hip, clamp01(pose.tuck) * manner.tuck.limbs)
            }
            loose.applyMatrix4(rig.body.group.matrixWorld)
            // What it lies on is on the ground, and not in it.
            loose.y = Math.max(loose.y, s.groundAt(loose.x, loose.z) + limb.ankle.y * 0.6)
            const cos = Math.cos(facing)
            const sin = Math.sin(facing)
            goal.set(foot.at.x + out * cos + z * sin, foot.at.y + Math.max(0, y), foot.at.z - out * sin + z * cos)
            goal.lerp(loose, air)
            headingOf(foot.yaw, flat).multiply(dip.setFromAxisAngle(ACROSS, foot.dip)).slerp(whole, air)
            bendLimb(limb, goal, flat, clamp01((Math.max(0, y) / legM) * 0.75))
        }
        for (const limb of this.arms) {
            this.arm(limb, s)
        }
    }

    /** Where a foot belongs under the body now. */
    private homeOf(limb: Limb, s: Stride, out: Vector3): void {
        const { pose, root } = s
        const { rig } = this
        if (!rig) {
            return
        }
        const { heightM, middle } = rig.body.size
        const x = limb.ankle.x + limb.side * pose.wide * rig.legM
        const z = limb.ankle.z - middle.z
        const cos = Math.cos(pose.spin)
        const sin = Math.sin(pose.spin)
        out.set(x * cos + z * sin + pose.hopX * heightM, 0, z * cos - x * sin + pose.hopZ * heightM)
        out.applyMatrix4(root.matrixWorld)
        out.y = s.groundAt(out.x, out.z) + limb.ankle.y
    }

    /** Arms and wings hang from the chest and go where the pose says. */
    private arm(limb: Limb, { pose, groundAt }: Stride): void {
        const { parent } = limb.upper
        if (!parent) {
            return
        }
        const left = limb.side > 0
        const reachM = limb.upperM + limb.lowerM
        loose.copy(limb.ankle).sub(limb.hip).multiplyScalar(limb.upper.scale.x).add(limb.upper.position)
        // One in front is a hand. One behind is a foot that never comes down.
        const { front } = limb
        const across = front ? (left ? pose.foreLx : pose.foreRx) : left ? pose.hindLx : pose.hindRx
        // Hands rest well out from the body: to reach the face they have further to go.
        const x = front && across < 0 ? across * 1.9 : across
        const y = front ? (left ? pose.foreLy : pose.foreRy) : left ? pose.hindLy : pose.hindRy
        const z = front ? (left ? pose.foreLz : pose.foreRz) : left ? pose.hindLz : pose.hindRz
        // A wing opens as it goes up.
        const open = limb.kind === 'wing' ? Math.max(0, y) * 0.9 : 0
        loose.x += (x + open) * limb.side * reachM
        loose.y += y * reachM
        loose.z += (z + open * 0.5) * reachM
        parent.updateWorldMatrix(true, false)
        loose.applyMatrix4(parent.matrixWorld)
        if (Math.abs(pose.tipRoll) > 0.5) {
            loose.y = Math.max(loose.y, groundAt(loose.x, loose.z) + 0.05)
        }
        bendLimb(limb, loose, flat, 0)
    }
}

function lift(foot: Foot): void {
    foot.from.copy(foot.at)
    foot.fromYaw = foot.yaw
    foot.step = 0
}

function land(foot: Foot, s: Stride): void {
    foot.step = -1
    foot.at.y = s.groundAt(foot.at.x, foot.at.z) + foot.limb.ankle.y
    s.onStep?.(foot.index, (foot.walking ? 0.3 + Math.min(0.35, s.pace * 0.2) : 0.15) * (0.6 + s.stomp * 0.8))
    foot.walking = false
}
