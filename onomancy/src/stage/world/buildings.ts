import { Color, Vector3 } from 'three'

import { clamp01, lerp, smoothstep } from '../core/rng.ts'
import type { Site } from './kit.ts'
import {
    FLAGS,
    STONE,
    STRAW,
    TIMBER,
    WARM,
    WOOD,
    bench,
    block,
    bucket,
    bunting,
    cairn,
    lamp,
    lantern,
    rope,
    slip,
    thatch,
} from './kit.ts'
import type { P3 } from './mold.ts'
import { ink, noise2 } from './mold.ts'
import { buildToy, buildWashing } from './soft.ts'
import { SITE, heightAt } from './terrain.ts'

const PLASTER = '#f4dfb2'
const DOOR = '#c9512f'
const SHUTTER = '#2f8783'

/** A window: a warm pane, crooked bars, a sill. Center of the pane, half sizes, facing local +z. */
function glassAt(site: Site, x: number, y: number, z: number, w: number, h: number, glow = 1): void {
    const { mold } = site
    mold.sheet(
        2,
        2,
        (u, v, p) => {
            p.set(x + (u - 0.5) * 2 * w, y + (v - 0.5) * 2 * h, z + 0.02)
        },
        (u, v) => ink(noise2(u * 3, v * 3) > 0.5 ? '#ffc766' : '#ffb04c'),
        { stuff: 'glow', extra: glow },
    )
    mold.small(() => {
        mold.plank([x, y - h, z + 0.05], [x + 0.01, y + h, z + 0.05], 0.045, 0.04, '#7a4b32', { up: [0, 0, 1] })
        mold.plank([x - w, y + 0.02, z + 0.05], [x + w, y - 0.01, z + 0.05], 0.045, 0.04, '#7a4b32', { up: [0, 0, 1] })
    })
    for (const side of [-1, 1]) {
        mold.plank(
            [x + side * w, y - h - 0.05, z + 0.05],
            [x + side * w * 1.03, y + h + 0.05, z + 0.05],
            0.09,
            0.08,
            TIMBER,
            { up: [0, 0, 1] },
        )
    }
    mold.plank([x - w - 0.1, y + h + 0.03, z + 0.06], [x + w + 0.1, y + h + 0.05, z + 0.06], 0.1, 0.1, TIMBER, {
        up: [0, 0, 1],
    })
    mold.plank([x - w - 0.12, y - h - 0.04, z + 0.09], [x + w + 0.12, y - h - 0.03, z + 0.09], 0.16, 0.07, '#8a5a3a')
}

/** Three boards on two battens, painted a long time ago. */
function shutter(site: Site, x: number, y: number, z: number, w: number, h: number, swing: number): void {
    const { mold } = site
    mold.at(x, y, z, swing, () => {
        const side = Math.sign(w)
        const width = Math.abs(w)
        for (let i = 0; i < 3; i++) {
            const cx = side * width * ((i + 0.5) / 3)
            const trim = mold.rng.range(-0.03, 0.03)
            mold.plank([cx, -h + trim, 0], [cx, h + trim, 0], width / 3.2, 0.035, SHUTTER, {
                up: [0, 0, 1],
                rough: 0.8,
                dip: { stuff: 'wood', fleck: '#6fb3a2', fleckAmount: 0.5 },
            })
        }
        mold.small(() => {
            for (const v of [-0.55, 0.5]) {
                mold.plank([0, h * v, 0.035], [side * width, h * v + 0.02, 0.035], 0.05, 0.025, '#24665f', {
                    up: [0, 0, 1],
                })
            }
        })
    })
}

