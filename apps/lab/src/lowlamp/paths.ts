/** Ways through the ground: how long it takes to get somewhere, and the steps to it. */
import { MinHeap } from '@cutaway/core'

import { HEIGHT, WIDTH, cell } from './world.ts'

export const STEPS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
] as const

/** Seconds from one tile into the next, or Infinity where there is no way. */
export type Cost = (x: number, y: number, dx: number, dy: number) => number

/** One flood's answer: the time to every tile, and the tile each was reached from. */
export class Flood {
    readonly time = new Float64Array(WIDTH * HEIGHT)
    readonly #from = new Int32Array(WIDTH * HEIGHT)
    readonly #heap = new MinHeap(WIDTH * HEIGHT * 4)

    /** Floods outward from the given tiles until nothing is left within `limit` seconds. */
    run(starts: Iterable<number>, cost: Cost, limit = Infinity): void {
        const { time } = this
        const from = this.#from
        const heap = this.#heap
        time.fill(Infinity)
        from.fill(-1)
        heap.clear()
        for (const start of starts) {
            time[start] = 0
            heap.push(start, 0)
        }
        while (heap.size > 0) {
            const at = heap.lowest
            const i = heap.pop()
            if (at > (time[i] ?? 0)) {
                continue
            }
            const x = i % WIDTH
            const y = (i - x) / WIDTH
            for (const [dx, dy] of STEPS) {
                const nx = x + dx
                const ny = y + dy
                if (nx < 0 || ny < 0 || nx >= WIDTH || ny >= HEIGHT) {
                    continue
                }
                const next = at + cost(x, y, dx, dy)
                const n = cell(nx, ny)
                if (next < (time[n] ?? 0) && next <= limit) {
                    time[n] = next
                    from[n] = i
                    heap.push(n, next)
                }
            }
        }
    }

    timeTo(x: number, y: number): number {
        return this.time[cell(x, y)] ?? Infinity
    }

    /** The tiles from a tile back to where the flood began, the tile itself first. */
    trace(x: number, y: number): number[] {
        const out: number[] = []
        if (!Number.isFinite(this.timeTo(x, y))) {
            return out
        }
        for (let i = cell(x, y); i >= 0; i = this.#from[i] ?? -1) {
            out.push(i)
        }
        return out
    }
}
