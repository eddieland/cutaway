import type { BufferGeometry, Material } from 'three'
import { Bone, Color, Group, Matrix4, Quaternion, Skeleton, SkinnedMesh, Vector2, Vector3 } from 'three'

import { Rng, clamp, lerp } from '../core/rng.ts'
import type { Looks } from '../looks/looks.ts'
import { addEars, addHorns, addNails, addTail } from './appendages.ts'
import { addBack } from './back.ts'
import { FUR_M, addCoat, addShells, shade } from './coat.ts'
import { addBrows, addEyes, addLids, addMouth, addNose, addWhiskers, eyeOpen } from './face.ts'
import { addDress } from './folk.ts'
import type { Hinge, LimbPlan } from './frame.ts'
import { Build, lifeOf } from './frame.ts'
import { buildHead } from './head.ts'
import type { EyeUniforms, SkinUniforms } from './materials.ts'
import { beadMaterial, eyeMaterial, furMaterial, hardMaterial, skinMaterial, tuftMaterial } from './materials.ts'
import { MeshBuffer } from './mesh-buffer.ts'
import type { Skin } from './mesher.ts'
import { skinOver } from './mesher.ts'
import { addOdd } from './odd.ts'
import { Painter } from './paint.ts'
import type { Kit } from './parts.ts'
import { PLAN, buildFrame } from './plans.ts'
import type { Hold } from './skinning.ts'
import { Skinner, newHold } from './skinning.ts'
import { splitMouth } from './split.ts'
import type { BodyState } from './types.ts'

/**
 * Looks to a skinned body in a relaxed stand.
 *
 * THE RIG. Bones are named and all but the eyelids have no rotation at rest, so every bone turns about the animal's
 * own axes: +z ahead, +y up, +x to its left. Turning about +x tips forward (nods, opens the jaw), about +y turns to
 * its left, about +z leans to its right. Lengths are in meters and already include age and size.
 *
 *   root ─ pelvis ─ spine-1.. ─ chest ─ neck-1.. ─ head ─ jaw ─ tongue
 *             │                   │                  ├─ mouth-left, mouth-right   (corners: move, do not turn)
 *             │                   │                  ├─ ear-left-1 ─ ear-left-2, and the right
 *             │                   │                  └─ eye-N-lid-upper, eye-N-lid-lower, eye-N-brow
 *             ├─ tail-1 ─ tail-2..                       (driven through `face`)
 *             ├─ skirt-N-0 ─ skirt-N-1 ─ skirt-N-2   (drift only, eight chains around, 0 in front)
 *             └─ LIMB-upper ─ LIMB-lower ─ LIMB-foot   (front limbs hang from chest, a dawdle's middle pair from spine-2)
 *
 * `limbs` lists each limb with its rest joints, segment lengths and step order for a two-bone solver. `face` holds the
 * expression as plain numbers: set what you like, then call `face.apply()` once a frame.
 */
export interface Body {
    group: Group
    looks: Looks
    bones: Record<string, Bone>
    root: Bone
    pelvis: Bone
    spine: Bone[]
    chest: Bone
    neck: Bone[]
    head: Bone
    jaw: Bone
    tongue: Bone
    limbs: Limb[]
    tail: Bone[]
    ears: Bone[][]
    skirts: Bone[][]

    wings: { side: 1 | -1; low: boolean; root: Bone; tip: Bone }[]
    hinges: { how: Hinge; bone: Bone }[]
    face: Face
    /** Rest position of any bone, relative to its parent: what to add an offset to. */
    rest: Map<Bone, Vector3>
    /** All in meters, at rest, in the animal's own space. */
    size: {
        heightM: number
        radiusM: number
        headM: number
        /** The middle of its footprint, on the ground. */
        middle: Vector3
        /** The point between the eyes, the front of the mouth, and the crown. */
        face: Vector3
        mouth: Vector3
        crown: Vector3
        /** How far ahead of its middle its mouth comes down when it eats. */
        biteM: number
        /** How far below the body the ground is when it stands: a drift floats this high. */
        hoverM: number
        /** The middle of one that rolls. */
        ball?: Vector3
        burrM: number
        /** How far its trunk and its head go out to a side, and to the rear. It lies on that, and not on an arm or a horn. */
        sideM: number
        backM: number
    }
    dispose: () => void
}

