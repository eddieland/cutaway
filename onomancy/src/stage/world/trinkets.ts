import type { Material } from 'three'
import { Group, Mesh } from 'three'

import type { P3 } from './mold.ts'
import { Mold, curve, ink, toGeometry } from './mold.ts'

/** Small things that an animal picks up, wears, or eats. The spoon and the sock always lie about somewhere. */
export type TrinketId = 'spoon' | 'sock' | 'leaf' | 'treat' | 'ball' | 'box' | 'stone' | 'hole'

export interface Trinkets {
    group: Group
    /** Each thing is one mesh, with its middle where a mouth takes it, or where it lies. */
    things: Record<TrinketId, Mesh>
    dispose: () => void
}

/** Lies across the mouth, along x. Somebody has burnt one edge of it on a pan. */
function spoon(mold: Mold): void {
    mold.tube(
        [
            [-0.2, 0.004, 0.005],
            [-0.06, 0.012, -0.004],
            [0.07, 0.002, 0.004],
            [0.145, -0.006, 0],
        ],
        (t) => 0.0145 + 0.005 * Math.cos(t * 6.28),
        '#b9824a',
        { sides: 7, steps: 9, knob: 0.12, cap: 'both' },
    )
    // The bowl: a leaf of wood with a hollow in it.
    for (const under of [0, 1]) {
        mold.sheet(
            12,
            4,
            (u, v, p) => {
                const a = (u === 1 ? 0 : u) * Math.PI * 2
                const r = v
                const dish = under ? -0.026 * (1 - r * r) : -0.012 * (1 - r * r)
                p.set(0.225 + Math.cos(a) * r * 0.1, 0.004 + dish + under * -0.004, Math.sin(a) * r * 0.072)
            },
            (u, v) => ink(v > 0.7 && u > 0.05 && u < 0.3 ? '#6b4128' : under ? '#a8713c' : '#c99459'),
            { stuff: 'wood' },
        )
    }
}

const SOCK: readonly P3[] = [
    [0, 0.03, 0],
    [0.004, -0.05, 0.006],
    [-0.006, -0.12, 0.004],
    [0.002, -0.185, 0.012],
    [0.006, -0.225, 0.06],
    [0, -0.232, 0.125],
]
const STRIPES = ['#d9543f', '#f3e3c2', '#2f8783', '#f3e3c2', '#e9a93a', '#f3e3c2']

/** Hangs from its cuff. There has only ever been one of it. */
function sock(mold: Mold): void {
    mold.tube(
        SOCK,
        (t) => 0.043 + 0.012 * Math.sin(t * 3.1) - 0.02 * Math.max(0, t - 0.82) * 5 + (t < 0.1 ? 0.008 : 0),
        (t) => ink(t < 0.1 ? '#c2432f' : t > 0.87 ? '#e9a93a' : STRIPES[Math.floor(t * 13) % STRIPES.length]),
        { sides: 10, steps: 26, knob: 0.16, dip: { stuff: 'cloth' } },
    )
    // The inside of the cuff, and a toe that somebody has darned with the wrong wool.
    mold.sheet(
        10,
        1,
        (u, v, p) => {
            const a = (u === 1 ? 0 : u) * Math.PI * 2
            p.set(Math.cos(a) * 0.046 * (1 - v), 0.027 - v * 0.012, Math.sin(a) * 0.046 * (1 - v))
        },
        '#6e2a2a',
        { stuff: 'cloth' },
    )
    mold.rock(0, -0.232, 0.13, 0.033, 0.034, 0.026, '#e9a93a', { square: 0, whole: true, dip: { stuff: 'cloth' } })
    for (const [x, y] of [
        [-0.012, -0.214],
        [0.01, -0.222],
        [-0.002, -0.236],
    ]) {
        mold.tube(
            [
                [x - 0.012, y, 0.148],
                [x, y + 0.004, 0.158],
                [x + 0.012, y - 0.002, 0.148],
            ],
            () => 0.0035,
            '#4d3a6b',
            { sides: 4, steps: 3, knob: 0, dip: { stuff: 'cloth' } },
        )
    }
}

