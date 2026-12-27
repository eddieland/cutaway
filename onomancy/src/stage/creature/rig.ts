import type { Bone, BufferGeometry, Object3D } from 'three'
import { Matrix4, Mesh, Quaternion, Vector3 } from 'three'

import { clamp, clamp01, lerp } from '../core/rng.ts'
import type { Body, Limb } from './body.ts'
import type { Hinge } from './frame.ts'
import type { Manner } from './plan.ts'
import { ARCH } from './plan.ts'
import type { Pose } from './pose.ts'
import { newPose } from './pose.ts'

/** How much longer than itself a leg may get. */
const STRETCH = 1.16
const Y = new Vector3(0, 1, 0)

/** What of a pose is not a pose: where it looks, and the wave that a walk sends down its back. */
export interface Carriage {
    lookYaw: number
    lookPitch: number
    waveRad: number
    wavePhase: number
    /** Meters the body rides above its pose: the bob of a walk, the ground under it. */
    riseM: number
    /** 1 is no breath. */
    breath: number
}

/** Puts a `Pose` on a body's spine, neck and head, and bends its legs. */
export class Rig {
    readonly body: Body
    readonly manner: Manner
    /** Meters from the belly down to the ground. */
    readonly clearM: number
    /** How much of that its legs can fold, with its feet where they stand. */
    private readonly foldsM: number
    readonly halfWideM: number
    /** From the head's bone to the front of the mouth, and to the point between the eyes, at rest. */
    readonly mouthInHead: Vector3
    readonly faceInHead: Vector3
    /** One leg length for all, for offsets and thresholds. */
    readonly legM: number
    readonly hipM: number
    /** Meters the body goes over one planted foot at a walk. */
    readonly travelM: number
    /** Meters an inching body gains with each step. */
    readonly drawM: number
    private readonly sitDropM: number
    private readonly sitPitch: number
    /** How much of the plan's bow brings this body's mouth to the ground. */
    private bowK = 1
    private readonly back: Bone[]
    private readonly chestScaleOf: Bone[] = []
    /** How far it is along the back from the hips to the chest, for a body that draws itself together. */
    private readonly links: { y: number; z: number }[] = []
    private readonly bends: number[]
    private drawn = false
    /** How far a foot that slides goes behind the hips and ahead of them. It stays on the ground when the body tips. */
    private readonly soleM = { behind: 0, ahead: 0 }