export interface Limb {
    name: string
    kind: 'leg' | 'arm' | 'wing'
    side: 1 | -1
    front: boolean
    /** When it steps, as a share of the walk cycle. */
    phase: number
    upper: Bone
    lower: Bone
    foot: Bone
    /** Rest joints in the animal's space: hip or shoulder, knee or elbow, ankle or wrist. */
    hip: Vector3
    knee: Vector3
    ankle: Vector3
    upperM: number
    lowerM: number
    /** Unit vector the knee or elbow points to when it bends. */
    bend: Vector3
}

export interface Face {
    /** 0 open as at rest, 1 shut, below 0 wide with surprise (to -0.4). Its left eyes, then its right. A middle eye takes the mean. */
    lidUpper: [number, number]
    lidLower: [number, number]
    /** Radians from straight ahead: `x` to its left, `y` up. About 0.5 is the most that looks right. */
    gaze: Vector2
    /** 0 a pinprick, 1 huge. */
    pupil: number
    /** -1 to 1: down or up, for its left brow and its right. */
    browRaise: [number, number]
    /** -1 to 1: sad (inner ends up) to angry (inner ends down). */
    browAngle: [number, number]
    /** -1 to 1: frown to smile, for its left corner and its right. */
    smile: [number, number]
    /** 0 shut to 1 wide open. */
    jaw: number
    /** 0 to 1 each. */
    blush: number
    dirt: number
    grey: number
    apply: () => void
}

/** No creature has more triangles than this: a phone draws it, and all that is around it. */
const MOST_TRIANGLES = 57_000
/** How many of them the layers of a coat have for each one of the skin under it. */
const FUR_SHARE = 5.6

export interface BodyOptions {
    /** 1 for the one you look at, 0.5 for the ones in the background. */
    detail?: number
}

