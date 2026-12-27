import type { BufferGeometry, MeshLambertMaterial, Material } from 'three'
import { Group, Mesh, Vector3 } from 'three'

import type { WorldUniforms } from './materials.ts'
import { propMaterial } from './materials.ts'
import type { MoldResult, P3 } from './mold.ts'
import { Mold, ink, toGeometry } from './mold.ts'
import { BOWL, heightAt } from './terrain.ts'

export interface Meal {
    group: Group
    /** The middle of the food, for whoever looks at it or eats from it. */
    at: Vector3
    set: (dish: Dish | null) => void
    /** It is eaten: the food goes down within two seconds. */
    eat: () => void
    update: (dtS: number) => void
    dispose: () => void
}

/** Nothing stands over it, so light comes from everywhere but below. */
function openAir(result: MoldResult): MoldResult {
    const { position, light } = result
    for (let i = 0; i < light.length / 2; i++) {
        light[i * 2] = Math.min(1, 0.5 + position[i * 3 + 1] * 2.2)
    }
    return result
}

/** Where the bowl was dropped, as a turn about the middle. */
const CHIP = 0.6

/** How far round the rim from the chip. */
const round = (a: number): number => Math.abs(((a - CHIP + Math.PI * 3) % (Math.PI * 2)) - Math.PI)
const on = (a: number, y: number, r: number): P3 => [Math.sin(a) * r, y, Math.cos(a) * r]

function buildBowl(mold: Mold): void {
    mold.bend(
        (p) => {
            // A bite out of the rim, and a rim that was never level.
            if (p.y > 0.2) {
                p.y -= Math.max(0, 1 - round(Math.atan2(p.x, p.z)) / 0.36) * 0.1
                p.y += 0.012 * Math.sin(Math.atan2(p.x, p.z) * 3)
            }
        },
        () => {
            mold.pot(
                [
                    [0.17, 0],
                    [0.2, 0.025],
                    [0.175, 0.055],
                    [0.265, 0.11],
                    [0.315, 0.165],
                    [0.335, 0.205],
                    [0.355, 0.265],
                    [0.365, 0.305],
                    [0.35, 0.325],
                    [0.325, 0.305],
                    [0.28, 0.19],
                    [0, 0.13],
                ],
                26,
                (u, v) => {
                    const row = Math.round(v * 11)
                    const a = Math.PI / 2 - u * Math.PI * 2
                    if (row >= 7 && row <= 9 && round(a) < 0.2) {
                        return ink('#b5673f')
                    }
                    const isDot = Math.round(u * 26) % 2 === 0
                    return ink(
                        row < 3 ? '#b5673f' : row === 5 || row === 6 ? (isDot ? '#2f8783' : '#f0b540') : '#f2e4c8',
                    )
                },
                { wobble: 0.035, dip: { stuff: 'stone' } },
            )
        },
    )
    // Two ears to carry it by.
    for (const side of [-1, 1]) {
        mold.tube(
            [
                [side * 0.33, 0.2, 0.06],
                [side * 0.45, 0.235, 0.05],
                [side * 0.45, 0.25, -0.05],
                [side * 0.34, 0.225, -0.06],
            ],
            (t) => 0.03 - 0.008 * Math.sin(t * 3.14),
            '#2f8783',
            { sides: 6, steps: 7, knob: 0.12, dip: { stuff: 'plain' } },
        )
    }
    // Where it broke through and was stapled.
    mold.small(() => {
        mold.tube(
            [
                on(CHIP - 0.02, 0.235, 0.35),
                on(CHIP - 0.13, 0.19, 0.338),
                on(CHIP - 0.05, 0.14, 0.302),
                on(CHIP - 0.2, 0.09, 0.245),
            ],
            () => 0.007,
            '#5a3a34',
            { sides: 4, steps: 8, knob: 0.3, dip: { stuff: 'plain' } },
        )
        for (const [y, r, a] of [
            [0.2, 0.345, CHIP - 0.11],
            [0.15, 0.314, CHIP - 0.07],
        ]) {
            mold.tube([on(a - 0.13, y, r), on(a, y + 0.004, r + 0.018), on(a + 0.13, y, r)], () => 0.0095, '#c79a3a', {
                sides: 5,
                steps: 4,
                knob: 0.1,
                dip: { stuff: 'plain' },
            })
        }
        // A sprig on top, whatever is under it.
        for (let i = 0; i < 3; i++) {
            const a = 2.2 + i * 0.75
            mold.sheet(
                2,
                3,
                (u, v, p) => {
                    const w = (u - 0.5) * 0.075 * Math.sin(Math.PI * (0.1 + 0.88 * v))
                    p.set(
                        Math.sin(a) * v * 0.15 + Math.cos(a) * w,
                        0.415 + 0.05 * Math.sin(v * 2.6) + Math.abs(u - 0.5) * 0.02,
                        Math.cos(a) * v * 0.15 - Math.sin(a) * w,
                    )
                },
                i === 1 ? '#8fbf4a' : '#5f9a3e',
                { stuff: 'plain' },
            )
        }
    })
}

