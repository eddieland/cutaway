import { createMood, moodAt } from './app/moods.ts'
// Breaker app/scene.ts. Same data on the CPU for both renderers.
import type { Rider } from './core/rider.ts'
import { ACROSS, createSlice, rowOf, sliceAt } from './core/wave.ts'

export const SEA = 26
export const LINES = SEA + ACROSS + SEA
/** What of the light goes with the water, and not with the rider. */
const WATER = ['deep', 'jade', 'glow', 'foam'] as const
export function grid(columns: number) {
    const position = new Float32Array(columns * LINES * 3)
    const index = new Uint32Array((columns - 1) * (LINES - 1) * 6)
    for (let c = 0; c < columns; c++) {
        for (let l = 0; l < LINES; l++) {
            const at = (c * LINES + l) * 3
            position[at] = c
            position[at + 1] = l
        }
    }
    let i = 0
    for (let c = 0; c + 1 < columns; c++) {
        for (let l = 0; l + 1 < LINES; l++) {
            const a = c * LINES + l
            for (const corner of [a, a + 1, a + LINES, a + 1, a + LINES + 1, a + LINES]) {
                index[i++] = corner
            }
        }
    }
    return { position, index }
}
export function strips(add: (name: string, color: number, position: number[], index: number[]) => void) {
    const rows = 40
    /** One strip along the board between two shares of its half width. */
    const strip = (name: string, color: number, from: number, to: number, lift: number): void => {
        const position: number[] = []
        const index: number[] = []
        for (let i = 0; i <= rows; i++) {
            const t = i / rows
            const half = 0.25 * Math.sqrt(Math.max(0, 1 - t ** 2.6)) * (0.8 + 0.2 * Math.min(1, t * 3))
            const rise = 0.42 * Math.max(0, t - 0.4) ** 2 + lift
            const x = -0.7 + t * 2.25
            position.push(x, rise - 0.03 * from ** 2, half * from, x, rise - 0.03 * to ** 2, half * to)
            if (i < rows) {
                const a = i * 2
                index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
            }
        }
        add(name, color, position, index)
    }
    strip('board-deck-left', 0x8d7f78, -0.94, -0.03, 0)
    strip('board-deck-right', 0xa8988a, 0.03, 0.94, 0)
    strip('board-stringer', 0x1a1c33, -0.05, 0.05, 0.002)
    strip('board-rail-left', 0xe0662a, -1, -0.92, 0.002)
    strip('board-rail-right', 0xe0662a, 0.92, 1, 0.002)
}
export function columnsFor(columns: number) {
    const slice = createSlice()
    const here = createMood()
    const ahead = Math.round(columns * 0.72)
    const behind = columns - ahead
    const reach = Float32Array.from({ length: columns }, (_, i) => {
        const j = i - behind
        return j < 0 ? j * 1.1 - 420 * (-j / behind) ** 3 : j * 0.85 + 2500 * (j / ahead) ** 3
    })

    return (rider: Rider, data: Float32Array) => {
        for (let i = 0; i < columns; i++) {
            const x = rider.x + (reach[i] ?? 0)
            sliceAt(x, rider.breakX, slice)
            const a = i * 4
            data[a] = x
            data[a + 1] = slice.wallZ
            data[a + 2] = slice.heightM
            data[a + 3] = rowOf(slice.turnDeg)
            const b = (columns + i) * 4
            data[b] = slice.shape
            data[b + 1] = slice.shape2
            data[b + 2] = slice.mix
            data[b + 3] = slice.wide
            const c = (columns * 2 + i) * 4
            data[c] = slice.foam
            data[c + 1] = x - rider.breakX
            data[c + 2] = slice.turnDeg
            moodAt(x, here, WATER)
            data.set(here.deep, (columns * 3 + i) * 4)
            data[(columns * 3 + i) * 4 + 3] = here.foam[0]
            data.set(here.jade, (columns * 4 + i) * 4)
            data[(columns * 4 + i) * 4 + 3] = here.foam[1]
            data.set(here.glow, (columns * 5 + i) * 4)
        }
    }
}