/** The handler's cottage: one storey, one chimney, no right angles. The front looks along local +z. */
export function buildHouse(site: Site): void {
    const { mold, foliage } = site
    const { rng } = mold
    const { x, z, turn } = SITE.house
    const ground = heightAt(x, z)
    const c = Math.cos(turn)
    const s = Math.sin(turn)
    // It has been settling toward the garden for two hundred years.
    const settle = (p: Vector3): void => {
        const y = p.y - ground
        if (y > 0) {
            const lx = (p.x - x) * c - (p.z - z) * s
            const lean = 0.085 * y + 0.028 * y * y
            const twist = 0.03 * y * lx
            p.x += c * lean + s * twist
            p.z += -s * lean + c * twist
            p.y -= 0.035 * lx * Math.min(1.4, y)
        }
    }
    mold.bend(settle, () => {
        mold.at(x, ground, z, turn, () => {
            const W = 1.72
            const D = 1.32
            const H = 1.62
            // Walls that breathe out in the middle.
            const wall = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number): void => {
                mold.sheet(
                    7,
                    4,
                    (u, v, p) => {
                        const belly =
                            Math.sin(v * 2.6) * 0.075 * Math.sin(u * Math.PI) +
                            (noise2(u * 5 + ax * 3, v * 4 + bz) - 0.5) * 0.05
                        p.set(lerp(ax, bx, u) + nx * belly, v * H, lerp(az, bz, u) + nz * belly)
                    },
                    (u, v) => {
                        const stain = clamp01(0.32 - v + (noise2(u * 6, ax) - 0.5) * 0.3) * 1.6
                        return new Color().copy(ink(PLASTER)).lerp(ink('#c9925a'), stain)
                    },
                    { stuff: 'plaster' },
                )
            }
            wall(-W, D, W, D, 0, 1)
            wall(W, D, W, -D, 1, 0)
            wall(W, -D, -W, -D, 0, -1)
            wall(-W, -D, -W, D, -1, 0)
            // Gables: boards, each cut by eye.
            const ridgeY = 3.2
            for (const side of [-1, 1]) {
                const boards = 9
                for (let i = 0; i < boards; i++) {
                    const gz = lerp(-D, D, (i + 0.5) / boards)
                    const top = lerp(ridgeY - 0.12, H + 0.02, Math.abs(gz) / D)
                    mold.plank(
                        [side * (W + 0.03), H - 0.08 - rng.next() * 0.06, gz],
                        [side * (W + 0.02), top, gz],
                        (2 * D) / boards + 0.02,
                        0.05,
                        rng.pick(WOOD),
                        {
                            up: [side, 0, 0],
                            segments: 1,
                            openEnds: true,
                        },
                    )
                }
            }
            // Frame.
            const posts: [number, number][] = [
                [-W, D],
                [W, D],
                [W, -D],
                [-W, -D],
                [0.12, D],
            ]
            for (const [px, pz] of posts) {
                mold.plank([px, -0.1, pz], [px * 0.995, H + 0.04, pz], 0.17, 0.17, TIMBER, { segments: 3, rough: 1.5 })
            }
            for (const pz of [D + 0.03, -D - 0.03]) {
                mold.plank([-W - 0.18, H, pz], [W + 0.2, H + 0.03, pz], 0.15, 0.17, TIMBER, { segments: 4, rough: 1.2 })
            }
            for (const px of [-W - 0.03, W + 0.03]) {
                mold.plank([px, H, -D - 0.1], [px, H, D + 0.1], 0.15, 0.17, TIMBER, { segments: 2 })
                mold.plank([px, 0.12, -D * 0.9], [px * 1.01, H * 0.95, D * 0.55], 0.11, 0.09, TIMBER, {
                    up: [1, 0, 0],
                    segments: 3,
                    rough: 1.6,
                })
            }
            mold.plank([0.2, 0.52, D + 0.05], [W - 0.05, 0.46, D + 0.05], 0.1, 0.08, TIMBER, {
                up: [0, 0, 1],
                segments: 2,
            })
            mold.plank([1.35, 0.5, D + 0.05], [W - 0.05, 0.05, D + 0.05], 0.09, 0.07, TIMBER, { up: [0, 0, 1] })
            mold.plank([0.55, 0.48, D + 0.05], [0.24, 0.02, D + 0.05], 0.09, 0.07, TIMBER, { up: [0, 0, 1] })

            // Footing.
            const footing = 24
            for (let i = 0; i < footing; i++) {
                const t = (i / footing) * 4
                const e = Math.floor(t)
                const f = t - e
                const px = e === 0 ? lerp(-W, W, f) : e === 1 ? W : e === 2 ? lerp(W, -W, f) : -W
                const pz = e === 0 ? D : e === 1 ? lerp(D, -D, f) : e === 2 ? -D : lerp(-D, D, f)
                const isDoor = e === 0 && Math.abs(px + 0.75) < 0.42
                if (!isDoor) {
                    mold.rock(
                        px * 1.03,
                        0.04,
                        pz * 1.04,
                        rng.range(0.16, 0.25),
                        rng.range(0.13, 0.23),
                        rng.range(0.13, 0.2),
                        rng.pick(STONE),
                        {
                            moss: 0.8,
                            square: 0.55,
                        },
                    )
                }
            }

            // Door, round-headed.
            const dx = -0.78
            const doorH = 1.22
            for (let i = 0; i < 5; i++) {
                const t = (i + 0.5) / 5 - 0.5
                const px = dx + t * 0.68
                mold.plank(
                    [px, 0.06, D + 0.07],
                    [px, doorH - (Math.abs(t) * 2) ** 2.4 * 0.3, D + 0.07],
                    0.135,
                    0.06,
                    DOOR,
                    {
                        up: [0, 0, 1],
                        segments: 1,
                        rough: 0.5,
                        dip: { stuff: 'wood', fleck: '#e88850', fleckAmount: 0.45 },
                    },
                )
            }
            mold.tube(
                [
                    [dx - 0.42, 0, D + 0.08],
                    [dx - 0.42, 0.75, D + 0.09],
                    [dx - 0.28, 1.18, D + 0.1],
                    [dx + 0.02, 1.33, D + 0.1],
                    [dx + 0.3, 1.17, D + 0.1],
                    [dx + 0.42, 0.75, D + 0.09],
                    [dx + 0.41, 0, D + 0.08],
                ],
                () => 0.075,
                TIMBER,
                { sides: 6, steps: 12, knob: 0.22 },
            )
            mold.small(() => {
                mold.rock(dx + 0.22, 0.64, D + 0.13, 0.035, 0.035, 0.035, '#f0b440', { dip: { stuff: 'plain' } })
                mold.plank([dx - 0.31, 0.95, D + 0.11], [dx + 0.12, 0.93, D + 0.11], 0.05, 0.02, '#4a3038', {
                    up: [0, 0, 1],
                })
                mold.plank([dx - 0.31, 0.34, D + 0.11], [dx + 0.12, 0.36, D + 0.11], 0.05, 0.02, '#4a3038', {
                    up: [0, 0, 1],
                })
            })
            glassAt(site, dx + 0.02, 0.86, D + 0.095, 0.075, 0.09, 1.2)
            mold.rock(dx, 0, D + 0.36, 0.5, 0.1, 0.26, STONE[2], { square: 0.7, moss: 0.4, res: 3 })
            mold.rock(dx + 0.1, -0.08, D + 0.78, 0.36, 0.1, 0.22, STONE[0], { square: 0.6, moss: 0.5 })
            lantern(site, dx + 0.62, 1.32, D + 0.2, 0.85, WARM[0], 4.4, 1)
            mold.plank([dx + 0.58, 1.34, D], [dx + 0.63, 1.37, D + 0.26], 0.05, 0.05, TIMBER)

            // The big window, its shutters and its box of flowers.
            const wx = 0.92
            glassAt(site, wx, 0.98, D + 0.05, 0.31, 0.3)
            lamp(site, wx, 0.95, D + 0.5, 4.4, 1, 1.5)
            shutter(site, wx - 0.36, 0.98, D + 0.1, -0.34, 0.33, 0.32)
            shutter(site, wx + 0.38, 0.97, D + 0.1, 0.34, 0.33, -0.5)
            mold.plank([wx - 0.42, 0.54, D + 0.2], [wx + 0.42, 0.52, D + 0.2], 0.2, 0.17, '#9a6640', { segments: 2 })
            mold.small(() => {
                mold.wisps(wx, 0.6, D + 0.2, 26, 0.15, 0.2, ['#5f9a3e', '#86b84a', '#3f7d3a'], {
                    stretch: 2.4,
                    lift: 0.7,
                    width: 0.02,
                    dip: { stuff: 'moss', sway: 0.12 },
                })
                for (let i = 0; i < 15; i++) {
                    mold.rock(
                        wx + rng.bell() * 0.42,
                        0.7 + rng.next() * 0.1,
                        D + 0.22 + rng.bell() * 0.12,
                        0.035,
                        0.03,
                        0.035,
                        rng.pick(['#f26d5b', '#ffd75e', '#f59ac0', '#fff1dc']),
                        {
                            res: 1,
                            dip: { stuff: 'plain', sway: 0.12 },
                        },
                    )
                }
            })
            // A round eye in the gable that looks at the barn.
            mold.at(-W - 0.05, 2.15, 0, -Math.PI / 2, () => glassAt(site, 0, 0, 0.02, 0.17, 0.18))
            lamp(site, -W - 0.5, 1.9, 0, 3, 0.6, 1)

            // Roof: a heavy old hat with one eyebrow up over the window.
            const L = W + 0.42
            const slope = (side: number) => (u: number, v: number, p: Vector3) => {
                const ux = lerp(-L, L, u)
                const sag = 0.2 * Math.sin(u * Math.PI) - 0.1 * (Math.abs(u - 0.5) * 2) ** 3
                const brow =
                    side > 0
                        ? 0.3 * Math.exp(-(((ux - wx) / 0.55) ** 2)) + 0.16 * Math.exp(-(((ux - dx) / 0.42) ** 2))
                        : 0
                const y =
                    lerp(ridgeY + 0.08 - sag, H - 0.17, v) +
                    Math.sin(v * Math.PI) * 0.13 +
                    brow * smoothstep(0.42, 1, v)
                const out = lerp(0, D + 0.43, v ** 0.94) + brow * smoothstep(0.6, 1, v) * 0.3
                p.set(ux, y, side * out)
            }
            for (const side of [1, -1]) {
                thatch(mold, slope(side), {
                    courses: side > 0 ? 6 : 4,
                    columns: side > 0 ? 40 : 22,
                    size: [L * 2, 2.4],
                    age: 0.55,
                    lift: 0.12,
                })
                // Thick rolled edges at the gables.
                for (const end of [0, 1]) {
                    const edge: P3[] = []
                    const p = new Vector3()
                    for (let i = 0; i <= 4; i++) {
                        slope(side)(end, i / 4, p)
                        edge.push([p.x, p.y - 0.02, p.z])
                    }
                    mold.tube(edge, (t) => lerp(0.13, 0.17, t), '#b98a44', {
                        sides: 7,
                        steps: 7,
                        knob: 0.22,
                        dip: { stuff: 'straw', fleck: '#8a6030' },
                    })
                }
            }
            // Ridge: a plaited roll, pegged down.
            const ridge: P3[] = []
            for (let i = 0; i <= 6; i++) {
                const p = new Vector3()
                slope(1)(i / 6, 0, p)
                ridge.push([p.x * 1.02, p.y + 0.06, 0])
            }
            mold.tube(ridge, (t) => 0.18 + 0.02 * Math.sin(t * 60), '#d9a648', {
                sides: 8,
                steps: 16,
                knob: 0.16,
                dip: { stuff: 'straw' },
            })
            for (let i = 0; i < 9; i++) {
                const t = (i + 0.5) / 9
                const p = new Vector3()
                slope(1)(t, 0, p)
                mold.small(() => {
                    for (const side of [-1, 1]) {
                        mold.plank(
                            [p.x - 0.12, p.y + 0.1, side * 0.13],
                            [p.x + 0.12, p.y - 0.09, side * 0.33],
                            0.035,
                            0.035,
                            '#7a5030',
                            { segments: 1 },
                        )
                        mold.plank(
                            [p.x + 0.12, p.y + 0.1, side * 0.13],
                            [p.x - 0.12, p.y - 0.09, side * 0.33],
                            0.035,
                            0.035,
                            '#7a5030',
                            { segments: 1 },
                        )
                    }
                })
            }
            // A straw bird the thatcher left up there.
            const perch = new Vector3()
            slope(1)(0.22, 0, perch)
            mold.at(perch.x, perch.y + 0.34, 0, 0.5, () => {
                const dip = { stuff: 'straw' as const }
                mold.rock(0, 0, 0, 0.1, 0.1, 0.17, '#d6a044', { square: 0, dip, res: 3 })
                mold.tube(
                    [
                        [0, 0.02, 0.1],
                        [0, 0.16, 0.17],
                        [0, 0.25, 0.16],
                        [0, 0.25, 0.27],
                    ],
                    (t) => lerp(0.055, 0.02, t),
                    '#e0b052',
                    { sides: 6, steps: 5, dip },
                )
                mold.wisps(0, 0.03, -0.12, 12, 0.03, 0.26, STRAW, { lift: 0.55, width: 0.014 })
                mold.plank([0, -0.26, 0], [0, -0.04, 0], 0.035, 0.035, '#7a5030')
            })

            // Chimney: every stone a different argument.
            const cx = W + 0.24
            const cz = -0.3
            let y = -0.05
            let k = 0
            while (y < 3.75) {
                const t = y / 3.75
                const r = lerp(0.42, 0.24, smoothstep(0.2, 0.6, t))
                const h = rng.range(0.13, 0.19)
                const drift = 0.05 * Math.sin(y * 1.9)
                for (let i = 0; i < 4; i++) {
                    const a = (i / 4) * 6.28 + (k % 2) * 0.78
                    mold.rock(
                        cx + Math.cos(a) * r * 0.56 + drift,
                        y + h,
                        cz + Math.sin(a) * r * 0.62,
                        r * rng.range(0.52, 0.66),
                        h * 1.12,
                        r * rng.range(0.52, 0.66),
                        rng.pick(STONE),
                        {
                            square: 0.62,
                            moss: t < 0.25 ? 0.7 : 0.15,
                            turn: -a,
                            res: t > 0.3 || i < 3 ? 2 : 1,
                        },
                    )
                }
                y += h * 1.72
                k++
            }
            mold.rock(cx + 0.02, y + 0.03, cz, 0.34, 0.07, 0.34, STONE[1], { square: 0.8, res: 3, whole: true })
            mold.at(cx + 0.02, 0, cz, 0, () =>
                mold.pot(
                    [
                        [0.12, y + 0.06],
                        [0.145, y + 0.2],
                        [0.11, y + 0.36],
                        [0.14, y + 0.4],
                        [0.09, y + 0.4],
                        [0.08, y + 0.2],
                    ].map(([r, h]): [number, number] => [r, h]),
                    8,
                    '#b9562f',
                    { wobble: 0.08 },
                ),
            )
            const spout = mold.spot(cx + 0.02, y + 0.5, cz)
            site.smoke.push([spout.x, spout.y, spout.z, 0])

            // Things that live by the wall.
            mold.at(1.42, 0, D + 0.45, 0.3, () => {
                mold.pot(
                    [
                        [0.17, 0],
                        [0.225, 0.2],
                        [0.225, 0.36],
                        [0.175, 0.56],
                        [0.15, 0.555],
                        [0.14, 0.5],
                        [0, 0.5],
                    ],
                    11,
                    (u) => ink(Math.floor(u * 11) % 2 ? '#a06a42' : '#8a5838'),
                    { dip: { stuff: 'wood' }, size: [0.6, 3] },
                )
                for (const h of [0.12, 0.44]) {
                    mold.pot(
                        [
                            [0.205, h - 0.025],
                            [0.215, h + 0.025],
                        ],
                        11,
                        '#54404a',
                    )
                }
            })
            mold.small(() => {
                // Boots, left where they were stepped out of.
                for (const side of [-1, 1]) {
                    mold.at(
                        dx - 0.62 + side * 0.09,
                        0.02,
                        D + 0.5,
                        side * 0.3 + 0.2,
                        () => {
                            mold.rock(0, 0.05, 0.06, 0.055, 0.05, 0.11, '#6e3f2c', {
                                square: 0.35,
                                dip: { stuff: 'plain' },
                            })
                            mold.pot(
                                [
                                    [0.05, 0.06],
                                    [0.055, 0.2],
                                    [0.062, 0.25],
                                    [0.045, 0.24],
                                ],
                                6,
                                '#7f4a32',
                                { wobble: 0.12 },
                            )
                        },
                        0,
                        side * 0.12,
                    )
                }
            })
            // Ivy up the corner by the door.
            const p = new Vector3()
            const d = new Vector3()
            const vines = mold.detail < 1 ? 34 : 60
            for (let i = 0; i < vines; i++) {
                const t = foliage.rng.next() ** 0.8
                const wide = lerp(0.5, 0.12, t)
                const front = i % 2 === 0
                const o = foliage.rng.next() * wide
                const local = front
                    ? mold.spot(-W + o - 0.05, 0.1 + t * 1.5, D + 0.1)
                    : mold.spot(-W - 0.1, 0.1 + t * 1.5, D - o)
                p.copy(local)
                d.set(front ? s : -c, 0.25, front ? c : s)
                foliage.tuft(p, d, 0.15, 0.25, 0.35 + foliage.rng.next() * 0.5, 2)
            }
            block(site, -0.9, 0, 1.5)
            block(site, 0.9, 0, 1.5)
            block(site, 2, -0.3, 0.5)
        })
    })
    // Firewood under the eaves, on the barn's side.
    mold.at(x - 2.25, heightAt(x - 2.25, z + 0.5), z + 0.4, turn, () => {
        let n = 0
        for (let row = 0; row < 4; row++) {
            for (let i = 0; i < 5 - row; i++) {
                const r = rng.range(0.085, 0.12)
                const px = -0.05 + rng.bell() * 0.05
                mold.tube(
                    [
                        [px - 0.28, 0.1 + row * 0.18, (i + row * 0.5) * 0.21 - 0.42],
                        [px + 0.28, 0.1 + row * 0.18, (i + row * 0.5) * 0.21 - 0.42],
                    ],
                    () => r,
                    n++ % 3 ? '#7d5438' : '#94684a',
                    {
                        sides: 6,
                        steps: 1,
                        cap: 'both',
                        knob: 0.2,
                    },
                )
            }
        }
    })
}

