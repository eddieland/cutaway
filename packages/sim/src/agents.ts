import { UNREACHED } from './flow-field.ts'
import type { FlowField } from './flow-field.ts'
import type { SimGrid } from './grid.ts'

/** An unused place in the arrays. */
export const AGENT_FREE = 0
export const AGENT_WALKING = 1

const DIAGONAL = Math.SQRT1_2

/**
 * Many agents as flat arrays, one entry each, so that a step is one pass over memory. An agent is a point:
 * it has no size and does not see the others (that is E23's subject). Places are reused; `state` says which
 * are taken.
 */
export interface Agents {
    readonly capacity: number
    readonly x: Float32Array
    readonly y: Float32Array
    readonly vx: Float32Array
    readonly vy: Float32Array
    /** Each agent's own walking speed, in metres per second. */
    readonly speedMPerS: Float32Array
    readonly state: Uint8Array
    /** The agents that reached a goal cell in the last step, `arrivedCount` of them. The caller decides their fate. */
    readonly arrived: Uint32Array
    arrivedCount: number
    /** Agents that ran into a wall on the last step: the field they followed was out of date. */
    blockedCount: number
}

export function createAgents(capacity: number): Agents {
    return {
        capacity,
        x: new Float32Array(capacity),
        y: new Float32Array(capacity),
        vx: new Float32Array(capacity),
        vy: new Float32Array(capacity),
        speedMPerS: new Float32Array(capacity),
        state: new Uint8Array(capacity),
        arrived: new Uint32Array(capacity),
        arrivedCount: 0,
        blockedCount: 0,
    }
}

/** Put agent `i` on the map, standing still. */
export function placeAgent(agents: Agents, i: number, xM: number, yM: number, speedMPerS: number): void {
    agents.x[i] = xM
    agents.y[i] = yM
    agents.vx[i] = 0
    agents.vy[i] = 0
    agents.speedMPerS[i] = speedMPerS
    agents.state[i] = AGENT_WALKING
}

/**
 * How many agents stand in each cell. `stepAgents` can lean each agent away from fuller cells with this, which
 * is what makes a crowd of points spread like water instead of walking in single file. It is a count per
 * cell, not a search for neighbours: nobody knows who is beside them.
 */
export function countDensity(agents: Agents, grid: SimGrid, density: Uint16Array): void {
    const { x, y, state } = agents
    const { width, cellM } = grid
    density.fill(0)
    for (let i = 0; i < agents.capacity; i++) {
        if (state[i] === AGENT_WALKING) {
            const cell = Math.floor((y[i] ?? 0) / cellM) * width + Math.floor((x[i] ?? 0) / cellM)
            density[cell] = (density[cell] ?? 0) + 1
        }
    }
}

/** How quickly an agent's velocity turns to the direction its cell gives it: 1 / seconds. */
const TURN_PER_S = 9

/**
 * One fixed step for agents `from` up to `to`. Each reads the direction of the cell it stands in, leans its
 * velocity that way, and moves, one axis at a time so that a wall stops it along that axis only. An agent
 * never ends a step inside a wall, whatever the field says. Given a `density` from `countDensity`, it also
 * leans towards whichever neighbouring cells hold fewer agents, by `spreadMPerS` per agent of difference.
 *
 * This loop is the whole per-agent cost of flow-field pathfinding: two array reads for the path, and
 * arithmetic. No allocation, no search.
 */
