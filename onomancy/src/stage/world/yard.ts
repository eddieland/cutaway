import { BufferAttribute, BufferGeometry, Vector3 } from 'three'

import { clamp01, lerp, smoothstep } from '../core/rng.ts'
import type { Site } from './kit.ts'
import {
    FLAGS,
    ROPE,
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
} from './kit.ts'
import type { Mold, P3 } from './mold.ts'
import { ink, noise2 } from './mold.ts'
import type { TreeSpec } from './plants.ts'
import { LEAF, growBush, growTree } from './plants.ts'
import { buildHammock } from './soft.ts'
import { PLACES, SITE, STREAM, edgeAt, heightAt, pondLevel, pondRadius } from './terrain.ts'

const GREENS = ['#5f9a3e', '#7fb048', '#47803c'] as const

/** A crooked post that has been hit with things. */
function post(site: Site, x: number, z: number, high: number, radius: number, color: string = WOOD[1]): P3 {
    const { mold } = site
    const { rng } = mold
    const y = heightAt(x, z)
    const tx = x + rng.bell() * 0.13
    const tz = z + rng.bell() * 0.13
    mold.tube(
        [
            [x, y - 0.15, z],
            [(x + tx) / 2 + rng.bell() * 0.03, y + high * 0.5, (z + tz) / 2],
            [tx, y + high, tz],
        ],
        (t) => radius * lerp(1.12, 0.86, t),
        color,
        {
            sides: 6,
            steps: 3,
            knob: 0.24,
            cap: 'end',
        },
    )
    return [tx, y + high, tz]
}

/** The fence round the whole ranch: posts at their own angles, rails that miss, gaps where things lean through. */
export function buildFence(site: Site): void {
    const { mold } = site
    const { rng } = mold
    const posts = 58
    let last: P3 | null = null
    for (let i = 0; i <= posts; i++) {
        const a = (i / posts) * 6.28318
        const cx = Math.cos(a)
        const cz = Math.sin(a)
        let r = 13
        while (edgeAt(cx * r, cz * r) < -0.75 && r < 17) {
            r += 0.12
        }
        const x = cx * r
        const z = cz * r
        const skip =
            Math.hypot(x - SITE.gate.x, z - SITE.gate.z) < 1.35 ||
            Math.hypot(x - 14.6, z - 5.2) < 1.3 ||
            Math.hypot(x - SITE.ring.x, z - SITE.ring.z) < 9
        if (skip) {
            last = null
            continue
        }
        const high = rng.range(0.78, 1.02)
        const top = post(site, x, z, high, rng.range(0.06, 0.085), rng.pick(WOOD))
        if (last) {
            for (const h of [0.36, 0.76]) {
                if (rng.chance(0.07)) {
                    continue
                }
                const drop = rng.chance(0.09) ? 0.3 : 0
                const from: P3 = [last[0], last[1] - high * (1 - h) + rng.bell() * 0.05, last[2]]
                const to: P3 = [top[0], top[1] - high * (1 - h) + rng.bell() * 0.05 - drop, top[2]]
                mold.plank(from, to, 0.05, 0.11, rng.pick(WOOD), { rough: 1.6, segments: 2, up: [0, 1, 0] })
            }
        }
        last = top
    }
}

/** Fence along two curves of the way out, a crooked arch with a sign, and a post with three opinions. */
export function buildGate(site: Site): void {
    const { mold } = site
    const { rng } = mold
    const { x, z, turn } = SITE.gate
    const y = heightAt(x, z)
    mold.at(x, y, z, turn, () => {
        for (const side of [-1, 1]) {
            mold.tube(
                [
                    [side * 1.05, -0.2, 0],
                    [side * 1.12, 1, 0.03],
                    [side * 0.98, 2.15, 0],
                    [side * 0.9, 2.45, 0],
                ],
                (t) => lerp(0.15, 0.1, t),
                '#7c5238',
                { sides: 8, steps: 7, knob: 0.26, cap: 'end' },
            )
            mold.rock(side * 1.1, 0.02, 0.05, 0.3, 0.17, 0.27, rng.pick(STONE), { moss: 0.8, res: 3 })
            mold.rock(side * 1.38, -0.02, 0.12, 0.17, 0.12, 0.18, rng.pick(STONE), { moss: 0.6 })
            // Leaves of the gate, left open.
            mold.at(side * 1.02, 0, 0.06, side * -1.2, () => {
                for (let i = 0; i < 5; i++) {
                    const px = -side * (0.1 + i * 0.19)
                    mold.plank(
                        [px, 0.12, 0],
                        [px, 0.86 + 0.16 * Math.sin((i / 4) * 3.14), 0],
                        0.12,
                        0.045,
                        WOOD[(i * 3) % 4],
                        { up: [0, 0, 1], segments: 1, rough: 1.4 },
                    )
                }
                mold.plank([0, 0.3, 0.05], [-side * 0.95, 0.28, 0.05], 0.09, 0.045, TIMBER, { up: [0, 0, 1] })
                mold.plank([0, 0.72, 0.05], [-side * 0.95, 0.74, 0.05], 0.09, 0.045, TIMBER, { up: [0, 0, 1] })
            })
        }
        mold.tube(
            [
                [-1.3, 2.28, 0],
                [-0.5, 2.5, 0.02],
                [0.4, 2.56, 0],
                [1.35, 2.35, 0.02],
            ],
            (t) => 0.1 + 0.02 * Math.sin(t * 9),
            '#8a5d40',
            { sides: 7, steps: 8, knob: 0.26, cap: 'both' },
        )
        // The sign: no letters, a footprint.
        for (const px of [-0.42, 0.42]) {
            rope(mold, [px, 2.5, 0.02], [px * 1.05, 2.18, 0.03], 0, 0.014)
        }
        mold.plank([-0.62, 2.02, 0.03], [0.62, 1.98, 0.03], 0.36, 0.06, '#c08a55', {
            up: [0, 0, 1],
            segments: 3,
            rough: 1.3,
        })
        mold.small(() => {
            mold.rock(0, 1.96, 0.075, 0.1, 0.075, 0.02, '#5b3526', { square: 0.1, dip: { stuff: 'plain' }, turn: 0 })
            for (const o of [-0.11, -0.04, 0.04, 0.11]) {
                mold.rock(o, 2.075 - Math.abs(o) * 0.3, 0.075, 0.026, 0.035, 0.015, '#5b3526', {
                    square: 0,
                    res: 1,
                    dip: { stuff: 'plain' },
                    turn: 0,
                })
            }
        })
        lantern(site, 0.98, 2.28, 0.14, 0.9, WARM[1], 4.4, 1)
        block(site, -1.1, 0, 0.35)
        block(site, 1.1, 0, 0.35)
    })
    const sx = x + 1.95
    const sz = z - 1.3
    const top = post(site, sx, sz, 1.95, 0.075, '#8a5d40')
    const boards: [number, number, string][] = [
        [1.62, -0.7, '#d9793f'],
        [1.32, 2.2, '#3f9a93'],
        [1.02, 0.5, '#e6b64e'],
    ]
    for (const [h, a, color] of boards) {
        const l = rng.range(0.55, 0.72)
        const px = lerp(sx, top[0], h / 1.95)
        const pz = lerp(sz, top[2], h / 1.95)
        const dx = Math.cos(a)
        const dz = Math.sin(a)
        const py = heightAt(sx, sz) + h
        mold.plank(
            [px - dx * 0.16, py, pz - dz * 0.16],
            [px + dx * l, py + rng.bell() * 0.08, pz + dz * l],
            0.17,
            0.045,
            color,
            { up: [-dz, 0, dx], segments: 2, rough: 1.3, dip: { stuff: 'wood', fleck: '#a8744a', fleckAmount: 0.5 } },
        )
        mold.plank(
            [px + dx * (l - 0.02), py + 0.09, pz + dz * (l - 0.02)],
            [px + dx * (l + 0.12), py, pz + dz * (l + 0.12)],
            0.1,
            0.045,
            color,
            { up: [-dz, 0, dx], segments: 1, dip: { stuff: 'wood' } },
        )
    }
    site.blocked.push({ x: sx, z: sz, radius: 0.3 })
    cairn(mold, sx + 0.35, heightAt(sx + 0.3, sz + 0.2), sz + 0.25, 0.18, 3)
}

/** The trough: half a tree, hollowed out with an adze. */
export function buildTrough(site: Site): void {
    const { mold } = site
    const { rng } = mold
    const { x, z, turn } = SITE.trough
    mold.at(x, heightAt(x, z), z, turn, () => {
        mold.sheet(
            8,
            12,
            (u, v, p) => {
                const a = lerp(-0.35, Math.PI + 0.35, u)
                const r = 0.34 * (1 + (noise2(u * 5, v * 7) - 0.5) * 0.18)
                p.set((v - 0.5) * 1.9, 0.62 - Math.sin(a) * r, Math.cos(a) * r)
            },
            '#8a5a3a',
            { stuff: 'wood', fleck: '#6d432e' },
            [1, 1.9],
        )
        mold.sheet(
            8,
            12,
            (u, v, p) => {
                const a = lerp(-0.3, Math.PI + 0.3, u)
                p.set((v - 0.5) * 1.76, 0.62 - Math.sin(a) * 0.25, Math.cos(a) * 0.27)
            },
            '#c08a58',
            { stuff: 'wood' },
            [1, 1.9],
        )
        for (const side of [-1, 1]) {
            mold.plank([side * 0.92, 0.33, 0], [side * 0.92, 0.72, 0], 0.62, 0.08, '#b07c4e', {
                up: [1, 0, 0],
                segments: 1,
            })
            for (const o of [-1, 1]) {
                mold.plank([side * 0.68, -0.05, o * 0.42], [side * 0.64, 0.72, -o * 0.16], 0.1, 0.1, '#7c5238')
            }
        }
        // Breakfast.
        mold.sheet(
            8,
            4,
            (u, v, p) => {
                p.set(
                    (u - 0.5) * 1.7,
                    0.6 + 0.08 * noise2(u * 9, v * 5) - 0.05 * (Math.abs(v - 0.5) * 2) ** 2,
                    (v - 0.5) * 0.48,
                )
            },
            '#d8a24a',
            { stuff: 'moss', fleck: '#a8b848', fleckAmount: 0.8 },
        )
        mold.small(() => {
            for (let i = 0; i < 11; i++) {
                mold.rock(
                    rng.bell() * 0.7,
                    0.67,
                    rng.bell() * 0.13,
                    0.065,
                    0.06,
                    0.065,
                    rng.pick(['#e8703a', '#f3d9b0', '#c94f6d', '#9dbb48']),
                    { square: 0.1, dip: { stuff: 'plain' } },
                )
            }
        })
        block(site, -0.55, 0, 0.5)
        block(site, 0.55, 0, 0.5)
        bucket(mold, 1.4, 0, 0.35, 0.28, '#a8744a', '#d8a24a')
        // Turnips somebody has been counting.
        for (const [px, py, pz] of [
            [-1.35, 0.1, 0.3],
            [-1.55, 0.1, 0.1],
            [-1.4, 0.1, 0.02],
            [-1.43, 0.25, 0.14],
        ]) {
            mold.rock(px, py, pz, 0.12, 0.11, 0.12, rng.pick(['#f1dccb', '#e6c4d0']), {
                square: 0,
                dip: { stuff: 'plain', fleck: '#b9527f', fleckAmount: 0.9 },
            })
            mold.small(() =>
                mold.wisps(px, py + 0.09, pz, 6, 0.02, 0.2, GREENS, {
                    lift: 0.75,
                    width: 0.022,
                    dip: { stuff: 'moss', sway: 0.08 },
                }),
            )
        }
    })
}

