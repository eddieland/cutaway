import { PALETTE } from '@cutaway/core'
import type { DebugDraw } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'
import type { Siege } from '@cutaway/sim'

import type { SiegeScene } from './scene.ts'

/** Where a cell's centre is in the world. */
function cellX(scene: SiegeScene, siege: Siege, cell: number): number {
    return scene.cornerX + ((cell % siege.grid.width) + 0.5) * siege.grid.cellM
}
function cellZ(scene: SiegeScene, siege: Siege, cell: number): number {
    return scene.cornerZ + (Math.floor(cell / siege.grid.width) + 0.5) * siege.grid.cellM
}

/** The entrance and the gate, in every view. */
export function drawEnds(gfx: ExhibitGfx, scene: SiegeScene, siege: Siege): void {
    const { cellM } = siege.grid
    const first = siege.goals[0] ?? 0
    const last = siege.goals.at(-1) ?? 0
    const x1 = scene.cornerX + scene.widthM
    const z0 = cellZ(scene, siege, first) - cellM / 2
    const z1 = cellZ(scene, siege, last) + cellM / 2
    gfx.debug.box(x1 - cellM, 0, z0, x1, 2.4, z1, PALETTE.frustum.hex)
    gfx.debug.label('the gate', x1, 3, (z0 + z1) / 2, PALETTE.frustum.hex)
    const ink = PALETTE.ink.hex
    gfx.debug.box(scene.cornerX, 0, scene.cornerZ, scene.cornerX + cellM, 0.1, scene.cornerZ + scene.depthM, ink, true)
}

/** Recent shots, kept for a moment so that the eye can catch them. */
export interface Flashes {
    readonly from: Int32Array
    readonly to: Int32Array
    readonly untilS: Float32Array
    next: number
}

export function createFlashes(capacity: number): Flashes {
    return {
        from: new Int32Array(capacity),
        to: new Int32Array(capacity),
        untilS: new Float32Array(capacity).fill(-1),
        next: 0,
    }
}

/** Remember the shots of the tick just played. */
export function noteShots(flashes: Flashes, siege: Siege, untilS: number): void {
    for (let s = 0; s < siege.shotCount; s++) {
        flashes.from[flashes.next] = siege.towerCell[siege.shotTower[s] ?? 0] ?? 0
        flashes.to[flashes.next] = siege.shotCell[s] ?? 0
        flashes.untilS[flashes.next] = untilS
        flashes.next = (flashes.next + 1) % flashes.from.length
    }
}

/** A line from each tower that has just fired to the cell it hit, and a box round everything the shot reached. */
export function drawShots(gfx: ExhibitGfx, scene: SiegeScene, siege: Siege, flashes: Flashes, timeS: number): void {
    const reach = siege.grid.cellM * 1.5
    for (let f = 0; f < flashes.from.length; f++) {
        if ((flashes.untilS[f] ?? -1) < timeS) {
            continue
        }
        const from = flashes.from[f] ?? 0
        const to = flashes.to[f] ?? 0
        const x = cellX(scene, siege, to)
        const z = cellZ(scene, siege, to)
        gfx.debug.line(cellX(scene, siege, from), 2.6, cellZ(scene, siege, from), x, 0.5, z, PALETTE.frustum.hex)
        gfx.debug.box(x - reach, 0.05, z - reach, x + reach, 0.2, z + reach, PALETTE.frustum.hex)
    }
}

/**
 * The path from the entrance to the gate, as a line. In the Lens it is always there; `everywhere` also
 * draws it for the views outside, which the exhibit asks for briefly whenever the path has just changed.
 */
export function drawPath(
    draw: DebugDraw,
    scene: SiegeScene,
    siege: Siege,
    path: Int32Array,
    count: number,
    label: string,
): void {
    const hex = PALETTE.drawn.hex
    for (let p = 0; p + 1 < count; p++) {
        const a = path[p] ?? 0
        const b = path[p + 1] ?? 0
        draw.line(
            cellX(scene, siege, a),
            0.3,
            cellZ(scene, siege, a),
            cellX(scene, siege, b),
            0.3,
            cellZ(scene, siege, b),
            hex,
        )
    }
    const middle = path[count >> 1] ?? 0
    draw.label(label, cellX(scene, siege, middle), 0.8, cellZ(scene, siege, middle), hex)
}

/** Under the Lens: each tower's reach, as an eight-sided ring on the ground. */
export function drawRanges(gfx: ExhibitGfx, scene: SiegeScene, siege: Siege): void {
    const radius = siege.config.towerRangeCells * siege.grid.cellM
    for (let t = 0; t < siege.towerCount; t++) {
        const cell = siege.towerCell[t] ?? 0
        const x = cellX(scene, siege, cell)
        const z = cellZ(scene, siege, cell)
        for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2
            const b = ((k + 1) / 8) * Math.PI * 2
            gfx.debugLens.line(
                x + Math.cos(a) * radius,
                0.15,
                z + Math.sin(a) * radius,
                x + Math.cos(b) * radius,
                0.15,
                z + Math.sin(b) * radius,
                PALETTE.ink.hex,
                true,
            )
        }
    }
}
