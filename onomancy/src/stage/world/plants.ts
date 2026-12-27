import type { BufferGeometry } from 'three'
import { BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Vector3 } from 'three'

import { Rng, clamp01, lerp } from '../core/rng.ts'
import type { Mold, P3 } from './mold.ts'
import { ink, noise2 } from './mold.ts'
import type { GroundMask } from './terrain.ts'
import { BOWL, SITE, edgeAt, heightAt, pondRadius } from './terrain.ts'

/** Leaf kinds, as the shader knows them. */
export const LEAF = { broad: 0, blossom: 1, evergreen: 2, berry: 3 } as const

const KEYS = ['leafAt', 'leafFace', 'leafTone', 'leafRoot', 'heartAt', 'heartFace', 'heartTone', 'heartRoot'] as const

/** Instances of leaf tufts, and of the dark hearts behind them, gathered while the props are built. */
export class Foliage {
    readonly leafAt: number[] = []
    readonly leafFace: number[] = []
    readonly leafTone: number[] = []
    readonly heartAt: number[] = []
    readonly heartFace: number[] = []
    readonly heartTone: number[] = []
    readonly leafRoot: number[] = []
    readonly heartRoot: number[] = []
    readonly rng = new Rng('foliage')
    private readonly thin: number
    /** The small plant being grown, if it is one: where it stands, and 1. It gets out of the camera's way whole. */
    private root: readonly [number, number, number, number] = [0, 0, 0, 0]

    constructor(detail: number) {
        this.thin = detail < 1 ? 0.58 : 1
    }

    /** All of them in one, for one draw. */
    static join(parts: readonly Foliage[]): Foliage {
        const all = new Foliage(1)
        for (const part of parts) {
            for (const key of KEYS) {
                for (const value of part[key]) {
                    all[key].push(value)
                }
            }
        }
        return all
    }

    /** Grows something under about 1.5 m. */
    small(x: number, y: number, z: number, make: () => void): void {
        this.root = [x, y, z, 1]
        make()
        this.root = [0, 0, 0, 0]
    }

    /** One tuft, looking along `d`. */
    tuft(p: Vector3, d: Vector3, sizeM: number, hue: number, shade: number, kind: number): void {
        const { rng } = this
        const l = d.length() || 1
        this.leafAt.push(p.x, p.y, p.z, sizeM * rng.range(0.82, 1.2))
        this.leafFace.push(d.x / l, d.y / l, d.z / l, rng.next() * 6.28)
        this.leafRoot.push(...this.root)
        this.leafTone.push(clamp01(hue + rng.bell() * 0.16), shade, kind, rng.next())
    }

    /** A heap of leaves over overlapping lobes: center x, y, z and radius each. `hide` sinks them into the ground. */
    crown(lobes: readonly (readonly [number, number, number, number])[], options: CrownOptions): void {
        const { rng, thin } = this
        const { kind, hue, tuftM, dense = 1, squash = 0.86 } = options
        let low = 1e9
        let high = -1e9
        for (const [, y, , r] of lobes) {
            low = Math.min(low, y - r * squash)
            high = Math.max(high, y + r * squash)
        }
        const p = new Vector3()
        const d = new Vector3()
        lobes.forEach(([x, y, z, r], k) => {
            this.heartAt.push(x, y, z, r * 0.93)
            this.heartFace.push(1, squash, 1, 0)
            this.heartTone.push(hue, 0.5, kind, rng.next())
            this.heartRoot.push(...this.root)
            const count = Math.max(5, Math.round(((r * r) / (tuftM * tuftM)) * 3.35 * dense * thin))
            for (let i = 0; i < count; i++) {
                const v = 1 - (2 * (i + 0.5)) / count
                const a = i * 2.39996 + rng.next() * 0.7
                const s = Math.sqrt(1 - v * v)
                d.set(Math.cos(a) * s, v + rng.bell() * 0.12, Math.sin(a) * s).normalize()
                p.set(x + d.x * r, y + d.y * r * squash, z + d.z * r)
                if (options.ground && p.y < heightAt(p.x, p.z) + 0.02) {
                    continue
                }
                let inside = false
                for (let j = 0; j < lobes.length; j++) {
                    const [ox, oy, oz, or] = lobes[j]
                    if (j !== k && Math.hypot(p.x - ox, (p.y - oy) / squash, p.z - oz) < or * 0.84) {
                        inside = true
                        break
                    }
                }
                if (inside) {
                    continue
                }
                const shade = clamp01(0.3 + 0.36 * d.y + 0.44 * ((p.y - low) / (high - low)) + rng.bell() * 0.13)
                // Leaves hang a little.
                d.y -= options.droop ?? 0.12
                this.tuft(p, d, tuftM * (thin < 1 ? 1.28 : 1.05), hue, shade, kind)
            }
        })
    }

