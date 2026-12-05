/**
 * E6.15 Torchlight: block light is a flood fill.
 *
 * The flood itself, and the two floods that undo it, are in `core` (block-light.ts), where the next voxel exhibit
 * can use them. Read that file first: it is the lesson, and it is one page. The rule it keeps true is
 *
 *   level(cell) = the brightest of: its own torch, and each neighbor's level minus one
 *
 * This file is what the exhibit adds round it: where torches and the lantern may stand in E6.8's hill, the path
 * the lantern rides, and how the levels are packed for the picture. All of it is a function of the hill's blocks
 * and a seed, so its counts can be checked with no screen.
 */
import { AIR, HILL_X, HILL_Y, HILL_Z, hashCell, hillIndex } from '@cutaway/core'
import type { BlockLight, LightWave } from '@cutaway/core'

export const CELLS = HILL_X * HILL_Y * HILL_Z
const LAYER = HILL_X * HILL_Z

/** How far above a cell rock is looked for, to call the cell "under a roof": a cave, an arch or a ledge. */
const ROOF_REACH = 8

/** What a texel holds for a solid block. Air holds its light level, 0 to 15. */
export const SOLID_TEXEL = 255

/** Torch brightness on the slider, and what the lantern carries. */
export const TORCH_LEVELS = [8, 9, 10, 11, 12, 13, 14, 15] as const
export const LANTERN_LEVEL = 12
export const MAX_TORCHES = 32

/**
 * Mark every air cell that has rock over it within reach: 1 in `out`, else 0. This is where a torch shows best
 * and where the lantern rides. One pass down each column, remembering how far up the last rock was.
 */
export function markRoofed(blocks: Uint8Array, out: Uint8Array): number {
    let count = 0
    for (let z = 0; z < HILL_Z; z++) {
        for (let x = 0; x < HILL_X; x++) {
            let sinceRock = ROOF_REACH + 1
            for (let y = HILL_Y - 1; y >= 0; y--) {
                const cell = hillIndex(x, y, z)
                if (blocks[cell] === AIR) {
                    sinceRock += 1
                    out[cell] = sinceRock <= ROOF_REACH ? 1 : 0
                    count += out[cell] ?? 0
                } else {
                    sinceRock = 0
                    out[cell] = 0
                }
            }
        }
    }
    return count
}

/** A roofed cell with rock directly under it: a cave floor, somewhere to stand a torch. */
function isFloor(blocks: Uint8Array, roofed: Uint8Array, cell: number): boolean {
    return roofed[cell] === 1 && cell >= LAYER && blocks[cell - LAYER] !== AIR
}

/**
 * A cave floor within two steps, level, of air under the open sky: the mouth of a cave, or the back of a ledge.
 * A torch here can be seen from outside, and its light spills out over the hillside.
 */
export function isMouth(blocks: Uint8Array, roofed: Uint8Array, x: number, y: number, z: number): boolean {
    if (!isFloor(blocks, roofed, hillIndex(x, y, z))) {
        return false
    }
    for (let reach = 1; reach <= 2; reach++) {
        for (const [dx, dz] of [
            [reach, 0],
            [-reach, 0],
            [0, reach],
            [0, -reach],
        ] as const) {
            const nx = x + dx
            const nz = z + dz
            if (nx < 0 || nz < 0 || nx >= HILL_X || nz >= HILL_Z) {
                continue
            }
            const cell = hillIndex(nx, y, nz)
            if (blocks[cell] === AIR && roofed[cell] === 0) {
                return true
            }
        }
    }
    return false
}

/**
 * Which way a cave mouth opens: the compass direction, of eight, with the most open sky within six steps of the
 * cell at its own height. As an angle round the y axis, 0 towards +z, for the camera to stand on that side.
 */
