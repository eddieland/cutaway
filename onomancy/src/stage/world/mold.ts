import { BufferAttribute, BufferGeometry, Color, Matrix4, Vector3 } from 'three'

import { Rng, clamp01, lerp } from '../core/rng.ts'

/** What a surface is made of. The prop shader paints grain, straw, glaze and so on from it. */
export const STUFF = {
    plain: 0,
    wood: 1,
    stone: 2,
    straw: 3,
    plaster: 4,
    glaze: 5,
    glow: 6,
    cloth: 7,
    moss: 8,
    paper: 9,
    /** Somebody: a wrapped body with a painted face. Only the crowd's material knows it. */
    folk: 10,
} as const
export type Stuff = keyof typeof STUFF

export type P3 = readonly [number, number, number]
export type Tint = string | ((u: number, v: number) => Color)

/** Colors by hex, linear, made once. */
const inks = new Map<string, Color>()
export function ink(hex: string): Color {
    let color = inks.get(hex)
    if (!color) {
        color = new Color(hex)
        inks.set(hex, color)
    }
    return color
}

const hash3 = (x: number, y: number, z: number): number => {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Smooth value noise, 0 to 1. */
export function noise3(x: number, y: number, z: number): number {
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const zi = Math.floor(z)
    const u = x - xi
    const v = y - yi
    const w = z - zi
    const su = u * u * (3 - 2 * u)
    const sv = v * v * (3 - 2 * v)
    const sw = w * w * (3 - 2 * w)
    const near = lerp(
        lerp(hash3(xi, yi, zi), hash3(xi + 1, yi, zi), su),
        lerp(hash3(xi, yi + 1, zi), hash3(xi + 1, yi + 1, zi), su),
        sv,
    )
    const far = lerp(
        lerp(hash3(xi, yi, zi + 1), hash3(xi + 1, yi, zi + 1), su),
        lerp(hash3(xi, yi + 1, zi + 1), hash3(xi + 1, yi + 1, zi + 1), su),
        sv,
    )
    return lerp(near, far, sw)
}

/** Smooth value noise on a plane, 0 to 1. */
export function noise2(x: number, z: number): number {
    const xi = Math.floor(x)
    const zi = Math.floor(z)
    const u = x - xi
    const w = z - zi
    const su = u * u * (3 - 2 * u)
    const sw = w * w * (3 - 2 * w)
    return lerp(
        lerp(hash3(xi, 7, zi), hash3(xi + 1, 7, zi), su),
        lerp(hash3(xi, 7, zi + 1), hash3(xi + 1, 7, zi + 1), su),
        sw,
    )
}

export interface Dip {
    stuff?: Stuff
    /** 0 to 1: how much the wind moves it. */
    sway?: number
    /** A second color, mixed in by noise. */
    fleck?: string
    fleckAmount?: number
    /** Free value for the shader: glow strength, end grain, slip number. */
    extra?: number
}

/**
 * Builds one merged mesh out of handmade parts: everything is bent, tapered and unequal on purpose. Parts go through
 * a placement, and a warp may bend a whole building at once.
 */
export class Mold {
    readonly rng: Rng
    /** 1 at full quality, less on a phone. */
    readonly detail: number
    private readonly pos: number[] = []
    private readonly nor: number[] = []
    private readonly col: number[] = []
    private readonly paint: number[] = []
    private readonly fx: number[] = []
    private readonly roots: number[] = []
    private readonly big: number[] = []
    private readonly tiny: number[] = []
    private readonly proxy: number[] = []
    private readonly v = new Vector3()
    private matrix = new Matrix4()
    private warp: ((p: Vector3) => void) | null = null
    private noShadow = false
    private onlyShadow = false
    /** What the parts being made grow from: x, y, z, and 1 if it is a small thing that comes and goes as a whole. */
    private root: readonly [number, number, number, number] = [0, 0, 0, 0]

    constructor(seed: string, detail = 1) {
        this.rng = new Rng(seed)
        this.detail = detail
    }

    /** Runs `make` in a placement: turned about y, then tilted (x) and rolled (z). */
    at(x: number, y: number, z: number, turn: number, make: () => void, tilt = 0, roll = 0, scale = 1): void {
        const before = this.matrix
        const place = new Matrix4().makeRotationY(turn)
        if (tilt || roll) {
            place.multiply(new Matrix4().makeRotationX(tilt)).multiply(new Matrix4().makeRotationZ(roll))
        }
        if (scale !== 1) {
            place.scale(new Vector3(scale, scale, scale))
        }
        place.setPosition(x, y, z)
        this.matrix = before.clone().multiply(place)
        make()
        this.matrix = before
    }

    /** Bends everything `make` adds. The warp sees positions in the mesh's own space. */
    bend(warp: (p: Vector3) => void, make: () => void): void {
        const before = this.warp
        this.warp = warp
        make()
        this.warp = before
    }

    /** Details too small to be worth a shadow. */
    small(make: () => void): void {
        const before = this.noShadow
        this.noShadow = true
        make()
        this.noShadow = before
    }

    /** How many corners there are so far. */
    get corners(): number {
        return this.pos.length / 3
    }

    /** Something small that stands at one spot and gets out of the camera's way whole. */
    plant(x: number, y: number, z: number, make: () => void): void {
        const before = this.root
        if (before[3] === 0) {
            const p = this.spot(x, y, z)
            this.root = [p.x, p.y, p.z, 1]
        }
        make()
        this.root = before
    }

    /** Simple stand-ins that are only drawn into the shadow map. */
    shadow(make: () => void): void {
        this.onlyShadow = true
        make()
        this.onlyShadow = false
    }

    /** The current placement and warp applied to a local point. */
    spot(x: number, y: number, z: number): Vector3 {
        const p = new Vector3(x, y, z).applyMatrix4(this.matrix)
        this.warp?.(p)
        return p
    }

    /** Adds a part from flat arrays. `uv` is in meters. */
    part(points: number[], index: number[], uv: number[], color: string | ((i: number) => Color), dip: Dip = {}): void {
        const base = this.pos.length / 3
        const count = points.length / 3
        const { v, pos, nor } = this
        const seed = this.rng.next()
        const stuff = STUFF[dip.stuff ?? 'plain']
        const fleck = dip.fleck ? ink(dip.fleck) : null
        const jitter = 0.94 + seed * 0.12
        for (let i = 0; i < count; i++) {
            v.set(points[i * 3], points[i * 3 + 1], points[i * 3 + 2]).applyMatrix4(this.matrix)
            this.warp?.(v)
            pos.push(v.x, v.y, v.z)
            nor.push(0, 0, 0)
            const c = typeof color === 'string' ? ink(color) : color(i)
            let { r, g, b } = c
            if (fleck) {
                const n = noise3(v.x * 2.3 + seed * 40, v.y * 2.3, v.z * 2.3)
                const t = clamp01((n - 0.42) * 4) * (dip.fleckAmount ?? 0.6)
                r = lerp(r, fleck.r, t)
                g = lerp(g, fleck.g, t)
                b = lerp(b, fleck.b, t)
            }
            this.col.push(r * jitter, g * jitter, b * jitter)
            this.paint.push(uv[i * 2], uv[i * 2 + 1], stuff, seed)
            this.fx.push(dip.sway ?? 0, dip.extra ?? 0)
            this.roots.push(...this.root)
        }
        let small = this.noShadow
        if (!small) {
            // Nobody misses the shadow of a pebble.
            let span = 0
            for (let k = 0; k < 3; k++) {
                let low = Infinity
                let high = -Infinity
                for (let i = base * 3 + k; i < pos.length; i += 3) {
                    low = Math.min(low, pos[i])
                    high = Math.max(high, pos[i])
                }
                span = Math.max(span, high - low)
            }
            small = span < 0.62
        }
        const out = this.onlyShadow ? this.proxy : small ? this.tiny : this.big
        for (let i = 0; i < index.length; i += 3) {
            const a = (index[i] + base) * 3
            const b = (index[i + 1] + base) * 3
            const c = (index[i + 2] + base) * 3
            const ux = pos[b] - pos[a]
            const uy = pos[b + 1] - pos[a + 1]
            const uz = pos[b + 2] - pos[a + 2]
            const wx = pos[c] - pos[a]
            const wy = pos[c + 1] - pos[a + 1]
            const wz = pos[c + 2] - pos[a + 2]
            const nx = uy * wz - uz * wy
            const ny = uz * wx - ux * wz
            const nz = ux * wy - uy * wx
            nor[a] += nx
            nor[a + 1] += ny
            nor[a + 2] += nz
            nor[b] += nx
            nor[b + 1] += ny
            nor[b + 2] += nz
            nor[c] += nx
            nor[c + 1] += ny
            nor[c + 2] += nz
            out.push(a / 3, b / 3, c / 3)
        }
        this.weld(base, count)
        for (let i = base * 3; i < nor.length; i += 3) {
            const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1
            nor[i] /= l
            nor[i + 1] /= l
            nor[i + 2] /= l
        }
    }

    /** Vertices of a part in the same place that face nearly the same way share a normal: no seams. */
    private weld(base: number, count: number): void {
        const { pos, nor } = this
        const seen = new Map<number, number>()
        for (let i = base; i < base + count; i++) {
            const o = i * 3
            const key =
                Math.round(pos[o] * 1000 + 32768) * 4294967296 +
                Math.round(pos[o + 1] * 1000 + 32768) * 65536 +
                Math.round(pos[o + 2] * 1000 + 32768)
            const other = seen.get(key)
            if (other === undefined) {
                seen.set(key, o)
                continue
            }
            const dot = nor[o] * nor[other] + nor[o + 1] * nor[other + 1] + nor[o + 2] * nor[other + 2]
            const la = Math.hypot(nor[o], nor[o + 1], nor[o + 2])
            const lb = Math.hypot(nor[other], nor[other + 1], nor[other + 2])
            if (dot > 0.1 * la * lb) {
                for (let k = 0; k < 3; k++) {
                    const sum = nor[o + k] + nor[other + k]
                    nor[o + k] = sum
                    nor[other + k] = sum
                }
            }
        }
    }

    /** A bent sheet: `fn` gives the point at (u, v), both 0 to 1. */
    sheet(
        nu: number,
        nv: number,
        fn: (u: number, v: number, out: Vector3) => void,
        color: Tint,
        dip: Dip = {},
        size: readonly [number, number] | ((u: number, v: number, p: Vector3) => [number, number]) = [1, 1],
    ): void {
        const points: number[] = []
        const uv: number[] = []
        const index: number[] = []
        const p = new Vector3()
        for (let j = 0; j <= nv; j++) {
            for (let i = 0; i <= nu; i++) {
                fn(i / nu, j / nv, p)
                points.push(p.x, p.y, p.z)
                if (typeof size === 'function') {
                    uv.push(...size(i / nu, j / nv, p))
                } else {
                    uv.push((i / nu) * size[0], (j / nv) * size[1])
                }
                if (i < nu && j < nv) {
                    const a = j * (nu + 1) + i
                    index.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1)
                }
            }
        }
        this.part(
            points,
            index,
            uv,
            typeof color === 'string' ? color : (i) => color((i % (nu + 1)) / nu, Math.floor(i / (nu + 1)) / nv),
            dip,
        )
    }

    /**
     * A board or beam from `a` to `b`: chamfered, bowed, a little twisted, its ends sawn at different angles. `width`
     * runs across; `up` is the way its broad face looks.
     */
    plank(a: P3, b: P3, width: number, thick: number, color: string, options: PlankOptions = {}): void {
        const { rng } = this
        const rough = options.rough ?? 1
        const from = new Vector3(...a)
        const along = new Vector3(...b).sub(from)
        const length = along.length()
        const wanted = options.segments ?? (length < 0.9 ? 1 : 2)
        const segments = Math.max(1, Math.round(wanted * (this.detail < 1 ? 0.6 : 1)))
        along.normalize()
        const up = new Vector3(...(options.up ?? (Math.abs(along.y) > 0.8 ? [0, 0, 1] : [0, 1, 0])))
        const side = new Vector3().crossVectors(along, up).normalize()
        up.crossVectors(side, along).normalize()
        const bowUp = rng.bell() * length * 0.022 * rough - (options.sag ?? 0)
        const bowSide = rng.bell() * length * 0.022 * rough
        const twist = rng.bell() * 0.13 * rough
        const taper = 1 + rng.bell() * 0.13 * rough
        const w = width * (1 + rng.bell() * 0.12 * rough) * 0.5
        const t = thick * (1 + rng.bell() * 0.1 * rough) * 0.5
        const c = Math.min(w, t) * 0.42
        // Around the section: eight points, a chamfered box.
        const ring = [
            [-w, -t + c],
            [-w + c, -t],
            [w - c, -t],
            [w, -t + c],
            [w, t - c],
            [w - c, t],
            [-w + c, t],
            [-w, t - c],
        ]
        const points: number[] = []
        const uv: number[] = []
        const index: number[] = []
        const sawA = rng.bell() * 0.28 * rough
        const sawB = rng.bell() * 0.28 * rough
        for (let s = 0; s <= segments; s++) {
            const k = s / segments
            const arch = 4 * k * (1 - k)
            const cos = Math.cos(twist * (k - 0.5))
            const sin = Math.sin(twist * (k - 0.5))
            const scale = lerp(taper, 2 - taper, k)
            let round = 0
            for (let r = 0; r < 8; r++) {
                const [px, py] = ring[r]
                const nibble = 1 + (rng.next() - 0.5) * 0.16 * rough
                const x = (px * cos - py * sin) * scale * nibble + bowSide * arch
                const y = (px * sin + py * cos) * nibble + bowUp * arch
                const l = length * k + (s === 0 ? sawA * px : s === segments ? sawB * px : 0)
                points.push(
                    from.x + along.x * l + side.x * x + up.x * y,
                    from.y + along.y * l + side.y * x + up.y * y,
                    from.z + along.z * l + side.z * x + up.z * y,
                )
                uv.push(l, round)
                const [qx, qy] = ring[(r + 1) % 8]
                round += Math.hypot(qx - px, qy - py)
                if (s < segments) {
                    const i0 = s * 8 + r
                    const i1 = s * 8 + ((r + 1) % 8)
                    index.push(i0, i1 + 8, i1, i0, i0 + 8, i1 + 8)
                }
            }
        }
        const dip = options.dip ?? { stuff: 'wood' }
        this.part(points, index, uv, color, dip)
        if (options.openEnds) {
            return
        }
        // The sawn ends, paler than the sides.
        for (const s of [0, segments]) {
            const cap: number[] = []
            const capUv: number[] = []
            const capIndex: number[] = []
            for (let r = 0; r < 8; r++) {
                const o = (s * 8 + r) * 3
                cap.push(points[o], points[o + 1], points[o + 2])
                capUv.push(ring[r][0], ring[r][1])
                if (r > 1) {
                    capIndex.push(0, s === 0 ? r - 1 : r, s === 0 ? r : r - 1)
                }
            }
            this.part(cap, capIndex, capUv, options.end ?? color, { ...dip, stuff: 'plain' })
        }
    }

    /** A branch, post, rope or handle through `points`: knobby, never quite round. */
    tube(
        points: readonly P3[],
        radius: (t: number) => number,
        color: string | ((t: number) => Color),
        options: TubeOptions = {},
    ): void {
        const { rng } = this
        const sides = Math.max(3, Math.round((options.sides ?? 7) * (this.detail < 1 ? 0.75 : 1)))
        const steps = Math.max(2, Math.round((options.steps ?? points.length * 2) * (this.detail < 1 ? 0.7 : 1)))
        const { onlyShadow } = this
        const knob = options.knob ?? 0.12
        const seed = onlyShadow ? 0 : rng.next() * 50
        if (!onlyShadow && !this.noShadow && sides * steps >= 16) {
            // The shadow map gets a thinner copy with four sides.
            let long = 0
            for (let i = 1; i < points.length; i++) {
                const [ax, ay, az] = points[i - 1]
                const [bx, by, bz] = points[i]
                long += Math.hypot(ax - bx, ay - by, az - bz)
            }
            this.small(() => this.tube(points, radius, color, options))
            if (long > 0.62) {
                this.shadow(() =>
                    this.tube(points, (t) => radius(t) * 0.94, '#000000', {
                        sides: this.detail < 1 ? 5 : 4,
                        steps: Math.ceil((options.steps ?? points.length * 2) / 2),
                        knob: 0,
                    }),
                )
            }
            return
        }
        const out: number[] = []
        const uv: number[] = []
        const index: number[] = []
        const p = new Vector3()
        const q = new Vector3()
        const tangent = new Vector3()
        const side = new Vector3()
        const up = new Vector3()
        curve(points, 0, p)
        curve(points, 0.02, q)
        tangent.subVectors(q, p).normalize()
        const steep = Math.abs(tangent.y) > 0.9
        side.set(steep ? 1 : 0, steep ? 0 : 1, 0)
        let run = 0
        const last = p.clone()
        const row = sides + 1
        for (let s = 0; s <= steps; s++) {
            const t = s / steps
            curve(points, t, p)
            if (t < 0.98) {
                curve(points, t + 0.02, q)
                tangent.subVectors(q, p).normalize()
            }
            up.crossVectors(side, tangent).normalize()
            side.crossVectors(tangent, up).normalize()
            run += p.distanceTo(last)
            last.copy(p)
            const r = radius(t)
            for (let k = 0; k <= sides; k++) {
                const a = ((k % sides) / sides) * Math.PI * 2
                const ca = Math.cos(a)
                const sa = Math.sin(a)
                const bump = r * (1 + (noise3(ca * 1.3 + seed, sa * 1.3 + run * 2.2, run * 1.5) - 0.5) * 2 * knob)
                out.push(
                    p.x + (side.x * ca + up.x * sa) * bump,
                    p.y + (side.y * ca + up.y * sa) * bump,
                    p.z + (side.z * ca + up.z * sa) * bump,
                )
                uv.push(run, (k / sides) * Math.PI * 2 * r)
                if (s < steps && k < sides) {
                    const i0 = s * row + k
                    index.push(i0, i0 + row + 1, i0 + 1, i0, i0 + row, i0 + row + 1)
                }
            }
        }
        this.part(
            out,
            index,
            uv,
            typeof color === 'string' ? color : (i) => color(Math.floor(i / row) / steps),
            options.dip ?? { stuff: 'wood' },
        )
        // Sawn ends, for logs and stumps.
        for (const s of options.cap === 'both' ? [0, steps] : options.cap === 'end' ? [steps] : []) {
            curve(points, s / steps, p)
            const r = radius(s / steps)
            const cap = [p.x, p.y, p.z]
            const capUv = [0, 0]
            const capIndex: number[] = []
            for (let k = 0; k < sides; k++) {
                const o = (s * row + k) * 3
                cap.push(out[o], out[o + 1], out[o + 2])
                capUv.push(r, 0)
                const next = ((k + 1) % sides) + 1
                capIndex.push(0, s === 0 ? k + 1 : next, s === 0 ? next : k + 1)
            }
            this.part(cap, capIndex, capUv, options.capColor ?? '#e0b67c', { stuff: 'wood', extra: 1 })
        }
    }

    /** A stone: a pebble or a block that has been knocked about. Sizes are half extents. */
    rock(
        x: number,
        y: number,
        z: number,
        sx: number,
        sy: number,
        sz: number,
        color: string,
        options: RockOptions = {},
    ): void {
        const { rng } = this
        const res = options.res ?? 2
        const n = this.detail < 1 ? (Math.max(sx, sy, sz) < 0.2 ? 1 : Math.min(2, res)) : res
        const square = options.square ?? 0.5
        const seed = rng.next() * 90
        const cuts: [Vector3, number][] = []
        for (let i = 0; i < 5; i++) {
            cuts.push([
                new Vector3(rng.bell(), rng.bell() * 0.7 + 0.1, rng.bell()).normalize(),
                rng.range(0.78, 1.02) * (0.8 + square * 0.4),
            ])
        }
        const turn = options.turn ?? rng.range(-0.25, 0.25)
        const tip = rng.bell() * 0.12
        const cos = Math.cos(turn)
        const sin = Math.sin(turn)
        const points: number[] = []
        const uv: number[] = []
        const index: number[] = []
        const p = new Vector3()
        for (let face = 0; face < 6; face++) {
            // Nobody sees what it lies on.
            if (face === 3 && options.whole !== true) {
                continue
            }
            const base = points.length / 3
            for (let j = 0; j <= n; j++) {
                for (let i = 0; i <= n; i++) {
                    const a = (i / n) * 2 - 1
                    const b = (j / n) * 2 - 1
                    if (face === 0) {
                        p.set(1, b, -a)
                    } else if (face === 1) {
                        p.set(-1, b, a)
                    } else if (face === 2) {
                        p.set(a, 1, -b)
                    } else if (face === 3) {
                        p.set(a, -1, b)
                    } else if (face === 4) {
                        p.set(a, b, 1)
                    } else {
                        p.set(-a, b, -1)
                    }
                    p.multiplyScalar(lerp(1 / p.length(), 0.94, square))
                    p.multiplyScalar(0.86 + 0.28 * noise3(p.x * 1.2 + seed, p.y * 1.2, p.z * 1.2))
                    for (const [normal, limit] of cuts) {
                        p.addScaledVector(normal, -Math.max(0, p.dot(normal) - limit) * 0.85)
                    }
                    const px = p.x * sx
                    const py = p.y * sy + tip * p.x * sx
                    const pz = p.z * sz
                    points.push(x + px * cos + pz * sin, y + py, z - px * sin + pz * cos)
                    uv.push(px + pz, py + pz * 0.5)
                    if (i < n && j < n) {
                        const o = base + j * (n + 1) + i
                        index.push(o, o + 1, o + n + 2, o, o + n + 2, o + n + 1)
                    }
                }
            }
        }
        const moss = options.moss ?? 0
        const mossInk = ink(options.mossColor ?? '#7f9a3c')
        const main = ink(color)
        const mixed = new Color()
        this.part(
            points,
            index,
            uv,
            (i) => {
                const h = (points[i * 3 + 1] - y) / sy
                const n3 = noise3(points[i * 3] * 3 + seed, 1, points[i * 3 + 2] * 3)
                return mixed.copy(main).lerp(mossInk, clamp01((h * 0.8 + n3 - 0.75) * 2.4) * moss)
            },
            options.dip ?? { stuff: 'stone' },
        )
    }

    /** Something turned on a wheel by a potter who was talking at the time. Profile: radius and height, bottom up. */
    pot(profile: readonly (readonly [number, number])[], sides: number, color: Tint, options: PotOptions = {}): void {
        const wobble = options.wobble ?? 0.04
        const seed = this.rng.next() * 60
        const n = Math.max(5, Math.round(sides * (this.detail < 1 ? 0.75 : 1)))
        const exact = options.steps === undefined
        const steps = options.steps ?? profile.length - 1
        const line = profile.map(([r, y]): P3 => [r, y, 0])
        const q = new Vector3()
        this.sheet(
            n,
            steps,
            (u, v, out) => {
                const a = -(u === 1 ? 0 : u) * Math.PI * 2
                if (exact) {
                    q.set(...line[Math.round(v * steps)])
                } else {
                    curve(line, v, q)
                }
                const c = Math.cos(a)
                const s = Math.sin(a)
                const bump = 1 + (noise3(c * 0.9 + seed, q.y * 1.4, s * 0.9) - 0.5) * 2 * wobble
                out.set(c * q.x * bump, q.y + (q.y - line[0][1]) * wobble * 0.5 * c, s * q.x * bump)
            },
            color,
            options.dip ?? {},
            options.size ?? [1, 1],
        )
    }

    /** Loose straw, grass or twigs: thin curved blades standing out of a spot. */
    wisps(
        x: number,
        y: number,
        z: number,
        count: number,
        spread: number,
        length: number,
        colors: readonly string[],
        options: WispOptions = {},
    ): void {
        const { rng } = this
        const n = Math.max(1, Math.round(count * (this.detail < 1 ? 0.55 : 1)))
        const points: number[] = []
        const uv: number[] = []
        const index: number[] = []
        const tint: Color[] = []
        const lift = options.lift ?? 0.6
        const wide = options.width ?? 0.022
        const droop = options.droop ?? 0.35
        for (let i = 0; i < n; i++) {
            const a = rng.next() * Math.PI * 2
            const d = Math.sqrt(rng.next()) * spread
            const px = x + Math.cos(a) * d * (options.stretch ?? 1)
            const pz = z + Math.sin(a) * d
            const py = y + (options.ground ? options.ground(px, pz) : 0)
            const l = length * rng.range(0.6, 1.25)
            const out = a + rng.bell() * 0.9
            const flat = Math.cos(lift * Math.PI * 0.5) * l
            const high = Math.sin(lift * Math.PI * 0.5) * l
            const w = wide * rng.range(0.7, 1.4)
            const sx = -Math.sin(out) * w
            const sz = Math.cos(out) * w
            const base = points.length / 3
            const mx = px + Math.cos(out) * flat * 0.45
            const mz = pz + Math.sin(out) * flat * 0.45
            points.push(
                px - sx,
                py,
                pz - sz,
                px + sx,
                py,
                pz + sz,
                mx - sx * 0.8,
                py + high * 0.7,
                mz - sz * 0.8,
                mx + sx * 0.8,
                py + high * 0.7,
                mz + sz * 0.8,
                px + Math.cos(out) * flat,
                py + high * (1 - droop),
                pz + Math.sin(out) * flat,
            )
            uv.push(0, 0, 0, w, l * 0.5, 0, l * 0.5, w, l, 0)
            index.push(base, base + 1, base + 3, base, base + 3, base + 2, base + 2, base + 3, base + 4)
            const c = ink(rng.pick(colors))
            tint.push(c, c, c, c, c)
        }
        const dip = options.dip ?? { stuff: 'straw' }
        const add = (): void => this.part(points, index, uv, (i) => tint[i], dip)
        if (dip.stuff === 'moss') {
            this.plant(x, y, z, add)
        } else {
            add()
        }
    }

    /** Joins the parts. Occlusion and lamplight are filled in later (`light` is x: occlusion, y: lamplight). */
    finish(): MoldResult {
        const count = this.pos.length / 3
        const index = new Uint32Array(this.proxy.length + this.big.length + this.tiny.length)
        index.set(this.proxy)
        index.set(this.big, this.proxy.length)
        index.set(this.tiny, this.proxy.length + this.big.length)
        return {
            position: new Float32Array(this.pos),
            normal: new Float32Array(this.nor),
            color: new Float32Array(this.col),
            paint: new Float32Array(this.paint),
            fx: new Float32Array(this.fx),
            root: new Float32Array(this.roots),
            light: new Float32Array(count * 2),
            index,
            castCount: this.proxy.length + this.big.length,
            drawFrom: this.proxy.length,
        }
    }
}