    leafGeometry(leaves: number): InstancedBufferGeometry {
        const rng = new Rng('tuft')
        const position: number[] = []
        const normal: number[] = []
        const blade: number[] = []
        const index: number[] = []
        for (let i = 0; i < leaves; i++) {
            // Leaves of one spray start apart and point where they like: no rosettes.
            const a = rng.next() * Math.PI * 2
            const tilt = rng.range(0.7, 1.5)
            const l = rng.range(0.62, 0.9)
            const w = l * rng.range(0.27, 0.38)
            const c = Math.cos(a)
            const s = Math.sin(a)
            const from = ((i + 0.5) / leaves) * 6.28
            const apart = i === 0 ? 0 : rng.range(0.25, 0.62)
            const ox = Math.cos(from) * apart
            const oz = Math.sin(from) * apart
            const oy = rng.range(-0.05, 0.16)
            const base = position.length / 3
            // A bent card; the shader cuts the leaf out of it.
            for (const [side, along] of [
                [-1, 0],
                [1, 0],
                [1, 1],
                [-1, 1],
            ]) {
                const out = Math.sin(tilt) * along * l
                const up = Math.cos(tilt) * along * l - along * 0.1
                position.push(ox + c * out - s * side * w, oy + up, oz + s * out + c * side * w)
                normal.push(-s * side * 0.7 + c * 0.35, 0.6, c * side * 0.7 + s * 0.35)
                blade.push(side, along)
            }
            index.push(base, base + 1, base + 2, base, base + 2, base + 3)
        }
        const geometry = new InstancedBufferGeometry()
        geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
        geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
        geometry.setAttribute('aBlade', new BufferAttribute(new Float32Array(blade), 2))
        geometry.setIndex(index)
        return attach(geometry, this.leafAt, this.leafFace, this.leafTone, this.leafRoot)
    }

    /** The shader makes the lumps; this is only a sphere with enough corners. */
    heartGeometry(sphere: BufferGeometry): InstancedBufferGeometry {
        const geometry = new InstancedBufferGeometry()
        geometry.setAttribute('position', sphere.getAttribute('position'))
        geometry.setAttribute('normal', sphere.getAttribute('normal'))
        geometry.setIndex(sphere.getIndex())
        return attach(geometry, this.heartAt, this.heartFace, this.heartTone, this.heartRoot)
    }
}

interface CrownOptions {
    kind: number
    /** 0 to 1 between the season's leaf colors. */
    hue: number
    tuftM: number
    dense?: number
    squash?: number
    droop?: number
    /** Leave out what would be under ground. */
    ground?: boolean
}

function attach(
    geometry: InstancedBufferGeometry,
    at: number[],
    face: number[],
    tone: number[],
    root: number[],
): InstancedBufferGeometry {
    geometry.setAttribute('iAt', new InstancedBufferAttribute(new Float32Array(at), 4))
    geometry.setAttribute('iFace', new InstancedBufferAttribute(new Float32Array(face), 4))
    geometry.setAttribute('iTone', new InstancedBufferAttribute(new Float32Array(tone), 4))
    geometry.setAttribute('iPlant', new InstancedBufferAttribute(new Float32Array(root), 4))
    geometry.instanceCount = at.length / 4
    return geometry
}