/** How high the painted bridge stands at `t`, 0 to 1 along it. */
function arch(t: number): number {
    return 0.12 + 0.42 * Math.sin(t * Math.PI)
}

/** The top of something that grows in a row. */
function leafy(
    mold: Mold,
    x: number,
    y: number,
    z: number,
    sizeM: number,
    count: number,
    colors: readonly string[],
): void {
    mold.wisps(x, y, z, count, 0.03, sizeM, colors, {
        lift: 0.62,
        width: sizeM * 0.14,
        droop: 0.4,
        dip: { stuff: 'moss', sway: 0.08 },
    })
}

/** Reeds, stones, lilies and a jetty that will not take two. */
export function buildPond(site: Site, level: number): void {
    const { mold } = site
    const { rng } = mold
    const { x, z } = SITE.pond
    const water = pondLevel(level)
    const shore = (a: number, out: number): [number, number] => {
        const r = pondRadius(a) * out
        return [x + Math.cos(a) * r, z + Math.sin(a) * r]
    }
    // Stones that have slid down to drink. None where the animals come.
    const stones = level > 0 ? 24 : 15
    for (let i = 0; i < stones; i++) {
        const a = (i / stones) * 6.28 + rng.bell() * 0.12
        if (Math.abs(((a - PLACES.pond.heading - 1.2 + 9.42) % 6.28) - 3.14) < 0.5) {
            continue
        }
        const [px, pz] = shore(a, rng.range(0.94, 1.1))
        const size = rng.range(0.12, 0.34)
        mold.rock(
            px,
            heightAt(px, pz) + size * 0.25,
            pz,
            size,
            size * 0.62,
            size * rng.range(0.7, 1),
            rng.pick(STONE),
            { res: size > 0.22 ? 3 : 2, square: 0.3, moss: 0.7, turn: rng.next() * 6 },
        )
    }
    const reeds = level > 0 ? 9 : 4
    for (let i = 0; i < reeds; i++) {
        const a = -2 + i * 0.36 + rng.bell() * 0.1
        const [px, pz] = shore(a, rng.range(0.86, 1))
        const py = Math.max(heightAt(px, pz), water - 0.1)
        mold.plant(px, py, pz, () => {
            mold.wisps(px, py - 0.05, pz, 14, 0.24, 1.05, ['#6f9a48', '#8fae58', '#57803f', '#b5b062'], {
                lift: 0.92,
                width: 0.022,
                droop: 0.12,
                dip: { stuff: 'straw', sway: 0.22 },
            })
            const tails = rng.int(1, 3)
            for (let k = 0; k < tails; k++) {
                const qx = px + rng.bell() * 0.2
                const qz = pz + rng.bell() * 0.2
                const h = rng.range(0.85, 1.25)
                const lean = rng.bell() * 0.12
                const dip = { stuff: 'plain' as const, sway: 0.18 }
                mold.tube(
                    [
                        [qx, py - 0.05, qz],
                        [qx + lean * 0.5, py + h * 0.6, qz],
                        [qx + lean, py + h, qz + lean],
                    ],
                    () => 0.011,
                    '#8a9a4e',
                    { sides: 4, steps: 3, knob: 0, dip },
                )
                mold.tube(
                    [
                        [qx + lean, py + h * 0.98, qz + lean],
                        [qx + lean * 1.05, py + h + 0.09, qz + lean],
                        [qx + lean * 1.1, py + h + 0.18, qz + lean],
                    ],
                    (t) => 0.034 * Math.sin(0.5 + t * 2.2),
                    '#8a4a2c',
                    { sides: 6, steps: 4, knob: 0.05, dip },
                )
            }
        })
    }
    site.blocked.push({ x, z, radius: 2.7, low: true })
    if (level <= 0) {
        // A boot, and a bucket nobody came back for.
        mold.at(
            x - 0.9,
            heightAt(x - 0.9, z + 0.6) + 0.02,
            z + 0.6,
            1,
            () => bucket(mold, 0, 0, 0, 0.22, '#7d6a5c', null),
            1.2,
            0.4,
        )
        return
    }
    // Lilies.
    const pads = level >= 2 ? 22 : 13
    mold.small(() => {
        for (let i = 0; i < pads; i++) {
            const a = 1.2 + rng.next() * 3.4
            const [px, pz] = shore(a, rng.range(0.3, 0.8))
            const r = rng.range(0.12, 0.25)
            const cut = rng.next() * 6.28
            const n = 11
            const points = [px, water + 0.016, pz]
            const uv = [0, 0]
            const index: number[] = []
            for (let k = 0; k <= n; k++) {
                const b = cut + 0.28 + (k / n) * 5.7
                const rr = r * (1 + 0.06 * Math.sin(b * 3 + i))
                points.push(px + Math.cos(b) * rr, water + 0.026 + 0.012 * Math.sin(b * 2 + i), pz + Math.sin(b) * rr)
                uv.push(r, k * 0.1)
                if (k < n) {
                    index.push(0, k + 2, k + 1)
                }
            }
            mold.part(points, index, uv, rng.pick(['#5f9a4a', '#7db055', '#4c8a52', '#93b457']), { stuff: 'plain' })
            if (i % (level >= 2 ? 3 : 5) === 0) {
                const petal = rng.pick(['#ffc9d8', '#fff2e2', '#f79ab8'])
                for (const [count, tilt, l] of [
                    [7, 0.45, 0.12],
                    [5, 1, 0.09],
                ]) {
                    for (let k = 0; k < count; k++) {
                        const b = (k / count) * 6.28 + tilt
                        const c = Math.cos(b)
                        const s = Math.sin(b)
                        const o = Math.cos(tilt) * l
                        const u = Math.sin(tilt) * l
                        const w = l * 0.32
                        mold.part(
                            [
                                px,
                                water + 0.03,
                                pz,
                                px + c * o * 0.6 - s * w,
                                water + 0.03 + u * 0.7,
                                pz + s * o * 0.6 + c * w,
                                px + c * o,
                                water + 0.04 + u,
                                pz + s * o,
                                px + c * o * 0.6 + s * w,
                                water + 0.03 + u * 0.7,
                                pz + s * o * 0.6 - c * w,
                            ],
                            [0, 1, 2, 0, 2, 3],
                            [0, 0, 0, 0, 0, 0, 0, 0],
                            petal,
                        )
                    }
                }
                mold.rock(px, water + 0.06, pz, 0.028, 0.03, 0.028, '#f6b53a', {
                    res: 1,
                    square: 0,
                    dip: { stuff: 'plain' },
                })
            }
        }
    })
    // The jetty, from the near bank.
    const [jx, jz] = shore(2.55, 1.16)
    const aim = Math.atan2(x - jx, z - jz)
    mold.at(jx, 0, jz, aim, () => {
        const y = 0.2
        for (let i = 0; i < 9; i++) {
            const pz = -0.12 + i * 0.2
            mold.plank(
                [-0.36 + rng.bell() * 0.05, y - i * 0.008, pz],
                [0.36 + rng.bell() * 0.05, y + rng.bell() * 0.025 - i * 0.008, pz],
                0.175,
                0.045,
                rng.pick(WOOD),
                { segments: 1, rough: 1.4 },
            )
        }
        for (const side of [-1, 1]) {
            mold.plank([side * 0.26, y - 0.06, -0.15], [side * 0.26, y - 0.12, 1.65], 0.08, 0.08, TIMBER)
            for (const pz of [0.55, 1.58]) {
                mold.tube(
                    [
                        [side * 0.35, -0.7, pz],
                        [side * 0.36, 0, pz],
                        [side * 0.34, y + (pz > 1 ? 0.42 : 0.16), pz],
                    ],
                    () => 0.055,
                    '#7c5238',
                    { sides: 6, steps: 3, knob: 0.25, cap: 'end' },
                )
            }
        }
        rope(mold, [0.34, y + 0.34, 1.58], [0.36, y + 0.1, 0.55], 0.05, 0.016)
        if (level >= 2) {
            // A boat about the size of a good idea.
            mold.at(
                0.95,
                water + 0.02,
                1.2,
                0.35,
                () => {
                    mold.sheet(
                        8,
                        10,
                        (u, v, p) => {
                            const t = v * 2 - 1
                            const beam = 0.33 * (1 - Math.abs(t) ** 2.4) ** 0.6
                            const a = (u - 0.5) * 2.9
                            p.set(Math.sin(a) * beam, 0.2 - Math.cos(a) * 0.22 + 0.13 * t * t, t * 0.78)
                        },
                        (u) =>
                            ink(
                                Math.abs(u - 0.5) > 0.42 ? '#f3e2bd' : Math.abs(u - 0.5) > 0.24 ? '#d9503a' : '#a8412f',
                            ),
                        { stuff: 'wood' },
                        [1, 1.5],
                    )
                    mold.plank([-0.3, 0.2, 0.05], [0.3, 0.2, 0.05], 0.16, 0.035, WOOD[2], { segments: 1 })
                    mold.plank([-0.08, 0.24, -0.5], [0.32, 0.3, 0.75], 0.035, 0.035, WOOD[2])
                },
                0,
                0.05,
            )
            rope(mold, [0.35, y + 0.3, 1.56], [0.78, water + 0.3, 1.9], 0.06, 0.012)
        }
        lantern(site, -0.34, y + 0.66, 1.52, 0.75, WARM[2], 3.6, 0.9)
        mold.plank([-0.34, y + 0.4, 1.58], [-0.34, y + 0.7, 1.5], 0.035, 0.035, TIMBER)
    })
    if (level >= 2) {
        const [hx, hz] = shore(-0.5, 1.12)
        // A stone frog that spits.
        mold.at(hx, heightAt(hx, hz) + 0.1, hz, -2, () => {
            const dip = { stuff: 'stone' as const }
            mold.rock(0, 0.05, 0, 0.36, 0.14, 0.32, STONE[1], { square: 0.6, moss: 0.8, res: 3 })
            mold.rock(0, 0.33, 0, 0.23, 0.19, 0.26, '#8fa58a', { square: 0.05, res: 4, moss: 0.4, dip })
            for (const side of [-1, 1]) {
                mold.rock(side * 0.12, 0.5, 0.1, 0.075, 0.075, 0.075, '#9db595', { square: 0, dip })
                mold.rock(side * 0.12, 0.52, 0.16, 0.032, 0.036, 0.02, '#3a2c34', {
                    square: 0,
                    res: 1,
                    dip: { stuff: 'plain' },
                })
                mold.rock(side * 0.21, 0.22, 0.08, 0.1, 0.075, 0.16, '#8fa58a', { square: 0, dip })
            }
            mold.tube(
                [
                    [0, 0.35, 0.25],
                    [0, 0.5, 0.55],
                    [0, 0.32, 0.9],
                    [0, -0.1, 1.1],
                ],
                (t) => lerp(0.022, 0.04, t),
                '#d9f2ee',
                { sides: 5, steps: 7, dip: { stuff: 'plain' } },
            )
        })
    }
    if (level >= 3) {
        // An arched bridge over the stream, painted.
        mold.at(10.05, 0, 1.15, 0.15, () => {
            for (let i = 0; i < 11; i++) {
                const t = (i + 0.5) / 11
                const px = lerp(-1.25, 1.25, t)
                mold.at(
                    px,
                    arch(t),
                    0,
                    0,
                    () => mold.plank([0, 0, -0.42], [0, 0, 0.42], 0.23, 0.05, rng.pick(WOOD), { segments: 1 }),
                    0,
                    0.42 * Math.cos(t * Math.PI) * 1.1,
                )
            }
            for (const side of [-1, 1]) {
                const rail: P3[] = [0, 0.25, 0.5, 0.75, 1].map((t): P3 => [
                    lerp(-1.3, 1.3, t),
                    arch(t) + 0.5,
                    side * 0.42,
                ])
                mold.tube(rail, () => 0.045, '#d9503a', { sides: 6, steps: 9, dip: { stuff: 'wood' } })
                for (const t of [0.04, 0.35, 0.65, 0.96]) {
                    const px = lerp(-1.25, 1.25, t)
                    mold.plank(
                        [px, arch(t) - 0.1, side * 0.42],
                        [px, arch(t) + 0.56, side * 0.42],
                        0.075,
                        0.075,
                        '#c4442f',
                    )
                }
            }
        })
        // Lights that float.
        for (const [a, o] of [
            [2, 0.45],
            [3.6, 0.5],
            [0.4, 0.55],
            [5, 0.35],
        ]) {
            const [px, pz] = shore(a, o)
            mold.at(px, 0, pz, 0, () => {
                mold.pot(
                    [
                        [0.13, water + 0.005],
                        [0.12, water + 0.035],
                        [0, water + 0.04],
                    ],
                    7,
                    '#8a5a3a',
                )
                mold.pot(
                    [
                        [0.09, water + 0.03],
                        [0.115, water + 0.13],
                        [0.09, water + 0.24],
                        [0.06, water + 0.24],
                    ],
                    6,
                    '#ffb765',
                    { wobble: 0.06, dip: { stuff: 'glow', extra: 1.6 } },
                )
                lamp(site, 0, water + 0.15, 0, 2.2, 0.6, 0.7)
            })
        }
    }
}

