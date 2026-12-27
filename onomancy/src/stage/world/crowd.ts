import type { BufferGeometry } from 'three'
import { BufferAttribute } from 'three'

import { lerp } from '../core/rng.ts'
import type { Site } from './kit.ts'
import { FLAGS, STRAW } from './kit.ts'
import type { Mold, P3 } from './mold.ts'
import { ink } from './mold.ts'
import { SITE, heightAt } from './terrain.ts'

/** What the crowd's shader needs beyond a prop: who a corner belongs to, what it turns about, and the skin. */
export interface CrowdParts {
    who: number[]
    /** A pivot, and what hangs on it: 0 the body, 1 a left arm, -1 a right one, 2 a hand that holds something. */
    joint: number[]
    skin: number[]
}

type Hat = 'acorn' | 'floppy' | 'bobble' | 'leaf' | 'scarf' | 'straw' | 'mushroom'

interface Folk {
    /** Round the ring, as a heading from its middle, and how far out, in meters. */
    round: number
    out: number
    tallM: number
    /** 1 is as wide as folk are; most are wider. */
    wide: number
    hat: Hat
    coat: string
    trim: string
    skin: string
    hasBeard?: boolean
    hasFlag?: boolean
    /** How high it sits, in meters. */
    seat?: number
}

const SKIN = { clay: '#d28a63', cream: '#edc99a', olive: '#a9ab63', slate: '#8fa3b8', plum: '#b27f96' } as const

/**
 * Valley folk come to watch: squat, round-nosed, wrapped to the chin, no two of a height. They keep to the far side of
 * the ring, where neither of the two ways of looking at a bout has them in front of the fighters.
 */
const CROWD: readonly Folk[] = [
    { round: 2.84, out: 5.4, tallM: 1.1, wide: 1.12, hat: 'floppy', coat: '#3f7f8a', trim: '#f0b540', skin: SKIN.clay },
    { round: 3, out: 5.3, tallM: 0.68, wide: 1.2, hat: 'bobble', coat: '#d9603f', trim: '#f6e3bb', skin: SKIN.cream },
    { round: 3.04, out: 6.4, tallM: 1.5, wide: 0.95, hat: 'leaf', coat: '#7a5a96', trim: '#d8c36a', skin: SKIN.slate },
    {
        round: 3.23,
        out: 5.35,
        tallM: 1.02,
        wide: 1.3,
        hat: 'acorn',
        coat: '#b8863a',
        trim: '#5d3b56',
        skin: SKIN.olive,
        hasBeard: true,
    },
    {
        round: 3.41,
        out: 5.45,
        tallM: 1.24,
        wide: 1.05,
        hat: 'scarf',
        coat: '#a83f4e',
        trim: '#f3dfb4',
        skin: SKIN.cream,
        hasFlag: true,
    },
    {
        round: 3.6,
        out: 5.98,
        tallM: 0.98,
        wide: 1.22,
        hat: 'straw',
        coat: '#5f8a4c',
        trim: '#f0c85a',
        skin: SKIN.plum,
        seat: 0.41,
    },
    {
        round: 3.76,
        out: 5.98,
        tallM: 0.8,
        wide: 1.12,
        hat: 'mushroom',
        coat: '#e0a94a',
        trim: '#a83f4e',
        skin: SKIN.clay,
        seat: 0.41,
    },
    {
        round: 3.94,
        out: 5.35,
        tallM: 1.08,
        wide: 1.18,
        hat: 'bobble',
        coat: '#4a679c',
        trim: '#ea8a5a',
        skin: SKIN.olive,
    },
    { round: 4.1, out: 5.5, tallM: 1.36, wide: 1, hat: 'leaf', coat: '#c46a3a', trim: '#3f8f86', skin: SKIN.cream },
    {
        round: 4.27,
        out: 5.35,
        tallM: 0.66,
        wide: 1.24,
        hat: 'mushroom',
        coat: '#8d5a9c',
        trim: '#f3e2bd',
        skin: SKIN.slate,
        hasFlag: true,
    },
    {
        round: 4.55,
        out: 5.98,
        tallM: 1.02,
        wide: 1.3,
        hat: 'acorn',
        coat: '#8a4a3a',
        trim: '#d8b45a',
        skin: SKIN.plum,
        hasBeard: true,
        seat: 0.41,
    },
    {
        round: 4.71,
        out: 5.98,
        tallM: 0.86,
        wide: 1.1,
        hat: 'scarf',
        coat: '#3f9a93',
        trim: '#d9503a',
        skin: SKIN.clay,
        seat: 0.41,
    },
    { round: 4.92, out: 5.4, tallM: 1.2, wide: 1.1, hat: 'floppy', coat: '#6d8a3e', trim: '#8d5a9c', skin: SKIN.slate },
    // Whoever hands out the prizes, behind the table.
    {
        round: 5.14,
        out: 6.42,
        tallM: 1.34,
        wide: 1.2,
        hat: 'straw',
        coat: '#c9476a',
        trim: '#f6e3bb',
        skin: SKIN.olive,
    },
]