export interface MoldResult {
    position: Float32Array
    normal: Float32Array
    color: Float32Array
    paint: Float32Array
    fx: Float32Array
    /** What each corner grows from, and whether it vanishes with it. */
    root: Float32Array
    light: Float32Array
    index: Uint32Array
    /** The first this many indices cast shadows. */
    castCount: number
    /** Indices before this are for the shadow map alone. */
    drawFrom: number
}

export interface PlankOptions {
    up?: P3
    /** 0 straight from a machine, 1 handmade, 2 a ruin. */
    rough?: number
    segments?: number
    sag?: number
    openEnds?: boolean
    end?: string
    dip?: Dip
}
export interface TubeOptions {
    sides?: number
    steps?: number
    knob?: number
    dip?: Dip
    cap?: 'both' | 'end'
    capColor?: string
}
export interface RockOptions {
    /** Keep the underside, for a stone that hangs over. */
    whole?: boolean
    /** Squares along a side. */
    res?: number
    /** 0 a pebble, 1 a block. */
    square?: number
    turn?: number
    moss?: number
    mossColor?: string
    dip?: Dip
}
export interface PotOptions {
    wobble?: number
    /** Resample the profile as a smooth curve. Without it the profile's points are used as they are. */
    steps?: number
    dip?: Dip
    size?: readonly [number, number] | ((u: number, v: number, p: Vector3) => [number, number])
}
export interface WispOptions {
    /** 0 lies flat, 1 stands. */
    lift?: number
    width?: number
    droop?: number
    stretch?: number
    ground?: (x: number, z: number) => number
    dip?: Dip
}