    constructor(body: Body, manner: Manner) {
        this.body = body
        this.manner = manner
        this.back = [...body.spine, body.chest]
        this.bends = manner.bends ?? this.back.map(() => 1 / this.back.length)
        for (const bone of this.back) {
            const { y, z } = body.rest.get(bone) ?? bone.position
            this.links.push({ y, z })
        }
        const { heightM, middle, hoverM } = body.size
        body.group.position.set(0, 0, -middle.z)
        const skin = body.group.children.find((child) => child.name === 'creature-skin')
        const scan = skin
            ? underside(skin, body, middle.z)
            : { belly: 0.2 * heightM, wide: body.size.radiusM * 0.6, behind: 0, ahead: 0 }
        const legs = body.limbs.filter((limb) => limb.kind === 'leg')
        const some = legs.length > 0 ? legs : body.limbs
        this.legM = some.reduce((sum, limb) => sum + limb.upperM + limb.lowerM, 0) / Math.max(1, some.length)
        this.hipM = legs.length > 0 ? legs.reduce((sum, limb) => sum + limb.hip.y, 0) / legs.length : heightM * 0.4

        const dropM = legs.length > 0 ? legs.reduce((sum, limb) => sum + limb.hip.y - limb.ankle.y, 0) / legs.length : 0
        const reachM = Math.sqrt(Math.max(0.0025, (this.legM * STRETCH * 0.98) ** 2 - (dropM * 0.97) ** 2))
        this.travelM = Math.min(manner.travel * this.hipM, reachM * 1.45)
        // Long legs have thighs that hang lower than the belly.
        const lowest =
            legs.length > 0 ? Math.min(scan.belly, this.hipM - scan.wide * (manner.upright ? 0.8 : 0.5)) : scan.belly
        this.halfWideM = scan.wide
        this.clearM = hoverM > 0 ? hoverM : Math.max(0.02, lowest)
        const foldsM = Math.min(...legs.map((limb) => limb.hip.y - limb.ankle.y - lowestHipM(limb)))
        this.foldsM = clamp(foldsM, 0.02, this.clearM)

        body.group.updateMatrixWorld(true)
        const ground = new Matrix4().copy(body.group.matrixWorld).invert()
        const at = (bone: Bone): Vector3 => new Vector3().setFromMatrixPosition(bone.matrixWorld).applyMatrix4(ground)
        const head = at(body.head)
        this.mouthInHead = body.size.mouth.clone().sub(head)
        this.faceInHead = body.size.face.clone().sub(head)
        const pelvis = at(body.pelvis)
        const chest = at(body.chest)
        if (manner.gait === 'slide') {
            this.soleM = { behind: pelvis.z - scan.behind, ahead: scan.ahead - pelvis.z }
        }
        const long = Math.hypot(chest.z - pelvis.z, chest.y - pelvis.y)
        if (hoverM > 0) {
            this.sitDropM = hoverM * 0.7
            this.sitPitch = 0
        } else if (legs.length === 0) {
            this.sitDropM = 0
            this.sitPitch = -(manner.rears ?? 0)
        } else if (manner.upright) {
            this.sitDropM = this.clearM * 0.98
            this.sitPitch = -0.06
        } else if (body.limbs.length > 4 || body.neck.length === 0) {
            // Too long, or all head: it lies down.
            this.sitDropM = this.foldsM * 0.95
            this.sitPitch = -0.03
        } else {
            // The rump goes to the ground and the shoulders stay where they are.
            this.sitDropM = Math.max(this.clearM * 0.9, pelvis.y - this.halfWideM * 0.86)
            this.sitPitch = -Math.asin(clamp((this.sitDropM / long) * 0.92, 0, 0.85))
        }
        for (const limb of body.limbs) {
            if (limb.upper.parent === body.chest) {
                this.chestScaleOf.push(limb.upper)
            }
        }
        this.chestScaleOf.push(body.neck[0] ?? body.head)
        // Only its two slopes change the length: from flat to steep, and back.
        let slopeM = 0
        let turn = 0
        for (const [i, { y, z }] of this.links.entries()) {
            slopeM += turn === 0 ? 0 : Math.hypot(y, z)
            turn += manner.arch?.[i] ?? 0
        }
        this.drawM = 2 * slopeM * (Math.cos(ARCH[0]) - Math.cos(ARCH[1]))
        this.measureBow()
    }