export type TreeKind = 'oak' | 'fruit' | 'pine' | 'willow' | 'birch'

export interface TreeSpec {
    kind: TreeKind
    x: number
    z: number
    /** To the top of the crown, in meters. */
    heightM: number
    /** Which way it leans, and how far at the top, in meters. */
    lean?: readonly [number, number]
    hue?: number
}

/** The middle of a trunk and its radius, `up` meters above its foot. */
export type TrunkAt = (up: number) => { at: P3; radius: number }

const BARK: Record<TreeKind, [string, string]> = {
    oak: ['#6f4a33', '#8c6847'],
    fruit: ['#6a4238', '#8e6350'],
    pine: ['#6e4230', '#96613f'],
    willow: ['#6d5a3d', '#948056'],
    birch: ['#e9dcc4', '#c9b597'],
}

/**
 * A tree with a past: roots that grip, a trunk that changed its mind, and a crown in lobes on real branches.
 * Returns where its trunk is, for whoever has a rope to tie.
 */
export function growTree(mold: Mold, foliage: Foliage, spec: TreeSpec): TrunkAt {
    const { rng } = mold
    const { x, z, kind, heightM } = spec
    const y = heightAt(x, z) - 0.06
    const [leanX, leanZ] = spec.lean ?? [rng.bell() * 0.5, rng.bell() * 0.5]
    const hue = spec.hue ?? rng.next()
    const [dark, light] = BARK[kind]
    const girth = heightM * (kind === 'birch' ? 0.032 : kind === 'pine' ? 0.036 : 0.055)
    const top = kind === 'pine' ? heightM * 0.93 : heightM * 0.62
    const kink = rng.next() * 6.28
    const trunk: P3[] = []
    for (let i = 0; i <= 4; i++) {
        const t = i / 4
        const off = Math.sin(t * Math.PI) * heightM * (kind === 'pine' ? 0.02 : 0.055)
        trunk.push([x + leanX * t * t + Math.cos(kink) * off, y + top * t, z + leanZ * t * t + Math.sin(kink) * off])
    }
    const flare = (t: number): number => girth * (lerp(1, kind === 'pine' ? 0.2 : 0.52, t) + 1.1 * (1 - t) ** 9)
    const barkInk = (t: number) => ink(noise2(t * 9 + x, z) > 0.5 ? dark : light)
    mold.tube(trunk, flare, barkInk, { sides: 8, steps: 7, knob: 0.24 })
    const trunkAt: TrunkAt = (up) => {
        const t = Math.min(0.99, up / top)
        const i = Math.floor(t * 4)
        const [a, b] = [trunk[i], trunk[i + 1]]
        const part = t * 4 - i
        return { at: [lerp(a[0], b[0], part), lerp(a[1], b[1], part), lerp(a[2], b[2], part)], radius: flare(t) }
    }
    // Roots.
    if (kind !== 'pine') {
        const roots = 4
        for (let i = 0; i < roots; i++) {
            const a = (i / roots) * 6.28 + rng.bell() * 0.5
            const l = girth * rng.range(2.6, 4.4)
            const ex = x + Math.cos(a) * l
            const ez = z + Math.sin(a) * l
            mold.tube(
                [
                    [x + Math.cos(a) * girth * 0.9, y + girth * 1.6, z + Math.sin(a) * girth * 0.9],
                    [x + Math.cos(a) * l * 0.55, y + girth * 0.55, z + Math.sin(a) * l * 0.55],
                    [ex, heightAt(ex, ez) - 0.05, ez],
                ],
                (t) => girth * lerp(0.62, 0.16, t),
                dark,
                { sides: 5, steps: 3, knob: 0.2 },
            )
        }
    }
    const crownX = trunk[4][0]
    const crownY = trunk[4][1]
    const crownZ = trunk[4][2]
    if (kind === 'pine') {
        const tiers = 6
        const d = new Vector3()
        const p = new Vector3()
        for (let k = 0; k < tiers; k++) {
            const t = k / (tiers - 1)
            const ty = y + heightM * lerp(0.24, 0.94, t)
            const r = heightM * lerp(0.255, 0.045, t ** 0.85) * rng.range(0.9, 1.1)
            const cx = x + leanX * t * t * 0.9
            const cz = z + leanZ * t * t * 0.9
            if (mold.detail >= 1 || k % 2 === 0) {
                foliage.heartAt.push(cx, ty + r * 0.1, cz, r * 0.8)
                foliage.heartFace.push(1, mold.detail < 1 ? 1.2 : 0.75, 1, 0)
                foliage.heartTone.push(hue, 0.4, LEAF.evergreen, rng.next())
                foliage.heartRoot.push(0, 0, 0, 0)
            }
            const count = Math.round(lerp(17, 6, t) * (mold.detail < 1 ? 0.7 : 1))
            for (let ring = 0; ring < 2; ring++) {
                for (let i = 0; i < count; i++) {
                    const a = ((i + ring * 0.5) / count) * 6.28 + rng.bell() * 0.2
                    const out = r * (ring === 0 ? 0.95 : 0.55)
                    p.set(cx + Math.cos(a) * out, ty + (ring === 0 ? -r * 0.18 : r * 0.24), cz + Math.sin(a) * out)
                    d.set(Math.cos(a), ring === 0 ? -0.22 : 0.45, Math.sin(a))
                    foliage.tuft(p, d, r * 0.36 + 0.13, hue, (ring === 0 ? 0.34 : 0.62) + t * 0.34, LEAF.evergreen)
                }
            }
        }
        p.set(x + leanX, y + heightM * 0.97, z + leanZ)
        d.set(0, 1, 0)
        foliage.tuft(p, d, 0.24, hue, 0.95, LEAF.evergreen)
        return trunkAt
    }
    const spread = heightM * (kind === 'birch' ? 0.2 : kind === 'willow' ? 0.36 : 0.33)
    const count = kind === 'birch' ? 4 : kind === 'fruit' || mold.detail < 1 ? 5 : 7
    const lobes: [number, number, number, number][] = []
    for (let i = 0; i < count; i++) {
        const a = (i / (count - 1)) * 6.28 + rng.bell() * 0.5
        const isTop = i === count - 1
        const out = isTop ? spread * 0.12 : spread * rng.range(0.55, 0.85)
        const up = isTop
            ? heightM * 0.2
            : heightM * (kind === 'birch' ? lerp(-0.12, 0.2, i / count) : rng.range(-0.05, 0.12))
        const r = spread * (isTop ? 0.7 : rng.range(0.5, 0.68)) * (kind === 'birch' ? 1.15 : 1)
        const lobe: [number, number, number, number] = [
            crownX + Math.cos(a) * out,
            crownY + up,
            crownZ + Math.sin(a) * out,
            r,
        ]
        lobes.push(lobe)
        // A branch carries it, and twigs go on past it for the winter.
        const fork = trunk[isTop ? 4 : 2 + (i % 2)]
        const [lx, ly, lz] = lobe
        const bend: P3 = [lerp(fork[0], lx, 0.55), lerp(fork[1], ly, 0.35), lerp(fork[2], lz, 0.55)]
        mold.tube(
            [[fork[0], fork[1], fork[2]], bend, [lx, ly + r * 0.2, lz]],
            (t) => girth * lerp(0.46, 0.12, t),
            light,
            {
                sides: 5,
                steps: 3,
                knob: 0.22,
            },
        )
        const twigs = mold.detail < 1 ? 2 : 3
        for (let k = 0; k < twigs; k++) {
            const b = a + (k / (twigs - 1) - 0.5) * 3.4
            const from: P3 = [
                lerp(bend[0], lx, 0.5 + 0.1 * k),
                lerp(bend[1], ly, 0.5 + 0.1 * k),
                lerp(bend[2], lz, 0.5 + 0.1 * k),
            ]
            const reach = r * rng.range(0.75, 1.05)
            const droop = kind === 'willow' ? -0.7 : 0.5
            mold.small(() =>
                mold.tube(
                    [
                        from,
                        [
                            from[0] + Math.cos(b) * reach * 0.55,
                            from[1] + reach * 0.42,
                            from[2] + Math.sin(b) * reach * 0.55,
                        ],
                        [
                            from[0] + Math.cos(b) * reach,
                            from[1] + reach * droop + reach * 0.35,
                            from[2] + Math.sin(b) * reach,
                        ],
                    ],
                    (t) => girth * lerp(0.17, 0.04, t),
                    light,
                    { sides: 3, steps: 3, knob: 0.1 },
                ),
            )
        }
    }
    foliage.crown(lobes, {
        kind: kind === 'fruit' ? LEAF.blossom : LEAF.broad,
        hue,
        tuftM: kind === 'birch' ? 0.24 : kind === 'fruit' ? 0.23 : 0.29,
        dense: kind === 'willow' ? 0.7 : 1,
    })
    if (kind === 'willow') {
        // Curtains.
        const p = new Vector3()
        const d = new Vector3()
        const strands = mold.detail < 1 ? 26 : 40
        for (let i = 0; i < strands; i++) {
            const a = (i / strands) * 6.28 + rng.bell() * 0.1
            const out = spread * rng.range(1.02, 1.28)
            const from = crownY + heightM * rng.range(0, 0.1)
            const down = heightM * rng.range(0.26, 0.46)
            for (let k = 0; k < 4; k++) {
                const t = k / 3
                p.set(crownX + Math.cos(a) * (out + t * 0.12), from - down * t, crownZ + Math.sin(a) * (out + t * 0.12))
                if (p.y > heightAt(p.x, p.z) + 0.25) {
                    d.set(Math.cos(a) * 0.45, -1, Math.sin(a) * 0.45)
                    foliage.tuft(p, d, lerp(0.42, 0.26, t), hue, lerp(0.8, 0.45, t), LEAF.broad)
                }
            }
        }
    }
    return trunkAt
}

