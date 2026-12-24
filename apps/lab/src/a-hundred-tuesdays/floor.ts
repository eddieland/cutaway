/** What the walls allow: who can see whom, and the shortest way from one place to another. */
import { BOARD_H, BOARD_W, DOOR, FRONT_Y, WALLS } from './level.ts'
import type { Wall } from './level.ts'

/** How far a person's middle stays from a wall. */
const CLEAR_M = 0.3
const STEP_M = 0.25
const NX = Math.round(BOARD_W / STEP_M) + 1
const NY = Math.round(BOARD_H / STEP_M) + 1
const MAX_SMOOTH = 400

const WALLS_AND_DOOR: readonly Wall[] = [...WALLS, DOOR]

export interface Spot {
    x: number
    y: number
}

function cross(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
    return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
}

export function crosses(ax: number, ay: number, bx: number, by: number, w: Wall): boolean {
    return (
        cross(ax, ay, bx, by, w.ax, w.ay) * cross(ax, ay, bx, by, w.bx, w.by) < 0 &&
        cross(w.ax, w.ay, w.bx, w.by, ax, ay) * cross(w.ax, w.ay, w.bx, w.by, bx, by) < 0
    )
}

/** Nothing between the two points. The locked door counts as a wall: crews shut it behind them. */
export function canSee(ax: number, ay: number, bx: number, by: number): boolean {
    for (const w of WALLS_AND_DOOR) {
        if (crosses(ax, ay, bx, by, w)) {
            return false
        }
    }
    return true
}

function toWall(x: number, y: number, w: Wall): number {
    const dx = w.bx - w.ax
    const dy = w.by - w.ay
    const t = Math.max(0, Math.min(1, ((x - w.ax) * dx + (y - w.ay) * dy) / (dx * dx + dy * dy)))
    return Math.hypot(x - w.ax - dx * t, y - w.ay - dy * t)
}

/** Where a person can stand, looked up instead of measured: the search asks a great many times. */
const FINE = 20
const FINE_W = BOARD_W * FINE + 1
const STAND = Uint8Array.from({ length: FINE_W * (BOARD_H * FINE + 1) }, (_, i) => {
    const x = (i % FINE_W) / FINE
    const y = Math.floor(i / FINE_W) / FINE
    const onBoard = x >= CLEAR_M && y >= CLEAR_M && x <= BOARD_W - CLEAR_M && y <= BOARD_H - CLEAR_M
    return onBoard && WALLS.every((w) => toWall(x, y, w) >= CLEAR_M - 1e-6) ? 1 : 0
})

function isFree(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x > BOARD_W || y > BOARD_H) {
        return false
    }
    return STAND[Math.round(y * FINE) * FINE_W + Math.round(x * FINE)] === 1
}

/** A person can walk straight from one to the other without brushing a wall. */
export function canWalk(ax: number, ay: number, bx: number, by: number, doorOpen: boolean): boolean {
    if (!doorOpen && crosses(ax, ay, bx, by, DOOR)) {
        return false
    }
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.1))
    for (let i = 1; i <= steps; i++) {
        if (!isFree(ax + ((bx - ax) * i) / steps, ay + ((by - ay) * i) / steps)) {
            return false
        }
    }
    return true
}

const FREE = Uint8Array.from({ length: NX * NY }, (_, i) =>
    isFree((i % NX) * STEP_M, Math.floor(i / NX) * STEP_M) ? 1 : 0,
)

/** The nearest place to stand, or null when the point is deep in nowhere. */
export function nearestFree(x: number, y: number, withinM = 0.9): Spot | null {
    if (isFree(x, y)) {
        return { x, y }
    }
    let best: Spot | null = null
    let bestM = withinM
    for (let i = 0; i < FREE.length; i++) {
        const cx = (i % NX) * STEP_M
        const cy = Math.floor(i / NX) * STEP_M
        const d = Math.hypot(cx - x, cy - y)
        // Not through a wall: a finger on the wrong side of one means the other room.
        if (FREE[i] === 1 && d < bestM) {
            bestM = d
            best = { x: cx, y: cy }
        }
    }
    return best
}

function cellOf(x: number, y: number): number {
    const at = nearestFree(Math.round(x / STEP_M) * STEP_M, Math.round(y / STEP_M) * STEP_M) ?? { x, y }
    return Math.round(at.y / STEP_M) * NX + Math.round(at.x / STEP_M)
}