    apply(p: Pose, c: Carriage): void {
        const { body, manner, back } = this
        const { rest, pelvis, chest, neck, head } = body
        const { heightM } = body.size
        const bow = p.bow * this.bowK
        const crouch = clamp(p.crouch + bow * manner.bow.crouch * (1 - clamp01(p.crouch)), -0.4, 1.04)
        const sit = clamp(p.sit, 0, 1.1) * (1 - clamp01(crouch) * 0.8)
        const pitch = p.pitch + bow * manner.bow.pitch + sit * this.sitPitch
        // With its feet thrown out wide it goes down all the way.
        const lowM = lerp(this.foldsM, this.clearM, clamp01(p.wide * 5))
        const downM = crouch > 0 ? crouch * lowM : crouch * Math.max(this.clearM, heightM * 0.14)

        const from = rest.get(pelvis) ?? pelvis.position
        pelvis.position.set(
            from.x + p.shiftX * heightM,
            from.y +
                c.riseM -
                Math.min(downM + sit * this.sitDropM, (this.sitDropM * 1.02 * lowM) / this.foldsM + lowM * 0.15),
            from.z + p.shiftZ * heightM,
        )
        const { behind, ahead } = this.soleM
        pelvis.position.y += Math.max(0, Math.sin(pitch) * ahead, -Math.sin(pitch * manner.hips) * behind)
        // Turning the head far takes the body with it.
        const lookYaw = c.lookYaw + p.headY
        const inHead = clamp(lookYaw, -manner.headTurnRad, manner.headTurnRad)
        const helpYaw = clamp(lookYaw - inHead, -0.45, 0.45)
        pelvis.rotation.set(pitch * manner.hips, p.yaw + helpYaw * 0.4, p.roll, 'YXZ')

        const n = back.length
        const bend = pitch * (1 - manner.hips) + p.bend
        const tuck = manner.tuck ? clamp01(p.tuck) : 0
        const [curl, coil] = manner.tuck?.curl ?? NO_CURL
        let slope = 0
        for (let i = 0; i < n; i++) {
            const wave = c.waveRad * Math.sin(c.wavePhase - (i + 1) * 1.25)
            const down = bend * this.bends[i] + (manner.arch?.[i] ?? 0) * p.arch + curl * tuck
            back[i].rotation.set(
                slope + down,
                (p.side + helpYaw * 0.6) / n + wave + coil * tuck,
                (p.twist + p.roll * -0.25) / n,
                'YXZ',
            )
            if (manner.arch) {
                // It curls to the side flat on the ground, whichever way this part of it slopes.
                back[i].quaternion.premultiply(turned.setFromAxisAngle(X, -slope))
                slope += down
            }
        }
        const first = back[0]
        first.scale.setScalar(c.breath)
        const puff = 1 + clamp(p.puff, -1, 2) * 0.055
        chest.scale.setScalar(puff / c.breath)
        for (const bone of this.chestScaleOf) {
            bone.scale.setScalar(1 / puff)
        }
        if (manner.tuck) {
            const short = 1 - manner.tuck.limbs * tuck
            for (const { upper } of body.limbs) {
                upper.scale.setScalar(upper.parent === chest ? short / puff : short)
            }
            pelvis.position.y -= manner.tuck.sink * tuck * body.size.crown.y
            const in01 = 1 - (manner.tuck.draw ?? 0) * tuck
            if (in01 < 1 || this.drawn) {
                this.drawn = in01 < 1
                this.drawTo(chest, in01)
            }
        }
        if (manner.arch) {
            pelvis.position.z -= this.drawnIn(p.arch)
        }

        for (const { how, bone } of body.hinges) {
            const on = hingeAt(how, p[how.channel])
            if (how.axis === 'size') {
                bone.scale.setScalar(Math.max(0.001, on))
            } else {
                bone.rotation[how.axis] = (on - hingeAt(how, 0)) * how.by
            }
        }

        // The head keeps its own level, as a bird's does, but not perfectly.
        const tilt = (pitch + p.bend) * 0.9
        const headPitch = p.headP + c.lookPitch + bow * manner.bow.head
        const yaw = inHead - (p.yaw + p.side) * 0.5
        const roll = p.headR - (p.roll * 0.75 + p.twist) * 0.7
        const m = neck.length
        if (manner.tuck) {
            const { small, head: into } = manner.tuck
            const at = rest.get(head)
            const by = tuck * body.size.headM
            if (at) {
                head.position.set(at.x, at.y + into[1] * by, at.z + into[0] * by)
            }
            head.scale.setScalar((1 - small * tuck) / (m === 0 ? puff : 1))
        }
        if (m === 0) {
            head.rotation.set(
                clamp(headPitch * 0.75 - tilt * 0.8, -0.5, 0.5),
                clamp(yaw, -0.4, 0.4),
                clamp(roll * 0.6, -0.3, 0.3),
                'YXZ',
            )
            return
        }
        const neckPitch = p.neckP + headPitch * 0.3 + bow * manner.bow.neck
        const reachM = (p.reach * body.size.headM) / m
        for (let i = 0; i < m; i++) {
            const joint = neck[i]
            joint.rotation.set((neckPitch - tilt) / m, (yaw * 0.42) / m, (roll * 0.35) / m, 'YXZ')
            const at = rest.get(joint)
            if (at) {
                const near = 1 - (manner.tuck?.draw ?? 0) * tuck
                joint.position.set(at.x, at.y * near + reachM * 0.25, at.z * near + reachM)
            }
        }
        head.rotation.set(headPitch - neckPitch, yaw * 0.58, roll * 0.65, 'YXZ')
    }