export function mouthFacing(blocks: Uint8Array, roofed: Uint8Array, cell: number): number {
    const x = cell % HILL_X
    const z = Math.floor(cell / HILL_X) % HILL_Z
    const y = Math.floor(cell / LAYER)
    let best = 0
    let bestOpen = -1
    for (let direction = 0; direction < 8; direction++) {
        const dx = Math.round(Math.sin((direction * Math.PI) / 4))
        const dz = Math.round(Math.cos((direction * Math.PI) / 4))
        let open = 0
        for (let reach = 1; reach <= 6; reach++) {
            const nx = x + dx * reach
            const nz = z + dz * reach
            const outside = nx < 0 || nz < 0 || nx >= HILL_X || nz >= HILL_Z
            const at = outside ? -1 : hillIndex(nx, y, nz)
            // Past the diorama's edge is open too: its sides are cut away.
            open += outside || (blocks[at] === AIR && roofed[at] === 0) ? 1 : 0
        }
        if (open > bestOpen) {
            bestOpen = open
            best = direction
        }
    }
    return (best * Math.PI) / 4
}

/**
 * The torches the hill opens with: up to `count` cave mouths that face the camera's side, chosen by hash so the same
 * seed lights the same caves, and no two within `TORCH_SPACING` steps of each other. The first stands in layer
 * `firstZ` if a mouth can be found there, which is where the Lens cuts the hill, so that the cut has light on it.
 * Writes cells into `out` and returns how many.
 */
export function startingTorches(
    blocks: Uint8Array,
    roofed: Uint8Array,
    seed: number,
    firstZ: number,
    count: number,
    out: Int32Array,
): number {
    let found = 0
    while (found < count) {
        // The first is looked for in its layer alone, and anywhere if that layer has none.
        let next = found === 0 ? lowestMouth(blocks, roofed, seed, firstZ, out, 0) : -1
        if (next === -1) {
            next = lowestMouth(blocks, roofed, seed, -1, out, found)
        }
        if (next === -1) {
            break
        }
        out[found++] = next
    }
    return found
}

/** Torches stand at least this many steps apart. */
const TORCH_SPACING = 14

/**
 * Of every mouth still allowed, the one with the lowest hash, or -1. Allowed: facing the camera's side, inside
 * layer `layerZ` (-1 for any), and far enough from the `found` torches already in `chosen`.
 */
function lowestMouth(
    blocks: Uint8Array,
    roofed: Uint8Array,
    seed: number,
    layerZ: number,
    chosen: Int32Array,
    found: number,
): number {
    let best = -1
    let bestHash = Infinity
    for (let cell = 0; cell < CELLS; cell++) {
        const x = cell % HILL_X
        const z = Math.floor(cell / HILL_X) % HILL_Z
        const y = Math.floor(cell / LAYER)
        const inside = x >= 2 && z >= 2 && y >= 2 && x < HILL_X - 2 && z < HILL_Z - 2 && y < HILL_Y - 12
        const hash = hashCell(seed + 8501, cell, 0)
        if (!inside || (layerZ >= 0 && z !== layerZ) || hash >= bestHash || !isMouth(blocks, roofed, x, y, z)) {
            continue
        }
        // Only mouths that open towards +x or +z: the sides the camera starts on.
        let allowed = mouthFacing(blocks, roofed, cell) <= Math.PI / 2 + 0.01
        for (let n = 0; n < found; n++) {
            allowed &&= stepsBetween(cell, chosen[n] ?? 0) >= TORCH_SPACING
        }
        if (allowed) {
            best = cell
            bestHash = hash
        }
    }
    return best
}

/** Steps from one cell to another through open air: the sum of the differences along each axis. */
export function stepsBetween(a: number, b: number): number {
    const dx = (a % HILL_X) - (b % HILL_X)
    const dz = (Math.floor(a / HILL_X) % HILL_Z) - (Math.floor(b / HILL_X) % HILL_Z)
    const dy = Math.floor(a / LAYER) - Math.floor(b / LAYER)
    return Math.abs(dx) + Math.abs(dy) + Math.abs(dz)
}