/** Haul: logs, and a sledge to be dragged for no reason but the dragging. */
export function buildHaul(site: Site): void {
    const { mold } = site
    const { rng } = mold
    const { x, z, turn } = SITE.haul
    mold.at(x, heightAt(x, z), z, turn, () => {
        // The pile.
        const spots: [number, number, number][] = [
            [-0.36, 0.22, 0.24],
            [0.12, 0.23, 0.25],
            [0.6, 0.2, 0.21],
            [-0.12, 0.6, 0.22],
            [0.36, 0.6, 0.23],
            [0.12, 0.95, 0.19],
        ]
        for (const [px, py, r] of spots) {
            const l = rng.range(0.85, 1.1)
            const o = rng.bell() * 0.12
            mold.tube(
                [
                    [px - 1.3, py, -l + o],
                    [px - 1.3 + rng.bell() * 0.05, py + 0.02, 0],
                    [px - 1.3, py, l + o],
                ],
                (t) => r * lerp(1.05, 0.93, t),
                rng.pick(['#7a5038', '#8a5d42', '#6d4632']),
                { sides: 9, steps: 4, knob: 0.2, cap: 'both' },
            )
        }
        for (const o of [-0.9, 0.65]) {
            mold.tube(
                [
                    [-1.3 + o, -0.1, 0.5],
                    [-1.3 + o * 1.05, 0.7, 0.5],
                ],
                () => 0.055,
                TIMBER,
                { sides: 5, steps: 2 },
            )
        }
        block(site, -1.2, -0.45, 0.75)
        block(site, -1.2, 0.45, 0.75)
        // The sledge.
        mold.at(0.75, 0, 0.1, 0.25, () => {
            for (const side of [-1, 1]) {
                mold.tube(
                    [
                        [side * 0.42, 0.05, -0.85],
                        [side * 0.42, 0.05, 0.4],
                        [side * 0.42, 0.14, 0.8],
                        [side * 0.42, 0.42, 1.02],
                    ],
                    () => 0.055,
                    '#7c5238',
                    { sides: 6, steps: 7, knob: 0.12 },
                )
                for (const pz of [-0.6, 0.35]) {
                    mold.plank([side * 0.42, 0.05, pz], [side * 0.4, 0.3, pz], 0.08, 0.08, TIMBER)
                }
            }
            for (let i = 0; i < 6; i++) {
                const pz = -0.75 + i * 0.25
                mold.plank(
                    [-0.52 + rng.bell() * 0.05, 0.31, pz],
                    [0.52 + rng.bell() * 0.05, 0.32, pz],
                    0.2,
                    0.05,
                    rng.pick(WOOD),
                    { segments: 1, rough: 1.4 },
                )
            }
            mold.tube(
                [
                    [-0.13, 0.52, -0.95],
                    [-0.12, 0.53, 0],
                    [-0.1, 0.52, 0.72],
                ],
                () => 0.19,
                '#8a5d42',
                { sides: 9, steps: 3, knob: 0.2, cap: 'both' },
            )
            mold.rock(0.3, 0.48, 0.1, 0.17, 0.15, 0.2, STONE[0], { square: 0.4 })
            for (const pz of [-0.45, 0.4]) {
                mold.tube(
                    [
                        [-0.5, 0.33, pz],
                        [-0.32, 0.62, pz],
                        [-0.12, 0.735, pz],
                        [0.12, 0.66, pz],
                        [0.5, 0.34, pz],
                    ],
                    () => 0.02,
                    ROPE,
                    { sides: 4, steps: 8, dip: { stuff: 'cloth' } },
                )
            }
            // The rope, thrown down where the last one stopped.
            const drag: P3[] = [
                [-0.42, 0.38, 1],
                [-0.1, 0.05, 1.35],
                [0.3, 0.04, 1.5],
                [0.2, 0.04, 1.95],
                [-0.25, 0.05, 1.8],
                [-0.1, 0.05, 1.45],
                [0.42, 0.38, 1],
            ]
            mold.tube(drag, () => 0.026, ROPE, { sides: 5, steps: 22, dip: { stuff: 'cloth' } })
            block(site, 0, 0, 0.7)
        })
        // An axe in a block, waiting.
        mold.tube(
            [
                [-0.25, -0.1, -1.2],
                [-0.24, 0.38, -1.22],
            ],
            (t) => lerp(0.24, 0.2, t),
            '#8a5d42',
            { sides: 9, steps: 2, knob: 0.2, cap: 'end' },
        )
        mold.tube(
            [
                [-0.2, 0.42, -1.2],
                [-0.02, 0.62, -1.12],
                [0.22, 0.8, -1.02],
            ],
            () => 0.022,
            '#c99a62',
            { sides: 5, steps: 3 },
        )
        mold.plank([-0.22, 0.36, -1.21], [-0.12, 0.55, -1.16], 0.2, 0.035, '#8d8fb0', {
            segments: 1,
            up: [0.4, 0, -1],
            dip: { stuff: 'plain' },
        })
        block(site, -0.25, -1.2, 0.3)
    })
}

/** Leap: stumps across the stream, each a different height, one of them loose. */
export function buildLeap(site: Site): void {
    const { mold } = site
    const { rng } = mold
    const stumps: [number, number, number, number][] = [
        [9.65, 2.15, 0.24, 0.3],
        [10.5, 2.55, 0.28, 0.42],
        [11.35, 2.75, 0.25, 0.3],
        [10.05, 3.5, 0.26, 0.5],
        [11.05, 3.85, 0.3, 0.34],
        [12.05, 3.65, 0.24, 0.56],
    ]
    for (const [x, z, r, top] of stumps) {
        const y = heightAt(x, z)
        const lean = rng.bell() * 0.09
        mold.tube(
            [
                [x, y - 0.15, z],
                [x + lean * 0.5, lerp(y, top, 0.5), z],
                [x + lean, top, z + lean],
            ],
            (t) => r * (lerp(1, 0.86, t) + 0.35 * (1 - t) ** 4),
            rng.pick(['#7a5038', '#8a5d42']),
            {
                sides: 10,
                steps: 5,
                knob: 0.16,
                cap: 'end',
            },
        )
        mold.rock(x + r, y + 0.03, z + rng.bell() * 0.2, 0.15, 0.09, 0.13, '#7f9d3c', {
            square: 0,
            dip: { stuff: 'moss' },
        })
        site.blocked.push({ x, z, radius: r + 0.05 })
    }
    // A marker post with a ribbon for every height somebody has cleared.
    const top = post(site, 9.05, 4.35, 1.75, 0.06, '#a8744a')
    const y = heightAt(9.05, 4.35)
    ;[0.6, 0.95, 1.25, 1.55].forEach((h, i) => {
        const t = h / 1.75
        const x = lerp(9.05, top[0], t)
        const z = lerp(4.35, top[2], t)
        mold.tube(
            [
                [x - 0.07, y + h, z],
                [x, y + h + 0.01, z + 0.075],
                [x + 0.07, y + h, z],
            ],
            () => 0.022,
            FLAGS[i],
            { sides: 4, steps: 4, dip: { stuff: 'cloth' } },
        )
        mold.sheet(
            1,
            3,
            (u, v, p) => {
                p.set(x + 0.07 + v * 0.26, y + h + (u - 0.5) * 0.06 - v * 0.05, z + 0.05 * Math.sin(v * 5))
            },
            FLAGS[i],
            { stuff: 'cloth', sway: 0.35 },
            [0.06, 0.3],
        )
    })
    // Stones in the stream's bed.
    for (let i = 0; i < 26; i++) {
        const t = rng.next() * (STREAM.length - 1)
        const k = Math.floor(t)
        const x = lerp(STREAM[k][0], STREAM[k + 1][0], t - k) + rng.bell() * 0.75
        const z = lerp(STREAM[k][1], STREAM[k + 1][1], t - k) + rng.bell() * 0.75
        const s = rng.range(0.07, 0.2)
        mold.rock(x, heightAt(x, z) + s * 0.3, z, s, s * 0.7, s * 0.9, rng.pick(STONE), {
            square: 0.2,
            moss: 0.5,
            turn: rng.next() * 6,
        })
    }
}