/** Outline of a body one unit tall: a hem, a belly, no neck to speak of, and a head as wide as the shoulders. */
const BODY: readonly (readonly [number, number])[] = [
    [0.27, 0.03],
    [0.335, 0.08],
    [0.345, 0.2],
    [0.32, 0.36],
    [0.26, 0.5],
    [0.245, 0.56],
    [0.275, 0.66],
    [0.28, 0.76],
    [0.235, 0.88],
    [0.12, 0.965],
    [0, 0.99],
]

function hatOn(mold: Mold, folk: Folk, H: number, W: number): void {
    const cloth = { stuff: 'cloth' as const }
    const pot = (
        profile: readonly (readonly [number, number])[],
        sides: number,
        color: string,
        stuff = cloth,
    ): void => {
        mold.pot(
            profile.map(([r, y]): [number, number] => [r * W, y * H]),
            sides,
            color,
            { wobble: 0.08, dip: stuff },
        )
    }
    const curl = (points: readonly P3[], radius: (t: number) => number, color: string): void => {
        mold.tube(
            points.map(([x, y, z]): P3 => [x * W, y * H, z * W]),
            (t) => radius(t) * W,
            color,
            { sides: 6, steps: 5, knob: 0.12, dip: { ...cloth, sway: 0.05 } },
        )
    }
    switch (folk.hat) {
        case 'acorn': {
            mold.pot(
                [
                    [0.33 * W, 0.8 * H],
                    [0.36 * W, 0.86 * H],
                    [0.29 * W, H],
                    [0.13 * W, 1.09 * H],
                    [0, 1.11 * H],
                ],
                11,
                '#8a5a34',
                { wobble: 0.05, dip: { stuff: 'moss', fleck: '#b98a4a', fleckAmount: 0.7 } },
            )
            curl(
                [
                    [0, 1.08, 0],
                    [0.02, 1.16, 0],
                    [0.08, 1.21, 0.01],
                ],
                (t) => lerp(0.04, 0.026, t),
                '#6d4a2c',
            )
            break
        }
        case 'floppy': {
            pot(
                [
                    [0.4, 0.84],
                    [0.42, 0.86],
                    [0.25, 0.885],
                ],
                11,
                folk.coat,
            )
            curl(
                [
                    [0, 0.86, 0],
                    [0.01, 1.05, -0.02],
                    [0.08, 1.22, -0.05],
                    [0.24, 1.27, -0.04],
                    [0.34, 1.16, 0],
                ],
                (t) => lerp(0.262, 0.03, t ** 0.75),
                folk.coat,
            )
            pot(
                [
                    [0.268, 0.88],
                    [0.262, 0.94],
                ],
                11,
                folk.trim,
            )
            break
        }
        case 'bobble': {
            mold.pot(
                [
                    [0.292 * W, 0.8 * H],
                    [0.305 * W, 0.86 * H],
                    [0.275 * W, 0.885 * H],
                    [0.2 * W, 1.02 * H],
                    [0, 1.09 * H],
                ],
                11,
                (_u, v) => ink(v < 0.3 || (v > 0.6 && v < 0.9) ? folk.trim : folk.coat),
                { wobble: 0.05, dip: { stuff: 'moss' } },
            )
            mold.rock(0, 1.12 * H, 0, 0.085 * W, 0.085 * W, 0.085 * W, folk.trim, {
                square: 0,
                whole: true,
                dip: { stuff: 'moss' },
            })
            break
        }
        case 'scarf': {
            // Tied under the chin; the knot shows behind.
            mold.sheet(
                7,
                4,
                (u, v, p) => {
                    const a = Math.PI / 2 - 0.72 - u * (Math.PI * 2 - 1.44)
                    const at = lerp(0.62, 1.01, v)
                    const r = lerp(0.3, 0.05, v ** 2.6) * W
                    p.set(Math.cos(a) * r, at * H, Math.sin(a) * r)
                },
                (u, v) => ink((Math.round(u * 7) + Math.round(v * 4)) % 3 ? folk.trim : folk.coat),
                cloth,
            )
            for (const side of [-1, 1]) {
                curl(
                    [
                        [0, 0.62, -0.28],
                        [side * 0.06, 0.55, -0.33],
                        [side * 0.09, 0.45, -0.34],
                    ],
                    (t) => 0.03 + 0.03 * t,
                    folk.trim,
                )
            }
            break
        }
        case 'straw': {
            const straw = { stuff: 'straw' as const }
            mold.pot(
                [
                    [0.52 * W, 0.83 * H],
                    [0.3 * W, 0.9 * H],
                    [0.24 * W, 0.92 * H],
                    [0.2 * W, 1.05 * H],
                    [0, 1.08 * H],
                ],
                12,
                STRAW[0],
                { wobble: 0.12, dip: straw },
            )
            pot(
                [
                    [0.262, 0.915],
                    [0.245, 0.965],
                ],
                12,
                folk.trim,
            )
            mold.rock(0.17 * W, 0.97 * H, 0.2 * W, 0.06, 0.06, 0.04, '#f4f0ff', { square: 0, dip: { stuff: 'plain' } })
            break
        }
        case 'mushroom': {
            mold.pot(
                [
                    [0.26 * W, 0.86 * H],
                    [0.42 * W, 0.84 * H],
                    [0.4 * W, 0.92 * H],
                    [0.24 * W, 1.07 * H],
                    [0, 1.12 * H],
                ],
                12,
                folk.trim,
                { wobble: 0.07, dip: { stuff: 'plain', fleck: '#fff0dc', fleckAmount: 0.75 } },
            )
            break
        }
        case 'leaf': {
            // Under a leaf there is hair.
            mold.wisps(0, 0.93 * H, 0, 13, 0.12 * W, 0.17, ['#5a3a34', '#7a5140'], {
                lift: 0.7,
                width: 0.022,
                dip: { stuff: 'straw' },
            })
            break
        }
        // No default: every hat is above.
    }
}