const AROUND: readonly (readonly [number, number, number])[] = [
    [1, 0, STEP_M],
    [-1, 0, STEP_M],
    [0, 1, STEP_M],
    [0, -1, STEP_M],
    [1, 1, STEP_M * Math.SQRT2],
    [1, -1, STEP_M * Math.SQRT2],
    [-1, 1, STEP_M * Math.SQRT2],
    [-1, -1, STEP_M * Math.SQRT2],
]

/** Walking distance from one cell to every cell, and the cell each was reached from. */
function flood(from: number, doorM: number): { far: Float64Array; back: Int32Array } {
    const far = new Float64Array(NX * NY).fill(Infinity)
    const back = new Int32Array(NX * NY).fill(-1)
    far[from] = 0
    // Buckets a tenth of a meter wide stand in for a heap.
    const buckets: number[][] = [[from]]
    for (let b = 0; b < buckets.length; b++) {
        // A bucket grows while it is walked through: `for...of` sees what is added.
        for (const at of buckets[b] ?? []) {
            const here = far[at] ?? Infinity
            if (Math.floor(here * 10) !== b) {
                continue
            }
            const cx = at % NX
            const cy = Math.floor(at / NX)
            for (const [dx, dy, stepM] of AROUND) {
                const next = at + dx + dy * NX
                if (cx + dx < 0 || cx + dx >= NX || FREE[next] !== 1) {
                    continue
                }
                const x = cx * STEP_M
                const y = cy * STEP_M
                const throughDoor = crosses(x, y, x + dx * STEP_M, y + dy * STEP_M, DOOR)
                const there = here + stepM + (throughDoor ? doorM : 0)
                if (there < (far[next] ?? 0) - 1e-9) {
                    far[next] = there
                    back[next] = at
                    const into = Math.floor(there * 10)
                    buckets[into] ??= []
                    buckets[into].push(next)
                }
            }
        }
    }
    return { far, back }
}

const floods = new Map<string, ReturnType<typeof flood>>()

/**
 * The shortest way, as corners with both ends included. `doorM` is what the locked door costs, in meters of walking:
 * 0 when it is open, Infinity when it may not be used.
 */
export function wayBetween(a: Spot, b: Spot, doorM: number): Spot[] | null {
    if (canWalk(a.x, a.y, b.x, b.y, doorM === 0)) {
        return [a, b]
    }
    const from = cellOf(a.x, a.y)
    const key = `${from}/${doorM}`
    let filled = floods.get(key)
    if (filled === undefined) {
        if (floods.size > MAX_SMOOTH) {
            floods.clear()
        }
        filled = flood(from, doorM)
        floods.set(key, filled)
    }
    let cell = cellOf(b.x, b.y)
    if (!Number.isFinite(filled.far[cell] ?? Infinity)) {
        return null
    }
    const raw: Spot[] = [b]
    while (cell !== from && cell >= 0) {
        raw.push({ x: (cell % NX) * STEP_M, y: Math.floor(cell / NX) * STEP_M })
        cell = filled.back[cell] ?? -1
    }
    raw.push(a)
    raw.reverse()
    // Pull the string tight.
    const way: Spot[] = [a]
    let i = 0
    while (i < raw.length - 1) {
        const p = raw[i] ?? a
        let j = raw.length - 1
        while (j > i + 1) {
            const q = raw[j] ?? b
            if (canWalk(p.x, p.y, q.x, q.y, doorM === 0)) {
                break
            }
            j--
        }
        way.push(raw[j] ?? b)
        i = j
    }
    return way
}

export function isInside(y: number): boolean {
    return y < FRONT_Y
}

/** How far a look goes from a place in a direction before a wall, at most `farM`. */
export function lookM(x: number, y: number, dx: number, dy: number, farM: number): number {
    let t = farM
    for (const w of WALLS_AND_DOOR) {
        const wx = w.bx - w.ax
        const wy = w.by - w.ay
        const det = dx * wy - dy * wx
        if (Math.abs(det) < 1e-9) {
            continue
        }
        const along = ((w.ax - x) * wy - (w.ay - y) * wx) / det
        const on = ((w.ax - x) * dy - (w.ay - y) * dx) / det
        if (along > 0 && along < t && on >= 0 && on <= 1) {
            t = along
        }
    }
    return t
}