const RIB: readonly P3[] = [
    [0, 0.012, -0.13],
    [0.006, 0.036, -0.03],
    [-0.004, 0.03, 0.08],
    [0.014, -0.004, 0.18],
]

/** A leaf the size of a hat. It curls, because it is not new. */
function leaf(mold: Mold): void {
    mold.sheet(
        6,
        9,
        (u, v, p) => {
            curve(RIB, v, p)
            const across = (u - 0.5) * 2
            const lobes = 1 + 0.16 * Math.sin(v * 19)
            const half = 0.12 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)) ** 0.7 * lobes
            p.x += across * half
            p.y += Math.abs(across) * 0.026 - across * across * 0.012 * Math.sin(v * 9)
        },
        (u, v) => ink(Math.abs(u - 0.5) < 0.1 ? '#f0c45c' : v > 0.72 ? '#c4502c' : u > 0.6 ? '#e08a34' : '#d8742f'),
        { stuff: 'plain' },
    )
    mold.tube(
        [
            [0, 0.012, -0.12],
            [0.012, 0.034, -0.17],
            [0.034, 0.075, -0.2],
        ],
        (t) => 0.006 - t * 0.002,
        '#8a4a28',
        { sides: 5, steps: 5, knob: 0.1, dip: { stuff: 'plain' } },
    )
}

/** An oat biscuit with a thumb of jam in it. The thumb was somebody's. */
function treat(mold: Mold): void {
    const crumb = ['#d9a560', '#cf9750', '#e2b673', '#c98f4a']
    mold.pot(
        [
            [0, 0],
            [0.07, 0],
            [0.088, 0.018],
            [0.086, 0.036],
            [0.066, 0.05],
            [0.036, 0.044],
            [0, 0.034],
        ],
        18,
        (u, v) => ink(v < 0.3 ? '#a86f35' : (crumb[Math.floor(u * 18 * 7 + v * 20) % crumb.length] ?? '')),
        { wobble: 0.12, dip: { stuff: 'moss' } },
    )
    mold.rock(0.003, 0.043, 0.002, 0.036, 0.012, 0.031, '#b3263f', {
        square: 0,
        whole: true,
        dip: { stuff: 'plain' },
    })
    for (let i = 0; i < 7; i++) {
        const a = i * 0.9 + 0.3
        mold.rock(Math.cos(a) * 0.063, 0.05, Math.sin(a) * 0.063, 0.012, 0.005, 0.007, '#f4e2b8', {
            square: 0.1,
            turn: a * 2,
            dip: { stuff: 'plain' },
        })
    }
}

/** A ball of rags in a leather coat, sewn by somebody in a hurry. */
function ball(mold: Mold): void {
    const patch = ['#d9543f', '#f3e3c2', '#2f8783', '#e9a93a', '#f3e3c2', '#8d5aa0']
    mold.sheet(
        24,
        14,
        (u, v, p) => {
            const a = (u === 1 ? 0 : u) * Math.PI * 2
            const b = (v - 0.5) * Math.PI
            const r = 0.17 * (1 + 0.025 * Math.sin(a * 3 + v * 5)) - (Math.abs(((u * 6) % 1) - 0.5) > 0.44 ? 0.006 : 0)
            p.set(Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r, -Math.sin(a) * Math.cos(b) * r)
        },
        (u) => ink(Math.abs(((u * 6) % 1) - 0.5) > 0.44 ? '#5a3a34' : (patch[Math.floor(u * 6) % 6] ?? '')),
        { stuff: 'cloth' },
    )
}

/** A box with a lid that is a little open, a dial that does nothing, and one leg too many. */
function box(mold: Mold): void {
    mold.rock(0, 0.13, 0, 0.2, 0.125, 0.16, '#a8713c', { square: 1, turn: 0, whole: true, dip: { stuff: 'wood' } })
    mold.at(
        0,
        0.265,
        -0.02,
        0.06,
        () => {
            mold.rock(0, 0.02, 0.02, 0.215, 0.035, 0.175, '#7c4a34', {
                square: 1,
                turn: 0,
                whole: true,
                dip: { stuff: 'wood' },
            })
        },
        -0.12,
    )
    for (const [x, y, color] of [
        [-0.09, 0.16, '#e9a93a'],
        [0.02, 0.1, '#2f8783'],
        [0.1, 0.17, '#d9543f'],
    ] as const) {
        mold.rock(x, y, 0.158, 0.034, 0.034, 0.02, color, { square: 0.1, whole: true, dip: { stuff: 'plain' } })
    }
    for (const [x, z] of [
        [-0.15, 0.11],
        [0.15, 0.11],
        [-0.15, -0.11],
        [0.15, -0.11],
        [0.03, 0.13],
    ]) {
        mold.rock(x, 0.01, z, 0.03, 0.04, 0.03, '#6b4128', { square: 0.2, whole: true, dip: { stuff: 'wood' } })
    }
}