/** Stands the crowd round the ring. Returns what `dressCrowd` needs. */
export function buildCrowd(site: Site): CrowdParts {
    const { mold } = site
    const { rng } = mold
    const parts: CrowdParts = { who: [], joint: [], skin: [] }
    const tag = (who: number, skin: string, pivot: P3, kind: number, make: () => void): void => {
        const from = mold.corners
        make()
        const c = ink(skin)
        for (let i = from; i < mold.corners; i++) {
            parts.who.push(who)
            parts.joint.push(...pivot, kind)
            parts.skin.push(c.r, c.g, c.b)
        }
    }
    CROWD.forEach((folk, k) => {
        const x = SITE.ring.x + Math.sin(folk.round) * folk.out
        const z = SITE.ring.z + Math.cos(folk.round) * folk.out
        const y = heightAt(x, z) + (folk.seat ?? -0.02)
        const who = (k * 0.618 + 0.11) % 1
        const { tallM: H, skin, coat, trim } = folk
        const W = H * folk.wide
        if (folk.seat === undefined) {
            site.blocked.push({ x, z, radius: 0.35 })
        }
        const build = (): void => {
            const at = (px: number, py: number, pz: number): P3 => {
                const p = mold.spot(px, py, pz)
                return [p.x, p.y, p.z]
            }
            const still = at(0, 0, 0)
            const body = (make: () => void): void => tag(who, skin, still, 0, make)
            body(() => {
                mold.pot(
                    BODY.map(([r, h]): [number, number] => [r * W, h * H]),
                    12,
                    coat,
                    { wobble: 0.05, dip: { stuff: 'folk' }, size: (u, _v, p) => [u, p.y / H] },
                )
            })
            mold.small(() => {
                body(() => {
                    mold.rock(0, 0.7 * H, 0.285 * W, 0.075 * W, 0.066 * H, 0.075 * W, skin, {
                        square: 0,
                        whole: true,
                        dip: { stuff: 'plain' },
                    })
                    for (const side of [-1, 1]) {
                        // Feet, and ears that stand off sideways.
                        const forward = folk.seat === undefined ? 0.1 : 0.34
                        mold.rock(side * 0.15 * W, 0.045, forward * W, 0.1 * W, 0.07, 0.15 * W, '#5a3b34', {
                            square: 0.1,
                            dip: { stuff: 'plain' },
                        })
                        if (folk.hat !== 'scarf') {
                            mold.tube(
                                [
                                    [side * 0.23 * W, 0.76 * H, 0],
                                    [side * 0.36 * W, 0.8 * H, -0.02],
                                    [side * 0.44 * W, 0.74 * H, -0.03],
                                ],
                                (t) => W * 0.065 * (1.05 - t * 0.85),
                                skin,
                                { sides: 5, steps: 3, knob: 0.1, dip: { stuff: 'plain' } },
                            )
                        }
                    }
                    // A muffler, wound once, and its loose end.
                    mold.pot(
                        [
                            [0.25 * W, 0.51 * H],
                            [0.31 * W, 0.545 * H],
                            [0.29 * W, 0.6 * H],
                            [0.25 * W, 0.61 * H],
                        ],
                        10,
                        (u) => ink(Math.round(u * 10) % 3 === 0 ? coat : trim),
                        { wobble: 0.16, dip: { stuff: 'cloth' } },
                    )
                    mold.sheet(
                        1,
                        2,
                        (u, v, p) => {
                            p.set((0.1 + (u - 0.5) * 0.14 + v * 0.03) * W, (0.55 - v * 0.2) * H, (0.3 + v * 0.065) * W)
                        },
                        trim,
                        { stuff: 'cloth', sway: 0.06 },
                    )
                    if (folk.hasBeard) {
                        const wool = { stuff: 'moss' as const, sway: 0.02 }
                        mold.rock(0, 0.545 * H, 0.27 * W, 0.17 * W, 0.115 * H, 0.1 * W, '#f1e6d2', {
                            square: 0,
                            whole: true,
                            dip: wool,
                        })
                        for (const side of [-1, 1]) {
                            mold.tube(
                                [
                                    [side * 0.03 * W, 0.645 * H, 0.335 * W],
                                    [side * 0.12 * W, 0.64 * H, 0.32 * W],
                                    [side * 0.21 * W, 0.675 * H, 0.26 * W],
                                ],
                                (t) => W * lerp(0.04, 0.012, t),
                                '#fff6e4',
                                { sides: 5, steps: 4, knob: 0.1, dip: wool },
                            )
                        }
                    }
                    hatOn(mold, folk, H, W)
                })
                for (const side of [1, -1]) {
                    const holds = side === -1 && (folk.hat === 'leaf' || folk.hasFlag === true)
                    const shoulder = at(side * 0.25 * W, 0.49 * H, 0.03)
                    tag(who, skin, shoulder, holds ? 2 : side, () => {
                        const hand: P3 = holds
                            ? [side * 0.42 * W, 0.46 * H, 0.2 * W]
                            : [side * 0.4 * W, 0.24 * H, 0.09 * W]
                        mold.tube(
                            [[side * 0.23 * W, 0.49 * H, 0.03], [side * 0.37 * W, 0.4 * H, 0.05 * W], hand],
                            (t) => W * (0.085 - 0.02 * t),
                            coat,
                            { sides: 5, steps: 3, knob: 0.1, dip: { stuff: 'cloth' } },
                        )
                        mold.rock(hand[0], hand[1], hand[2], 0.075 * W, 0.075 * W, 0.075 * W, skin, {
                            square: 0,
                            whole: true,
                            dip: { stuff: 'plain' },
                        })
                        if (holds) {
                            carry(mold, folk, hand, H)
                        }
                    })
                }
            })
        }
        mold.at(x, y, z, folk.round + Math.PI + rng.bell() * 0.12, () => mold.plant(0, 0, 0, build))
    })
    return parts
}