/**
 * The lantern's ride: a path of cells, each beside the last, through roofed air. From a cave mouth it floods
 * outward through the roofed cells, a plain breadth-first search (the same flood as the light's, with nothing
 * fading), and the ride is the way to the farthest cell that reached. The lantern goes there and back. Several
 * starts are tried and the longest ride kept. `parent` and `queue` are scratch, one entry a cell; the path is
 * written to `out`, and its length returned (0 if the hill has no cave to ride).
 */
export function lanternPath(
    blocks: Uint8Array,
    roofed: Uint8Array,
    seed: number,
    parent: Int32Array,
    queue: Int32Array,
    out: Int32Array,
): number {
    let best = 0
    for (let attempt = 0, starts = 0; attempt < 4000 && starts < 12; attempt++) {
        const h = hashCell(seed + 8502, attempt, 0)
        const sx = 2 + (h % (HILL_X - 4))
        const sy = 2 + ((h >>> 8) % (HILL_Y - 14))
        const sz = 2 + ((h >>> 16) % (HILL_Z - 4))
        const start = hillIndex(sx, sy, sz)
        if (!isMouth(blocks, roofed, sx, sy, sz)) {
            continue
        }
        starts += 1
        parent.fill(-1)
        parent[start] = start
        queue[0] = start
        let head = 0
        let tail = 1
        let last = start
        while (head < tail) {
            const cell = queue[head++] ?? 0
            last = cell
            const x = cell % HILL_X
            const z = Math.floor(cell / HILL_X) % HILL_Z
            const y = Math.floor(cell / LAYER)
            // Six neighbors, kept inside the hill.
            const around = [
                x > 0 ? cell - 1 : -1,
                x < HILL_X - 1 ? cell + 1 : -1,
                z > 0 ? cell - HILL_X : -1,
                z < HILL_Z - 1 ? cell + HILL_X : -1,
                y > 0 ? cell - LAYER : -1,
                y < HILL_Y - 1 ? cell + LAYER : -1,
            ]
            for (const next of around) {
                if (next >= 0 && roofed[next] === 1 && parent[next] === -1) {
                    parent[next] = cell
                    queue[tail++] = next
                }
            }
        }
        // Breadth-first: the last cell reached is the farthest. Walk its parents home to count the steps.
        let length = 1
        for (let cell = last; cell !== start; cell = parent[cell] ?? start) {
            length += 1
        }
        if (length > best) {
            best = length
            let at = length - 1
            for (let cell = last; at >= 0; cell = parent[cell] ?? start) {
                out[at--] = cell
            }
        }
    }
    return best
}

/** Where the lantern is on its ride at step `n`: out along the path and back again, for ever. */
export function rideIndex(n: number, length: number): number {
    if (length <= 1) {
        return 0
    }
    const lap = n % (2 * (length - 1))
    return lap < length ? lap : 2 * (length - 1) - lap
}

/**
 * Pack the world for the picture: one byte a cell, the light level where there is air and `SOLID_TEXEL` where
 * there is rock. The shader reads the cell in front of each face. Returns how many cells are lit.
 */
export function packTexels(blocks: Uint8Array, levels: Uint8Array, out: Uint8Array): number {
    let lit = 0
    for (let cell = 0; cell < CELLS; cell++) {
        const level = levels[cell] ?? 0
        out[cell] = blocks[cell] === AIR ? level : SOLID_TEXEL
        lit += level > 0 ? 1 : 0
    }
    return lit
}

/**
 * Move a light from one cell to another, as the lantern does every step: light the new cell first and then take
 * the old one away, so the cells both pools share are never cleared and lit again. With `undo` off the old cell
 * is only cleared, the bug, and the lantern leaves its glow behind all along its ride.
 */
export function moveLight(
    light: BlockLight,
    wave: LightWave,
    from: number,
    to: number,
    level: number,
    undo: boolean,
): void {
    if (to >= 0) {
        light.place(to, level, wave)
        light.settle(wave)
    }
    if (from >= 0 && from !== to) {
        if (undo) {
            light.remove(from, wave)
            light.settle(wave)
        } else {
            light.removeByClearingItsCell(from)
        }
    }
}
