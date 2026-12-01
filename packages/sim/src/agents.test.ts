import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createRng } from '@cutaway/core'

import {
    AGENT_WALKING,
    countDensity,
    countWalking,
    createAgents,
    evictFromCell,
    placeAgent,
    stepAgents,
} from './agents.ts'
import type { Agents } from './agents.ts'
import { FlowSolver, UNREACHED } from './flow-field.ts'
import { cellIndex, createGrid, setWall } from './grid.ts'
import type { SimGrid } from './grid.ts'

const DT = 1 / 60

interface Run {
    readonly grid: SimGrid
    readonly agents: Agents
    readonly solver: FlowSolver
    arrivals: number
    blocked: number
}

/**
 * A crowd that pours from the left edge to a goal on the right, and is put back at the left when it arrives,
 * while walls are built in its way. Every tick it checks the promise the step makes.
 */
function pour(seed: number, count: number, ticks: number, sliceCells: number, spreadMPerS = 0): Run {
    const grid = createGrid(64, 40, 1)
    const rng = createRng(seed)
    const goals = [cellIndex(grid, 62, 20)]
    const solver = new FlowSolver(grid)
    solver.solve(goals)
    const agents = createAgents(count)
    const spawn = (i: number): void => placeAgent(agents, i, rng.range(0.1, 2.9), rng.range(0.1, 39.9), rng.range(2, 4))
    for (let i = 0; i < count; i++) {
        spawn(i)
    }
    const density = spreadMPerS > 0 ? new Uint16Array(grid.width * grid.height) : null
    const run: Run = { grid, agents, solver, arrivals: 0, blocked: 0 }
    for (let tick = 0; tick < ticks; tick++) {
        if (tick % 40 === 20) {
            // Build a wall somewhere in the middle, never on the spawn strip or the goal's column.
            const cx = 6 + rng.int(50)
            const cy = rng.int(40)
            if (setWall(grid, cx, cy, true)) {
                evictFromCell(agents, grid, cx, cy)
                solver.begin(goals)
            }
        }
        solver.step(sliceCells)
        if (density !== null) {
            countDensity(agents, grid, density)
        }
        stepAgents(agents, grid, solver.field, DT, 0, count, density, spreadMPerS)
        run.blocked += agents.blockedCount
        for (let a = 0; a < agents.arrivedCount; a++) {
            spawn(agents.arrived[a] ?? 0)
            run.arrivals += 1
        }
        for (let i = 0; i < count; i++) {
            if (agents.state[i] !== AGENT_WALKING) {
                continue
            }
            const cx = Math.floor((agents.x[i] ?? -1) / grid.cellM)
            const cy = Math.floor((agents.y[i] ?? -1) / grid.cellM)
            assert.ok(
                cx >= 0 && cy >= 0 && cx < grid.width && cy < grid.height,
                `tick ${tick}: agent ${i} left the map`,
            )
            assert.equal(grid.walls[cellIndex(grid, cx, cy)], 0, `tick ${tick}: agent ${i} is inside a wall`)
        }
    }
    return run
}

test('over thousands of ticks no agent is ever inside a wall or off the map, and the crowd keeps arriving', () => {
    const run = pour(1, 2000, 4000, 400)
    // 4,000 ticks is 66 seconds; the map is about 60 m across at 2 to 4 m/s.
    assert.ok(run.arrivals > 2000, `${run.arrivals} arrivals`)
    // A hundred walls were built; whoever was not sealed in by one is still walking.
    assert.ok(countWalking(run.agents) > 1900, `${countWalking(run.agents)} still walking`)
})

/** How many cells have at least one agent standing in them. */
function cellsOccupied(run: Run): number {
    const density = new Uint16Array(run.grid.width * run.grid.height)
    countDensity(run.agents, run.grid, density)
    return density.reduce((n, d) => n + (d > 0 ? 1 : 0), 0)
}

test('leaning away from fuller cells spreads the crowd, and breaks none of the promises', () => {
    const packed = pour(4, 4000, 3000, 400)
    const spread = pour(4, 4000, 3000, 400, 0.4)
    assert.ok(spread.arrivals > 4000, `${spread.arrivals} arrivals`)
    assert.ok(
        cellsOccupied(spread) > cellsOccupied(packed) * 1.3,
        `${cellsOccupied(spread)} cells occupied with the lean, ${cellsOccupied(packed)} without`,
    )
})

