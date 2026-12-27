import { Color, Vector3 } from 'three'

import { clamp01, lerp } from '../core/rng.ts'
import type { Mold, P3 } from './mold.ts'
import { curve, ink, noise2 } from './mold.ts'
import type { Foliage } from './plants.ts'

/** Something that gives light at night: where, how far it reaches in meters, how strong. */
export interface Lamp {
    x: number
    y: number
    z: number
    reachM: number
    power: number
    /** Size of the glow round it. */
    haloM: number
}

/** What a builder adds to besides its mesh. */
export interface Site {
    mold: Mold
    foliage: Foliage
    lamps: Lamp[]
    blocked: { x: number; z: number; radius: number; low?: true }[]
    /** Where smoke or steam comes out: x, y, z, and 0 for smoke or 1 for steam. */
    smoke: [number, number, number, number][]
}

export const WOOD = ['#a8744a', '#96643e', '#b98a58', '#8a5a3a'] as const
export const TIMBER = '#6a412d'
export const STONE = ['#b7a89e', '#a69cab', '#c6b49a', '#9a93a6'] as const
export const STRAW = ['#e3b85a', '#d3a044', '#f0cd77', '#b98438'] as const
export const ROPE = '#d9bf8c'

export const lamp = (site: Site, x: number, y: number, z: number, reachM: number, power: number, haloM = 0.9): void => {
    const p = site.mold.spot(x, y, z)
    site.lamps.push({ x: p.x, y: p.y, z: p.z, reachM, power, haloM })
}

/** Keeps animals off a local spot. */
export const block = (site: Site, x: number, z: number, radius: number, low = false): void => {
    const p = site.mold.spot(x, 0, z)
    site.blocked.push({ x: p.x, z: p.z, radius, ...(low && { low }) })
}

interface ThatchOptions {
    /** Rows of bundles from ridge to eave. */
    courses: number
    columns: number
    /** Size of the slope in meters: along the ridge, and down. */
    size: readonly [number, number]
    /** 0 fresh, 1 weathered and mossy. */
    age: number
    lift?: number
    small?: boolean
}

/** A slope of thatch over a surface: overlapping courses with ragged, thick edges. v runs from the ridge down. */
export function thatch(
    mold: Mold,
    surface: (u: number, v: number, out: Vector3) => void,
    options: ThatchOptions,
): void {
    const { rng } = mold
    const { courses, age } = options
    const columns = Math.round(options.columns * (mold.detail < 1 ? 0.62 : 1))
    const lift = options.lift ?? 0.1
    const p = new Vector3()
    const du = new Vector3()
    const dv = new Vector3()
    const normal = new Vector3()
    const fresh = ink('#eabf62')
    const old = ink('#a9793c')
    const moss = ink('#8d9440')
    const dark = ink('#6d4526')
    const c = new Color()
    const seed = rng.next() * 100
    mold.shadow(() => mold.sheet(8, 3, surface, '#000000'))
    for (let k = 0; k < courses; k++) {
        const v0 = k / courses
        const v1 = (k + 1.3) / courses
        const ragged = Array.from({ length: columns + 1 }, () => rng.range(-0.2, 0.22) / courses)
        const slump = rng.bell() * 0.02
        // Rows: tucked under, middle, lip, and the lip turned in.
        const rows = [0, 0.55, 1, 1.02]
        mold.small(() =>
            mold.sheet(
                columns,
                3,
                (u, w, out) => {
                    const row = Math.round(w * 3)
                    const t = rows[row]
                    const i = Math.round(u * columns)
                    const last = k === courses - 1 ? 0.12 / courses : 0
                    const v = lerp(v0, v1, Math.min(1, t)) + (row >= 2 ? ragged[i] + last : 0)
                    const vv = Math.min(1.06, v)
                    surface(u, vv, p)
                    surface(Math.min(1, u + 0.01), vv, du)
                    surface(u, vv + 0.01, dv)
                    if (u + 0.01 > 1) {
                        surface(u - 0.01, vv, normal)
                        du.copy(p).multiplyScalar(2).sub(normal)
                    }
                    normal.crossVectors(dv.sub(p), du.sub(p)).normalize()
                    if (normal.y < 0) {
                        normal.negate()
                    }
                    const bundle = (noise2(u * 26 + seed, k * 3.1) - 0.5) * 0.05
                    const raise = row === 3 ? -0.02 : 0.02 + lift * t ** 1.4 + (row === 0 ? -0.02 : bundle + slump)
                    out.copy(p).addScaledVector(normal, raise)
                },
                (u, w) => {
                    const row = Math.round(w * 3)
                    const patch = noise2(u * 5 + seed, v0 * 6)
                    const weather = clamp01(age * 0.75 + (patch - 0.5) * 1.1)
                    c.lerpColors(fresh, old, weather)
                    c.lerp(moss, clamp01((noise2(u * 7 + 30 + seed, v0 * 5) - 0.62) * 5) * age * 0.8)
                    return c.lerp(dark, row === 3 ? 0.85 : row === 0 ? 0.45 : 0)
                },
                { stuff: 'straw' },
                [options.size[0], options.size[1] / courses],
            ),
        )
    }
}