/** A bush: one to three heaps on the ground. */
export function growBush(foliage: Foliage, x: number, z: number, sizeM: number, kind: number, hue: number): void {
    const { rng } = foliage
    const lobes: [number, number, number, number][] = []
    const count = rng.int(1, 3)
    for (let i = 0; i < count; i++) {
        const a = rng.next() * 6.28
        const out = i === 0 ? 0 : sizeM * 0.75
        const r = sizeM * (i === 0 ? 0.72 : rng.range(0.42, 0.6))
        const lx = x + Math.cos(a) * out
        const lz = z + Math.sin(a) * out
        lobes.push([lx, heightAt(lx, lz) + r * 0.42, lz, r])
    }
    foliage.small(x, heightAt(x, z), z, () => {
        foliage.crown(lobes, { kind, hue, tuftM: Math.min(0.3, 0.17 + sizeM * 0.12), ground: true, droop: -0.1 })
    })
}

const inWater = (x: number, z: number): boolean => {
    const px = x - SITE.pond.x
    const pz = z - SITE.pond.z
    return Math.hypot(px, pz) < pondRadius(Math.atan2(pz, px)) * 1.02 || heightAt(x, z) < -0.2
}

/** Where a tuft may stand: on the high ground, off the paths, out of the water and not inside a wall. */
function sow(
    rng: Rng,
    mask: GroundMask,
    tries: number,
    limit: number,
    accept: (x: number, z: number) => number,
): number[] {
    const out: number[] = []
    for (let i = 0; i < tries && out.length < limit * 2; i++) {
        const wide = rng.next() < 0.18
        const near = rng.next() < 0.3
        const a = rng.next() * 6.28
        const r = Math.sqrt(rng.next()) * (wide ? 7.6 : near ? 9 : 16.2)
        const x = (wide ? SITE.ring.x : 0) + Math.cos(a) * r
        const z = (wide ? SITE.ring.z : 0) + Math.sin(a) * r
        if (rng.next() > accept(x, z) || edgeAt(x, z) > 0.75 || mask.shadeAt(x, z) > 0.62 || inWater(x, z)) {
            continue
        }
        out.push(x, z)
    }
    return out
}