test('agents on a stale field are stopped by a new wall instead of walking through it', () => {
    // One cell a tick: the field is out of date for a long time after every wall.
    const run = pour(2, 1000, 1500, 1)
    assert.ok(run.blocked > 0, 'no agent ever met a wall its field did not know about')
})

test('the same seed and the same inputs give the same positions, to the bit', () => {
    const a = pour(5, 3000, 2500, 300)
    const b = pour(5, 3000, 2500, 300)
    assert.deepEqual(a.agents.x, b.agents.x)
    assert.deepEqual(a.agents.y, b.agents.y)
    assert.deepEqual(a.agents.vx, b.agents.vx)
    assert.deepEqual(a.grid.walls, b.grid.walls)
    assert.equal(a.arrivals, b.arrivals)
    const c = pour(6, 3000, 2500, 300)
    assert.notDeepEqual(a.agents.x, c.agents.x)
})

test('stepping in two halves is the same as stepping at once', () => {
    const grid = createGrid(32, 32, 1)
    const solver = new FlowSolver(grid)
    solver.solve([cellIndex(grid, 30, 16)])
    const whole = createAgents(500)
    const halves = createAgents(500)
    const rng = createRng(9)
    for (let i = 0; i < 500; i++) {
        const x = rng.range(0.5, 31.5)
        const y = rng.range(0.5, 31.5)
        placeAgent(whole, i, x, y, 3)
        placeAgent(halves, i, x, y, 3)
    }
    for (let tick = 0; tick < 1500; tick++) {
        stepAgents(whole, grid, solver.field, DT)
        stepAgents(halves, grid, solver.field, DT, 0, 250)
        stepAgents(halves, grid, solver.field, DT, 250, 500)
        assert.equal(halves.arrivedCount, whole.arrivedCount)
    }
    assert.deepEqual(halves.x, whole.x)
    assert.deepEqual(halves.y, whole.y)
    // Nobody is put back here, so everyone ends up waiting at the goal.
    assert.equal(whole.arrivedCount, 500)
})

test('an agent in a sealed pocket stands still', () => {
    const grid = createGrid(9, 9, 1)
    for (const [cx, cy] of [
        [3, 4],
        [5, 4],
        [4, 3],
        [4, 5],
    ] as const) {
        setWall(grid, cx, cy, true)
    }
    const solver = new FlowSolver(grid)
    solver.solve([cellIndex(grid, 8, 8)])
    assert.equal(solver.field.dist[cellIndex(grid, 4, 4)], UNREACHED)
    const agents = createAgents(1)
    placeAgent(agents, 0, 4.5, 4.5, 3)
    for (let tick = 0; tick < 200; tick++) {
        stepAgents(agents, grid, solver.field, DT)
    }
    assert.deepEqual([agents.x[0], agents.y[0]], [4.5, 4.5])
})

test('a wall built on an agent moves it to the open cell on its side, or removes it when boxed in', () => {
    const grid = createGrid(5, 5, 1)
    const agents = createAgents(3)
    placeAgent(agents, 0, 2.9, 2.5, 3)
    placeAgent(agents, 1, 2.5, 2.1, 3)
    placeAgent(agents, 2, 0.5, 0.5, 3)
    setWall(grid, 2, 2, true)
    assert.equal(evictFromCell(agents, grid, 2, 2), 2)
    assert.equal(Math.floor(agents.x[0] ?? 0), 3)
    assert.equal(Math.floor(agents.y[1] ?? 0), 1)
    assert.deepEqual([agents.x[2], agents.y[2]], [0.5, 0.5])

    // Boxed in on all four sides: there is nowhere to go.
    const boxed = createAgents(1)
    placeAgent(boxed, 0, 2.5, 2.5, 3)
    const cell = createGrid(5, 5, 1)
    for (const [cx, cy] of [
        [1, 2],
        [3, 2],
        [2, 1],
        [2, 3],
        [2, 2],
    ] as const) {
        setWall(cell, cx, cy, true)
    }
    evictFromCell(boxed, cell, 2, 2)
    assert.equal(countWalking(boxed), 0)
})