    /** Puts a joint this much of its way from the one before it. */
    private drawTo(bone: Bone, share: number): void {
        const at = this.body.rest.get(bone)
        if (at) {
            bone.position.copy(at).multiplyScalar(share)
        }
    }

    /** Half of what a body loses in length when it draws itself together, so that it does so about its middle. */
    private drawnIn(arch: number): number {
        const by = this.manner.arch ?? []
        let turn = 0
        let short = 0
        for (let i = 0; i < this.links.length; i++) {
            const { y, z } = this.links[i]
            short += y * Math.sin(turn) + z * Math.cos(turn) - z
            turn += (by[i] ?? 0) * arch
        }
        return short / 2
    }

    /** A point that is fixed to the head, in the world. Matrices must be up to date. */
    headPoint(inHead: Vector3, out: Vector3): Vector3 {
        return out.copy(inHead).applyMatrix4(this.body.head.matrixWorld)
    }

    private measureBow(): void {
        const { body } = this
        const pose = newPose()
        pose.bow = 1
        const c: Carriage = { lookYaw: 0, lookPitch: 0, waveRad: 0, wavePhase: 0, riseM: 0, breath: 1 }
        const mouth = new Vector3()
        // The chin is lower than the lips.
        const want = body.size.heightM * 0.05 + body.size.headM * 0.24
        let low = 0
        let high = 1.5
        for (let i = 0; i < 12; i++) {
            this.bowK = (low + high) / 2
            this.apply(pose, c)
            body.group.updateMatrixWorld(true)
            if (this.headPoint(this.mouthInHead, mouth).y > want) {
                low = this.bowK
            } else {
                high = this.bowK
            }
        }
        pose.bow = 0
        this.apply(pose, c)
        body.group.updateMatrixWorld(true)
    }
}

/**
 * How far a hinge has moved, 0 to 1, when its number is `value`. It is built as it is at 0. One with the axis `size`
 * is built at its full size, and starts with none.
 */
const hingeAt = (how: Hinge, value: number): number => clamp01((value - how.from) / (how.to - how.from))

/** How far above its foot a hip has to stay: no foot comes nearer to its hip than the shin is longer than the
 * thigh, and a body that leans needs some of that too. */
function lowestHipM({ hip, ankle, upperM, lowerM }: Limb): number {
    const nearest = Math.abs(lowerM - upperM) * 1.18
    return Math.sqrt(Math.max(0, nearest ** 2 - (ankle.x - hip.x) ** 2 - (ankle.z - hip.z) ** 2))
}

/** How high the belly is, half of how wide it is, and from where to where it is near the ground. */
function underside(
    skin: Object3D,
    body: Body,
    middleM: number,
): { belly: number; wide: number; behind: number; ahead: number } {
    const { heightM, radiusM } = body.size
    if (!(skin instanceof Mesh)) {
        return { belly: heightM * 0.2, wide: radiusM * 0.6, behind: 0, ahead: 0 }
    }
    const at = (skin.geometry as BufferGeometry).getAttribute('position')
    let belly = heightM
    let wide = 0
    let [behind, ahead] = [middleM, middleM]
    for (let i = 0; i < at.count; i++) {
        const x = Math.abs(at.getX(i))
        const y = at.getY(i)
        // The middle of it: a tail or a chin may hang lower.
        if (x < radiusM * 0.07 && Math.abs(at.getZ(i) - middleM) < radiusM * 0.4) {
            belly = Math.min(belly, y)
        }
        if (y > heightM * 0.3 && y < heightM * 0.6) {
            wide = Math.max(wide, x)
        }
        if (y < heightM * 0.05) {
            behind = Math.min(behind, at.getZ(i))
            ahead = Math.max(ahead, at.getZ(i))
        }
    }
    return { belly, wide, behind, ahead }
}