/** A rope that hangs: `sag` in meters. */
export function rope(mold: Mold, a: P3, b: P3, sag: number, radius: number, color: string = ROPE, sway = 0): void {
    const mid: P3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag, (a[2] + b[2]) / 2]
    mold.tube([a, mid, b], () => radius, color, { sides: 4, steps: 5, knob: 0.12, dip: { stuff: 'cloth', sway } })
}

/** Little flags on a string, no two the same length. */
export function bunting(mold: Mold, a: P3, b: P3, sag: number, flags: number, colors: readonly string[]): void {
    const { rng } = mold
    const mid: P3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag, (a[2] + b[2]) / 2]
    const line = [a, mid, b]
    mold.tube(line, () => 0.012, '#7a5236', { sides: 4, steps: 6, knob: 0, dip: { stuff: 'cloth', sway: 0.12 } })
    const p = new Vector3()
    const q = new Vector3()
    const points: number[] = []
    const uv: number[] = []
    const index: number[] = []
    const tints: Color[] = []
    for (let i = 0; i < flags; i++) {
        const t = (i + 0.5) / flags
        const w = 0.075 * rng.range(0.85, 1.25)
        curve(line, t - w / 3, p)
        curve(line, t + w / 3, q)
        const dx = q.x - p.x
        const dy = q.y - p.y
        const dz = q.z - p.z
        const l = Math.hypot(dx, dy, dz) || 1
        const ux = (dx / l) * w
        const uy = (dy / l) * w
        const uz = (dz / l) * w
        const mx = (p.x + q.x) / 2
        const my = (p.y + q.y) / 2
        const mz = (p.z + q.z) / 2
        const drop = rng.range(0.17, 0.27)
        const side = rng.bell() * 0.05
        const base = points.length / 3
        points.push(
            mx - ux,
            my - uy,
            mz - uz,
            mx + ux,
            my + uy,
            mz + uz,
            mx + ux * 0.62 + uz * 0.5,
            my - drop * 0.5,
            mz + uz * 0.62 - ux * 0.5,
            mx - ux * 0.62 + uz * 0.5,
            my - drop * 0.5,
            mz - uz * 0.62 - ux * 0.5,
            mx + side,
            my - drop,
            mz + side,
        )
        uv.push(0, 0, w * 2, 0, w * 1.6, drop / 2, w * 0.4, drop / 2, w, drop)
        index.push(base, base + 2, base + 1, base, base + 3, base + 2, base + 3, base + 4, base + 2)
        const c = ink(colors[i % colors.length])
        tints.push(c, c, c, c, c)
    }
    mold.part(points, index, uv, (i) => tints[i], { stuff: 'cloth', sway: 0.35 })
}

export const FLAGS = ['#d9503a', '#f0b540', '#3f9a93', '#f3e2bd', '#8d5a9c'] as const

/** Strips of paper with words on them, tied at the top. */
export function slip(
    mold: Mold,
    x: number,
    y: number,
    z: number,
    turn: number,
    length: number,
    color: string,
    out = 0.03,
): void {
    const w = length * 0.24
    const curl = mold.rng.bell() * 0.05
    const c = Math.cos(turn)
    const s = Math.sin(turn)
    mold.sheet(
        1,
        3,
        (u, v, p) => {
            const side = (u - 0.5) * w * 2 * (v < 0.1 ? 0.35 : 1)
            const forward = out + Math.sin(v * 2.4) * 0.035 + curl * v
            p.set(x + c * side + s * forward, y - v * length, z - s * side + c * forward)
        },
        color,
        { stuff: 'paper', sway: 0.22 },
        [1, 1],
    )
}