/** The jar: words go in, animals come out. Mossy steps, a rope with paper slips, and a tree that listens. */
export function buildJar(site: Site): { mouth: Vector3 } {
    const { mold, foliage } = site
    const { rng } = mold
    const { x, z, turn } = SITE.jar
    const ground = heightAt(x, z)
    const mouth = new Vector3()
    mold.at(x, ground, z, turn, () => {
        // Plinth: three slabs that do not agree.
        mold.rock(0, 0.06, 0.05, 1.08, 0.17, 0.98, '#a89cb0', { square: 0.55, res: 5, moss: 0.95, turn: 0.2 })
        mold.rock(0.05, 0.27, 0, 0.8, 0.13, 0.76, '#b9ab9f', { square: 0.62, res: 4, moss: 0.8, turn: -0.35 })
        mold.rock(-0.35, 0.03, 0.98, 0.42, 0.1, 0.24, '#b9ab9f', { square: 0.6, res: 3, moss: 0.6 })
        // Moss that spills over.
        for (let i = 0; i < 9; i++) {
            const a = rng.next() * 6.28
            mold.rock(
                Math.cos(a) * 0.86,
                0.17 + rng.next() * 0.05,
                Math.sin(a) * 0.8,
                rng.range(0.12, 0.24),
                0.06,
                rng.range(0.1, 0.2),
                rng.pick(['#7f9d3c', '#97b048', '#64883a']),
                {
                    square: 0,
                    res: 3,
                    dip: { stuff: 'moss' },
                },
            )
        }
        mold.at(
            0,
            0.37,
            0,
            0,
            () => {
                const H = 1.42
                // Lopsided: it slumped in the kiln and nobody dared to throw it away.
                mold.pot(
                    [
                        [0.24, 0],
                        [0.37, 0.06],
                        [0.56, 0.3],
                        [0.655, 0.58],
                        [0.61, 0.86],
                        [0.44, 1.09],
                        [0.31, 1.2],
                        [0.29, 1.29],
                        [0.37, 1.38],
                        [0.385, 1.42],
                        [0.33, 1.42],
                        [0.25, 1.32],
                        [0.27, 1.1],
                    ],
                    34,
                    (_, v) => ink(v > 0.93 ? '#4a4a4a' : '#ffffff'),
                    { steps: 26, wobble: 0.05, dip: { stuff: 'glaze' }, size: (u, _v, p) => [u, p.y] },
                )
                // The dark inside.
                mold.pot(
                    [
                        [0.28, 1.27],
                        [0.12, 1.24],
                        [0, 1.23],
                    ],
                    14,
                    '#140c1c',
                    { wobble: 0 },
                )
                // Two ears.
                for (const side of [-1, 1]) {
                    mold.tube(
                        [
                            [side * 0.36, 1.12, 0],
                            [side * 0.6, 1.24, 0.02],
                            [side * 0.74, 1.06, 0.03],
                            [side * 0.6, 0.84, 0.01],
                        ],
                        (t) => 0.062 - 0.012 * Math.sin(t * Math.PI),
                        '#2b8a86',
                        { sides: 8, steps: 9, knob: 0.12, dip: { stuff: 'plain', fleck: '#7fc0a0', fleckAmount: 0.5 } },
                    )
                }
                // The rope round its neck, and the words people have tied there.
                mold.tube(
                    Array.from({ length: 13 }, (_, i): P3 => {
                        const a = (i / 12) * 6.28318
                        return [Math.sin(a) * 0.35, 1.2 + 0.02 * Math.sin(a * 3), Math.cos(a) * 0.35]
                    }),
                    (t) => 0.043 + 0.008 * Math.sin(t * 150),
                    '#e6cd96',
                    { sides: 6, steps: 36, knob: 0.1, dip: { stuff: 'cloth' } },
                )
                // They lie down the shoulder and then hang free.
                const outline = [
                    [1.2, 0.36],
                    [1.09, 0.46],
                    [0.98, 0.55],
                    [0.86, 0.63],
                    [0.72, 0.68],
                ]
                const drape = (t: number, a: number, p: Vector3): void => {
                    const at = Math.min(3.99, t * 9.6)
                    const i = Math.floor(at)
                    const r = lerp(outline[i][1], outline[i + 1][1], at - i) + 0.03
                    p.set(Math.sin(a) * r, lerp(outline[i][0], outline[i + 1][0], at - i), Math.cos(a) * r)
                }
                const slips = 12
                for (let i = 0; i < slips; i++) {
                    const a = ((i + 0.5) / slips) * 6.28 + rng.bell() * 0.12
                    const l = rng.range(0.24, 0.36)
                    const skew = rng.bell() * 0.12
                    mold.small(() =>
                        mold.sheet(
                            2,
                            5,
                            (u, v, p) => drape(v * l, a + (u - 0.5) * (v < 0.1 ? 0.07 : 0.2) + skew * v, p),
                            rng.pick(['#fff4d8', '#ffe3ea', '#f9e2a4', '#e6f2de']),
                            { stuff: 'paper', sway: 0.03 },
                        ),
                    )
                }
                for (const a of [-0.32, 0.12, 0.3]) {
                    // Tassels.
                    const line = [0, 0.08, 0.16, 0.22].map((t): P3 => {
                        const p = new Vector3()
                        drape(t, a, p)
                        return [p.x, p.y, p.z]
                    })
                    mold.tube(line, (t) => lerp(0.016, 0.034, t), '#c9412f', {
                        sides: 5,
                        steps: 4,
                        dip: { stuff: 'straw', sway: 0.04 },
                    })
                }
                mouth.copy(mold.spot(0, H, 0))
            },
            -0.05,
            0.075,
        )
        // Offerings: a bowl, candles in a row, a small stack of stones.
        mold.at(-0.62, 0.36, 0.52, 0, () => {
            mold.pot(
                [
                    [0.05, 0],
                    [0.13, 0.05],
                    [0.16, 0.13],
                    [0.13, 0.12],
                    [0, 0.08],
                ],
                9,
                '#d9793f',
                { wobble: 0.06 },
            )
            for (let i = 0; i < 4; i++) {
                mold.rock(
                    rng.bell() * 0.06,
                    0.13 + i * 0.012,
                    rng.bell() * 0.06,
                    0.045,
                    0.045,
                    0.045,
                    rng.pick(['#e8553a', '#f3a93c', '#a9c24a']),
                    { square: 0, dip: { stuff: 'plain' } },
                )
            }
        })
        const candles: [number, number, number][] = [
            [0.55, 0.56, 0.16],
            [0.69, 0.42, 0.11],
            [0.42, 0.68, 0.08],
        ]
        for (const [px, pz, h] of candles) {
            mold.pot(
                [
                    [0.05, 0.36],
                    [0.046, 0.36 + h],
                    [0.02, 0.35 + h],
                    [0, 0.35 + h],
                ].map(([r, y]): [number, number] => [r, y]),
                7,
                '#f5e4c0',
                { wobble: 0.12 },
            )
            mold.at(px, 0, pz, 0, () => {
                mold.pot(
                    [
                        [0.052, 0.35],
                        [0.046, 0.35 + h],
                        [0.02, 0.345 + h],
                        [0, 0.34 + h],
                    ],
                    7,
                    '#f8e8c6',
                    { wobble: 0.12 },
                )
                mold.pot(
                    [
                        [0, 0.36 + h],
                        [0.02, 0.385 + h],
                        [0.012, 0.42 + h],
                        [0, 0.45 + h],
                    ],
                    5,
                    '#ffb347',
                    { wobble: 0, dip: { stuff: 'glow', extra: 2.4 } },
                )
            })
            lamp(site, px, 0.42 + h, pz, 2.4, 0.42, 0.42)
        }
        cairn(mold, -1.12, 0, 0.42, 0.2, 5)
        block(site, 0, 0, 1.12)

        // The tree that leans over to listen. Its slips are the words that worked.
        const trunk: P3[] = [
            [1.05, -0.1, -0.75],
            [1.32, 0.75, -0.72],
            [1.08, 1.5, -0.6],
            [0.5, 2.15, -0.42],
            [-0.25, 2.5, -0.25],
            [-0.95, 2.42, -0.12],
        ]
        mold.tube(trunk, (t) => 0.2 * (1 - t * 0.78) + 0.16 * (1 - t) ** 8, '#6c4638', {
            sides: 9,
            steps: 13,
            knob: 0.32,
        })
        const boughs: P3[][] = [
            [
                [1.08, 1.5, -0.6],
                [1.5, 2.05, -0.7],
                [1.75, 2.35, -0.55],
            ],
            [
                [0.5, 2.15, -0.42],
                [0.55, 2.6, -0.62],
                [0.35, 2.95, -0.7],
            ],
            [
                [-0.25, 2.5, -0.25],
                [-0.45, 2.82, -0.05],
                [-0.8, 2.98, 0.1],
            ],
            [
                [0.1, 2.35, -0.35],
                [0.25, 2.45, 0.1],
                [0.2, 2.42, 0.42],
            ],
        ]
        for (const bough of boughs) {
            mold.tube(bough, (t) => lerp(0.075, 0.022, t), '#7d5444', { sides: 6, steps: 4, knob: 0.25 })
        }
        const lobes = [
            [1.72, 2.42, -0.6, 0.52],
            [0.42, 2.92, -0.68, 0.6],
            [-0.75, 2.86, 0.02, 0.5],
            [-1.15, 2.45, -0.1, 0.36],
            [1.05, 2.72, -0.75, 0.5],
        ].map(([lx, ly, lz, r]): [number, number, number, number] => {
            const p = mold.spot(lx, ly, lz)
            return [p.x, p.y, p.z, r]
        })
        foliage.crown(lobes, { kind: 1, hue: 0.72, tuftM: 0.27, squash: 0.74, dense: 1.05 })
        for (const [px, py, pz] of [
            [0.2, 2.36, 0.4],
            [-0.55, 2.42, -0.1],
            [-0.95, 2.3, -0.05],
            [1.5, 2.05, -0.5],
        ]) {
            const l = rng.range(0.3, 0.44)
            rope(mold, [px, py + 0.1, pz], [px, py - 0.14, pz], 0, 0.007, '#c9412f', 0.05)
            slip(mold, px, py - 0.12, pz, rng.bell(), l, '#fff4d8', 0)
        }
        const [hx, hy, hz] = [-0.98, 2.4, -0.05]
        lantern(site, hx, hy - 0.1, hz, 0.95, WARM[1], 3.8, 0.9)
        block(site, 1.1, -0.75, 0.4)
    })
    return { mouth }
}