/** Catmull-Rom through the points, t from 0 to 1. */
export function curve(points: readonly P3[], t: number, out: Vector3): void {
    const n = points.length - 1
    const x = Math.min(n - 1e-6, Math.max(0, t * n))
    const i = Math.floor(x)
    const f = x - i
    const b = points[i]
    const c = points[i + 1]
    const a = i > 0 ? points[i - 1] : null
    const d = i + 2 <= n ? points[i + 2] : null
    const axis = (k: 0 | 1 | 2): number => {
        const p1 = b[k]
        const p2 = c[k]
        const p0 = a ? a[k] : 2 * p1 - p2
        const p3 = d ? d[k] : 2 * p2 - p1
        return (
            0.5 *
            (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f)
        )
    }
    out.set(axis(0), axis(1), axis(2))
}

export function toGeometry(result: MoldResult): BufferGeometry {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(result.position, 3))
    geometry.setAttribute('normal', new BufferAttribute(result.normal, 3))
    geometry.setAttribute('color', new BufferAttribute(result.color, 3))
    geometry.setAttribute('aPaint', new BufferAttribute(result.paint, 4))
    geometry.setAttribute('aFx', new BufferAttribute(result.fx, 2))
    geometry.setAttribute('aRoot', new BufferAttribute(result.root, 4))
    geometry.setAttribute('aLight', new BufferAttribute(result.light, 2))
    geometry.setIndex(new BufferAttribute(result.index, 1))
    return geometry
}