/** Ponder: a standing stone with something carved on it that is nearly a word, and chimes that nearly play a tune. */
export function buildPonder(site: Site): void {
    const { mold } = site
    const { rng } = mold
    const { x, z, turn } = SITE.ponder
    mold.at(x, heightAt(x, z), z, turn, () => {
        mold.bend(
            (p) => {
                const y = Math.max(0, p.y - heightAt(x, z))
                p.x += 0.07 * y * y * 0.5
                p.z -= 0.05 * y
            },
            () => {
                mold.rock(0, 0.92, 0, 0.47, 1.15, 0.3, '#a99db4', { square: 0.42, res: 7, moss: 0.75, turn: 0.05 })
                // The carving: a spiral that loses its way.
                const coil: P3[] = []
                for (let i = 0; i <= 26; i++) {
                    const t = i / 26
                    const a = t * 13
                    const r = 0.03 + 0.2 * t
                    coil.push([Math.cos(a) * r + 0.02, 1.32 + Math.sin(a) * r, 0.315 - 0.05 * t * t])
                }
                coil.push([0.13, 0.98, 0.29], [-0.05, 0.86, 0.31], [0.1, 0.72, 0.32], [-0.04, 0.58, 0.33])
                mold.small(() =>
                    mold.tube(coil, () => 0.017, '#f1cf7a', {
                        sides: 4,
                        steps: 60,
                        knob: 0.2,
                        dip: { stuff: 'glow', extra: 0.55 },
                    }),
                )
            },
        )
        for (const [px, pz, s] of [
            [0.52, 0.18, 0.24],
            [-0.5, 0.05, 0.28],
            [0.1, 0.42, 0.17],
            [-0.32, 0.4, 0.13],
        ]) {
            mold.rock(px, s * 0.3, pz, s, s * 0.6, s * 0.85, rng.pick(STONE), {
                moss: 0.9,
                square: 0.3,
                turn: rng.next() * 6,
            })
        }
        lamp(site, 0, 1.2, 0.7, 2.4, 0.35, 0.9)
        cairn(mold, 0.95, 0, 0.5, 0.2, 6)
        block(site, 0, 0.05, 0.75)
        // The chimes' frame: two bent poles and a branch.
        const y = 2.15
        mold.tube(
            [
                [-1.55, -0.15, 0.25],
                [-1.62, 1.1, 0.2],
                [-1.35, y + 0.12, 0.2],
            ],
            (t) => lerp(0.07, 0.045, t),
            '#8a5d40',
            { sides: 6, steps: 5, knob: 0.25 },
        )
        mold.tube(
            [
                [-2.6, -0.15, 0.55],
                [-2.55, 1, 0.5],
                [-2.75, y, 0.45],
            ],
            (t) => lerp(0.07, 0.045, t),
            '#7c5238',
            { sides: 6, steps: 5, knob: 0.25 },
        )
        mold.tube(
            [
                [-2.95, y - 0.06, 0.5],
                [-2.1, y + 0.13, 0.32],
                [-1.1, y + 0.08, 0.15],
            ],
            (t) => 0.05 - 0.02 * t,
            '#8a5d40',
            { sides: 6, steps: 5, knob: 0.3 },
        )
        const hung = 7
        for (let i = 0; i < hung; i++) {
            const t = (i + 0.5) / hung
            const px = lerp(-2.65, -1.4, t)
            const pz = lerp(0.42, 0.22, t)
            const l = lerp(0.52, 0.2, t)
            const drop = rng.range(0.16, 0.24)
            const dip = { stuff: 'plain' as const, sway: 0.2 }
            mold.small(() => rope(mold, [px, y + 0.08, pz], [px, y - drop, pz], 0, 0.006, ROPE, 0.12))
            if (i % 3 === 1) {
                mold.at(px, y - drop - 0.21, pz, 0, () =>
                    mold.pot(
                        [
                            [0.12, 0],
                            [0.1, 0.04],
                            [0.09, 0.16],
                            [0.035, 0.21],
                        ],
                        9,
                        '#d89b3a',
                        { dip },
                    ),
                )
                continue
            }
            mold.tube(
                [
                    [px, y - drop, pz],
                    [px + 0.01, y - drop - l / 2, pz],
                    [px, y - drop - l, pz],
                ],
                () => 0.024,
                i % 2 ? '#e0a94a' : '#79b8a8',
                { sides: 6, steps: 2, knob: 0.02, dip },
            )
        }
        block(site, -1.55, 0.22, 0.25)
        block(site, -2.6, 0.5, 0.25)
    })
}

/** Balance: a fallen tree over the ditch, barked by feet. */
export function buildBalance(site: Site): void {
    const { mold } = site
    const { rng } = mold
    const { x, z, turn } = SITE.balance
    mold.at(x, 0, z, turn, () => {
        const y = heightAt(x - 1.7, z + 0.2) + 0.32
        mold.tube(
            [
                [0, y + 0.02, -2],
                [0.04, y + 0.05, -1],
                [-0.03, y - 0.03, 0.1],
                [0.05, y + 0.02, 1.1],
                [0, y + 0.06, 2.1],
            ],
            (t) => lerp(0.19, 0.12, t),
            (t) => ink(t > 0.18 && t < 0.85 ? '#c99c68' : '#7d5438'),
            {
                sides: 9,
                steps: 14,
                knob: 0.15,
                cap: 'both',
            },
        )
        for (const [side, s] of [
            [-1.55, 0.3],
            [1.65, 0.34],
        ]) {
            const ground = heightAt(x + Math.sin(turn) * side, z + Math.cos(turn) * side)
            mold.rock(0.02, ground + 0.07, side, 0.42, s * 0.62, 0.3, rng.pick(STONE), {
                res: 3,
                moss: 0.7,
                square: 0.4,
            })
            mold.rock(0.3, ground + 0.05, side + 0.12, 0.17, 0.15, 0.17, rng.pick(STONE), { moss: 0.6 })
            block(site, 0, side, 0.45)
        }
        block(site, 0, 0, 0.45)
        // Stubs of branches, and a pole with a rag to show the wind.
        for (const [pz, a] of [
            [-0.6, 1.1],
            [0.75, -0.8],
        ]) {
            mold.tube(
                [
                    [0, y, pz],
                    [Math.sin(a) * 0.2, y + 0.1, pz + 0.05],
                    [Math.sin(a) * 0.32, y + 0.24, pz + 0.05],
                ],
                (t) => lerp(0.06, 0.035, t),
                '#7d5438',
                { sides: 6, steps: 3, cap: 'end' },
            )
        }
        const ground = heightAt(x, z + 0.8)
        for (const pz of [-1.95, 2.05]) {
            mold.tube(
                [
                    [0.62, ground - 0.1, pz],
                    [0.66, ground + 0.9, pz],
                    [0.6, ground + 1.75, pz],
                ],
                (t) => lerp(0.045, 0.03, t),
                '#a8744a',
                { sides: 5, steps: 3 },
            )
            mold.sheet(
                4,
                2,
                (u, v, p) => {
                    p.set(
                        0.62 + u * 0.55,
                        ground + 1.7 - v * 0.24 * (1 - u * 0.75) - u * 0.12,
                        pz + 0.06 * Math.sin(u * 7),
                    )
                },
                pz < 0 ? '#3f9a93' : '#e0893c',
                { stuff: 'cloth', sway: 0.5 },
                [0.24, 0.5],
            )
        }
    })
}

/** Brace: a wall of old boards that has been about to fall for years. Push back. */
export function buildBrace(site: Site): void {
    const { mold } = site
    const { rng } = mold
    const { x, z, turn } = SITE.brace
    mold.at(x, heightAt(x, z), z, turn, () => {
        const tilt = 0.3
        const at = (h: number): number => h * tilt
        for (let i = 0; i < 9; i++) {
            const px = lerp(-1.25, 1.25, (i + 0.5) / 9)
            const h = rng.range(1.45, 2.05) - (i === 6 ? 0.55 : 0)
            mold.plank(
                [px, -0.1, 0],
                [px + rng.bell() * 0.08, h, at(h)],
                0.265,
                0.065,
                rng.pick([...WOOD, '#7fa39a', '#c9785a']),
                { up: [0, 0, 1], segments: 2, rough: 2 },
            )
        }
        for (const h of [0.45, 1.25]) {
            mold.plank([-1.4, h, at(h) - 0.08], [1.4, h + 0.06, at(h) - 0.08], 0.13, 0.09, TIMBER, {
                up: [0, 0, 1],
                segments: 3,
                rough: 1.5,
            })
        }
        // Props behind, and stones to hold the props.
        for (const px of [-0.85, 0.9]) {
            mold.tube(
                [
                    [px * 1.15, -0.1, 1.5],
                    [px * 1.05, 0.65, 0.95],
                    [px, 1.42, 0.42],
                ],
                () => 0.065,
                '#8a5d40',
                { sides: 6, steps: 4, knob: 0.25 },
            )
            mold.rock(px * 1.2, 0.08, 1.58, 0.24, 0.17, 0.2, rng.pick(STONE), { moss: 0.5, res: 3 })
        }
        // Streamers to show which way it is blowing.
        FLAGS.forEach((color, i) => {
            const px = lerp(-1.1, 1.1, i / 4)
            const h = rng.range(1.65, 1.95)
            mold.sheet(
                1,
                5,
                (u, v, p) => {
                    p.set(
                        px + (u - 0.5) * 0.075 + v * 0.1,
                        h - v * 0.6 + 0.03 * Math.sin(v * 7 + i),
                        at(h) - 0.09 - v * 0.09,
                    )
                },
                color,
                { stuff: 'cloth', sway: 0.7 },
                [0.075, 0.6],
            )
        })
        // Two worn patches at shoulder height.
        mold.small(() => {
            mold.rock(-0.35, 0.8, at(0.8) - 0.06, 0.3, 0.2, 0.03, '#d9b483', {
                square: 0.1,
                res: 3,
                turn: 0,
                dip: { stuff: 'wood' },
            })
        })
        block(site, -0.9, 0.35, 0.65)
        block(site, 0, 0.35, 0.65)
        block(site, 0.9, 0.35, 0.65)
    })
    cairn(mold, x - 1.9, heightAt(x - 1.9, z + 0.6), z + 0.6, 0.24, 3)
}