export function grassGeometry(mask: GroundMask, count: number, blades: number): InstancedBufferGeometry {
    const rng = new Rng('grass')
    const position: number[] = []
    const normal: number[] = []
    const index: number[] = []
    for (let i = 0; i < blades; i++) {
        const a = (i / blades) * 6.28 + rng.bell() * 0.5
        const from = rng.range(0.08, 0.3)
        const lean = rng.range(0.2, 0.62)
        const high = rng.range(0.6, 1)
        const w = rng.range(0.09, 0.14)
        const c = Math.cos(a)
        const s = Math.sin(a)
        const base = position.length / 3
        const point = (out: number, up: number, side: number): void => {
            position.push(c * out - s * side, up, s * out + c * side)
            normal.push(0, 1, 0)
        }
        // A kite: narrow at the root, broad at the belly.
        point(from, 0, 0)
        point(from + lean * 0.2, high * 0.42, -w)
        point(from + lean * 0.3, high * 0.46, w)
        point(from + lean, high, 0)
        index.push(base, base + 2, base + 1, base + 1, base + 2, base + 3)
    }
    const geometry = new InstancedBufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
    geometry.setIndex(index)
    const at = sow(rng, mask, count * 5, count, (x, z) => {
        // The bowl has been put down here so often that nothing grows under it, and more grows round it.
        const bowl = Math.hypot(x - BOWL.x, z - BOWL.z)
        if (bowl < 1) {
            return bowl < 0.42 ? 0 : 1
        }
        const clump = noise2(x * 1.1 + 40, z * 1.1)
        return clamp01((0.5 + mask.lushAt(x, z) * 0.75) * (0.35 + clump * 1.1) - mask.pathAt(x, z) * 1.5)
    })
    const n = at.length / 2
    const root = new Float32Array(n * 4)
    const kind = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
        const x = at[i * 2]
        const z = at[i * 2 + 1]
        const lush = mask.lushAt(x, z)
        // Things standing about keep the scythe away.
        const kept = clamp01(mask.shadeAt(x, z) * 2.2)
        const size = lerp(0.15, 0.32, clamp01(lush * 0.9 + kept * 0.6)) * rng.range(0.7, 1.4)
        root[i * 4] = x
        root[i * 4 + 1] = heightAt(x, z) - 0.015
        root[i * 4 + 2] = z
        root[i * 4 + 3] = size
        kind[i * 3] = rng.next() * 6.28
        kind[i * 3 + 1] = rng.next()
        kind[i * 3 + 2] = clamp01(size * 3.2 - 0.2)
    }
    geometry.setAttribute('iRoot', new InstancedBufferAttribute(root, 4))
    geometry.setAttribute('iKind', new InstancedBufferAttribute(kind, 3))
    geometry.instanceCount = n
    return geometry
}

