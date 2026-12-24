/** The land the raiders cross: which ground is slow, and the cheapest way over it to a place. */
import { MinHeap, fractalNoise2 } from '@cutaway/core'

/** The side of one square of the grid, in world units. The whole field is about 360 by 520 of them. */
const CELL = 8
/** Raiders start and end this far outside the field, in the dark. */
export const EDGE = 26
const PAD = EDGE + 14
/** What a wall adds to a square under it. Going round is nearly always cheaper, so a wall turns a stream aside. */
const WALL_COST = 30

export interface Spot {
    x: number
    y: number
}

export interface Wall extends Spot {
    angle: number
}

export const WALL_LENGTH = 54

/** How far a point is from a wall, a line with round ends. */
export function wallDistance(wall: Wall, x: number, y: number): number {
    const cos = Math.cos(wall.angle)
    const sin = Math.sin(wall.angle)
    const along = Math.max(-WALL_LENGTH / 2, Math.min(WALL_LENGTH / 2, (x - wall.x) * cos + (y - wall.y) * sin))
    return Math.hypot(x - wall.x - along * cos, y - wall.y - along * sin)
}

/** 0 on open ground, 1 in the thickest wood. The picture draws trees from the same number, so a wood can be read. */
export function woods(seed: number, x: number, y: number): number {
    const height = fractalNoise2(seed, x / 74 + 40, y / 74 + 40, 2, 0.5)
    return Math.max(0, Math.min(1, (height - 0.12) * 2.2))
}

/** One way down to one goal: in every square, the direction to go. */
export class Way {
    readonly #cols: number
    readonly #rows: number
    readonly #dirX: Float32Array
    readonly #dirY: Float32Array

    constructor(cols: number, rows: number, dirX: Float32Array, dirY: Float32Array) {
        this.#cols = cols
        this.#rows = rows
        this.#dirX = dirX
        this.#dirY = dirY
    }

