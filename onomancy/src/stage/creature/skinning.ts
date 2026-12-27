import { lerp, smoothstep } from '../core/rng.ts'
import type { Frame, Joint, LimbPlan } from './frame.ts'
import type { HeadPlan } from './head.ts'
import type { Lump, Region, Sculpt } from './sdf.ts'
import { along, rawDistance } from './sdf.ts'

/** Four bones and their shares for one vertex, and how much of it belongs to each region. */
export interface Hold {
    bone: [number, number, number, number]
    share: [number, number, number, number]
    region: Record<Region, number>
}

export const newHold = (): Hold => ({
    bone: [0, 0, 0, 0],
    share: [1, 0, 0, 0],
    region: { body: 0, belly: 0, head: 0, muzzle: 0, beak: 0, limb: 0, foot: 0 },
})

/** How quickly a hand forgets the belly it hangs beside. */
const APART_M = 0.008

/** Works out which bones move a point, from how close each lump of clay is and which bones that lump rides on. */
export class Skinner {
    private readonly total: Float64Array
    private readonly near: Float64Array
    private readonly lumps: Lump[]
    private readonly head: HeadPlan
    private readonly headBone: number
    /** For each lump, the limb it is part of (-1 the trunk), and whether it is past the knee or elbow. */
    private readonly limbOf: Int8Array
    private readonly past: Uint8Array

    /** How far along a limb the trunk has let go of it. Cloth lets go sooner than fur, or a sleeve becomes a wing. */
    private readonly letGo: number

    constructor(clay: Sculpt, joints: Joint[], frame: Frame, head: HeadPlan, limbs: LimbPlan[], letGo = 0.6) {
        this.letGo = letGo
        this.lumps = clay.lumps.filter((l) => !l.carve)
        this.total = new Float64Array(joints.length)
        this.near = new Float64Array(this.lumps.length)
        this.head = head
        this.headBone = frame.head
        const owner = (l: Lump): number => limbs.findIndex((o) => [o.upper, o.lower, o.foot].includes(l.boneA))
        this.limbOf = Int8Array.from(this.lumps, owner)
        this.past = Uint8Array.from(this.lumps, (l) =>
            limbs.some((o) => l.boneA === o.lower || l.boneA === o.foot) ? 1 : 0,
        )
    }

    /** `cut` is 1 above the mouth, -1 below it, or 0 to tell from where the point is. */
    at(x: number, y: number, z: number, cut: number, out: Hold): Hold {
        const { lumps, near, total } = this
        let least = 10
        let first = 0
        for (let i = 0; i < lumps.length; i++) {
            near[i] = rawDistance(lumps[i], x, y, z)
            if (near[i] < least) {
                least = near[i]
                first = i
            }
        }
        // The trunk lets go of a limb on the way to its knee or elbow.
        const down = this.limbOf[first] < 0 ? 0 : smoothstep(0.05, this.letGo, along(lumps[first], x, y, z))
        total.fill(0)
        const region = out.region
        region.body = 0
        region.belly = 0
        region.head = 0
        region.muzzle = 0
        region.beak = 0
        region.limb = 0
        region.foot = 0
        let sum = 0
        for (let i = 0; i < lumps.length; i++) {
            const l = lumps[i]
            const soft = 0.012 + 0.16 * l.girth
            const reach = this.kin(first, i) ? lerp(soft, this.limbOf[i] < 0 ? APART_M : soft, down) : APART_M
            const pull = Math.exp(-(near[i] - least) / reach)
            if (pull < 0.01) {
                continue
            }
            const t = along(l, x, y, z)
            total[l.boneA] += pull * (1 - t)
            total[l.boneB] += pull * t
            region[l.region] += pull
            sum += pull
        }
        for (const key of REGIONS) {
            region[key] /= sum
        }
        this.face(x, y, z, cut)
        this.keepFour(out)
        return out
    }

    /** Whether two lumps share skin: the same limb, two of the trunk, or the trunk and the top of a limb. */
    private kin(a: number, b: number): boolean {
        const { limbOf, past } = this
        return limbOf[a] === limbOf[b] || (Math.min(limbOf[a], limbOf[b]) < 0 && past[a] + past[b] === 0)
    }

    /** Hands part of the head's share to the jaw and to the corners of the mouth. */
    private face(x: number, y: number, z: number, cut: number): void {
        const { total, head, headBone } = this
        const { mouth, center, radius } = head
        const share = total[headBone]
        if (share <= 0) {
            return
        }
        const angle = Math.atan2(x - center.x, z - mouth.axisZ)
        const below = mouth.sheet(angle) - y
        let left = share
        if (cut < 0 || (cut === 0 && below > 0)) {
            const jaw =
                (1 - smoothstep(mouth.reach * 0.6, mouth.reach * 1.03, Math.abs(angle))) *
                (1 - smoothstep(mouth.depth * 0.45, mouth.depth, below))
            total[mouth.jaw] += left * jaw
            left *= 1 - jaw
        }
        for (let i = 0; i < 2; i++) {
            const c = mouth.corners[i]
            const d2 =
                ((x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2) /
                Math.max(radius * 0.3, Math.abs(c.x - center.x) * 0.44) ** 2
            const pull = d2 < 6 ? Math.exp(-d2) * 0.85 : 0
            total[mouth.cornerJoints[i]] += left * pull
            left *= 1 - pull
        }
        total[headBone] = left
    }

    private keepFour(out: Hold): void {
        const { total } = this
        let sum = 0
        for (let slot = 0; slot < 4; slot++) {
            let best = 0
            for (let i = 1; i < total.length; i++) {
                if (total[i] > total[best]) {
                    best = i
                }
            }
            out.bone[slot] = best
            out.share[slot] = total[best]
            sum += total[best]
            total[best] = 0
        }
        for (let slot = 0; slot < 4; slot++) {
            out.share[slot] /= sum
        }
    }
}

const REGIONS: readonly Region[] = ['body', 'belly', 'head', 'muzzle', 'beak', 'limb', 'foot']