/** Somebody has carried it before, and has left a mark on it. */
function stone(mold: Mold): void {
    mold.rock(0, 0.24, 0, 0.34, 0.27, 0.3, '#9a93a8', { square: 0.35, res: 4, moss: 0.5, turn: 0.4 })
    for (const y of [0.2, 0.29]) {
        mold.tube(
            [
                [-0.09, y, 0.3],
                [0, y + 0.02, 0.315],
                [0.1, y - 0.01, 0.29],
            ],
            () => 0.012,
            '#f1cf7a',
            { sides: 4, steps: 4, knob: 0.2, dip: { stuff: 'plain' } },
        )
    }
}

/** A dark middle with the earth round it, and one worm that had other plans. */
function hole(mold: Mold): void {
    mold.sheet(
        18,
        3,
        (u, v, p) => {
            const a = (u === 1 ? 0 : -u) * Math.PI * 2
            const r = 0.27 * (1 - v) * (1 + 0.07 * Math.sin(a * 3))
            p.set(Math.cos(a) * r, 0.05 - 0.012 * v, Math.sin(a) * r)
        },
        (_, v) => ink(v < 0.3 ? '#3a2219' : '#140b0a'),
        { stuff: 'plain' },
    )
    for (let i = 0; i < 17; i++) {
        const a = i * 0.37 + mold.rng.range(-0.1, 0.1)
        // More of it on the side that it was thrown to.
        const s = 0.06 + 0.05 * Math.max(0, Math.sin(a)) + mold.rng.range(0, 0.02)
        mold.rock(Math.cos(a) * 0.3, s * 0.5, Math.sin(a) * 0.3, s * 1.3, s * 0.9, s, i % 3 ? '#6b4128' : '#83553a', {
            square: 0.1,
            turn: a,
            whole: true,
            dip: { stuff: 'moss' },
        })
    }
    mold.tube(
        [
            [0.24, 0.1, 0.1],
            [0.2, 0.17, 0.14],
            [0.25, 0.2, 0.19],
            [0.3, 0.16, 0.2],
        ],
        () => 0.013,
        '#e59a94',
        { sides: 6, steps: 9, knob: 0.1, cap: 'both', dip: { stuff: 'plain' } },
    )
}

const MAKE: Record<TrinketId, (mold: Mold) => void> = { spoon, sock, leaf, treat, ball, box, stone, hole }

/** `props` is the material of all that is built or carved. One mesh for each thing, and no shadow of its own. */
export function createTrinkets(props: Material): Trinkets {
    const group = new Group()
    group.name = 'trinkets'
    const make = (id: TrinketId): Mesh => {
        const mold = new Mold(`trinket-${id}`)
        mold.small(() => {
            MAKE[id](mold)
        })
        const result = mold.finish()
        // Open air all round.
        for (let i = 0; i < result.light.length; i += 2) {
            result.light[i] = 0.95
        }
        const mesh = new Mesh(toGeometry(result), props)
        mesh.name = `trinket-${id}`
        mesh.receiveShadow = true
        mesh.visible = false
        group.add(mesh)
        return mesh
    }
    const things = {
        spoon: make('spoon'),
        sock: make('sock'),
        leaf: make('leaf'),
        treat: make('treat'),
        ball: make('ball'),
        box: make('box'),
        stone: make('stone'),
        hole: make('hole'),
    }
    return {
        group,
        things,
        dispose: () => {
            for (const mesh of Object.values(things)) {
                mesh.geometry.dispose()
                mesh.removeFromParent()
            }
            group.removeFromParent()
        },
    }
}
