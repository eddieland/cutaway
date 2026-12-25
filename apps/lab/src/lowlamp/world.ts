/** The ground: what each tile is, and how a seed makes all of it. No drawing and no page here. */
import { createRng } from '@cutaway/core'
import type { Rng } from '@cutaway/core'

export const WIDTH = 60
/** Row 0 is the surface, where the camp stands. The ground starts at row 1. */
export const LAYER_ROWS = 38
export const HALLS_TOP = 1 + LAYER_ROWS * 4
const ROOM_FLOORS = [HALLS_TOP + 4, HALLS_TOP + 13, HALLS_TOP + 22] as const
/** The door over the last room, and the room itself. */
export const SEAL_ROW = HALLS_TOP + 29
export const LAST_TOP = SEAL_ROW + 2
export const HEIGHT = LAST_TOP + 11
export const CAMP_X = 29
export const GREAT_LAMP = { x: 30, y: HEIGHT - 3 } as const

export const OPEN = 0
export const GROUND = 1
export const SAND = 2
export const BOULDER = 3
export const GAS = 4
/** Never breaks. */
export const WALL = 5
/** The door that opens when every old lamp burns. */
export const SEAL = 6

export const ORE = 1
export const RICH = 2

export const FULL_WATER = 8

export interface OldLamp {
    x: number
    y: number
    lit: boolean
}

export interface World {
    seed: number
    kind: Uint8Array
    /** Ore inside a solid tile, or lying loose in an open one. */
    ore: Uint8Array
    /** 0 to 4. */
    layer: Uint8Array
    /** 0 to `FULL_WATER`. */
    water: Uint8Array
    /** How much of the tile the pick has worn away already. */
    worn: Float32Array
    /** 1 when a light has shown it once. */
    seen: Uint8Array
    lamps: OldLamp[]
}

export const cell = (x: number, y: number): number => y * WIDTH + x
export const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < WIDTH && y < HEIGHT

/** Reads outside the world find the wall that never breaks. */
export function kindAt(world: World, x: number, y: number): number {
    return inside(x, y) ? (world.kind[cell(x, y)] ?? WALL) : WALL
}

export function layerAt(world: World, x: number, y: number): number {
    return world.layer[cell(x, Math.max(0, Math.min(HEIGHT - 1, y)))] ?? 0
}

export function oreAt(world: World, x: number, y: number): number {
    return inside(x, y) ? (world.ore[cell(x, y)] ?? 0) : 0
}

export function waterAt(world: World, x: number, y: number): number {
    return inside(x, y) ? (world.water[cell(x, y)] ?? 0) : 0
}

function* blob(rng: Rng, cx: number, cy: number, size: number): Generator<[number, number]> {
    let x = cx
    let y = cy
    for (let i = 0; i < size; i++) {
        yield [x, y]
        if (rng.chance(0.55)) {
            x += rng.chance(0.5) ? 1 : -1
        } else {
            y += rng.chance(0.5) ? 1 : -1
        }
    }
}

function emptyWorld(seed: number): World {
    const cells = WIDTH * HEIGHT
    return {
        seed,
        kind: new Uint8Array(cells),
        ore: new Uint8Array(cells),
        layer: new Uint8Array(cells),
        water: new Uint8Array(cells),
        worn: new Float32Array(cells),
        seen: new Uint8Array(cells),
        lamps: [],
    }
}

/** Every layer's edge waves a little, so that it reads as ground and not as a table. */
function layTheGround(world: World, rng: Rng): void {
    const phase = rng.range(0, 6)
    for (let y = 0; y < HEIGHT; y++) {
        for (let x = 0; x < WIDTH; x++) {
            const i = cell(x, y)
            const wave = Math.round(Math.sin(x * 0.45 + phase + y * 0.05) * 1.1 + Math.sin(x * 0.17 + phase * 2) * 1.2)
            const row = y > HALLS_TOP + 3 || y < 4 ? y : y + wave
            world.layer[i] = Math.max(0, Math.min(4, Math.floor((row - 1) / LAYER_ROWS)))
            world.kind[i] = y === 0 ? OPEN : GROUND
            if (y > 0 && (x === 0 || x === WIDTH - 1 || y >= HEIGHT - 2)) {
                world.kind[i] = WALL
            }
        }
    }
}

/** Puts `put` on solid ground of one layer in small patches. */
function scatter(world: World, rng: Rng, layer: number, patches: number, size: number, put: (i: number) => void): void {
    for (let n = 0; n < patches; n++) {
        const x = 1 + rng.int(WIDTH - 2)
        const y = 2 + layer * LAYER_ROWS + rng.int(LAYER_ROWS)
        for (const [bx, by] of blob(rng, x, y, size)) {
            if (by > 1 && kindAt(world, bx, by) === GROUND && layerAt(world, bx, by) === layer) {
                put(cell(bx, by))
            }
        }
    }
}