const inverse = new Matrix4()
const local = new Vector3()
const along = new Vector3()
const pole = new Vector3()
const kneeAt = new Vector3()
const up = new Vector3()
const shin = new Vector3()
const restDir = new Vector3()
const parentTurn = new Quaternion()
const other = new Quaternion()
const X = new Vector3(1, 0, 0)
const turned = new Quaternion()
const NONE = new Quaternion()
const NO_CURL = [0, 0] as const

/** Bends one leg or arm so that its ankle comes to `target` (world). The foot turns to `flat`, or hangs by `limp`. */
export function bendLimb(limb: Limb, target: Vector3, flat: Quaternion, limp: number): void {
    const { upper, lower, foot } = limb
    const { parent } = upper
    if (!parent) {
        return
    }
    parent.updateWorldMatrix(true, false)
    local.copy(target).applyMatrix4(inverse.copy(parent.matrixWorld).invert()).sub(upper.position)
    const a = limb.upperM * upper.scale.x
    const b = limb.lowerM * upper.scale.x
    // A planted foot holds on: the leg gives a little before the foot slides.
    const give = clamp(local.length() / (a + b), 1, limb.kind === 'leg' ? STRETCH : 1)
    lower.position.copy(limb.knee).sub(limb.hip).multiplyScalar(give)
    foot.position.copy(limb.ankle).sub(limb.knee).multiplyScalar(give)
    const far = clamp(local.length() / give, Math.abs(a - b) * 1.05 + 1e-4, (a + b) * 0.999)
    along.copy(local).normalize()
    pole.copy(limb.bend).addScaledVector(along, -limb.bend.dot(along))
    if (pole.lengthSq() < 1e-4) {
        pole.set(limb.side, 0, 0).addScaledVector(along, -along.x * limb.side)
    }
    pole.normalize()
    const cos = clamp((a * a + far * far - b * b) / (2 * a * far), -1, 1)
    const sinK = Math.sqrt(1 - cos * cos)
    kneeAt.copy(along).multiplyScalar(cos).addScaledVector(pole, sinK)
    if (limb.kind === 'leg') {
        // Folded up small, a knee would go into the ground. It goes up and out instead.
        up.set(0, 1, 0).transformDirection(inverse)
        for (let i = 0; i < 4 && kneeAt.dot(up) * a < along.dot(up) * far + limb.ankle.y * 0.2; i++) {
            pole.addScaledVector(up, 0.45)
            pole.x += limb.side * 0.12
            pole.addScaledVector(along, -pole.dot(along)).normalize()
            kneeAt.copy(along).multiplyScalar(cos).addScaledVector(pole, sinK)
        }
    }
    restDir.copy(limb.knee).sub(limb.hip).normalize()
    upper.quaternion.setFromUnitVectors(restDir, kneeAt)
    shin.copy(along).multiplyScalar(far).addScaledVector(kneeAt, -a).normalize()
    shin.applyQuaternion(other.copy(upper.quaternion).invert())
    restDir.copy(limb.ankle).sub(limb.knee).normalize()
    lower.quaternion.setFromUnitVectors(restDir, shin)
    if (limb.kind === 'leg') {
        parentTurn.setFromRotationMatrix(inverse.extractRotation(parent.matrixWorld))
        foot.quaternion.copy(parentTurn.multiply(upper.quaternion).multiply(lower.quaternion).invert().multiply(flat))
        if (limp > 0) {
            foot.quaternion.slerp(NONE, limp)
        }
    }
}

export const headingOf = (yaw: number, out: Quaternion): Quaternion => out.setFromAxisAngle(Y, yaw)