/** Straw on the floor, deep enough to vanish in. */
function strawBed(site: Site, x: number, z: number, w: number, d: number, h: number): void {
    const { mold } = site
    mold.sheet(
        12,
        8,
        (u, v, p) => {
            const a = u * 2 - 1
            const b = v * 2 - 1
            const edge = clamp01(1 - Math.abs(a) ** 3 - Math.abs(b) ** 3)
            const hollow = 0.5 * Math.exp(-(a * a + b * b) * 5)
            p.set(x + a * w, (0.02 + h * (noise2(u * 6, v * 5) * 0.6 + 0.7 - hollow)) * edge ** 0.5 - 0.03, z + b * d)
        },
        (u, v) => ink(noise2(u * 14, v * 14) > 0.5 ? STRAW[0] : STRAW[1]),
        { stuff: 'straw' },
        [w * 2, d * 2],
    )
    mold.small(() => {
        mold.wisps(x, h * 0.55, z, 110, w * 0.95, 0.3, STRAW, { lift: 0.32, width: 0.016, stretch: 1 })
        mold.wisps(x, 0.02, z + d, 40, w * 0.8, 0.3, STRAW, { lift: 0.12, width: 0.016 })
    })
}

function bale(site: Site, x: number, y: number, z: number, turn: number): void {
    const { mold } = site
    mold.at(x, y, z, turn, () => {
        mold.rock(0, 0.19, 0, 0.36, 0.2, 0.24, STRAW[1], { square: 0.85, res: 3, dip: { stuff: 'straw' }, turn: 0 })
        for (const s of [-0.15, 0.15]) {
            mold.tube(
                [
                    [s, 0, 0.25],
                    [s, 0.2, 0.26],
                    [s, 0.4, 0.23],
                    [s, 0.42, 0],
                    [s, 0.4, -0.23],
                ],
                () => 0.013,
                '#a5522f',
                { sides: 4, steps: 6, dip: { stuff: 'cloth' } },
            )
        }
        mold.small(() => mold.wisps(0, 0.34, 0, 14, 0.3, 0.17, STRAW, { lift: 0.4, width: 0.012 }))
    })
}