/** A leaf against the weather, or something to wave. */
function carry(mold: Mold, folk: Folk, hand: P3, H: number): void {
    const [hx, hy, hz] = hand
    if (folk.hat !== 'leaf') {
        const top = hy + 0.62
        mold.tube(
            [
                [hx, hy - 0.08, hz],
                [hx - 0.03, top, hz],
            ],
            () => 0.014,
            '#8a5d40',
            { sides: 4, steps: 1 },
        )
        mold.sheet(
            3,
            1,
            (u, v, p) => {
                p.set(hx - 0.03 - u * 0.34, top - v * 0.22 * (1 - u) - u * 0.1, hz + 0.03 * Math.sin(u * 6))
            },
            FLAGS[0],
            { stuff: 'cloth', sway: 0.3 },
            [0.34, 0.22],
        )
        return
    }
    const top = 1.2 * H
    mold.tube(
        [
            [hx, hy - 0.1, hz],
            [hx * 0.9, (hy + top) / 2, hz],
            [hx * 0.5, top, 0.04],
        ],
        (t) => lerp(0.026, 0.016, t),
        '#7f9a48',
        { sides: 4, steps: 4, dip: { stuff: 'plain' } },
    )
    // The leaf itself: a heart, folded along its rib and turned down at the rim.
    mold.sheet(
        6,
        6,
        (u, v, p) => {
            const side = u * 2 - 1
            const wide = 0.5 * Math.sin(Math.PI * (0.12 + 0.84 * v)) ** 0.7
            p.set(
                hx * 0.5 + side * wide,
                top + 0.03 + 0.09 * Math.abs(side) - 0.2 * side * side - 0.18 * (v - 0.45) ** 2 * 3,
                0.04 + (v - 0.45) * 1.02 - 0.1 * (1 - Math.abs(side)) * (v < 0.1 ? 0 : 1),
            )
        },
        (u, v) =>
            ink(
                Math.abs(u - 0.5) < 0.09
                    ? '#d3dc86'
                    : (Math.round(v * 6) + Math.round(u * 6)) % 2
                      ? '#7da84a'
                      : '#5f9145',
            ),
        { stuff: 'cloth', sway: 0.04 },
        [0.9, 0.9],
    )
}

export function dressCrowd(geometry: BufferGeometry, parts: CrowdParts): void {
    geometry.setAttribute('aWho', new BufferAttribute(new Float32Array(parts.who), 1))
    geometry.setAttribute('aJoint', new BufferAttribute(new Float32Array(parts.joint), 4))
    geometry.setAttribute('aSkin', new BufferAttribute(new Float32Array(parts.skin), 3))
}