export function buildBody(looks: Looks, state: BodyState, options: BodyOptions = {}): Body {
    const detail = clamp(options.detail ?? 1, 0.3, 1)
    const life = lifeOf(state, looks)
    const b = new Build()
    const frame = buildFrame(looks, life, b)
    const head = buildHead(looks, life, frame, b)
    const painter = new Painter(looks, frame, head, life)
    const skinner = new Skinner(b.clay, b.joints, frame, head, b.limbs, looks.dress ? 0.25 : 0.6)
    const skinBuffer = new MeshBuffer()
    const hard = new MeshBuffer()
    const tufts = new MeshBuffer(true)
    const kit: Kit = {
        looks,
        life,
        frame,
        head,
        b,
        painter,
        skinner,
        rng: new Rng(looks.seed).fork('parts'),
        skin: new MeshBuffer(),
        hard,
        tufts,
        detail,
    }

    // The skin itself.
    const fine = (head.radius / lerp(7.5, 10.6, detail)) * (PLAN[looks.plan].figure.grain ?? 1)
    const clay = skinOver(b.clay, gridAround(kit, fine))
    const { skin, side } = splitMouth(clay, head)
    const holds = holdsOf(kit, skin, side)
    const lying = trunkOf(kit, skin, holds)
    const p = new Vector3()
    const n = new Vector3()
    const color = new Color()
    for (const [i, hold] of holds.entries()) {
        p.fromArray(skin.position, i * 3)
        n.fromArray(skin.normal, i * 3)
        const furry = FUR_M[looks.coat] > 0 ? Math.min(1, painter.furAt(p, hold.region)) : 0
        for (const inside of [1, 0]) {
            painter.at(p, n, hold.region, color, inside)
            // A crease over a lip reads as a moustache.
            shade(kit, p, n, color, looks.dress && hold.region.head > 0.5 ? 0 : 1)
            color.multiplyScalar(1 - furry * 0.3)
            if (inside === 1) {
                skinBuffer.mark.push(color.r, color.g, color.b, painter.lastField)
            }
        }
        skinBuffer.add(p, n, color, hold, painter.blushAt(p), painter.greyAt(p, hold.region))
    }
    skinBuffer.index.push(...skin.index)

    // Each feature rolls its own dice, so that neither age nor detail moves a crooked tooth to the other side.
    const own = (feature: string): Kit => ({ ...kit, rng: new Rng(looks.seed).fork(feature) })
    addLids(own('lids'))
    addBrows(own('brows'))
    addWhiskers(own('whiskers'))
    addNose(own('nose'))
    addMouth(own('mouth'))
    const ears = addEars(own('ears'))
    addHorns(own('horns'))
    const tail = addTail(own('tail'))
    if (!looks.dress) {
        addNails(own('nails'))
    }
    addBack(own('back'))
    PLAN[looks.plan].addParts?.(own('own'))
    addOdd(own('odd'))
    if (looks.dress) {
        addDress(own('dress'), looks.dress)
    }
    addCoat(own('coat'), skin, holds)

    // Everything above is made in the grown animal's meters.
    const { scale } = life
    const bones = b.joints.map((joint) => {
        const bone = new Bone()
        bone.name = joint.name
        bone.position.copy(joint.at)
        if (joint.parent >= 0) {
            bone.position.sub(b.joints[joint.parent].at)
        }
        bone.position.multiplyScalar(scale)
        if (joint.turn) {
            bone.quaternion.copy(joint.turn)
        }
        return bone
    })
    for (const [i, joint] of b.joints.entries()) {
        if (joint.parent >= 0) {
            bones[joint.parent].add(bones[i])
        }
    }
    const skeleton = new Skeleton(
        bones,
        b.joints.map((joint) =>
            new Matrix4()
                .compose(joint.at.clone().multiplyScalar(scale), joint.turn ?? new Quaternion(), new Vector3(1, 1, 1))
                .invert(),
        ),
    )

    const skinUniforms: SkinUniforms = {
        uBlush: { value: 0 },
        uDirt: { value: 0 },
        uGrey: { value: 0 },
        uTallM: { value: (frame.skull.y + frame.skullM) * scale },
        uNight: { value: looks.rare === 'starry' ? 1 / scale : 0 },
    }
    const eyeUniforms: EyeUniforms = {
        uGaze: { value: new Vector2() },
        uPupil: { value: 0.5 },
        uLid: { value: 0 },
        uIris: { value: new Color(looks.palette.eye) },
        uWhite: { value: new Color('#fff6ea').lerp(new Color('#f3dfa8'), life.old * 0.4) },
    }

    const group = new Group()
    group.name = 'creature'
    group.add(bones[0])
    const made: { geometry: BufferGeometry; material: Material }[] = []
    const mesh = (name: string, geometry: BufferGeometry, material: Material, casts: boolean): void => {
        const m = new SkinnedMesh(geometry, material)
        m.name = `creature-${name}`
        m.castShadow = casts
        m.receiveShadow = name !== 'eyes'
        // The bones carry it well outside the box it was made in.
        m.frustumCulled = false
        m.bind(skeleton, new Matrix4())
        group.add(m)
        made.push({ geometry, material })
    }
    const skinned = kit.skin
    merge(skinBuffer, skinned)
    mesh('skin', skinBuffer.build(scale), skinMaterial(looks.coat, skinUniforms, looks.dress !== undefined), true)
    mesh('eyes', addEyes(kit, scale), looks.dress ? beadMaterial() : eyeMaterial(looks.eyes.pupil, eyeUniforms), false)
    if (hard.count > 0) {
        mesh('hard', hard.build(scale), hardMaterial(skinUniforms), true)
    }
    if (tufts.count > 0) {
        mesh('tufts', tufts.build(scale), tuftMaterial(skinUniforms), true)
    }
    if (FUR_M[looks.coat] > 0) {
        // The fur gets what the rest of it leaves.
        const spent = [skinBuffer, hard, tufts].reduce((sum, { index }) => sum + index.length / 3, 0)
        const under = Math.min(4300, (MOST_TRIANGLES - spent) / FUR_SHARE)
        const coarse = splitMouth(
            skinOver(b.clay, gridAround(kit, fine, clamp(Math.sqrt(skin.index.length / 3 / under), 1, 2.6))),
            head,
        )
        const layers = Math.round(lerp(1, looks.coat === 'downy' ? 1 : 4, detail))
        const shells = addShells(
            kit,
            { skin: coarse.skin, hold: holdsOf(kit, coarse.skin, coarse.side) },
            skinned,
            layers,
        )
        const geometry = shells.build(scale)
        mesh('fur', geometry, furMaterial(skinUniforms, 88 / Math.sqrt(scale)), false)
    }

    const hinges = (frame.hinges ?? []).map((how) => ({ how, bone: bones[how.joint] }))
    for (const {
        how: { axis, from, to },
        bone,
    } of hinges) {
        // What only grows in a move is not there yet.
        bone.scale.setScalar(axis === 'size' && from < to ? 0.001 : 1)
    }

    const byName: Record<string, Bone> = Object.fromEntries(bones.map((bone) => [bone.name, bone]))
    const rest = new Map(bones.map((bone) => [bone, bone.position.clone()]))
    const pick = (list: number[]): Bone[] => list.map((i) => bones[i])
    const mouthFront = head.mouth.lips[head.mouth.lips.length / 2 - 0.5] ?? head.mouth.lips[16]
    const crown = head.anchor(0, Math.PI / 2).at
    const box = skinBuffer.position
    let top = 0
    let front = -9
    let rear = 9
    for (let i = 0; i < box.length; i += 3) {
        top = Math.max(top, box[i + 1])
        front = Math.max(front, box[i + 2])
        rear = Math.min(rear, box[i + 2])
    }
    return {
        group,
        looks,
        bones: byName,
        root: bones[0],
        pelvis: bones[frame.pelvis],
        spine: pick(frame.spine),
        chest: bones[frame.chest],
        neck: pick(frame.neck),
        head: bones[frame.head],
        jaw: bones[head.mouth.jaw],
        tongue: bones[head.mouth.tongue],
        limbs: b.limbs.map((limb) => limbOf(limb, bones, scale)),
        tail: pick(frame.tail ?? tail),
        ears: ears.map((chain) => pick(chain)),
        skirts: frame.skirts.map((chain) => pick(chain)),
        wings: (frame.wings ?? []).map(({ side: of, low, joints: [root, tip] }) => ({
            side: of,
            low,
            root: bones[root],
            tip: bones[tip],
        })),
        hinges,
        face: faceOf(kit, bones, rest, scale, skinUniforms, eyeUniforms),
        rest,
        size: {
            heightM: top * scale,
            radiusM: Math.max((front - rear) / 2, frame.torsoM) * scale,
            middle: new Vector3(0, 0, ((front + rear) / 2) * scale),
            headM: head.radius * scale,
            face: head.eyes[0].at.clone().setX(head.center.x).multiplyScalar(scale),
            mouth: mouthFront.clone().multiplyScalar(scale),
            crown: crown.multiplyScalar(scale),
            biteM: mouthFront.z * scale * PLAN[looks.plan].manner.reach,
            hoverM: (frame.hoverM ?? 0) * scale,
            burrM: (frame.burrM ?? 0) * scale,
            sideM: lying.side * scale,
            backM: lying.back * scale,
            ...(frame.ball ? { ball: frame.ball.clone().multiplyScalar(scale) } : {}),
        },
        dispose: () => {
            for (const { geometry, material } of made) {
                geometry.dispose()
                material.dispose()
            }
            skeleton.dispose()
            group.removeFromParent()
        },
    }
}