/** The heap, in greys: the material gives it the color of what is served. */
function heap(mold: Mold): void {
    const { rng } = mold
    mold.sheet(
        16,
        5,
        (u, v, p) => {
            const a = -(u === 1 ? 0 : u) * Math.PI * 2
            const r = 0.315 * (1 - v) * (1 + 0.05 * Math.sin(a * 5))
            p.set(
                Math.cos(a) * r,
                0.255 + 0.115 * Math.sin(v * 1.57) + 0.012 * Math.sin(a * 4 + v * 7),
                Math.sin(a) * r,
            )
        },
        '#c4c4c4',
        { stuff: 'moss' },
    )
    for (let i = 0; i < 19; i++) {
        const t = i / 18
        const a = i * 2.4
        const r = 0.265 * Math.sqrt(1 - t) * rng.range(0.85, 1.05)
        const s = rng.range(0.05, 0.08)
        mold.rock(
            Math.cos(a) * r,
            0.3 + 0.115 * t + rng.range(0, 0.015),
            Math.sin(a) * r,
            s * rng.range(0.9, 1.3),
            s * rng.range(0.7, 0.95),
            s,
            rng.pick(['#ffffff', '#e2e2e2', '#a8a8a8', '#d0c8c0']),
            { square: rng.range(0, 0.35), turn: rng.next() * 6, whole: true, dip: { stuff: 'moss' } },
        )
    }
}

/** Two fish that did not expect this. They look out over the rim. */
function fish(mold: Mold): void {
    for (const [turn, tip, long, x, z] of [
        [0.5, 0.5, 0.62, 0.02, 0.07],
        [2.5, 0.42, 0.52, -0.04, -0.08],
    ] as const) {
        mold.at(
            x,
            0.25,
            z,
            turn,
            () => {
                // Fat in the middle, blunt at the nose, thin at the tail.
                mold.sheet(
                    14,
                    16,
                    (u, v, q) => {
                        const a = (u === 1 ? 0 : u) * Math.PI * 2
                        const r = 0.105 * Math.sin(Math.PI * v ** 1.5) ** 0.7 + 0.016 * (1 - v)
                        q.set(Math.cos(a) * r * 0.78, Math.sin(a) * r + 0.05 * Math.sin(v * 3.1), (v - 0.45) * long)
                    },
                    (u, v) => {
                        const belly = Math.sin(u * Math.PI * 2) < -0.35
                        const mouth = v > 0.93 && !belly && Math.sin(u * Math.PI * 2) < 0
                        const gill = Math.abs(v - 0.7) < 0.035
                        return ink(mouth || gill ? '#7b8c9c' : belly ? '#ffffff' : v > 0.7 ? '#dce8f0' : '#b9cbd8')
                    },
                    { stuff: 'plain' },
                )
                // The tail, as a fan.
                for (const up of [-1, 1]) {
                    mold.sheet(
                        3,
                        3,
                        (u, v, q) => {
                            q.set(
                                (u - 0.5) * 0.02,
                                up * v * 0.12 * (0.35 + u * 0.65),
                                -0.45 * long + 0.03 - v * 0.09 - u * 0.05,
                            )
                        },
                        '#93a8ba',
                        { stuff: 'plain' },
                    )
                }
                mold.small(() => {
                    for (const side of [-1, 1]) {
                        mold.rock(side * 0.05, 0.065, long * 0.36, 0.024, 0.036, 0.036, '#ffffff', {
                            square: 0,
                            whole: true,
                            dip: { stuff: 'plain' },
                        })
                        mold.rock(side * 0.069, 0.066, long * 0.365, 0.01, 0.018, 0.018, '#10131c', {
                            square: 0,
                            whole: true,
                            dip: { stuff: 'plain' },
                        })
                    }
                })
            },
            -tip,
        )
    }
}

/** Where the slice was, as a turn about the middle. */
const gone = (a: number): boolean => a > 0.35 && a < 1.25