/** The sleeping barn. Level 0 is what the last handler left; after that it only gets better. Front is local +z. */
export function buildBarn(site: Site, level: number): void {
    const { mold } = site
    const { rng } = mold
    const { x, z, turn } = SITE.barn
    const ground = heightAt(x, z)
    const ruin = level <= 0
    const rough = ruin ? 2.2 : 1.3
    const W = 2.2
    const D = 1.35
    const front = 2
    const back = 1.55
    const ridgeY = 3.05
    const c = Math.cos(turn)
    const s = Math.sin(turn)
    const settle = (p: Vector3): void => {
        const y = p.y - ground
        if (y > 0) {
            const lx = (p.x - x) * c - (p.z - z) * s
            const lean = (ruin ? -0.2 : -0.05) * y
            p.x += c * lean
            p.z -= s * lean
            p.y -= 0.03 * lx * Math.min(1.4, y) * (ruin ? -1.6 : 1)
        }
    }
    const board = level >= 2 ? ['#b5492f', '#c25a38', '#a8402d', '#cf6f45'] : WOOD
    mold.bend(settle, () => {
        mold.at(x, ground, z, turn, () => {
            const posts: [number, number, number][] = ruin
                ? [
                      [-W, D, 1.5],
                      [W, D, 2],
                      [-W, -D, 1.5],
                      [W, -D, 1.6],
                      [0.1, -D, 1.2],
                  ]
                : [
                      [-W, D, front],
                      [W, D, front],
                      [-W, -D, back],
                      [W, -D, back],
                      [0, -D, back],
                  ]
            for (const [px, pz, h] of posts) {
                const lean = rng.bell() * 0.06 * rough
                mold.tube(
                    [
                        [px, -0.15, pz],
                        [px + lean, h * 0.5, pz],
                        [px, h, pz],
                    ],
                    (t) => lerp(0.125, 0.095, t),
                    '#7c5238',
                    { sides: 7, steps: 4, knob: 0.24, cap: 'end' },
                )
                mold.rock(px, 0, pz, 0.2, 0.1, 0.2, rng.pick(STONE), { moss: 0.7 })
            }
            // Back and sides: boards with gaps to look out of.
            const boards = 13
            for (let i = 0; i < boards; i++) {
                if (ruin && (i % 3 === 1 || i > 9)) {
                    continue
                }
                const px = lerp(-W, W, (i + 0.5) / boards)
                const h = back - 0.05 + rng.bell() * 0.05 - (ruin ? rng.next() * 0.7 : 0)
                mold.plank(
                    [px + rng.bell() * 0.02 * rough, -0.04, -D - 0.04],
                    [px, h, -D - 0.04],
                    0.29,
                    0.05,
                    rng.pick(board),
                    {
                        up: [0, 0, 1],
                        segments: 1,
                        rough,
                        dip: { stuff: 'wood', fleck: '#c99a6c', fleckAmount: level >= 2 ? 0.35 : 0.2 },
                    },
                )
            }
            for (const side of [-1, 1]) {
                if (ruin && side < 0) {
                    continue
                }
                for (let i = 0; i < 6; i++) {
                    const pz = lerp(-D, D * 0.72, (i + 0.5) / 6)
                    const h = lerp(back, 2.1, i / 6) + rng.bell() * 0.05 - (ruin ? rng.next() : 0)
                    mold.plank(
                        [side * (W + 0.04), -0.04, pz],
                        [side * (W + 0.04), h, pz],
                        0.33,
                        0.05,
                        rng.pick(board),
                        {
                            up: [1, 0, 0],
                            segments: 1,
                            rough,
                            dip: { stuff: 'wood', fleck: '#c99a6c', fleckAmount: 0.3 },
                        },
                    )
                }
            }
            if (ruin) {
                // Rafters like ribs, and one last scrap of thatch.
                mold.plank([-W * 0.5, 2.05, -0.2], [W + 0.3, 2.9, 0], 0.13, 0.13, '#6d4632', {
                    segments: 4,
                    rough: 1.8,
                })
                for (const px of [0.5, 1.2, 1.9]) {
                    mold.plank([px, 2.75, 0], [px + 0.1, 1.7, -D - 0.1], 0.1, 0.08, '#7c5238', {
                        segments: 2,
                        rough: 1.8,
                    })
                    mold.plank([px, 2.75, 0], [px - 0.05, 2.1, D + 0.05], 0.1, 0.08, '#7c5238', {
                        segments: 2,
                        rough: 1.8,
                    })
                }
                thatch(
                    mold,
                    (u, v, p) => {
                        p.set(
                            lerp(0.75, W + 0.3, u),
                            lerp(2.92, 1.72, v) + 0.1 * Math.sin(u * 9),
                            -lerp(-0.12, D + 0.25, v),
                        )
                    },
                    { courses: 4, columns: 14, size: [1.6, 1.7], age: 1 },
                )
                mold.plank([-W - 0.2, 0.08, 1.1], [0.4, 1.15, -0.2], 0.13, 0.12, '#6d4632', { segments: 4, rough: 2 })
                mold.plank([-1.6, 0.05, 0.7], [-0.4, 0.09, 1.5], 0.22, 0.05, WOOD[1], { rough: 2 })
                strawBed(site, 0.8, -0.35, 1, 0.75, 0.2)
                mold.small(() =>
                    mold.wisps(-1, 0, 0.2, 40, 1.2, 0.5, ['#8fae4a', '#6d9440', '#b9b657'], {
                        lift: 0.8,
                        width: 0.025,
                        dip: { stuff: 'moss', sway: 0.1 },
                    }),
                )
                block(site, 0.6, -0.4, 1.2)
                block(site, -1.4, -0.5, 1.1)
                return
            }
            // Beams.
            mold.plank([-W - 0.25, front, D], [W + 0.3, front + 0.04, D + 0.02], 0.17, 0.2, '#7a4f36', {
                segments: 5,
                sag: 0.05,
                rough: 1.4,
            })
            mold.plank([-W - 0.1, back, -D], [W + 0.1, back, -D], 0.13, 0.13, '#7a4f36', { segments: 3 })
            for (const side of [-1, 1]) {
                mold.plank([side * W, back, -D], [side * W, front, D], 0.12, 0.12, '#7a4f36')
                mold.plank([side * W, 1.35, D], [side * (W - 0.55), front - 0.03, D], 0.1, 0.09, '#8a5d40', {
                    up: [0, 0, 1],
                    rough: 1.7,
                    segments: 3,
                })
                // Gable boards.
                for (let i = 0; i < 7; i++) {
                    const pz = lerp(-D, D, (i + 0.5) / 7)
                    const base = lerp(back, front, (pz + D) / (2 * D))
                    const t = Math.abs(pz) / D
                    mold.plank(
                        [side * (W + 0.04), base - 0.12, pz],
                        [side * (W + 0.04), lerp(ridgeY - 0.12, base, t) + 0.02, pz],
                        0.4,
                        0.05,
                        rng.pick(board),
                        {
                            up: [1, 0, 0],
                            segments: 1,
                            openEnds: true,
                            dip: { stuff: 'wood', fleck: '#c99a6c', fleckAmount: 0.3 },
                        },
                    )
                }
            }
            const L = W + 0.42
            const slope = (side: number) => (u: number, v: number, p: Vector3) => {
                const low = side > 0 ? front - 0.13 : back - 0.12
                const sag = 0.26 * Math.sin(u * Math.PI) + 0.06 * Math.sin(u * 11)
                p.set(
                    lerp(-L, L, u),
                    lerp(ridgeY + 0.12 - sag, low - 0.08 * Math.sin(u * 5 + 1), v) + Math.sin(v * Math.PI) * 0.1,
                    side * lerp(0, D + 0.45, v ** 0.95),
                )
            }
            for (const side of [1, -1]) {
                thatch(mold, slope(side), {
                    courses: 5,
                    columns: side > 0 ? 40 : 28,
                    size: [L * 2, 2],
                    age: level >= 2 ? 0.25 : 0.8,
                    lift: 0.12,
                })
                for (const end of [0, 1]) {
                    const edge: P3[] = []
                    const p = new Vector3()
                    for (let i = 0; i <= 4; i++) {
                        slope(side)(end, i / 4, p)
                        edge.push([p.x, p.y - 0.02, p.z])
                    }
                    mold.tube(edge, (t) => lerp(0.12, 0.16, t), '#ad7f3e', {
                        sides: 7,
                        steps: 7,
                        knob: 0.24,
                        dip: { stuff: 'straw', fleck: '#8a6030' },
                    })
                }
            }
            const ridge: P3[] = []
            for (let i = 0; i <= 6; i++) {
                const p = new Vector3()
                slope(1)(i / 6, 0, p)
                ridge.push([p.x * 1.02, p.y + 0.05, 0])
            }
            mold.tube(ridge, (t) => 0.17 + 0.02 * Math.sin(t * 60), '#cf9c44', {
                sides: 8,
                steps: 16,
                knob: 0.2,
                dip: { stuff: 'straw' },
            })

            strawBed(site, -0.3, -0.15, 1.65, 1.05, 0.3)
            // A pitchfork, a bucket, a lamp for the one who comes to look.
            mold.tube(
                [
                    [W - 0.28, 0, D + 0.32],
                    [W - 0.12, 0.7, D + 0.24],
                    [W - 0.05, 1.45, D + 0.12],
                ],
                () => 0.026,
                '#b98a58',
                { sides: 5, steps: 3 },
            )
            mold.small(() => {
                for (const o of [-0.09, 0, 0.09]) {
                    mold.tube(
                        [
                            [W - 0.05 + o * 0.3, 1.42, D + 0.12],
                            [W - 0.05 + o, 1.55, D + 0.12],
                            [W - 0.04 + o, 1.8, D + 0.1],
                        ],
                        (t) => lerp(0.014, 0.006, t),
                        '#4a3a48',
                        { sides: 4, steps: 3, dip: { stuff: 'plain' } },
                    )
                }
            })
            bucket(mold, -W + 0.3, 0, D + 0.42, 0.3, '#a8744a', '#c9a04c')
            lantern(site, 0.75, front - 0.2, D + 0.06, 1, WARM[0], 5, 1.1)
            // A horseshoe nail's worth of luck: an old hoop over the door.
            block(site, 0, -1.45, 0.5)
            block(site, -1.4, -1.45, 0.5)
            block(site, 1.4, -1.45, 0.5)
            block(site, W, -0.4, 0.5)
            block(site, -W, -0.4, 0.5)
            block(site, W, 0.8, 0.35)
            block(site, -W, 0.8, 0.35)

            if (level >= 2) {
                bale(site, W - 0.5, 0, -0.75, 0.2)
                bale(site, W - 0.52, 0.4, -0.78, -0.15)
                bale(site, W + 0.65, 0, 0.5, 1.2)
                bunting(mold, [-W, front - 0.12, D + 0.15], [W, front - 0.1, D + 0.15], 0.22, 14, FLAGS)
                // A weather hare on the ridge.
                const p = new Vector3()
                slope(1)(0.86, 0, p)
                mold.at(
                    p.x,
                    p.y + 0.12,
                    0,
                    0.6,
                    () => {
                        const iron = { stuff: 'plain' as const }
                        mold.tube(
                            [
                                [0, 0, 0],
                                [0.02, 0.6, 0],
                            ],
                            () => 0.022,
                            '#4a3a48',
                            { sides: 5, steps: 2, dip: iron },
                        )
                        mold.plank([-0.3, 0.4, 0], [0.3, 0.42, 0], 0.03, 0.03, '#4a3a48', { dip: iron })
                        mold.rock(0, 0.72, 0, 0.21, 0.1, 0.035, '#c98a3a', { square: 0, res: 3, turn: 0, dip: iron })
                        mold.rock(0.23, 0.82, 0, 0.075, 0.065, 0.03, '#c98a3a', { square: 0, turn: 0, dip: iron })
                        mold.tube(
                            [
                                [0.2, 0.86, 0],
                                [0.12, 0.98, 0],
                                [0.02, 1.02, 0],
                            ],
                            (t) => lerp(0.02, 0.012, t),
                            '#c98a3a',
                            { sides: 4, dip: iron },
                        )
                        mold.tube(
                            [
                                [-0.14, 0.68, 0],
                                [-0.26, 0.62, 0],
                                [-0.36, 0.66, 0],
                            ],
                            () => 0.02,
                            '#c98a3a',
                            { sides: 4, dip: iron },
                        )
                        mold.tube(
                            [
                                [0.14, 0.66, 0],
                                [0.24, 0.6, 0],
                                [0.34, 0.64, 0],
                            ],
                            () => 0.018,
                            '#c98a3a',
                            { sides: 4, dip: iron },
                        )
                    },
                    0,
                    -0.08,
                )
            }
            if (level >= 3) {
                // A hayloft door with a hoist, and quilts over the rail.
                mold.at(-0.35, 0, 0, 0, () => {
                    const p = new Vector3()
                    slope(1)(0.42, 0.45, p)
                    const y = p.y
                    for (let i = 0; i < 4; i++) {
                        mold.plank(
                            [-0.33 + i * 0.22, y - 0.25, p.z + 0.42],
                            [-0.33 + i * 0.22, y + 0.42 - Math.abs(i - 1.5) * 0.1, p.z + 0.42],
                            0.2,
                            0.05,
                            '#2f8783',
                            { up: [0, 0, 1], segments: 1 },
                        )
                    }
                    thatch(
                        mold,
                        (u, v, q) => {
                            q.set(
                                lerp(-0.72, 0.72, u),
                                y + 0.72 - (Math.abs(u - 0.5) * 2) ** 1.7 * 0.75 - v * 0.1,
                                lerp(p.z - 0.55, p.z + 0.68, v),
                            )
                        },
                        { courses: 3, columns: 16, size: [1.5, 1.2], age: 0.2, lift: 0.08 },
                    )
                    mold.plank([0, y + 0.52, p.z + 0.2], [0, y + 0.55, p.z + 1.05], 0.09, 0.09, TIMBER)
                    rope(mold, [0, y + 0.5, p.z + 0.98], [0.02, 1.2, p.z + 1], 0, 0.016)
                })
                const quilts = ['#d9503a', '#f0b540', '#3f9a93', '#8d5a9c', '#f3e2bd']
                for (const [px, w] of [
                    [-1.55, 0.5],
                    [1.25, 0.42],
                ]) {
                    mold.sheet(
                        5,
                        5,
                        (u, v, p) => {
                            p.set(
                                px + (u - 0.5) * w * 2,
                                front + 0.13 - v * 0.75 + 0.02 * Math.sin(u * 9),
                                D + 0.13 + 0.03 * Math.sin(u * 14) + 0.02 * v,
                            )
                        },
                        (u, v) => ink(quilts[(Math.round(u * 5) * 2 + Math.round(v * 5) * 3) % 5]),
                        { stuff: 'cloth', sway: 0.1 },
                        [w * 2, 0.75],
                    )
                }
                mold.rock(-0.5, 0.33, 0.25, 0.34, 0.12, 0.26, '#8d5a9c', {
                    square: 0.4,
                    res: 4,
                    dip: { stuff: 'cloth' },
                })
                mold.rock(0.3, 0.33, 0.1, 0.3, 0.11, 0.25, '#e0893c', { square: 0.4, res: 4, dip: { stuff: 'cloth' } })
                lantern(site, -1, front - 0.2, D + 0.06, 0.9, WARM[2], 4.5, 0.9)
            }
            if (level >= 1) {
                buildToy(site)
            }
        })
    })
}

