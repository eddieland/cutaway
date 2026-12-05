/**
 * E4.2 Flow: the technique.
 *
 * Twenty thousand agents want to reach the same gate, around whatever walls stand in the way. There are two
 * ways to tell each of them where to go.
 *
 *   Search, per agent.   Each agent looks for its own path from where it stands (A*, in
 *                        `packages/sim/src/path-search.ts`). One search visits hundreds of cells. The cost
 *                        is agents x cells, every time the answer is wanted.
 *
 *   A flow field.        Solve the map once: flood outwards from the gate, writing in every cell how far it
 *                        is from the gate and which neighbor is nearer (`packages/sim/src/flow-field.ts`,
 *                        the page to read next). The cost is one visit per cell, when a wall changes. An
 *                        agent then finds its way with two array reads (`stepAgents` in `agents.ts`).
 *
 * This file is the loop that runs either one each tick, and the bookkeeping around it: where agents appear,
 * what a tap on the ground builds, and the counts the exhibit puts on screen. No graphics library is used
 * here; the world is typed arrays.
 *
 * A note on `!`: TypeScript cannot prove that a typed-array index is in range, so reads are marked with `!`.
 * It means "this index exists" and costs nothing at run time.
 */
import { hashCell, hashToFloat, nextHash } from '@cutaway/core'
import {
    AGENT_FREE,
    AGENT_WALKING,
    FlowSolver,
    PathSearch,
    UNREACHED,
    cellIndex,
    countDensity,
    createAgents,
    createGrid,
    evictFromCell,
    placeAgent,
    setWall,
    stepAgents,
} from '@cutaway/sim'
import type { Agents, FlowField, SimGrid } from '@cutaway/sim'

/** The map: 96 m by 60 m in cells of one meter. Agents appear on the left edge; the gate is on the right. */
export const MAP_WIDTH = 96
export const MAP_HEIGHT = 60
export const CELL_M = 1
/** The left-hand columns are kept clear, so there is always somewhere to appear. */
export const SPAWN_COLUMNS = 3
/** The gate: this many cells of the right-hand edge, centered. */
export const GATE_CELLS = 14

export interface FlowWorld {
    readonly seed: number
    readonly grid: SimGrid
    readonly solver: FlowSolver
    readonly agents: Agents
    /** Agents per cell, recounted every tick. */
    readonly density: Uint16Array
    readonly goals: readonly number[]
    readonly search: PathSearch
    /** What searching agents step by: each one's own answer, written into the cell it stands in. */
    readonly searched: FlowField
    /** How many times each agent has been put back at the start. Part of what decides where it appears. */
    readonly lives: Uint32Array
    /** Agents on the map: places 0 up to `count` of the arrays. */
    count: number
    /** Path-finding work in the last tick, in cells visited: by the flood, or by every agent's search. */
    pathCells: number
    /** Agents that walked into a wall last tick, following a field that did not know it was there. */
    blocked: number
    arrivals: number
    wallCells: number
}

export interface TickOptions {
    /** The technique, or the break-it switch: false runs a path search per agent instead. */
    readonly useField: boolean
    /** With the field off, how many agents get to search. The rest stand and wait. */
    readonly searchers: number
    /** Cells of the flood done per tick. A whole map's worth solves at once. */
    readonly sliceCells: number
    /** How hard agents lean away from crowded cells. */
    readonly spreadMPerS: number
}

export function createFlowWorld(seed: number, capacity: number): FlowWorld {
    const grid = createGrid(MAP_WIDTH, MAP_HEIGHT, CELL_M)
    const goals: number[] = []
    const gateTop = (MAP_HEIGHT - GATE_CELLS) >> 1
    for (let cy = gateTop; cy < gateTop + GATE_CELLS; cy++) {
        goals.push(cellIndex(grid, MAP_WIDTH - 1, cy))
    }
    const cells = MAP_WIDTH * MAP_HEIGHT
    const searched: FlowField = {
        // 1 everywhere but the gate: all `stepAgents` asks of a distance is "is this the goal?".
        dist: new Uint16Array(cells).fill(1),
        dirX: new Int8Array(cells),
        dirY: new Int8Array(cells),
    }
    for (const goal of goals) {
        searched.dist[goal] = 0
    }
    const solver = new FlowSolver(grid)
    solver.solve(goals)
    return {
        seed,
        grid,
        solver,
        agents: createAgents(capacity),
        density: new Uint16Array(cells),
        goals,
        search: new PathSearch(grid),
        searched,
        lives: new Uint32Array(capacity),
        count: 0,
        pathCells: 0,
        blocked: 0,
        arrivals: 0,
        wallCells: 0,
    }
}

