import type { Rng } from '@cutaway/core'
import { AGENT_WALKING, FlowSolver, countDensity, createAgents, placeAgent, stepAgents } from '@cutaway/sim'
import type { Agents, FlowField } from '@cutaway/sim'

import type { StreetMap } from './streets.ts'

/** E4.2's lean away from crowded cells: what makes a crowd of points spread like water. */
const SPREAD_M_PER_S = 0.35

/**
 * The crowd's walking: E4.2's flow field over the city's streets and `sim`'s agent step, unchanged. Everyone heads
 * for the square at the map's center; whoever arrives starts again on the map's edge. Positions are in the map's
 * meters; `originXM` and `originZM` put them in the world.
 */
export class Walkers {
    readonly agents: Agents
    readonly solver: FlowSolver
    /** Break-it: every cell points straight at the square, whatever stands in the way. */
    readonly straight: FlowField
    readonly map: StreetMap
    readonly #density: Uint16Array
    readonly #rng: Rng
    /** Arrivals this tick, for the HUD. */
    arrivedLastTick = 0

    constructor(map: StreetMap, capacity: number, rng: Rng) {
        this.map = map
        this.#rng = rng
        const { grid } = map
        this.agents = createAgents(capacity)
        this.#density = new Uint16Array(grid.width * grid.height)
        // The streets never change, so the field is solved once, whole, at the start: a few milliseconds.
        this.solver = new FlowSolver(grid)
        this.solver.solve(map.goals)
        this.straight = straightField(map)
        // Start everyone somewhere on the streets, not all at the edge: the hook should be full from the first frame.
        const open: number[] = []
        for (let cell = 0; cell < grid.walls.length; cell++) {
            if (grid.walls[cell] === 0) {
                open.push(cell)
            }
        }
        for (let i = 0; i < capacity; i++) {
            const cell = open[Math.floor(rng.next() * open.length)] ?? 0
            this.#place(i, cell)
        }
    }

    /** One fixed step for the first `count` walkers. `useField` false is the break-it switch. */
    step(dtS: number, count: number, useField: boolean): void {
        const { agents, map } = this
        const field = useField ? this.solver.field : this.straight
        countDensity(agents, map.grid, this.#density)
        stepAgents(agents, map.grid, field, dtS, 0, count, this.#density, SPREAD_M_PER_S)
        this.arrivedLastTick = agents.arrivedCount
        for (let a = 0; a < agents.arrivedCount; a++) {
            const i = agents.arrived[a] ?? 0
            this.#place(i, map.spawns[Math.floor(this.#rng.next() * map.spawns.length)] ?? 0)
        }
    }

    /** Walkers past `count` stand aside: not stepped, not drawn. */
    isWalking(i: number): boolean {
        return this.agents.state[i] === AGENT_WALKING
    }

    #place(i: number, cell: number): void {
        const { grid } = this.map
        const cx = cell % grid.width
        const cy = Math.floor(cell / grid.width)
        const jitterX = this.#rng.next() * 0.8 + 0.1
        const jitterY = this.#rng.next() * 0.8 + 0.1
        placeAgent(
            this.agents,
            i,
            (cx + jitterX) * grid.cellM,
            (cy + jitterY) * grid.cellM,
            1.1 + this.#rng.next() * 0.6,
        )
    }
}

/** A field with no pathfinding at all: each cell's arrow points at the square, walls or not. */
function straightField(map: StreetMap): FlowField {
    const { grid, goals } = map
    const solved = new FlowSolver(grid)
    solved.solve(goals)
    const dist = new Uint16Array(solved.field.dist)
    const dirX = new Int8Array(dist.length)
    const dirY = new Int8Array(dist.length)
    const center = grid.width / 2
    for (let cy = 0; cy < grid.height; cy++) {
        for (let cx = 0; cx < grid.width; cx++) {
            const cell = cy * grid.width + cx
            const dx = center - (cx + 0.5)
            const dy = center - (cy + 0.5)
            // Eight directions, as the solver's own arrows are.
            dirX[cell] = Math.abs(dx) > Math.abs(dy) * 0.41 ? Math.sign(dx) : 0
            dirY[cell] = Math.abs(dy) > Math.abs(dx) * 0.41 ? Math.sign(dy) : 0
        }
    }
    return { dist, dirX, dirY }
}