/** The bathhouse: a tub under a hat, then a proper little wash-house. Not there at level 0. Front is local +z. */
export function buildBathhouse(site: Site, level: number): void {
    if (level <= 0) {
        return
    }
    const { mold } = site
    const { rng } = mold
    const { x, z, turn } = SITE.bathhouse
    const ground = heightAt(x, z)
    mold.at(x, ground, z, turn, () => {
        // Duckboards.
        for (let i = 0; i < 9; i++) {
            const pz = -0.9 + i * 0.27
            mold.plank(
                [-1.25 + rng.bell() * 0.08, 0.05, pz],
                [1.25 + rng.bell() * 0.08, 0.05, pz],
                0.235,
                0.06,
                rng.pick(WOOD),
            )
        }
        // The tub: staves, hoops, and water that steams.
        const tub = (tx: number, tz: number, r: number): void => {
            mold.at(tx, 0.08, tz, 0, () => {
                mold.pot(
                    [
                        [r * 0.9, 0],
                        [r, 0.3],
                        [r * 1.04, 0.62],
                        [r * 0.93, 0.63],
                        [r * 0.9, 0.5],
                    ],
                    20,
                    (u) => ink(Math.floor(u * 20) % 2 ? '#bb8452' : '#a56f43'),
                    { wobble: 0.03, dip: { stuff: 'wood' }, size: [0.7, 6] },
                )
                for (const h of [0.14, 0.48]) {
                    mold.pot(
                        [
                            [r * (0.94 + h * 0.18), h - 0.035],
                            [r * (0.96 + h * 0.18), h + 0.035],
                        ],
                        20,
                        '#c07a3a',
                        { wobble: 0.03 },
                    )
                }
                mold.pot(
                    [
                        [r * 0.94, 0.53],
                        [r * 0.5, 0.54],
                        [0, 0.545],
                    ],
                    16,
                    '#4fb0a8',
                    { wobble: 0.03 },
                )
                mold.small(() => {
                    for (let i = 0; i < 10; i++) {
                        const a = rng.next() * 6.28
                        mold.rock(
                            Math.cos(a) * r * 0.6,
                            0.56,
                            Math.sin(a) * r * 0.6,
                            rng.range(0.05, 0.12),
                            0.05,
                            rng.range(0.05, 0.11),
                            '#f4fbf6',
                            { square: 0, dip: { stuff: 'plain' } },
                        )
                    }
                })
            })
            const p = mold.spot(tx, 0.8, tz)
            site.smoke.push([p.x, p.y, p.z, 1])
            block(site, tx, tz, r)
        }
        tub(level >= 2 ? -0.2 : 0, 0.1, 0.72)
        const posts: P3[] = [
            [-1.15, 0, -0.95],
            [1.15, 0, -0.95],
            [-1.15, 0, 1],
            [1.15, 0, 1],
        ]
        for (const [px, , pz] of posts) {
            const h = pz > 0 ? 1.95 : 1.65
            mold.tube(
                [
                    [px, -0.1, pz],
                    [px + rng.bell() * 0.08, h / 2, pz],
                    [px * 0.96, h, pz],
                ],
                (t) => lerp(0.085, 0.065, t),
                '#7c5238',
                { sides: 6, steps: 4, knob: 0.25 },
            )
        }
        mold.plank([-1.35, 1.95, 1], [1.35, 1.97, 1], 0.12, 0.13, TIMBER, { segments: 3, sag: 0.03 })
        mold.plank([-1.3, 1.65, -0.95], [1.3, 1.65, -0.95], 0.12, 0.12, TIMBER)
        const top = level >= 2 ? 2.75 : 2.55
        const slope = (side: number) => (u: number, v: number, p: Vector3) => {
            const low = side > 0 ? 1.86 : 1.55
            p.set(
                lerp(-1.6, 1.6, u),
                lerp(top - 0.12 * Math.sin(u * 3.14), low, v) + 0.09 * Math.sin(v * 3.14),
                side * lerp(0, 1.35, v),
            )
        }
        for (const side of [1, -1]) {
            if (level >= 3) {
                // Fish-scale shingles in three glazes.
                const glaze = ['#2f8783', '#3f9a93', '#246a72', '#5fb3a0']
                for (let r = 0; r < 7; r++) {
                    const n = 14
                    for (let i = 0; i < n; i++) {
                        const p = new Vector3()
                        const q = new Vector3()
                        const u = (i + (r % 2) * 0.5) / n
                        slope(side)(u, r / 7, p)
                        slope(side)(u, Math.min(1.05, (r + 1.45) / 7), q)
                        mold.plank([p.x, p.y + 0.03, p.z], [q.x, q.y + 0.09, q.z], 0.235, 0.03, rng.pick(glaze), {
                            segments: 1,
                            openEnds: true,
                            rough: 0.6,
                            dip: { stuff: 'plaster' },
                        })
                    }
                }
            } else {
                thatch(mold, slope(side), { courses: 4, columns: 26, size: [3.2, 1.6], age: 0.3 })
            }
        }
        const ridge: P3[] = [0, 0.33, 0.66, 1].map((u): P3 => [
            lerp(-1.62, 1.62, u),
            top + 0.08 - 0.12 * Math.sin(u * 3.14),
            0,
        ])
        mold.tube(ridge, () => 0.13, level >= 3 ? '#e0893c' : '#cf9c44', {
            sides: 7,
            steps: 9,
            knob: 0.15,
            dip: { stuff: level >= 3 ? 'plaster' : 'straw' },
        })
        lantern(site, 0.85, 1.85, 1.02, 0.85, WARM[0], 4, 1)
        // Towels and a scrubbing brush the size of a broom.
        rope(mold, [-1.12, 1.45, 1], [-1.12, 1.35, -0.9], 0.1, 0.014)
        for (const [pz, color] of [
            [0.45, '#f3e2bd'],
            [-0.15, '#e88f6a'],
        ] as const) {
            mold.sheet(
                3,
                4,
                (u, v, p) => {
                    p.set(-1.13 + 0.03 * Math.sin(u * 7 + v * 3), 1.38 - v * 0.62, pz + (u - 0.5) * 0.42)
                },
                color,
                { stuff: 'cloth', sway: 0.12 },
                [0.42, 0.62],
            )
        }
        bucket(mold, 1.35, 0, 0.75, 0.2, '#a8744a', null)
        if (level >= 2) {
            // Three walls and a stove.
            for (let i = 0; i < 9; i++) {
                const px = lerp(-1.12, 1.12, (i + 0.5) / 9)
                mold.plank(
                    [px, 0, -1],
                    [px, 1.68 + rng.bell() * 0.03, -1],
                    0.26,
                    0.05,
                    rng.pick(['#e9d3a4', '#dfc592', '#f1dfb6']),
                    { up: [0, 0, 1], segments: 1, dip: { stuff: 'wood' } },
                )
            }
            for (let i = 0; i < 5; i++) {
                const pz = lerp(-0.95, 0.35, (i + 0.5) / 5)
                mold.plank(
                    [1.17, 0, pz],
                    [1.17, 1.72 + i * 0.04, pz],
                    0.27,
                    0.05,
                    rng.pick(['#e9d3a4', '#dfc592', '#f1dfb6']),
                    { up: [1, 0, 0], segments: 1, dip: { stuff: 'wood' } },
                )
            }
            mold.at(0.82, 0.08, -0.55, 0, () => {
                mold.pot(
                    [
                        [0.2, 0],
                        [0.25, 0.25],
                        [0.26, 0.5],
                        [0.2, 0.72],
                        [0.09, 0.82],
                        [0.07, 0.9],
                    ],
                    12,
                    '#d9793f',
                    { wobble: 0.05, steps: 9 },
                )
                mold.tube(
                    [
                        [0, 0.85, 0],
                        [0.02, 1.6, 0],
                        [0, 2.9, -0.02],
                    ],
                    () => 0.07,
                    '#a3583a',
                    { sides: 7, steps: 5, knob: 0.12, dip: { stuff: 'plain' } },
                )
                mold.pot(
                    [
                        [0.13, 2.86],
                        [0.15, 2.95],
                        [0.02, 3.06],
                    ],
                    8,
                    '#c76c3e',
                )
                mold.at(0, 0.28, 0.24, 0, () =>
                    mold.rock(0, 0, 0, 0.09, 0.09, 0.03, '#ff9a3c', { square: 0.2, dip: { stuff: 'glow', extra: 2 } }),
                )
                const p = mold.spot(0, 3.1, 0)
                site.smoke.push([p.x, p.y, p.z, 0])
                block(site, 0, 0, 0.35)
            })
        }
        if (level >= 3) {
            bunting(mold, [-1.15, 1.85, 1.08], [1.15, 1.87, 1.08], 0.2, 9, FLAGS)
            tub(1.95, 1.15, 0.42)
            bench(site, -1.95, 0, 0.4, 1.57, 1.3)
        }
        buildWashing(site)
    })
}