/**
 * Where agent `i` appears, and how fast it walks. A hash of (seed, agent, how often it has appeared), not
 * the next number from a shared stream: the answer does not depend on who else arrived this tick (E6.1).
 */
function appear(world: FlowWorld, i: number, anywhere: boolean): void {
    const { grid, agents } = world
    let h = hashCell(world.seed, i, world.lives[i]!)
    world.lives[i]! += 1
    const speedMPerS = 2.2 + 1.6 * hashToFloat(h)
    for (let attempt = 0; attempt < 16; attempt++) {
        h = nextHash(h)
        const x = hashToFloat(h) * (anywhere ? MAP_WIDTH - 1 : SPAWN_COLUMNS) * CELL_M
        h = nextHash(h)
        const y = hashToFloat(h) * MAP_HEIGHT * CELL_M
        const cell = cellIndex(grid, Math.floor(x / CELL_M), Math.floor(y / CELL_M))
        // Somewhere open that has a way to the gate. The spawn columns always qualify.
        if (grid.walls[cell] === 0 && world.solver.field.dist[cell] !== UNREACHED) {
            placeAgent(agents, i, x, y, speedMPerS)
            return
        }
    }
    placeAgent(agents, i, 0.5 * CELL_M, (i % MAP_HEIGHT) + 0.5, speedMPerS)
}

/** Change how many agents there are. New ones are scattered over the whole map, so it starts full. */
export function setAgentCount(world: FlowWorld, count: number): void {
    const next = Math.max(0, Math.min(world.agents.capacity, Math.floor(count)))
    for (let i = world.count; i < next; i++) {
        appear(world, i, true)
    }
    for (let i = next; i < world.count; i++) {
        world.agents.state[i] = AGENT_FREE
    }
    world.count = next
}

/**
 * Build (or clear) a square block of wall, `size` cells on a side, centered on a cell. The spawn columns and
 * the gate's column cannot be built on. A change starts a new solve; agents standing where a wall lands are
 * moved aside. Returns how many cells changed.
 */
export function setWallBlock(world: FlowWorld, cx: number, cy: number, size: number, wall: boolean): number {
    const { grid, agents } = world
    const from = -((size - 1) >> 1)
    let changed = 0
    for (let dy = from; dy < from + size; dy++) {
        for (let dx = from; dx < from + size; dx++) {
            const x = cx + dx
            const y = cy + dy
            if (x < SPAWN_COLUMNS || x >= MAP_WIDTH - 1 || !setWall(grid, x, y, wall)) {
                continue
            }
            changed += 1
            if (wall) {
                evictFromCell(agents, grid, x, y)
            }
        }
    }
    if (changed > 0) {
        world.wallCells += wall ? changed : -changed
        // The map changed, so the answer changed: flood again from the gate. Nothing is patched.
        world.solver.begin(world.goals)
    }
    return changed
}

/** One fixed step of the world. */
export function tick(world: FlowWorld, dtS: number, options: TickOptions): void {
    const { grid, agents, solver, density } = world
    countDensity(agents, grid, density)

    if (options.useField) {
        // The technique. All the path-finding there is: a slice of the flood, if a wall changed lately.
        world.pathCells = solver.step(options.sliceCells)
        // Then every agent reads its cell and walks. See `stepAgents`.
        stepAgents(agents, grid, solver.field, dtS, 0, world.count, density, options.spreadMPerS)
    } else {
        // Break it. Every agent that can be afforded searches for its own path, every tick, and keeps only
        // the first step of it. Same answer as the field would give; hundreds of cells visited to get it.
        const searchers = Math.min(world.count, options.searchers)
        world.pathCells = searchEach(world, searchers)
        stepAgents(agents, grid, world.searched, dtS, 0, searchers, density, options.spreadMPerS)
    }
    world.blocked = agents.blockedCount

    // Whoever reached the gate goes round again.
    for (let a = 0; a < agents.arrivedCount; a++) {
        appear(world, agents.arrived[a]!, false)
    }
    world.arrivals += agents.arrivedCount
}