/** A round cake with honey over it, and one slice gone. Nobody says who. */
function cake(mold: Mold): void {
    mold.sheet(
        32,
        7,
        (u, v, q) => {
            const a = (u === 1 ? 0 : -u) * Math.PI * 2
            const turn = (a + Math.PI * 4) % (Math.PI * 2)
            // From the foot, up the side, over the edge, and to the middle.
            const side = Math.min(1, v / 0.45)
            const top = Math.max(0, (v - 0.45) / 0.55)
            const r = (0.27 + 0.015 * Math.sin(side * 3.1)) * (1 - top) * (gone(turn) ? 0.22 : 1)
            q.set(Math.cos(a) * r, 0.2 + side * 0.17 + 0.03 * Math.sin(top * 1.57), Math.sin(a) * r)
        },
        (u, v) => {
            const drip = 0.3 + 0.13 * Math.sin(u * 44) + 0.05 * Math.sin(u * 91)
            return ink(gone((1 - u) * Math.PI * 2) ? '#fff0c4' : v > drip ? '#ffd27a' : '#b98a5a')
        },
        { stuff: 'moss' },
    )
    // Nuts on top, one of them in the wrong place.
    for (const [x, z] of [
        [-0.13, 0.1],
        [-0.17, -0.05],
        [-0.04, -0.17],
        [0.1, -0.14],
        [-0.02, 0.19],
    ]) {
        mold.rock(x, 0.402, z, 0.032, 0.02, 0.024, '#8a5a34', {
            square: 0.1,
            turn: x * 40,
            whole: true,
            dip: { stuff: 'plain' },
        })
    }
}

/** What is in the bowl. The shapes are nearly white: `color` is the color of the food. */
export type DishId = 'heap' | 'fish' | 'cake'
export interface Dish {
    color: string
    shape: DishId
}
const DISHES: Record<DishId, (mold: Mold) => void> = { heap, fish, cake }

/** Supper, on the grass. */
export function createMeal(world: WorldUniforms, props: Material, steam: (on: boolean) => void): Meal {
    const group = new Group()
    group.name = 'meal'
    group.visible = false
    const ground = heightAt(BOWL.x, BOWL.z)
    group.position.set(BOWL.x, ground - 0.015, BOWL.z)
    group.rotation.set(0.03, 0.2, -0.035)
    const bowlMold = new Mold('bowl')
    buildBowl(bowlMold)
    // Snow does not lie on something hot.
    const foodLook: MeshLambertMaterial = propMaterial(world, { snow: 0 })
    const foods = new Map<DishId, BufferGeometry>()
    const foodOf = (id: DishId): BufferGeometry => {
        const made = foods.get(id)
        if (made) {
            return made
        }
        const mold = new Mold('food')
        DISHES[id](mold)
        const geometry = toGeometry(openAir(mold.finish()))
        foods.set(id, geometry)
        return geometry
    }
    const bowl = new Mesh(toGeometry(openAir(bowlMold.finish())), props)
    bowl.name = 'meal-bowl'
    const food = new Mesh(foodOf('heap'), foodLook)
    food.name = 'meal-food'
    for (const mesh of [bowl, food]) {
        mesh.castShadow = true
        mesh.receiveShadow = true
        group.add(mesh)
    }
    let ageS = Infinity
    let left = 1
    let leftWant = 1
    return {
        group,
        at: new Vector3(BOWL.x, ground + 0.36, BOWL.z),
        set(dish) {
            if (dish !== null) {
                foodLook.color.set(dish.color)
                food.geometry = foodOf(dish.shape)
                if (!group.visible) {
                    ageS = 0
                }
            }
            left = 1
            leftWant = 1
            food.position.y = 0
            food.scale.setScalar(1)
            group.visible = dish !== null
            steam(dish !== null)
        },
        eat() {
            leftWant = 0.3
        },
        update(dtS) {
            if (left > leftWant) {
                left = Math.max(leftWant, left - dtS * 0.4)
                // It shrinks to the bottom of the bowl.
                food.scale.set(0.6 + left * 0.4, left, 0.6 + left * 0.4)
                food.position.y = (1 - left) * 0.17
            }
            if (ageS < 1) {
                // It is put down with a thump.
                ageS += dtS
                const wide = 1 + 0.16 * Math.exp(-5 * ageS) * Math.cos(ageS * 19)
                group.scale.set(wide, 2 - wide, wide)
            } else {
                group.scale.setScalar(1)
            }
        },
        dispose() {
            bowl.geometry.dispose()
            for (const geometry of foods.values()) {
                geometry.dispose()
            }
            foodLook.dispose()
        },
    }
}