/** Where the old ones rest: trees, lanterns in them, somewhere to sit. */
export function buildOrchard(site: Site, level: number): void {
    const { mold, foliage } = site
    const { rng } = mold
    const { x, z } = SITE.orchard
    const trees: TreeSpec[] = [{ kind: 'fruit', x: x + 1.6, z: z + 0.5, heightM: 3.7, lean: [-0.8, -0.35], hue: 0.4 }]
    if (level >= 1) {
        trees.push(
            { kind: 'fruit', x: x - 1.75, z: z + 1.75, heightM: 3.1, lean: [0.35, -0.5], hue: 0.7 },
            { kind: 'fruit', x: x + 1.3, z: z - 2.35, heightM: 2.9, lean: [-0.35, 0.4], hue: 0.2 },
        )
    }
    if (level >= 2) {
        trees.push(
            { kind: 'fruit', x: x + 0.3, z: z + 3, heightM: 2.9, lean: [-0.1, -0.4], hue: 0.85 },
            { kind: 'fruit', x: x + 3.4, z: z - 1.6, heightM: 2.7, lean: [-0.3, 0.1], hue: 0.55 },
        )
    }
    const trunks = trees.map((tree) => {
        site.blocked.push({ x: tree.x, z: tree.z, radius: 0.45 })
        return growTree(mold, foliage, tree)
    })
    if (level <= 0) {
        // Stumps where the others were.
        for (const [px, pz, r] of [
            [x - 1.75, z + 1.75, 0.26],
            [x + 1.3, z - 2.35, 0.22],
        ]) {
            const y = heightAt(px, pz)
            mold.tube(
                [
                    [px, y - 0.1, pz],
                    [px, y + 0.3, pz],
                ],
                (t) => r * lerp(1.3, 1, t),
                '#7a5038',
                { sides: 9, steps: 2, knob: 0.2, cap: 'end' },
            )
            site.blocked.push({ x: px, z: pz, radius: 0.35 })
        }
    }
    bench(site, x + 0.35, heightAt(x + 0.35, z + 1.05), z + 1.05, -2.6, 1.4)
    // Under the big tree, a ring of stones and a lamp that is never quite out.
    const y = heightAt(x - 0.3, z - 0.3)
    mold.at(x + 0.55, y, z - 0.75, 0, () => {
        for (let i = 0; i < 7; i++) {
            const a = (i / 7) * 6.28
            mold.rock(Math.cos(a) * 0.26, 0.05, Math.sin(a) * 0.26, 0.1, 0.09, 0.1, rng.pick(STONE), {
                square: 0.3,
                moss: 0.3,
                turn: a,
            })
        }
        for (let i = 0; i < 4; i++) {
            const a = i * 1.6
            mold.tube(
                [
                    [Math.cos(a) * 0.17, 0.03, Math.sin(a) * 0.17],
                    [0, 0.2, 0],
                ],
                () => 0.026,
                '#4d3230',
                { sides: 5, steps: 2 },
            )
        }
        for (let i = 0; i < 7; i++) {
            // Tongues of flame, curling the same way.
            const a = i * 0.9
            const h = i === 0 ? 0.42 : rng.range(0.18, 0.33)
            const out = i === 0 ? 0 : 0.075
            mold.sheet(
                2,
                4,
                (u, v, p) => {
                    const w = (u - 0.5) * 0.17 * Math.sin(Math.PI * (0.18 + 0.82 * v))
                    const curl = 0.05 * Math.sin(v * 5 + i)
                    p.set(
                        Math.cos(a) * (out * (1 - v * 0.7) + curl) - Math.sin(a) * w,
                        0.05 + v * h,
                        Math.sin(a) * (out * (1 - v * 0.7) + curl) + Math.cos(a) * w,
                    )
                },
                i % 3 === 0 ? '#ffc65a' : i % 3 === 1 ? '#ff8a2e' : '#f2602a',
                { stuff: 'glow', extra: 2, sway: 0.12 },
            )
        }
        lamp(site, 0, 0.35, 0, 3.8, 0.9, 1.2)
        block(site, 0, 0, 0.35)
    })
    const hang = (px: number, pz: number, py: number, s: number): void => {
        rope(mold, [px, py + 0.55, pz], [px, py, pz], 0, 0.007, '#7a5236')
        lantern(site, px, py, pz, s, rng.pick(WARM), 3.6, 0.8)
    }
    hang(x + 0.55, z + 0.05, 1.95, 0.85)
    if (level >= 1) {
        hang(x - 1.05, z + 1.3, 1.75, 0.7)
        hang(x + 0.95, z - 1.65, 1.7, 0.75)
    }
    if (level >= 2) {
        // A swing, for whoever still fits.
        const sx = x - 1.35
        const sz = z + 0.75
        rope(mold, [sx, 2.2, sz], [sx - 0.02, 0.62, sz - 0.05], 0, 0.014, ROPE, 0.06)
        rope(mold, [sx + 0.4, 2.2, sz + 0.25], [sx + 0.42, 0.62, sz + 0.22], 0, 0.014, ROPE, 0.06)
        mold.plank([sx - 0.1, 0.6, sz - 0.1], [sx + 0.52, 0.61, sz + 0.28], 0.2, 0.045, '#c4532d', {
            segments: 1,
            dip: { stuff: 'wood', sway: 0.06 },
        })
        bench(site, x - 0.75, heightAt(x - 0.75, z - 1.2), z - 1.2, 0.8, 1.2)
        // Baskets.
        mold.at(x + 2.2, heightAt(x + 2.2, z - 0.7), z - 0.7, 0, () => {
            mold.pot(
                [
                    [0.16, 0],
                    [0.24, 0.14],
                    [0.26, 0.26],
                    [0.23, 0.25],
                    [0.2, 0.16],
                ],
                11,
                '#c99a5a',
                { dip: { stuff: 'straw' }, size: [1.4, 0.4] },
            )
            for (let i = 0; i < 9; i++) {
                mold.rock(
                    rng.bell() * 0.13,
                    0.24 + rng.next() * 0.06,
                    rng.bell() * 0.13,
                    0.065,
                    0.06,
                    0.065,
                    rng.pick(['#d9402f', '#e8702f', '#d8b43a']),
                    { square: 0, dip: { stuff: 'plain' } },
                )
            }
        })
        for (const tree of trees) {
            const p = new Vector3()
            const d = new Vector3()
            for (let i = 0; i < 9; i++) {
                const a = rng.next() * 6.28
                const r = tree.heightM * 0.36
                p.set(
                    tree.x + (tree.lean?.[0] ?? 0) + Math.cos(a) * r,
                    tree.heightM * rng.range(0.55, 0.8),
                    tree.z + (tree.lean?.[1] ?? 0) + Math.sin(a) * r,
                )
                d.set(Math.cos(a), -0.3, Math.sin(a))
                foliage.tuft(p, d, 0.12, rng.next(), 0.7, LEAF.berry)
            }
        }
    }
    if (level >= 3) {
        // Two straw hives, and a table laid for guests who are not early.
        for (const [px, pz] of [
            [x + 3, z + 1.6],
            [x + 2.5, z + 2.3],
        ]) {
            mold.at(px, heightAt(px, pz), pz, 0, () => {
                for (const [ox, oz] of [
                    [-0.18, -0.15],
                    [0.18, -0.15],
                    [0, 0.2],
                ]) {
                    mold.plank([ox, -0.05, oz], [ox * 0.9, 0.4, oz * 0.9], 0.07, 0.07, '#7c5238', { segments: 1 })
                }
                mold.rock(0, 0.43, 0, 0.32, 0.04, 0.3, WOOD[2], { square: 0.8, dip: { stuff: 'wood' } })
                mold.pot(
                    Array.from({ length: 13 }, (_, i): [number, number] => [
                        0.27 * Math.cos((i / 12) * 1.5) ** 0.6 * (1 + (i % 2) * 0.07),
                        0.46 + (i / 12) * 0.46,
                    ]),
                    12,
                    (_, v) => ink(Math.round(v * 12) % 2 ? '#e3b45a' : '#c08c3c'),
                    { dip: { stuff: 'straw' }, size: [1.5, 0.6] },
                )
                mold.rock(0, 0.55, 0.26, 0.05, 0.04, 0.02, '#4a2c22', { square: 0.1, dip: { stuff: 'plain' } })
            })
            site.blocked.push({ x: px, z: pz, radius: 0.35 })
        }
        const lines: [P3, P3][] = [
            [
                [x + 0.9, 2.35, z + 0.1],
                [x - 1.3, 2.05, z + 1.3],
            ],
            [
                [x - 1.3, 2.05, z + 1.3],
                [x + 0.9, 2, z - 1.9],
            ],
        ]
        for (const [a, b] of lines) {
            rope(mold, a, b, 0.4, 0.008, '#7a5236')
            for (let i = 1; i < 7; i++) {
                const t = i / 7
                const px = lerp(a[0], b[0], t)
                const py = lerp(a[1], b[1], t) - 0.4 * 4 * t * (1 - t) * 0.98
                const pz = lerp(a[2], b[2], t)
                mold.at(px, py - 0.07, pz, 0, () =>
                    mold.pot(
                        [
                            [0.02, -0.06],
                            [0.055, 0],
                            [0.02, 0.06],
                        ],
                        6,
                        FLAGS[i % 5],
                        { dip: { stuff: 'glow', extra: 1.4 } },
                    ),
                )
            }
            lamp(site, (a[0] + b[0]) / 2, 1.75, (a[2] + b[2]) / 2, 3.4, 0.7, 0.01)
        }
    }
    if (level >= 2) {
        // Behind the bench, from the big tree to the one at the back.
        buildHammock(site, [trunks[0], trunks[3]])
    }
}