function gridAround(kit: Kit, headCellM: number, wider = 1): Parameters<typeof skinOver>[1] {
    const { head, b } = kit
    const fineM = headCellM * wider
    const min = new Vector3(9, 9, 9)
    const max = new Vector3(-9, -9, -9)
    const at = new Vector3()
    for (const l of b.clay.lumps) {
        if (l.carve) {
            continue
        }
        if (l.ball) {
            const r = l.sp === 0 && l.sr === 0 ? null : Math.max(l.bx, l.by, l.bz)
            min.min(at.set(l.ax - (r ?? l.bx), l.ay - (r ?? l.by), l.az - (r ?? l.bz)))
            max.max(at.set(l.ax + (r ?? l.bx), l.ay + (r ?? l.by), l.az + (r ?? l.bz)))
        } else {
            const r = Math.max(l.ra, l.rb)
            min.min(
                at.set(
                    (Math.min(l.ax, l.bx) - r) * l.sx,
                    (Math.min(l.ay, l.by) - r) * l.sy,
                    (Math.min(l.az, l.bz) - r) * l.sz,
                ),
            )
            max.max(
                at.set(
                    (Math.max(l.ax, l.bx) + r) * l.sx,
                    (Math.max(l.ay, l.by) + r) * l.sy,
                    (Math.max(l.az, l.bz) + r) * l.sz,
                ),
            )
        }
    }
    const room = fineM * 2.5
    min.addScalar(-room)
    max.addScalar(room)
    const R = head.radius
    const { center } = head
    const front = head.mouth.lips[head.mouth.lips.length >> 1].z
    return {
        min,
        max,
        fineM,
        // The edges of clothes need a finer mesh than fur does.
        coarseM: Math.min(headCellM * (kit.looks.dress ? 1.25 : 1.9), 0.052) * wider,
        fineMin: new Vector3(center.x - R * 1.1, center.y - R * 0.85, center.z),
        fineMax: new Vector3(center.x + R * 1.1, center.y + R * 0.8, front + R * 0.1),
    }
}