/** A path search for each of the first `searchers` agents. Returns the cells visited between them. */
function searchEach(world: FlowWorld, searchers: number): number {
    const { grid, agents, search, searched } = world
    // Aim for the middle of the gate.
    const goal = world.goals[world.goals.length >> 1]!
    const gx = goal % grid.width
    const gy = (goal - gx) / grid.width
    let visited = 0
    for (let i = 0; i < searchers; i++) {
        if (agents.state[i] !== AGENT_WALKING) {
            continue
        }
        const cx = Math.floor(agents.x[i]! / CELL_M)
        const cy = Math.floor(agents.y[i]! / CELL_M)
        search.firstStep(cx, cy, gx, gy)
        visited += search.visited
        const cell = cy * grid.width + cx
        searched.dirX[cell] = search.stepX
        searched.dirY[cell] = search.stepY
    }
    return visited
}

/** Open cells the flood could not reach: pockets a wall has sealed off. */
export function sealedCells(world: FlowWorld): number {
    const { walls } = world.grid
    const { dist } = world.solver.field
    let sealed = 0
    for (let cell = 0; cell < walls.length; cell++) {
        sealed += walls[cell] === 0 && dist[cell] === UNREACHED ? 1 : 0
    }
    return sealed
}

/** The seeded blocks the map opens with, so the crowd has something to part around before anyone taps. */
export function buildOpeningWalls(world: FlowWorld): void {
    let h = hashCell(world.seed, 21, 0)
    for (let n = 0; n < 9; n++) {
        h = nextHash(h)
        const cx = 14 + Math.floor(hashToFloat(h) * (MAP_WIDTH - 30))
        h = nextHash(h)
        const cy = 4 + Math.floor(hashToFloat(h) * (MAP_HEIGHT - 8))
        h = nextHash(h)
        setWallBlock(world, cx, cy, 3 + 2 * Math.floor(hashToFloat(h) * 2), true)
    }
    world.solver.step(Infinity)
}

// ----- The compute version of the step (D42): what the CPU hands the GPU -----

/** Bits of a packed cell, as `flow-gpu.tsl.ts` reads them: distance, step x + 1, step y + 1, wall. */
export const PACK_DIR_X_SHIFT = 16
export const PACK_DIR_Y_SHIFT = 18
export const PACK_WALL = 1 << 20

/**
 * The field and the walls, one `u32` per cell, for the GPU's step. Uploaded only when the field changes: the solve
 * stays on the CPU, sliced over ticks as before, and the GPU reads the last finished field.
 */
export function packField(world: FlowWorld, out: Uint32Array): void {
    const { dist, dirX, dirY } = world.solver.field
    const { walls } = world.grid
    for (let cell = 0; cell < out.length; cell++) {
        out[cell] =
            (dist[cell]! & 0xffff) |
            ((dirX[cell]! + 1) << PACK_DIR_X_SHIFT) |
            ((dirY[cell]! + 1) << PACK_DIR_Y_SHIFT) |
            (walls[cell] === 1 ? PACK_WALL : 0)
    }
}

/**
 * Agents `from` to `to` for the GPU, as two vec4s each: (x, y, vx, vy) and (speed, lives, walking, 0). Those the
 * script already has are copied; the rest are placed as `setAgentCount` places new ones, anywhere open on the map.
 */
export function agentsForGpu(world: FlowWorld, a: Float32Array, b: Float32Array, to: number): void {
    const { x, y, vx, vy, speedMPerS, state } = world.agents
    for (let i = 0; i < to; i++) {
        if (i >= world.count) {
            appear(world, i, true)
        }
        a[i * 4] = x[i]!
        a[i * 4 + 1] = y[i]!
        a[i * 4 + 2] = vx[i]!
        a[i * 4 + 3] = vy[i]!
        b[i * 4] = speedMPerS[i]!
        b[i * 4 + 1] = world.lives[i]!
        b[i * 4 + 2] = state[i] === AGENT_WALKING ? 1 : 0
        b[i * 4 + 3] = 0
    }
    for (let i = world.count; i < to; i++) {
        world.agents.state[i] = AGENT_FREE
    }
}

/** The GPU's agents back into the script's arrays, for the first `count` of them. */
export function agentsFromGpu(world: FlowWorld, a: Float32Array, b: Float32Array, count: number): void {
    const { x, y, vx, vy, speedMPerS, state } = world.agents
    for (let i = 0; i < count; i++) {
        x[i] = a[i * 4]!
        y[i] = a[i * 4 + 1]!
        vx[i] = a[i * 4 + 2]!
        vy[i] = a[i * 4 + 3]!
        speedMPerS[i] = b[i * 4]!
        world.lives[i] = b[i * 4 + 1]!
        state[i] = b[i * 4 + 2]! > 0.5 ? AGENT_WALKING : AGENT_FREE
    }
    world.count = count
}