/** A lantern: a pinched iron cap, a bellied paper-and-glass body, a foot, all out of true. Hangs from (x, y, z). */
export function lantern(
    site: Site,
    x: number,
    y: number,
    z: number,
    scale: number,
    color: string,
    reachM = 4.2,
    power = 1,
): void {
    const { mold } = site
    const s = scale
    mold.at(x, y, z, mold.rng.next() * 6, () => {
        mold.tube(
            [
                [-0.03 * s, 0, 0],
                [0, 0.05 * s, 0],
                [0.03 * s, 0, 0],
            ],
            () => 0.008 * s,
            '#4a3038',
            { sides: 4, steps: 4, dip: { stuff: 'plain' } },
        )
        mold.pot(
            [
                [0.015 * s, 0.01 * s],
                [0.05 * s, -0.04 * s],
                [0.12 * s, -0.09 * s],
                [0.115 * s, -0.11 * s],
            ],
            6,
            '#4f3540',
            { wobble: 0.08 },
        )
        mold.pot(
            [
                [0.075 * s, -0.31 * s],
                [0.1 * s, -0.25 * s],
                [0.112 * s, -0.18 * s],
                [0.085 * s, -0.105 * s],
            ],
            6,
            color,
            { wobble: 0.06, dip: { stuff: 'glow', extra: 1.5 } },
        )
        mold.pot(
            [
                [0.02 * s, -0.355 * s],
                [0.09 * s, -0.33 * s],
                [0.085 * s, -0.3 * s],
            ],
            6,
            '#4f3540',
            { wobble: 0.08 },
        )
    })
    lamp(site, x, y - 0.2 * s, z, reachM, power, 1.1 * s)
}

export const WARM = ['#ffc05a', '#ffad4a', '#ffd27a'] as const

/** Stones in a ragged ring or row. */
export function cairn(mold: Mold, x: number, y: number, z: number, size: number, count: number): void {
    const { rng } = mold
    let top = y
    let r = size
    for (let i = 0; i < count; i++) {
        const h = r * rng.range(0.42, 0.6)
        mold.rock(
            x + rng.bell() * r * 0.14,
            top + h * 0.8,
            z + rng.bell() * r * 0.14,
            r,
            h,
            r * rng.range(0.8, 1),
            rng.pick(STONE),
            {
                res: 2,
                square: 0.3,
                moss: i === 0 ? 0.7 : 0.2,
                turn: rng.next() * 6,
            },
        )
        top += h * 1.55
        r *= rng.range(0.62, 0.8)
    }
}

/** A bench: a split log on two stumps, worn in the middle. */
export function bench(site: Site, x: number, y: number, z: number, turn: number, length: number): void {
    const { mold } = site
    mold.at(x, y, z, turn, () => {
        const h = 0.36
        mold.plank([-length / 2, h, 0], [length / 2, h + 0.02, 0.02], 0.34, 0.1, '#b98a5c', {
            segments: 4,
            sag: 0.035,
            rough: 1.4,
        })
        for (const side of [-1, 1]) {
            mold.tube(
                [
                    [side * length * 0.33, -0.1, 0.02],
                    [side * length * 0.32, 0.15, 0],
                    [side * length * 0.33, h - 0.04, 0],
                ],
                (t) => lerp(0.15, 0.115, t),
                '#7d5438',
                { sides: 7, steps: 3, knob: 0.2 },
            )
        }
        block(site, 0, 0, length * 0.34)
    })
}

/** A bucket, staved and hooped. */
export function bucket(
    mold: Mold,
    x: number,
    y: number,
    z: number,
    size: number,
    color: string,
    fill: string | null,
): void {
    mold.at(
        x,
        y,
        z,
        mold.rng.next() * 6,
        () => {
            mold.pot(
                [
                    [0.02 * size, 0.03 * size],
                    [0.7 * size, 0],
                    [0.78 * size, 0.4 * size],
                    [0.9 * size, size],
                    [0.8 * size, size],
                    [0.72 * size, 0.7 * size],
                ],
                10,
                (u) => ink(Math.floor(u * 10) % 2 ? color : '#8f6240'),
                { wobble: 0.05, dip: { stuff: 'wood' }, size: [size * 0.5, size * 5] },
            )
            for (const h of [0.22, 0.74]) {
                mold.pot(
                    [
                        [(0.72 + h * 0.2) * size, h * size - 0.03],
                        [(0.75 + h * 0.2) * size, h * size + 0.03],
                    ],
                    10,
                    '#54404a',
                    { wobble: 0.05 },
                )
            }
            if (fill) {
                mold.pot(
                    [
                        [0.8 * size, 0.8 * size],
                        [0.4 * size, 0.84 * size],
                        [0, 0.88 * size],
                    ],
                    8,
                    fill,
                    { wobble: 0.1, dip: { stuff: 'moss' } },
                )
            }
        },
        mold.rng.bell() * 0.05,
    )
}
