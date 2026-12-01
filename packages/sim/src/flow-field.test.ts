import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createRng } from '@cutaway/core'

import { FlowSolver, UNREACHED, wouldSeal } from './flow-field.ts'
import { cellIndex, createGrid, setWall } from './grid.ts'
import type { SimGrid } from './grid.ts'
import { PathSearch } from './path-search.ts'

/** A map with a seeded scatter of walls, and the goal cell kept open. */
function scatter(seed: number, width: number, height: number, density: number): { grid: SimGrid; goal: number } {
    const grid = createGrid(width, height, 1)
    const rng = createRng(seed)
    for (let i = 0; i < width * height; i++) {
        grid.walls[i] = rng.chance(density) ? 1 : 0
    }
    const goal = cellIndex(grid, width - 2, height >> 1)
    grid.walls[goal] = 0
    return { grid, goal }
}

/** Follow the field from a cell. Returns the steps taken to reach a goal, or -1 on a wall, a loop or a dead end. */
function walk(solver: FlowSolver, from: number): number {
    const { grid, field } = solver
    let cell = from
    for (let steps = 0; steps <= grid.width * grid.height; steps++) {
        if (field.dist[cell] === 0) {
            return steps
        }
        const dx = field.dirX[cell] ?? 0
        const dy = field.dirY[cell] ?? 0
        if (dx === 0 && dy === 0) {
            return -1
        }
        cell += dy * grid.width + dx
        if (grid.walls[cell] === 1) {
            return -1
        }
    }
    return -1
}

test('on an open map the distance is the taxicab distance to the goal', () => {
    const grid = createGrid(20, 12, 1)
    const solver = new FlowSolver(grid)
    const visited = solver.solve([cellIndex(grid, 3, 4)])
    assert.equal(visited, 240)
    assert.equal(solver.field.dist[cellIndex(grid, 3, 4)], 0)
    assert.equal(solver.field.dist[cellIndex(grid, 10, 9)], 7 + 5)
    assert.equal(solver.field.dist[cellIndex(grid, 0, 0)], 3 + 4)
})

test('every reachable cell has a path to the goal, never longer than its distance, never through a wall', () => {
    let reachable = 0
    for (let seed = 1; seed <= 20; seed++) {
        const { grid, goal } = scatter(seed, 48, 32, 0.28)
        const solver = new FlowSolver(grid)
        solver.solve([goal])
        for (let cell = 0; cell < grid.walls.length; cell++) {
            const d = solver.field.dist[cell] ?? UNREACHED
            if (grid.walls[cell] === 1) {
                assert.equal(d, UNREACHED)
                continue
            }
            if (d === UNREACHED) {
                assert.equal(walk(solver, cell), -1)
                continue
            }
            reachable += 1
            const steps = walk(solver, cell)
            assert.ok(steps >= 0 && steps <= d, `seed ${seed} cell ${cell}: ${steps} steps for distance ${d}`)
        }
    }
    assert.ok(reachable > 10_000, `only ${reachable} reachable cells were checked`)
})

test('the field agrees with a search per cell about what can be reached', () => {
    const { grid, goal } = scatter(7, 32, 24, 0.3)
    const solver = new FlowSolver(grid)
    solver.solve([goal])
    const search = new PathSearch(grid)
    const gx = goal % grid.width
    const gy = (goal - gx) / grid.width
    let agreed = 0
    for (let cy = 0; cy < grid.height; cy++) {
        for (let cx = 0; cx < grid.width; cx++) {
            const cell = cellIndex(grid, cx, cy)
            if (grid.walls[cell] === 1) {
                continue
            }
            const found = search.firstStep(cx, cy, gx, gy)
            assert.equal(found, solver.field.dist[cell] !== UNREACHED, `cell ${cx},${cy}`)
            if (found && cell !== goal) {
                // The search's first step is a real step, and one the map allows.
                const next = cell + search.stepY * grid.width + search.stepX
                assert.ok(search.stepX !== 0 || search.stepY !== 0)
                assert.equal(grid.walls[next], 0)
            }
            agreed += 1
        }
    }
    assert.ok(agreed > 400)
})

test('a solve in slices ends on the same field as a solve at once, and the old field serves until then', () => {
    const { grid, goal } = scatter(3, 64, 48, 0.2)
    const whole = new FlowSolver(grid)
    whole.solve([goal])
    const sliced = new FlowSolver(grid)
    sliced.solve([goal])
    const before = sliced.field

    setWall(grid, 30, 24, true)
    setWall(grid, 30, 25, true)
    whole.solve([goal])
    sliced.begin([goal])
    let slices = 0
    let front = 0
    while (sliced.solving) {
        // Until the last slice, agents still read the field from before the walls.
        assert.equal(sliced.field, before)
        assert.ok(sliced.frontDist >= front, 'the wavefront only moves outwards')
        front = sliced.frontDist
        sliced.step(100)
        slices += 1
    }
    assert.ok(slices > 10, `${slices} slices`)
    assert.deepEqual(sliced.field.dist, whole.field.dist)
    assert.deepEqual(sliced.field.dirX, whole.field.dirX)
    assert.deepEqual(sliced.field.dirY, whole.field.dirY)
    assert.equal(sliced.cellsLastSolve, whole.cellsLastSolve)
    assert.equal(sliced.solves, 2)
})

test('a solve costs one visit per reachable cell, however many agents there are', () => {
    const { grid, goal } = scatter(11, 128, 96, 0.15)
    const solver = new FlowSolver(grid)
    const visited = solver.solve([goal])
    let reached = 0
    for (const d of solver.field.dist) {
        reached += d === UNREACHED ? 0 : 1
    }
    assert.equal(visited, reached)
    assert.ok(visited <= 128 * 96)
})

test('wouldSeal refuses the wall that closes the last gap, and leaves the map as it was', () => {
    const grid = createGrid(9, 7, 1)
    // A wall down the middle with one gap, at row 3.
    for (let cy = 0; cy < 7; cy++) {
        setWall(grid, 4, cy, cy !== 3)
    }
    const goals = [cellIndex(grid, 8, 3)]
    const scratch = new FlowSolver(grid)
    const before = Uint8Array.from(grid.walls)
    assert.equal(wouldSeal(scratch, goals, cellIndex(grid, 4, 3)), true)
    assert.equal(wouldSeal(scratch, goals, cellIndex(grid, 1, 1)), false)
    // A cell that is already a wall changes nothing; the goal itself can never be built on.
    assert.equal(wouldSeal(scratch, goals, cellIndex(grid, 4, 0)), false)
    assert.equal(wouldSeal(scratch, goals, cellIndex(grid, 8, 3)), true)
    assert.deepEqual(grid.walls, before)
})

test('a search visits few cells on an open map and many round an obstacle', () => {
    const grid = createGrid(64, 64, 1)
    const search = new PathSearch(grid)
    assert.ok(search.firstStep(2, 32, 60, 32))
    const open = search.visited
    assert.deepEqual([search.stepX, search.stepY], [1, 0])
    // A wall across the way, open only at the far top.
    for (let cy = 4; cy < 64; cy++) {
        setWall(grid, 40, cy, true)
    }
    assert.ok(search.firstStep(2, 32, 60, 32))
    assert.ok(search.visited > open * 10, `${search.visited} against ${open}`)
    // Closed off entirely: no path, and the whole pocket was searched to find that out.
    for (let cy = 0; cy < 4; cy++) {
        setWall(grid, 40, cy, true)
    }
    assert.equal(search.firstStep(2, 32, 60, 32), false)
    assert.equal(search.visited, 40 * 64)
})