const BLOOMS: readonly (readonly string[])[] = [
    ['#fff3d8', '#f7d64a', '#e7a8d8', '#fff7ee'],
    ['#e8442e', '#5d7fe0', '#fff0dc', '#f2b431', '#d864a6'],
    ['#c86ab8', '#f0a63a', '#8c5cc4'],
    ['#fdfaf2', '#e9e4ff'],
]

/** Meadow flowers, sown in drifts of one kind, four seasons deep. */
export function flowerGeometry(mask: GroundMask, count: number): InstancedBufferGeometry {
    const rng = new Rng('flowers')
    const position: number[] = []
    const color: number[] = []
    const index: number[] = []
    const vertex = (x: number, y: number, z: number, c: number): void => {
        position.push(x, y, z)
        color.push(c, c, c)
    }
    vertex(-0.03, 0, 0, 0.5)
    vertex(0.03, 0, 0, 0.5)
    vertex(0.05, 0.9, 0.02, 0.5)
    vertex(0.012, 0.9, 0.02, 0.5)
    index.push(0, 1, 2, 0, 2, 3)
    // A leaf on the stem.
    vertex(0, 0.2, 0, 0.5)
    vertex(0.24, 0.42, 0.06, 0.5)
    vertex(0.05, 0.42, -0.04, 0.5)
    index.push(4, 5, 6)
    const petals = 5
    for (let i = 0; i < petals; i++) {
        const a = (i / petals) * 6.28
        const b = 0.52
        const base = position.length / 3
        const r = 0.34
        vertex(0.03, 0.9, 0.04, 1)
        vertex(0.03 + Math.cos(a - b) * r * 0.8, 0.95 - Math.sin(a - b) * 0.09, 0.04 + Math.sin(a - b) * r * 0.8, 1)
        vertex(0.03 + Math.cos(a) * r, 0.99 - Math.sin(a) * 0.11, 0.04 + Math.sin(a) * r, 1)
        vertex(0.03 + Math.cos(a + b) * r * 0.8, 0.95 - Math.sin(a + b) * 0.09, 0.04 + Math.sin(a + b) * r * 0.8, 1)
        index.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
    const heart = position.length / 3
    vertex(-0.05, 0.975, -0.04, 0)
    vertex(0.11, 0.975, -0.03, 0)
    vertex(0.1, 0.96, 0.12, 0)
    vertex(-0.05, 0.96, 0.12, 0)
    index.push(heart, heart + 1, heart + 2, heart, heart + 2, heart + 3)
    const geometry = new InstancedBufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(position.length), 3))
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(color), 3))
    geometry.setIndex(index)

    const drifts = sow(rng, mask, 900, Math.round(count / 7), (x, z) =>
        clamp01(0.55 + mask.lushAt(x, z) * 0.6 - mask.pathAt(x, z) * 2.2),
    )
    const root = new Float32Array(count * 4)
    const kind = new Float32Array(count * 3)
    const tint = new Float32Array(count * 3)
    let n = 0
    for (let i = 0; i * 2 < drifts.length && n < count; i++) {
        const season = i % 7 < 3 ? 0 : i % 7 < 5 ? 1 : i % 7 < 6 ? 2 : 3
        const c = ink(rng.pick(BLOOMS[season]))
        for (let k = rng.int(4, 11); k > 0 && n < count; k--) {
            const x = drifts[i * 2] + rng.bell() * 0.62
            const z = drifts[i * 2 + 1] + rng.bell() * 0.62
            if (
                mask.pathAt(x, z) > 0.3 ||
                mask.shadeAt(x, z) > 0.6 ||
                inWater(x, z) ||
                Math.hypot(x - BOWL.x, z - BOWL.z) < 0.6
            ) {
                continue
            }
            root.set([x, heightAt(x, z) - 0.01, z, rng.range(0.2, 0.36)], n * 4)
            kind.set([rng.next() * 6.28, season, rng.next()], n * 3)
            const l = rng.range(0.85, 1.1)
            tint.set([c.r * l, c.g * l, c.b * l], n * 3)
            n++
        }
    }
    geometry.setAttribute('iRoot', new InstancedBufferAttribute(root, 4))
    geometry.setAttribute('iKind', new InstancedBufferAttribute(kind, 3))
    geometry.setAttribute('iTint', new InstancedBufferAttribute(tint, 3))
    geometry.instanceCount = n
    return geometry
}