export function stepAgents(
    agents: Agents,
    grid: SimGrid,
    field: FlowField,
    dtS: number,
    from = 0,
    to = agents.capacity,
    density: Uint16Array | null = null,
    spreadMPerS = 0,
): void {
    const { x, y, vx, vy, speedMPerS, state, arrived } = agents
    const { width, height, cellM, walls } = grid
    const { dist, dirX, dirY } = field
    const turn = Math.min(1, TURN_PER_S * dtS)
    let arrivedCount = from === 0 ? 0 : agents.arrivedCount
    let blocked = from === 0 ? 0 : agents.blockedCount
    for (let i = from; i < to; i++) {
        if (state[i] !== AGENT_WALKING) {
            continue
        }
        const px = x[i] ?? 0
        const py = y[i] ?? 0
        const cx = Math.floor(px / cellM)
        const cy = Math.floor(py / cellM)
        const cell = cy * width + cx
        if ((dist[cell] ?? UNREACHED) === 0) {
            arrived[arrivedCount++] = i
            continue
        }
        const dx = dirX[cell] ?? 0
        const dy = dirY[cell] ?? 0
        if (dx === 0 && dy === 0) {
            // Sealed in: no way to the goal from here, so nowhere to go.
            vx[i] = 0
            vy[i] = 0
            continue
        }
        // A diagonal step is no faster than a straight one.
        const speed = (speedMPerS[i] ?? 0) * (dx !== 0 && dy !== 0 ? DIAGONAL : 1)
        let wantX = dx * speed
        let wantY = dy * speed
        if (density !== null) {
            // Fuller on the left than the right pushes right. A wall counts as being as full as this cell, so
            // nobody is pushed at one. The push is capped at half the agent's speed: it can bend a path, not
            // turn it back.
            const here = density[cell] ?? 0
            const left = cx > 0 && walls[cell - 1] === 0 ? (density[cell - 1] ?? 0) : here
            const right = cx < width - 1 && walls[cell + 1] === 0 ? (density[cell + 1] ?? 0) : here
            const up = cy > 0 && walls[cell - width] === 0 ? (density[cell - width] ?? 0) : here
            const down = cy < height - 1 && walls[cell + width] === 0 ? (density[cell + width] ?? 0) : here
            const cap = speed * 0.5
            wantX += Math.max(-cap, Math.min(cap, (left - right) * spreadMPerS))
            wantY += Math.max(-cap, Math.min(cap, (up - down) * spreadMPerS))
        }
        const nvx = (vx[i] ?? 0) + (wantX - (vx[i] ?? 0)) * turn
        const nvy = (vy[i] ?? 0) + (wantY - (vy[i] ?? 0)) * turn
        // Rounded to what the arrays can hold before the wall test, not after: a position a hair short of a
        // cell's edge can round up onto it, and the edge belongs to the next cell.
        let nx = Math.fround(px + nvx * dtS)
        let ny = Math.fround(py + nvy * dtS)
        // Along x, then along y from wherever x ended up. Off the map counts as a wall.
        const tx = Math.floor(nx / cellM)
        if (tx < 0 || tx >= width || walls[cy * width + tx] === 1) {
            nx = px
            blocked += 1
        }
        const ax = Math.floor(nx / cellM)
        const ty = Math.floor(ny / cellM)
        if (ty < 0 || ty >= height || walls[ty * width + ax] === 1) {
            ny = py
            blocked += 1
        }
        x[i] = nx
        y[i] = ny
        vx[i] = nvx
        vy[i] = nvy
    }
    agents.arrivedCount = arrivedCount
    agents.blockedCount = blocked
}

/**
 * A wall has just been built on cell (cx, cy): move any agent standing there to the nearest open cell beside
 * it, or take it off the map if the wall is boxed in. Returns how many were moved or removed.
 */
export function evictFromCell(agents: Agents, grid: SimGrid, cx: number, cy: number): number {
    const { x, y, state } = agents
    const { width, height, cellM, walls } = grid
    let moved = 0
    for (let i = 0; i < agents.capacity; i++) {
        if (state[i] !== AGENT_WALKING) {
            continue
        }
        const px = x[i] ?? 0
        const py = y[i] ?? 0
        if (Math.floor(px / cellM) !== cx || Math.floor(py / cellM) !== cy) {
            continue
        }
        moved += 1
        // Which side of the cell is the agent nearest? Try that way out first, then the others.
        const fx = px / cellM - cx - 0.5
        const fy = py / cellM - cy - 0.5
        const horizontalFirst = Math.abs(fx) > Math.abs(fy)
        const sx = fx < 0 ? -1 : 1
        const sy = fy < 0 ? -1 : 1
        let out = false
        for (let attempt = 0; attempt < 4 && !out; attempt++) {
            const horizontal = horizontalFirst === (attempt % 2 === 0)
            const sign = attempt < 2 ? 1 : -1
            const nx = cx + (horizontal ? sx * sign : 0)
            const ny = cy + (horizontal ? 0 : sy * sign)
            if (nx < 0 || ny < 0 || nx >= width || ny >= height || walls[ny * width + nx] === 1) {
                continue
            }
            // Just inside the neighbour, level with where the agent stood.
            x[i] = horizontal ? (nx + (sx * sign > 0 ? 0.02 : 0.98)) * cellM : px
            y[i] = horizontal ? py : (ny + (sy * sign > 0 ? 0.02 : 0.98)) * cellM
            out = true
        }
        if (!out) {
            state[i] = AGENT_FREE
        }
    }
    return moved
}

/** How many agents are on the map. */
export function countWalking(agents: Agents): number {
    let n = 0
    for (let i = 0; i < agents.capacity; i++) {
        n += agents.state[i] === AGENT_WALKING ? 1 : 0
    }
    return n
}