/** A few beds, a wattle fence, and somebody made of straw to argue with the crows. Not there at level 0. */
export function buildGarden(site: Site, level: number): void {
    if (level <= 0) {
        return
    }
    const { mold } = site
    const { rng } = mold
    const { x, z, turn } = SITE.garden
    mold.at(x, heightAt(x, z), z, turn, () => {
        const W = 1.75
        const D = 1.15
        // Wattle: stakes, with withies woven through them.
        const ring: [number, number][] = []
        const n = 22
        for (let i = 0; i <= n; i++) {
            const a = (i / n) * 6.28318 - Math.PI / 2 + 0.24
            const c = Math.cos(a)
            const s = Math.sin(a)
            const k = 1 / (c ** 4 + s ** 4) ** 0.25
            ring.push([c * k * W, -s * k * D])
        }
        // Open at the front, toward the path.
        const gap = (i: number): boolean => ring[i][1] > D * 0.8 && Math.abs(ring[i][0] + 0.45) < 0.42
        for (let i = 0; i < n; i++) {
            const [px, pz] = ring[i]
            if (!gap(i)) {
                mold.plank([px, -0.1, pz], [px + rng.bell() * 0.05, rng.range(0.42, 0.56), pz], 0.045, 0.045, WOOD[3], {
                    segments: 1,
                })
            }
        }
        for (let h = 0; h < 4; h++) {
            let run: P3[] = []
            const flush = (): void => {
                if (run.length > 1) {
                    mold.tube(run, () => 0.026, rng.pick(['#b08a58', '#c49a62', '#96704a']), {
                        sides: 4,
                        steps: (run.length - 1) * 2,
                        knob: 0.2,
                    })
                }
                run = []
            }
            for (let i = 0; i <= n; i++) {
                const stake = ring[i % n]
                const px = stake[0]
                const pz = stake[1]
                if (gap(i % n)) {
                    flush()
                    continue
                }
                const l = Math.hypot(px, pz)
                const weave = ((i + h) % 2 ? 1 : -1) * 0.035
                run.push([px + (px / l) * weave, 0.08 + h * 0.095 + rng.bell() * 0.02, pz + (pz / l) * weave])
            }
            flush()
        }
        // Beds: heaped earth in rows.
        const beds = [-1.05, -0.05, 0.95]
        for (const bx of beds) {
            mold.sheet(
                4,
                8,
                (u, v, p) => {
                    p.set(
                        bx + (u - 0.5) * 0.72,
                        0.15 *
                            Math.sin(u * 3.14) *
                            Math.sin(clamp01(v) * 3.14) ** 0.4 *
                            (0.8 + 0.5 * noise2(v * 8, bx)) -
                            0.01,
                        (v - 0.5) * 1.75,
                    )
                },
                '#6d432c',
                { stuff: 'moss', fleck: '#8a5838' },
            )
        }
        for (let i = 0; i < 5; i++) {
            const pz = -0.68 + i * 0.34
            mold.rock(beds[0] + rng.bell() * 0.05, 0.13, pz, 0.085, 0.08, 0.085, '#f1dccb', {
                square: 0,
                dip: { stuff: 'plain', fleck: '#c0507f', fleckAmount: 1 },
            })
            leafy(mold, beds[0], 0.19, pz, 0.24, 9, GREENS)
            // Cabbages: leaves folded round a secret.
            mold.rock(beds[1], 0.2, pz, 0.12, 0.1, 0.12, '#a9c96a', { square: 0, res: 3, dip: { stuff: 'moss' } })
            leafy(mold, beds[1], 0.12, pz, 0.23, 11, ['#8cb85a', '#6f9f58', '#b6d27a'])
            if (level < 2) {
                leafy(mold, beds[2], 0.1, pz, 0.3, 10, ['#6f9f3e', '#8fbb4a'])
            }
        }
        block(site, 0, 0, 1.35)
        block(site, -1.1, 0, 0.9)
        block(site, 1.1, 0, 0.9)
        if (level >= 2) {
            // Beans on a wigwam of poles.
            for (const pz of [-0.45, 0.4]) {
                const tip: P3 = [beds[2], 1.65, pz]
                for (let i = 0; i < 5; i++) {
                    const a = (i / 5) * 6.28
                    const foot: P3 = [beds[2] + Math.cos(a) * 0.34, 0, pz + Math.sin(a) * 0.34]
                    mold.tube(
                        [
                            foot,
                            [(foot[0] + tip[0]) / 2 + 0.02, 0.85, (foot[2] + tip[2]) / 2],
                            [tip[0] - Math.cos(a) * 0.09, tip[1] + 0.12, tip[2] - Math.sin(a) * 0.09],
                        ],
                        () => 0.018,
                        '#b98a58',
                        { sides: 4, steps: 3 },
                    )
                    for (let k = 0; k < 4; k++) {
                        const t = (k + 0.5) / 4.6
                        mold.small(() =>
                            leafy(
                                mold,
                                lerp(foot[0], tip[0], t),
                                0.1 + t * 1.5,
                                lerp(foot[2], tip[2], t),
                                0.17,
                                6,
                                GREENS,
                            ),
                        )
                        const isRipe = (k + i) % 3 === 0
                        mold.small(() => {
                            if (isRipe) {
                                mold.rock(
                                    lerp(foot[0], tip[0], t) * 1.02,
                                    0.12 + t * 1.5,
                                    lerp(foot[2], tip[2], t) + 0.04,
                                    0.035,
                                    0.035,
                                    0.035,
                                    '#e8553a',
                                    { res: 1, square: 0, dip: { stuff: 'plain' } },
                                )
                            }
                        })
                    }
                }
            }
            // Pumpkins that have climbed out.
            for (const [px, pz, r] of [
                [-0.55, 1.35, 0.2],
                [0.35, 1.4, 0.26],
                [0.78, 1.3, 0.15],
            ]) {
                mold.at(px, 0, pz, rng.next() * 6, () => {
                    mold.sheet(
                        24,
                        7,
                        (u, v, p) => {
                            const a = -u * 6.28318
                            const rib = 1 - 0.1 * Math.abs(Math.cos(a * 4)) ** 4
                            const rr = r * Math.sin(0.1 + v * 2.94) ** 0.65 * rib
                            p.set(
                                Math.cos(a) * rr,
                                r * 0.72 - Math.cos(v * 3.14) * r * 0.68 - (v > 0.95 ? 0.02 : 0),
                                Math.sin(a) * rr,
                            )
                        },
                        (u) => ink(Math.abs(Math.cos(u * 25.13)) > 0.86 ? '#c85f22' : '#ee8a34'),
                        { stuff: 'plain' },
                    )
                    mold.tube(
                        [
                            [0, r * 1.34, 0],
                            [0.02, r * 1.6, 0.01],
                            [0.09, r * 1.75, 0.03],
                        ],
                        (t) => lerp(0.034, 0.02, t),
                        '#6f8a3c',
                        { sides: 5, steps: 3 },
                    )
                })
            }
            // The scarecrow.
            mold.at(0.42, 0, -0.95, 0.15, () => {
                mold.tube(
                    [
                        [0, -0.1, 0],
                        [0.03, 0.8, 0],
                        [0.02, 1.62, 0],
                    ],
                    () => 0.04,
                    '#8a5d40',
                    { sides: 5, steps: 3 },
                )
                mold.plank([-0.62, 1.12, 0], [0.62, 1.22, 0], 0.05, 0.05, '#8a5d40')
                mold.sheet(
                    10,
                    5,
                    (u, v, p) => {
                        const a = u * 6.28
                        const r = lerp(0.15, 0.25, v)
                        p.set(Math.cos(a) * r, 1.24 - v * 0.62 + 0.03 * Math.sin(a * 4) * v, Math.sin(a) * r * 0.62)
                    },
                    (u, v) => ink((Math.round(u * 10) + Math.round(v * 5)) % 3 ? '#4f6fa8' : '#3a5590'),
                    { stuff: 'cloth', sway: 0.04 },
                    [1.2, 0.6],
                )
                for (const side of [-1, 1]) {
                    mold.tube(
                        [
                            [side * 0.12, 1.16, 0],
                            [side * 0.36, 1.18 + side * 0.03, 0],
                            [side * 0.58, 1.17 + side * 0.05, 0],
                        ],
                        (t) => lerp(0.085, 0.1, t),
                        '#4f6fa8',
                        { sides: 7, steps: 4, dip: { stuff: 'cloth' } },
                    )
                    mold.small(() =>
                        mold.wisps(side * 0.62, 1.17 + side * 0.05, 0, 9, 0.03, 0.17, STRAW, {
                            lift: 0.2,
                            width: 0.01,
                        }),
                    )
                }
                mold.rock(0.02, 1.47, 0, 0.16, 0.17, 0.15, '#ecd2a0', { square: 0.1, res: 4, dip: { stuff: 'cloth' } })
                mold.small(() => {
                    for (const side of [-1, 1]) {
                        mold.rock(0.02 + side * 0.06, 1.5, 0.145, 0.022, 0.026, 0.014, '#3a2430', {
                            res: 1,
                            square: 0,
                            dip: { stuff: 'plain' },
                        })
                    }
                    mold.tube(
                        [
                            [-0.05, 1.41, 0.14],
                            [0.03, 1.385, 0.15],
                            [0.1, 1.42, 0.13],
                        ],
                        () => 0.009,
                        '#8a3a30',
                        { sides: 4, steps: 4, dip: { stuff: 'plain' } },
                    )
                    mold.wisps(0.02, 1.3, 0, 14, 0.09, 0.15, STRAW, { lift: 0.1, width: 0.01 })
                })
                mold.at(
                    0.02,
                    1.57,
                    0,
                    0,
                    () =>
                        mold.pot(
                            [
                                [0.3, 0],
                                [0.17, 0.045],
                                [0.15, 0.17],
                                [0.11, 0.27],
                                [0, 0.29],
                            ],
                            11,
                            '#c9973f',
                            { wobble: 0.14, dip: { stuff: 'straw' }, size: [1.2, 0.5] },
                        ),
                    0.12,
                    -0.14,
                )
            })
        }
        if (level >= 3) {
            // Sunflowers along the back, taller than anybody.
            for (let i = 0; i < 6; i++) {
                const px = -1.5 + i * 0.6 + rng.bell() * 0.1
                const pz = -1.38
                const h = rng.range(1.7, 2.3)
                const dip = { stuff: 'plain' as const, sway: 0.1 }
                mold.tube(
                    [
                        [px, -0.05, pz],
                        [px + 0.05, h * 0.5, pz],
                        [px, h, pz + 0.05],
                    ],
                    () => 0.028,
                    '#6f9a42',
                    { sides: 5, steps: 4, dip },
                )
                leafy(mold, px, h * 0.45, pz, 0.36, 6, GREENS)
                leafy(mold, px, h * 0.65, pz, 0.3, 4, GREENS)
                mold.at(
                    px,
                    h,
                    pz + 0.09,
                    rng.bell() * 0.4,
                    () => {
                        for (let k = 0; k < 13; k++) {
                            const a = (k / 13) * 6.28
                            const c = Math.cos(a)
                            const s = Math.sin(a)
                            mold.part(
                                [
                                    c * 0.1 - s * 0.05,
                                    s * 0.1 + c * 0.05,
                                    0.02,
                                    c * 0.1 + s * 0.05,
                                    s * 0.1 - c * 0.05,
                                    0.02,
                                    c * 0.25,
                                    s * 0.25,
                                    0.045,
                                ],
                                [0, 1, 2],
                                [0, 0, 0, 0, 0, 0],
                                rng.pick(['#ffc72e', '#f7b01e']),
                                dip,
                            )
                        }
                        mold.rock(0, 0, 0.02, 0.125, 0.125, 0.04, '#6b3d22', {
                            square: 0,
                            res: 3,
                            dip: { stuff: 'moss', sway: 0.1 },
                        })
                    },
                    -0.25,
                )
            }
            // An arch of roses over the way in.
            mold.tube(
                [
                    [-0.85, 0, D + 0.05],
                    [-0.92, 1, D + 0.05],
                    [-0.45, 1.75, D + 0.05],
                    [0.02, 1, D + 0.05],
                    [-0.05, 0, D + 0.05],
                ],
                () => 0.045,
                '#8a5d40',
                { sides: 5, steps: 12, knob: 0.2 },
            )
            for (let i = 0; i < 46; i++) {
                const a = lerp(0.1, 3.04, rng.next())
                const px = -0.45 - Math.cos(a) * 0.5
                const py = Math.min(1.72, 0.45 + Math.sin(a) * 1.28) * (rng.next() * 0.25 + 0.78)
                mold.small(() => {
                    if (i % 3) {
                        leafy(mold, px, py, D + 0.08 + rng.bell() * 0.08, 0.15, 4, GREENS)
                    } else {
                        mold.rock(
                            px,
                            py,
                            D + 0.14 + rng.bell() * 0.08,
                            0.06,
                            0.055,
                            0.05,
                            rng.pick(['#e8546c', '#f58a92', '#ffd9cf']),
                            { square: 0, dip: { stuff: 'moss' } },
                        )
                    }
                })
            }
        }
    })
}