function holdsOf(kit: Kit, skin: Skin, side: Int8Array): Hold[] {
    const holds: Hold[] = []
    for (let i = 0; i < skin.position.length / 3; i++) {
        const hold = newHold()
        const [x, y, z] = [skin.position[i * 3], skin.position[i * 3 + 1], skin.position[i * 3 + 2]]
        holds.push(kit.skinner.at(x, y, z, side[i], hold))
    }
    return holds
}

/** Half of how wide its trunk and its head are, and how far they go to the rear. */
function trunkOf({ frame }: Kit, skin: Skin, holds: readonly Hold[]): { side: number; back: number } {
    const trunk = new Set([frame.pelvis, ...frame.spine, frame.chest, ...frame.neck, frame.head])
    let [side, back] = [0, 0]
    for (const [i, { bone, share }] of holds.entries()) {
        if (bone.reduce((sum, joint, k) => sum + (trunk.has(joint) ? share[k] : 0), 0) > 0.9) {
            side = Math.max(side, Math.abs(skin.position[i * 3]))
            back = Math.max(back, skin.position[i * 3 + 2] * -1)
        }
    }
    return { side, back }
}

const append = (to: number[], list: number[]): void => {
    for (const x of list) {
        to.push(x)
    }
}

function merge(into: MeshBuffer, from: MeshBuffer): void {
    const first = into.count
    append(into.position, from.position)
    append(into.normal, from.normal)
    append(into.color, from.color)
    append(into.bone, from.bone)
    append(into.share, from.share)
    for (let i = 0; i < from.mask.length; i++) {
        into.mask.push((i & 3) === 3 ? 0 : from.mask[i])
    }
    for (const i of from.index) {
        into.index.push(i + first)
    }
}

function limbOf(limb: LimbPlan, bones: Bone[], scale: number): Limb {
    const size = (v: Vector3): Vector3 => v.clone().multiplyScalar(scale)
    const [hip, knee, ankle] = [size(limb.hip), size(limb.knee), size(limb.ankle)]
    const line = ankle.clone().sub(hip)
    const bend = knee.clone().sub(hip)
    bend.addScaledVector(line, -bend.dot(line) / line.lengthSq())
    if (bend.lengthSq() < 1e-8) {
        bend.set(0, 0, limb.front ? -1 : 1)
    }
    return {
        name: limb.name,
        kind: limb.kind,
        side: limb.side,
        front: limb.front,
        phase: limb.phase % 1,
        upper: bones[limb.upper],
        lower: bones[limb.lower],
        foot: bones[limb.foot],
        hip,
        knee,
        ankle,
        upperM: hip.distanceTo(knee),
        lowerM: knee.distanceTo(ankle),
        bend: bend.normalize(),
    }
}