function buildTheHalls(world: World, rng: Rng): void {
    const carve = (x0: number, y0: number, x1: number, y1: number): void => {
        for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
                world.kind[cell(x, y)] = OPEN
                world.ore[cell(x, y)] = 0
                world.layer[cell(x, y)] = 4
            }
        }
    }
    const empty = rng.int(6)
    let room = 0
    for (const top of ROOM_FLOORS) {
        for (const left of [5 + rng.int(7), 35 + rng.int(7)]) {
            const y = top + rng.int(3)
            const width = 11 + rng.int(3)
            const right = left + width
            carve(left, y, right, y + 4)
            // Rubble on the floor, so that a room does not look swept.
            for (const x of [left + rng.int(3), right - rng.int(3)]) {
                world.kind[cell(x, y + 4)] = GROUND
            }
            if (room === empty) {
                for (let n = 0; n < 7; n++) {
                    world.ore[cell(left + 3 + n, y + 4)] = n % 3 === 0 ? RICH : ORE
                }
            } else {
                world.lamps.push({ x: left + 4 + rng.int(width - 7), y: y + 4, lit: false })
            }
            room += 1
        }
    }
    for (let x = 1; x < WIDTH - 1; x++) {
        for (let y = SEAL_ROW; y < HEIGHT - 1; y++) {
            world.kind[cell(x, y)] = WALL
            world.ore[cell(x, y)] = 0
        }
    }
    carve(GREAT_LAMP.x - 9, LAST_TOP, GREAT_LAMP.x + 9, HEIGHT - 3)
    for (let x = GREAT_LAMP.x - 2; x <= GREAT_LAMP.x + 2; x++) {
        world.kind[cell(x, SEAL_ROW)] = SEAL
        world.kind[cell(x, SEAL_ROW + 1)] = SEAL
    }
    // A shallow porch above the door, so that it can be found.
    carve(GREAT_LAMP.x - 4, SEAL_ROW - 3, GREAT_LAMP.x + 4, SEAL_ROW - 1)
}

export function createWorld(seed: number): World {
    const world = emptyWorld(seed)
    const rng = createRng(seed)
    layTheGround(world, rng.fork('ground'))
    const veins = rng.fork('veins')
    const PATCHES = [90, 100, 130, 165, 70] as const
    for (const [layer, patches] of PATCHES.entries()) {
        scatter(world, veins, layer, patches, 3, (i) => {
            world.ore[i] = veins.chance(0.05 + layer * 0.01) ? RICH : ORE
        })
    }
    const rules = rng.fork('rules')
    scatter(world, rules, 0, 50, 14, (i) => {
        if (world.ore[i] === 0) {
            world.kind[i] = SAND
        }
    })
    scatter(world, rules, 1, 22, 13, (i) => {
        world.kind[i] = OPEN
        world.ore[i] = 0
        world.water[i] = FULL_WATER
    })
    scatter(world, rules, 2, 48, 2, (i) => {
        world.kind[i] = GAS
        world.ore[i] = 0
    })
    for (let layer = 0; layer < 4; layer++) {
        scatter(world, rules, layer, 14 + layer * 4, 3, (i) => {
            if (world.ore[i] === 0) {
                world.kind[i] = BOULDER
            }
        })
    }
    // The first minute must not hang on luck: ore just under the camp, on both sides.
    for (const [x, y] of [
        [CAMP_X + 1, 3],
        [CAMP_X + 2, 3],
        [CAMP_X - 1, 5],
        [CAMP_X - 2, 5],
        [CAMP_X - 2, 6],
        [CAMP_X + 2, 7],
        [CAMP_X + 3, 7],
        [CAMP_X, 9],
    ] as const) {
        world.kind[cell(x, y)] = GROUND
        world.ore[cell(x, y)] = ORE
    }
    // And a new layer shows its color as you come in, under the camp where the first shaft goes.
    const welcome = rng.fork('welcome')
    for (let n = 0; n < 18; n++) {
        const layer = 1 + (n % 3)
        const x = CAMP_X - 9 + 3 * Math.floor(n / 3) + welcome.int(3)
        const y = 2 + layer * LAYER_ROWS + welcome.int(6)
        for (const i of [cell(x, y), cell(x + 1, y), cell(x + welcome.int(2), y + 1)]) {
            world.kind[i] = GROUND
            world.ore[i] = ORE
            world.water[i] = 0
        }
    }
    buildTheHalls(world, rng.fork('halls'))
    return world
}