    /** Blends the four nearest squares, so a path bends instead of turning in steps. Writes a unit vector to `out`. */
    at(x: number, y: number, out: Spot): void {
        const gx = Math.max(0, Math.min(this.#cols - 1.001, (x + PAD) / CELL - 0.5))
        const gy = Math.max(0, Math.min(this.#rows - 1.001, (y + PAD) / CELL - 0.5))
        const cx = Math.floor(gx)
        const cy = Math.floor(gy)
        const tx = gx - cx
        const ty = gy - cy
        let dx = 0
        let dy = 0
        for (let corner = 0; corner < 4; corner++) {
            const right = corner & 1
            const below = corner >> 1
            const weight = (right ? tx : 1 - tx) * (below ? ty : 1 - ty)
            const i = (cy + below) * this.#cols + cx + right
            dx += (this.#dirX[i] ?? 0) * weight
            dy += (this.#dirY[i] ?? 0) * weight
        }
        const length = Math.hypot(dx, dy) || 1
        out.x = dx / length
        out.y = dy / length
    }
}

export class Land {
    readonly #cols: number
    readonly #rows: number
    /** What a step costs in each square, before any trail: woods are slow. */
    readonly #ground: Float32Array

    constructor(seed: number, width: number, height: number) {
        this.#cols = Math.ceil((width + PAD * 2) / CELL)
        this.#rows = Math.ceil((height + PAD * 2) / CELL)
        this.#ground = new Float32Array(this.#cols * this.#rows)
        for (let i = 0; i < this.#ground.length; i++) {
            this.#ground[i] = 1 + woods(seed, this.#x(i), this.#y(i)) * 3.5
        }
    }

    #x(i: number): number {
        return ((i % this.#cols) + 0.5) * CELL - PAD
    }

    #y(i: number): number {
        return (Math.floor(i / this.#cols) + 0.5) * CELL - PAD
    }

    #index(x: number, y: number): number {
        const cx = Math.max(0, Math.min(this.#cols - 1, Math.floor((x + PAD) / CELL)))
        const cy = Math.max(0, Math.min(this.#rows - 1, Math.floor((y + PAD) / CELL)))
        return cy * this.#cols + cx
    }

    /** How worn the ground is by these trails: each one marks the squares it crosses, and a little beside them. */
    wear(trails: readonly { readonly points: readonly Spot[]; readonly strength: number }[]): Float32Array {
        const worn = new Float32Array(this.#ground.length)
        for (const trail of trails) {
            for (const point of trail.points) {
                const i = this.#index(point.x, point.y)
                worn[i] = (worn[i] ?? 0) + trail.strength
                for (const beside of [i - 1, i + 1, i - this.#cols, i + this.#cols]) {
                    if (beside >= 0 && beside < worn.length) {
                        worn[beside] = (worn[beside] ?? 0) + trail.strength * 0.5
                    }
                }
            }
        }
        return worn
    }

    /** The cheapest way from everywhere to `goal`. Worn ground is up to three times as cheap: streams join. */
    wayTo(goal: Spot, walls: readonly Wall[], worn: Float32Array | null): Way {
        const count = this.#ground.length
        const cost = new Float32Array(count)
        for (let i = 0; i < count; i++) {
            const w = worn?.[i] ?? 0
            cost[i] = (this.#ground[i] ?? 1) * (1 - 0.68 * (w / (w + 0.7)))
            for (const wall of walls) {
                if (Math.abs(wall.x - this.#x(i)) < 38 && wallDistance(wall, this.#x(i), this.#y(i)) < 9) {
                    cost[i] = WALL_COST
                }
            }
        }
        const far = new Float32Array(count).fill(Infinity)
        const heap = new MinHeap(count * 8)
        const start = this.#index(goal.x, goal.y)
        far[start] = 0
        heap.push(start, 0)
        while (heap.size > 0) {
            const lowest = heap.lowest
            const i = heap.pop()
            if (lowest <= (far[i] ?? 0) + 1e-3) {
                this.#spread(i, cost, far, heap)
            }
        }
        return this.#downhill(goal, far)
    }

    #spread(i: number, cost: Float32Array, far: Float32Array, heap: MinHeap): void {
        const cx = i % this.#cols
        const cy = Math.floor(i / this.#cols)
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const nx = cx + dx
                const ny = cy + dy
                if ((dx || dy) && nx >= 0 && ny >= 0 && nx < this.#cols && ny < this.#rows) {
                    const n = ny * this.#cols + nx
                    const step = ((cost[i] ?? 1) + (cost[n] ?? 1)) * 0.5 * (dx && dy ? Math.SQRT2 : 1)
                    const total = (far[i] ?? 0) + step
                    if (total < (far[n] ?? 0) - 1e-3) {
                        far[n] = total
                        heap.push(n, total)
                    }
                }
            }
        }
    }

    /** From distances to directions. Every lower neighbor pulls, the steeper the harder. */
    #downhill(goal: Spot, far: Float32Array): Way {
        const dirX = new Float32Array(far.length)
        const dirY = new Float32Array(far.length)
        for (let i = 0; i < far.length; i++) {
            const cx = i % this.#cols
            const cy = Math.floor(i / this.#cols)
            let pullX = 0
            let pullY = 0
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    const nx = cx + dx
                    const ny = cy + dy
                    if ((dx || dy) && nx >= 0 && ny >= 0 && nx < this.#cols && ny < this.#rows) {
                        const length = Math.hypot(dx, dy)
                        const drop = ((far[i] ?? 0) - (far[ny * this.#cols + nx] ?? 0)) / length
                        const pull = drop > 0 ? drop * drop * drop : 0
                        pullX += (dx / length) * pull
                        pullY += (dy / length) * pull
                    }
                }
            }
            if (pullX === 0 && pullY === 0) {
                pullX = goal.x - this.#x(i)
                pullY = goal.y - this.#y(i)
            }
            const length = Math.hypot(pullX, pullY) || 1
            dirX[i] = pullX / length
            dirY[i] = pullY / length
        }
        return new Way(this.#cols, this.#rows, dirX, dirY)
    }
}