/** The left one, the right one, or for something in the middle a bit of both. */
const pair = (v: [number, number], side: number): number => {
    if (side === 0) {
        return (v[0] + v[1]) / 2
    }
    return side > 0 ? v[0] : v[1]
}

function faceOf(
    kit: Kit,
    bones: Bone[],
    rest: Map<Bone, Vector3>,
    scale: number,
    skin: SkinUniforms,
    eyes: EyeUniforms,
): Face {
    const { head, looks } = kit
    const R = head.radius * scale
    const open = eyeOpen(looks.eyes.lid + kit.life.old * 0.45)
    const axisX = new Vector3(1, 0, 0)
    const axisZ = new Vector3(0, 0, 1)
    const turn = new Quaternion()
    const wide = kit.frame.figure.face.jaw
    // Two buttons laugh when the lower lids come up over them.
    const lowShut = looks.dress ? 0.5 : -0.2
    const jaw = bones[head.mouth.jaw]
    /** How far its mouth curls up by itself: a frown has to undo that first. */
    const grin = Math.max(0, head.mouth.sheet(head.mouth.reach) - head.mouth.sheet(0)) / head.radius
    const face: Face = {
        lidUpper: [0, 0],
        lidLower: [0, 0],
        gaze: new Vector2(),
        pupil: 0.5,
        browRaise: [0, 0],
        browAngle: [0, 0],
        smile: [0, 0],
        jaw: 0,
        blush: 0,
        dirt: 0,
        grey: 0,
        apply: () => {
            for (const eye of head.eyes) {
                // The lids meet a little below the middle.
                const up = lerp(open.up, -0.2, clamp(pair(face.lidUpper, eye.side), -0.5, 1.03))
                const low = lerp(open.low, lowShut, clamp(pair(face.lidLower, eye.side), -0.4, 1.03))
                bones[eye.lidUp].quaternion.copy(eye.turn).multiply(turn.setFromAxisAngle(axisX, -up))
                bones[eye.lidLow].quaternion.copy(eye.turn).multiply(turn.setFromAxisAngle(axisX, -low))
                const brow = bones[eye.brow]
                const from = rest.get(brow)
                if (from) {
                    const raise = pair(face.browRaise, eye.side)
                    const angle = pair(face.browAngle, eye.side)
                    const r = eye.radius * scale
                    brow.position.copy(from)
                    brow.position.y += r * (raise * 0.34 - Math.max(0, angle) * 0.2)
                    brow.position.z += r * Math.max(0, angle) * 0.1
                    brow.quaternion.setFromAxisAngle(axisZ, angle * 0.42 * (eye.side || 0))
                }
            }
            for (const [i, joint] of head.mouth.cornerJoints.entries()) {
                const corner = bones[joint]
                const from = rest.get(corner)
                const smile = face.smile[1 - i]
                if (from) {
                    corner.position.copy(from)
                    corner.position.y += R * smile * (smile > 0 ? 0.17 : 0.24 + grin)
                    corner.position.z -= R * Math.max(0, smile) * 0.05
                }
            }
            jaw.rotation.x = clamp(face.jaw, -0.05, 1.2) * wide
            eyes.uGaze.value.copy(face.gaze)
            eyes.uPupil.value = clamp(face.pupil, 0, 1)
            eyes.uLid.value = clamp(
                (face.lidUpper[0] + face.lidUpper[1]) / 2 + (looks.eyes.lid + kit.life.old * 0.45) * 0.5,
                0,
                1,
            )
            skin.uBlush.value = face.blush
            skin.uDirt.value = face.dirt
            skin.uGrey.value = face.grey
        },
    }
    face.apply()
    return face
}