/** Lamps along the paths. Level 0 is dark but for the house. */
export function buildLanterns(site: Site, level: number): void {
    const { mold } = site
    const poles: [number, number, number][] = []
    if (level >= 1) {
        poles.push([-0.9, 9.3, 1.75], [-5, -6.1, 1.65], [4.5, -5.9, 1.6], [-8.6, 0.4, 1.7])
    }
    if (level >= 2) {
        poles.push([6.9, 0.6, 1.6], [4.6, 7.6, 1.7], [-5.1, 9, 1.65], [-5.3, 13.4, 1.7])
    }
    for (const [x, z, h] of poles) {
        const top = post(site, x, z, h, 0.065, '#7c5238')
        const a = Math.atan2(-z, -x) + mold.rng.bell() * 0.5
        const ex = top[0] + Math.cos(a) * 0.36
        const ez = top[2] + Math.sin(a) * 0.36
        mold.tube(
            [
                [top[0], top[1] - 0.18, top[2]],
                [top[0] + Math.cos(a) * 0.17, top[1] + 0.08, top[2] + Math.sin(a) * 0.17],
                [ex, top[1] - 0.02, ez],
            ],
            (t) => lerp(0.04, 0.022, t),
            '#8a5d40',
            { sides: 5, steps: 4, knob: 0.2 },
        )
        lantern(site, ex, top[1] - 0.08, ez, 1, mold.rng.pick(WARM), 4.6, 1)
        site.blocked.push({ x, z, radius: 0.22 })
        mold.rock(x + 0.1, heightAt(x, z), z + 0.05, 0.16, 0.09, 0.14, mold.rng.pick(STONE), { moss: 0.7 })
    }
    if (level >= 3) {
        // Lights strung from the cottage to the jar's tree and on to a pole by the pond path.
        const spans: [P3, P3][] = [
            [
                [-1.2, 2.35, -8.9],
                [1.75, 2.7, -7.5],
            ],
            [
                [3.6, 2.6, -7.9],
                [4.5, 1.9, -5.95],
            ],
        ]
        for (const [a, b] of spans) {
            rope(mold, a, b, 0.35, 0.01, '#7a5236')
            for (let i = 1; i < 8; i++) {
                const t = i / 8
                mold.at(
                    lerp(a[0], b[0], t),
                    lerp(a[1], b[1], t) - 1.38 * t * (1 - t) - 0.08,
                    lerp(a[2], b[2], t),
                    0,
                    () =>
                        mold.pot(
                            [
                                [0.025, -0.08],
                                [0.07, 0],
                                [0.025, 0.075],
                            ],
                            6,
                            [...WARM, '#ff8a5c', '#9fe0c4'][i % 5],
                            { dip: { stuff: 'glow', extra: 1.5 } },
                        ),
                )
            }
            lamp(site, (a[0] + b[0]) / 2, 2, (a[2] + b[2]) / 2, 4.2, 0.8, 0.01)
        }
    }
}

/** The sparring ring: four leaning posts and more between them, two slack ropes, and grass worn to earth. */
export function buildRing(site: Site, fair: boolean): void {
    const { mold } = site
    const { rng } = mold
    const { x, z, turn } = SITE.ring
    const y = heightAt(x, z)
    const n = 12
    const R = 4.75
    // Open toward the path.
    const open = Math.atan2(PLACES.gate.z + 1 - z, PLACES.gate.x - x)
    const tops: P3[] = []
    for (let i = 0; i <= n; i++) {
        const a = open + 0.2 + (i / n) * (6.28318 - 0.4)
        const px = x + Math.cos(a) * R
        const pz = z + Math.sin(a) * R
        const out = rng.range(0.02, 0.16)
        const h = rng.range(0.92, 1.15)
        const py = heightAt(px, pz)
        const top: P3 = [px + Math.cos(a) * out, py + h, pz + Math.sin(a) * out]
        mold.tube(
            [[px, py - 0.15, pz], [(px + top[0]) / 2, py + h * 0.55, (pz + top[2]) / 2], top],
            (t) => lerp(0.1, 0.078, t),
            rng.pick(WOOD),
            { sides: 7, steps: 3, knob: 0.24, cap: 'end' },
        )
        // Padding, bound on.
        mold.tube(
            [
                [lerp(px, top[0], 0.45), py + h * 0.45, lerp(pz, top[2], 0.45)],
                [lerp(px, top[0], 0.9), py + h * 0.9, lerp(pz, top[2], 0.9)],
            ],
            (t) => 0.125 + 0.02 * Math.sin(t * 9),
            FLAGS[i % 3],
            { sides: 8, steps: 4, knob: 0.14, dip: { stuff: 'cloth' } },
        )
        tops.push([lerp(px, top[0], 0.8), py + h * 0.8, lerp(pz, top[2], 0.8)])
        site.blocked.push({ x: px, z: pz, radius: 0.2 })
    }
    for (let i = 0; i < n; i++) {
        const a = tops[i]
        const b = tops[i + 1]
        rope(mold, a, b, rng.range(0.06, 0.16), 0.034)
        rope(mold, [a[0], a[1] - 0.38, a[2]], [b[0], b[1] - 0.38, b[2]], rng.range(0.06, 0.16), 0.03)
    }
    // Benches for whoever comes, facing in.
    for (const a of [open + 1.7, open + 2.65, open + 3.65, open + 4.6]) {
        const bx = x + Math.cos(a) * 6
        const bz = z + Math.sin(a) * 6
        bench(site, bx, heightAt(bx, bz), bz, Math.atan2(-Math.cos(a), -Math.sin(a)), 1.5)
    }
    // A bell on a bent pole: it has started and stopped everything here.
    const ba = open - 0.62
    mold.at(x + Math.cos(ba) * 5.5, y, z + Math.sin(ba) * 5.5, -ba - 1.57, () => {
        mold.tube(
            [
                [0, -0.15, 0],
                [0.05, 1, 0],
                [0.02, 1.85, 0],
                [0.35, 2.12, 0],
                [0.62, 1.95, 0],
            ],
            (t) => lerp(0.08, 0.045, t),
            '#7c5238',
            { sides: 7, steps: 9, knob: 0.22 },
        )
        rope(mold, [0.62, 1.97, 0], [0.62, 1.82, 0], 0, 0.013)
        mold.at(
            0.62,
            1.55,
            0,
            0,
            () =>
                mold.pot(
                    [
                        [0.2, 0],
                        [0.165, 0.05],
                        [0.13, 0.17],
                        [0.1, 0.25],
                        [0, 0.29],
                    ],
                    13,
                    '#e0a23a',
                    { wobble: 0.03 },
                ),
            0,
            0.08,
        )
        rope(mold, [0.62, 1.6, 0], [0.66, 1.2, 0.02], 0, 0.014, '#c9412f', 0.08)
        block(site, 0, 0, 0.25)
    })
    if (!fair) {
        return
    }
    // The fair comes: tall poles, bunting from each to each, an awning and a drum.
    const poles: P3[] = []
    for (let i = 0; i < 6; i++) {
        const a = turn + (i / 6) * 6.28 + 0.4
        const px = x + Math.cos(a) * 5.55
        const pz = z + Math.sin(a) * 5.55
        const py = heightAt(px, pz)
        const h = rng.range(2.7, 3.1)
        const top: P3 = [px + rng.bell() * 0.12, py + h, pz + rng.bell() * 0.12]
        mold.tube(
            [[px, py - 0.2, pz], [(px + top[0]) / 2 + 0.03, py + h / 2, (pz + top[2]) / 2], top],
            (t) => lerp(0.065, 0.04, t),
            (t) => ink(Math.floor(t * 9) % 2 ? '#f3e2bd' : '#d9503a'),
            { sides: 6, steps: 9, knob: 0.06 },
        )
        mold.sheet(
            4,
            2,
            (u, v, p) => {
                p.set(
                    top[0] + u * 0.62,
                    top[1] + 0.02 - v * 0.34 * (1 - u * 0.8) - u * 0.14,
                    top[2] + 0.05 * Math.sin(u * 7),
                )
            },
            FLAGS[(i + 1) % 5],
            { stuff: 'cloth', sway: 0.5 },
            [0.34, 0.62],
        )
        poles.push(top)
        if (i % 2 === 0) {
            lantern(site, px - Math.cos(a) * 0.22, py + h * 0.66, pz - Math.sin(a) * 0.22, 1.1, rng.pick(WARM), 6, 1.2)
        }
        site.blocked.push({ x: px, z: pz, radius: 0.2 })
    }
    for (let i = 0; i < 6; i++) {
        const a = poles[i]
        const b = poles[(i + 1) % 6]
        bunting(mold, [a[0], a[1] - 0.12, a[2]], [b[0], b[1] - 0.12, b[2]], 0.75, 15, FLAGS)
    }
    const aa = open + 3.14
    mold.at(x + Math.cos(aa) * 6.1, y, z + Math.sin(aa) * 6.1, -aa - 1.57, () => {
        // An awning in stripes for whoever hands out the ribbons.
        for (const px of [-1.05, 1.05]) {
            for (const pz of [-0.45, 0.6]) {
                mold.plank([px, -0.1, pz], [px, pz > 0 ? 1.8 : 2.25, pz], 0.07, 0.07, '#a8744a', { segments: 2 })
            }
        }
        mold.sheet(
            14,
            5,
            (u, v, p) => {
                p.set(
                    (u - 0.5) * 2.5,
                    lerp(2.36, 1.8, v) - 0.12 * Math.sin(v * 3.14) - (v > 0.95 ? 0.16 + 0.06 * Math.cos(u * 44) : 0),
                    lerp(-0.55, 0.85, Math.min(1, v * 1.12)),
                )
            },
            (u) => ink(Math.round(u * 14) % 4 < 2 ? '#d9503a' : '#f7e8c6'),
            { stuff: 'cloth', sway: 0.05 },
            [2.5, 1.5],
        )
        mold.plank([-0.95, 0.72, 0.4], [0.95, 0.74, 0.4], 0.5, 0.07, WOOD[2], { segments: 3 })
        mold.plank([-0.8, 0, 0.4], [-0.78, 0.7, 0.4], 0.4, 0.08, WOOD[1])
        mold.plank([0.8, 0, 0.4], [0.78, 0.7, 0.4], 0.4, 0.08, WOOD[1])
        for (const [px, color] of [
            [-0.45, '#e0a23a'],
            [0, '#c7c2d8'],
            [0.42, '#c9783f'],
        ] as const) {
            mold.at(px, 0.77, 0.4, 0, () => {
                mold.pot(
                    [
                        [0.07, 0],
                        [0.025, 0.05],
                        [0.03, 0.1],
                        [0.095, 0.16],
                        [0.11, 0.27],
                        [0.09, 0.27],
                        [0.05, 0.17],
                    ],
                    9,
                    color,
                    { wobble: 0.04 },
                )
            })
        }
        block(site, 0, 0.1, 1)
    })
}

