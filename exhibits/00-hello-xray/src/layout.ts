import { sortByKind } from '@cutaway/core'
import type { LoosePlacement, Placement, Rng } from '@cutaway/core'

/** The models the island uses, in kind order. */
export const ISLAND_KINDS = [
    'building_A_withoutBase',
    'building_C_withoutBase',
    'building_E_withoutBase',
    'building_H_withoutBase',
    'watertower',
    'car_taxi',
    'car_sedan',
    'streetlight',
    'bench',
    'dumpster',
    'firehydrant',
    'box_A',
    'bush',
] as const

/** Kinds worth a text label under the Lens. Small clutter would only crowd it. */
export const LABELLED_KINDS = 7
export const ISLAND_RADIUS_M = 4.4

const K = {
    watertower: 4,
    taxi: 5,
    sedan: 6,
    streetlight: 7,
    bench: 8,
    dumpster: 9,
    firehydrant: 10,
    box: 11,
    bush: 12,
} as const

/** A hand-arranged block on a round island, with seeded clutter and a hedge round the rim. */
export function layoutIsland(rng: Rng): Placement {
    const loose: LoosePlacement = { x: [], z: [], yaw: [], scale: [], kind: [] }
    const add = (kind: number, x: number, z: number, yaw: number, scale = 1): void => {
        loose.kind.push(kind)
        loose.x.push(x)
        loose.z.push(z)
        loose.yaw.push(yaw)
        loose.scale.push(scale)
    }

    // Four buildings facing a crossroads.
    add(0, -1.45, -1.25, 0)
    add(1, 1.3, -1.25, 0)
    add(2, -1.5, 1.35, Math.PI)
    add(3, 1.45, 1.35, Math.PI)
    add(K.watertower, 3, -0.1, 0.4, 1.7)
    add(K.taxi, -0.25, 0.05, Math.PI / 2, 1)
    add(K.sedan, 0.1, -2.9, 0.2, 1)
    add(K.sedan, -3.1, 0.3, 0, 1)
    for (const [x, z, yaw] of [
        [-0.45, -0.4, 0],
        [0.45, 0.45, Math.PI],
        [-2.6, -0.45, Math.PI / 2],
        [2.3, 0.5, -Math.PI / 2],
    ] as const) {
        add(K.streetlight, x, z, yaw)
    }
    add(K.bench, -2.9, -1.6, 0.9, 1.2)
    add(K.bench, 2.9, 1.5, -2.2, 1.2)
    add(K.bench, 0.2, 2.9, Math.PI, 1.2)
    add(K.dumpster, 2.75, -1.5, 0.3, 0.9)
    add(K.firehydrant, 0.55, -0.5, 0)
    add(K.firehydrant, -0.6, 2.4, 0)
    for (let i = 0; i < 8; i++) {
        const a = rng.range(0, Math.PI * 2)
        const r = rng.range(2.6, 3.5)
        add(K.box, Math.cos(a) * r, Math.sin(a) * r, rng.range(0, 6.28), rng.range(0.8, 1.4))
    }
    const hedge = 30
    for (let i = 0; i < hedge; i++) {
        const a = (i / hedge) * Math.PI * 2 + rng.range(-0.04, 0.04)
        const r = ISLAND_RADIUS_M - rng.range(0.25, 0.5)
        add(K.bush, Math.cos(a) * r, Math.sin(a) * r, a, rng.range(0.9, 1.5))
    }
    return sortByKind(loose, ISLAND_KINDS.length, loose.kind.length)
}