/** Woods, bushes and stones round the rim, thick at the back of the picture and low at the front. */
export function plantRim(site: Site): void {
    const { mold, foliage } = site
    const { rng } = mold
    const trees: TreeSpec[] = [
        { kind: 'oak', x: -7.1, z: -12.2, heightM: 5.6, lean: [0.7, 0.4], hue: 0.35 },
        { kind: 'oak', x: 4.6, z: -14, heightM: 5, lean: [-0.4, 0.5], hue: 0.75 },
        { kind: 'pine', x: -10.6, z: -9.9, heightM: 5.4 },
        { kind: 'pine', x: -12.6, z: -7.4, heightM: 4.4 },
        { kind: 'pine', x: 8.9, z: -12.3, heightM: 4.8 },
        { kind: 'birch', x: -0.4, z: -14.4, heightM: 4.6, hue: 0.9 },
        { kind: 'birch', x: 0.7, z: -14.7, heightM: 3.9, hue: 0.95 },
        { kind: 'willow', x: 13.1, z: -2.3, heightM: 4.3, lean: [-0.7, 0.1], hue: 0.65 },
        { kind: 'oak', x: -14, z: 1.9, heightM: 4, lean: [0.4, 0.2], hue: 0.15 },
        { kind: 'birch', x: -11.2, z: 6.3, heightM: 3.9, hue: 0.9 },
        { kind: 'pine', x: -18, z: 12.9, heightM: 4.6 },
        { kind: 'oak', x: -12.8, z: 23.2, heightM: 3.9, lean: [0.1, -0.5], hue: 0.55 },
        { kind: 'pine', x: 12.6, z: 9.4, heightM: 3.9 },
    ]
    for (const tree of trees) {
        growTree(mold, foliage, tree)
        site.blocked.push({ x: tree.x, z: tree.z, radius: 0.5 })
    }
    const bushes: [number, number, number, number, number][] = [
        [-5.8, -10.7, 0.75, 0, 0.3],
        [-0.3, -12.9, 0.7, 1, 0.5],
        [3.9, -12.1, 0.85, 0, 0.6],
        [6, -12, 0.7, 0, 0.2],
        [10.9, -10.2, 0.9, 0, 0.5],
        [-13.4, -5.2, 0.8, 0, 0.4],
        [-13.7, -0.6, 0.6, 1, 0.3],
        [-9.6, -10.6, 0.7, 0, 0.7],
        [-12.6, 3.6, 0.75, 0, 0.6],
        [-12.2, 8.4, 0.65, 1, 0.7],
        [-9.9, 9.7, 0.8, 0, 0.2],
        [1, 14.3, 0.6, 0, 0.5],
        [5.4, 13.6, 0.75, 1, 0.4],
        [8.9, 12.2, 0.7, 0, 0.8],
        [13.6, 7.2, 0.6, 0, 0.3],
        [14.2, 1.6, 0.7, 1, 0.4],
        [13.4, -5, 0.6, 0, 0.6],
        [-5.4, 15.6, 0.55, 0, 0.4],
        [-6.1, 21.2, 0.8, 1, 0.5],
        [-17.4, 18.8, 0.8, 0, 0.7],
        [-15.4, 11.6, 0.7, 0, 0.3],
        [4.6, -9.1, 0.42, 1, 0.8],
        [-5.4, -8.7, 0.4, 0, 0.8],
    ]
    for (const [x, z, size, kind, hue] of bushes) {
        growBush(foliage, x, z, size, kind, hue)
        site.blocked.push({ x, z, radius: size * 0.8 })
    }
    // Stones that were here first.
    for (let i = 0; i < 28; i++) {
        const a = (i / 28) * 6.28 + rng.bell() * 0.1
        const r = rng.range(11.5, 15.4)
        const x = Math.cos(a) * r
        const z = Math.sin(a) * r
        const s = rng.range(0.12, 0.4)
        if (Math.hypot(x - SITE.orchard.x, z - SITE.orchard.z) < 3.4) {
            continue
        }
        mold.rock(x, heightAt(x, z) + s * 0.2, z, s, s * rng.range(0.55, 0.9), s * rng.range(0.7, 1), rng.pick(STONE), {
            res: s > 0.25 ? 3 : 2,
            moss: 0.8,
            square: 0.35,
            turn: rng.next() * 6,
        })
    }
    // Boulders where the edge breaks.
    for (let i = 0; i < 20; i++) {
        const a = (i / 20) * 6.28 + rng.bell() * 0.1
        const c = Math.cos(a)
        const s = Math.sin(a)
        let r = 14
        while (edgeAt(c * r, s * r) < 0.9 && r < 27) {
            r += 0.2
        }
        const size = rng.range(0.4, 1)
        mold.rock(
            c * r,
            heightAt(c * r, s * r) - size * 0.1,
            s * r,
            size,
            size * 0.8,
            size * 0.8,
            rng.pick(['#a98f86', '#9a8a9c', '#b59d84']),
            { res: 3, moss: 0.7, square: 0.45, turn: -a },
        )
    }
    // Toadstools.
    mold.small(() => {
        for (const [x, z] of [
            [-6.4, -11.6],
            [-6.7, -11.4],
            [-6.3, -11.2],
            [5.1, -13.2],
            [5.3, -13],
            [9.6, 9.9],
            [-13.4, 2.3],
        ]) {
            const h = rng.range(0.1, 0.18)
            mold.at(x, heightAt(x, z), z, 0, () =>
                mold.plant(0, 0, 0, () => {
                    mold.tube(
                        [
                            [0, -0.03, 0],
                            [0.01, h * 0.5, 0],
                            [0, h, 0],
                        ],
                        () => h * 0.17,
                        '#f6e6cc',
                        { sides: 5, steps: 2 },
                    )
                    mold.pot(
                        [
                            [h * 0.65, h * 0.85],
                            [h * 0.6, h * 1.05],
                            [h * 0.35, h * 1.3],
                            [0, h * 1.38],
                        ],
                        9,
                        '#d9422e',
                        { dip: { stuff: 'plain', fleck: '#fff0dc', fleckAmount: 0.8 } },
                    )
                }),
            )
        }
    })
}

/** The water of the pond and the stream, in one piece. `aWater` is depth, speed and distance along. */
export function waterGeometry(level: number): BufferGeometry {
    const position: number[] = []
    const water: number[] = []
    const index: number[] = []
    const top = pondLevel(level)
    const rings = 9
    const segments = 44
    const { x, z } = SITE.pond
    for (let j = 0; j <= rings; j++) {
        for (let i = 0; i <= segments; i++) {
            const a = ((i % segments) / segments) * 6.28318
            const r = pondRadius(a) * 1.16 * (j / rings) ** 0.72
            const px = x + Math.cos(a) * r
            const pz = z + Math.sin(a) * r
            position.push(px, top, pz)
            water.push(top - heightAt(px, pz), 0, 0)
            if (j < rings && i < segments) {
                const o = j * (segments + 1) + i
                index.push(o, o + 1, o + segments + 2, o, o + segments + 2, o + segments + 1)
            }
        }
    }
    const steps = 60
    const across = 6
    const base = position.length / 3
    let run = 0
    let lastX = STREAM[0][0]
    let lastZ = STREAM[0][1]
    for (let s = 0; s <= steps; s++) {
        const t = (s / steps) * (STREAM.length - 1)
        const k = Math.min(STREAM.length - 2, Math.floor(t))
        const f = t - k
        const px = lerp(STREAM[k][0], STREAM[k + 1][0], f)
        const pz = lerp(STREAM[k][1], STREAM[k + 1][1], f)
        const ahead = Math.min(STREAM.length - 2, Math.floor(Math.min(STREAM.length - 1.01, t + 0.35)))
        const dx = STREAM[ahead + 1][0] - STREAM[ahead][0]
        const dz = STREAM[ahead + 1][1] - STREAM[ahead][1]
        const l = Math.hypot(dx, dz)
        run += Math.hypot(px - lastX, pz - lastZ)
        lastX = px
        lastZ = pz
        const bed = heightAt(px, pz)
        const surface = Math.min(top - 0.004, bed + (level > 0 ? 0.2 : 0.1))
        for (let i = 0; i <= across; i++) {
            const o = (i / across - 0.5) * 1.5
            const qx = px - (dz / l) * o
            const qz = pz + (dx / l) * o
            const h = s < 2 ? top - 0.004 : surface
            position.push(qx, h, qz)
            water.push(h - heightAt(qx, qz), smoothstep(0, 5, s), run)
            if (s < steps && i < across) {
                const q = base + s * (across + 1) + i
                index.push(q, q + 1, q + across + 2, q, q + across + 2, q + across + 1)
            }
        }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
    geometry.setAttribute('aWater', new BufferAttribute(new Float32Array(water), 3))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    const normal = geometry.getAttribute('normal')
    for (let i = 0; i < normal.count; i++) {
        if (normal.getY(i) < 0) {
            normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i))
        }
    }
    return geometry
}
