import assert from 'node:assert/strict'
import { test } from 'node:test'

import { AGENT_WALKING, countWalking } from '@cutaway/sim'

import {
    CELL_M,
    MAP_HEIGHT,
    MAP_WIDTH,
    PACK_DIR_X_SHIFT,
    PACK_DIR_Y_SHIFT,
    PACK_WALL,
    SPAWN_COLUMNS,
    agentsForGpu,
    agentsFromGpu,
    packField,
    buildOpeningWalls,
    createFlowWorld,
    sealedCells,
    setAgentCount,
    setWallBlock,
    tick,
} from './technique.ts'
import type { FlowWorld, TickOptions } from './technique.ts'

const DT = 1 / 60
const FIELD: TickOptions = { useField: true, searchers: 200, sliceCells: 200, spreadMPerS: 0.35 }
const SEARCH: TickOptions = { ...FIELD, useField: false }

function world(seed: number, count: number): FlowWorld {
    const w = createFlowWorld(seed, count)
    buildOpeningWalls(w)
    setAgentCount(w, count)
    return w
}

function assertNobodyInAWall(w: FlowWorld, when: string): void {
    for (let i = 0; i < w.count; i++) {
        if (w.agents.state[i] !== AGENT_WALKING) {
            continue
        }
        const cx = Math.floor(w.agents.x[i]! / CELL_M)
        const cy = Math.floor(w.agents.y[i]! / CELL_M)
        assert.ok(cx >= 0 && cy >= 0 && cx < MAP_WIDTH && cy < MAP_HEIGHT, `${when}: agent ${i} is off the map`)
        assert.equal(w.grid.walls[cy * MAP_WIDTH + cx], 0, `${when}: agent ${i} is in a wall`)
    }
}

test('with the field, an idle map costs no path-finding at all, whatever the crowd', () => {
    const w = world(1, 5000)
    for (let t = 0; t < 600; t++) {
        tick(w, DT, FIELD)
        assert.equal(w.pathCells, 0)
    }
    assert.ok(w.arrivals > 500, `${w.arrivals} arrivals in ten seconds`)
    assert.equal(countWalking(w.agents), 5000)
})

test('a wall costs one flood of the map, spread over ticks, and then nothing again', () => {
    const w = world(1, 5000)
    assert.ok(setWallBlock(w, 50, 30, 5, true) > 0)
    let cells = 0
    let ticks = 0
    while (w.solver.solving) {
        tick(w, DT, FIELD)
        assert.ok(w.pathCells <= FIELD.sliceCells)
        cells += w.pathCells
        ticks += 1
    }
    // One visit per open cell, and the count has nothing to do with the 5,000 agents.
    assert.equal(cells, MAP_WIDTH * MAP_HEIGHT - w.wallCells - sealedCells(w))
    assert.ok(ticks >= 25, `${ticks} ticks`)
    tick(w, DT, FIELD)
    assert.equal(w.pathCells, 0)
})

test('searching per agent visits hundreds of cells for each agent, every tick', () => {
    const w = world(1, 5000)
    tick(w, DT, SEARCH)
    assert.ok(w.pathCells > 200 * 100, `${w.pathCells} cells for 200 agents`)
    const one = w.pathCells
    tick(w, DT, { ...SEARCH, searchers: 400 })
    assert.ok(w.pathCells > one * 1.5, 'twice the agents, about twice the work')
})

test('searching agents still get to the gate, and the rest stand still', () => {
    const w = world(3, 1000)
    const beforeX = w.agents.x[900]!
    for (let t = 0; t < 900; t++) {
        tick(w, DT, { ...SEARCH, searchers: 40 })
    }
    assert.ok(w.arrivals > 5, `${w.arrivals} arrivals`)
    assert.equal(w.agents.x[900], beforeX)
    assertNobodyInAWall(w, 'after searching')
})

test('nobody is ever in a wall while walls are built and cleared under the crowd', () => {
    const w = world(2, 3000)
    for (let t = 0; t < 3000; t++) {
        if (t % 50 === 10) {
            const n = (t - 10) / 50
            setWallBlock(w, 10 + ((n * 37) % 80), 3 + ((n * 23) % 54), 1 + (n % 4) * 2, n % 5 !== 4)
        }
        tick(w, DT, FIELD)
        if (t % 10 === 0) {
            assertNobodyInAWall(w, `tick ${t}`)
        }
    }
    assertNobodyInAWall(w, 'at the end')
    assert.ok(w.arrivals > 1000)
})

test('the spawn columns and the gate cannot be built on', () => {
    const w = createFlowWorld(1, 10)
    assert.equal(setWallBlock(w, 0, 10, 1, true), 0)
    assert.equal(setWallBlock(w, SPAWN_COLUMNS - 1, 10, 1, true), 0)
    assert.equal(setWallBlock(w, MAP_WIDTH - 1, 30, 1, true), 0)
    assert.equal(setWallBlock(w, SPAWN_COLUMNS, 10, 1, true), 1)
    assert.equal(w.wallCells, 1)
    assert.equal(setWallBlock(w, SPAWN_COLUMNS, 10, 1, false), 1)
    assert.equal(w.wallCells, 0)
})

test('a ring of wall seals a pocket, and the count says how big', () => {
    const w = createFlowWorld(1, 10)
    setWallBlock(w, 40, 30, 5, true)
    setWallBlock(w, 40, 30, 3, false)
    w.solver.step(Infinity)
    assert.equal(sealedCells(w), 9)
})

test('the same seed gives the same crowd, and changing the count leaves earlier agents where they were', () => {
    const a = world(7, 4000)
    const b = world(7, 4000)
    const c = world(8, 4000)
    for (let t = 0; t < 900; t++) {
        tick(a, DT, FIELD)
        tick(b, DT, FIELD)
        tick(c, DT, FIELD)
    }
    assert.deepEqual(a.agents.x, b.agents.x)
    assert.deepEqual(a.agents.y, b.agents.y)
    assert.notDeepEqual(a.agents.x, c.agents.x)

    const small = world(7, 4000)
    setAgentCount(small, 1000)
    const fresh = world(7, 4000)
    assert.deepEqual(small.agents.x.subarray(0, 1000), fresh.agents.x.subarray(0, 1000))
    assert.equal(countWalking(small.agents), 1000)
})

test('the packed field says what the field and the walls say, cell for cell', () => {
    const w = world(4, 1000)
    const packed = new Uint32Array(MAP_WIDTH * MAP_HEIGHT)
    packField(w, packed)
    const { dist, dirX, dirY } = w.solver.field
    for (let cell = 0; cell < packed.length; cell++) {
        const p = packed[cell]!
        assert.equal(p & 0xffff, dist[cell])
        assert.equal(((p >> PACK_DIR_X_SHIFT) & 3) - 1, dirX[cell])
        assert.equal(((p >> PACK_DIR_Y_SHIFT) & 3) - 1, dirY[cell])
        assert.equal((p & PACK_WALL) !== 0, w.grid.walls[cell] === 1)
    }
})

test('agents handed to the GPU keep the walkers, add more in open cells, and come back the same', () => {
    const w = world(5, 40_000)
    w.count = 0
    setAgentCount(w, 2000)
    const a = new Float32Array(40_000 * 4)
    const b = new Float32Array(40_000 * 4)
    const firstX = w.agents.x[7]!
    agentsForGpu(w, a, b, 30_000)
    assert.equal(a[7 * 4], firstX)
    for (let i = 0; i < 30_000; i++) {
        assert.equal(b[i * 4 + 2], 1, `agent ${i} is not walking`)
        const cell = Math.floor(a[i * 4 + 1]! / CELL_M) * MAP_WIDTH + Math.floor(a[i * 4]! / CELL_M)
        assert.equal(w.grid.walls[cell], 0, `agent ${i} is in a wall`)
    }
    agentsFromGpu(w, a, b, 30_000)
    assert.equal(w.count, 30_000)
    assert.equal(w.agents.x[29_999], a[29_999 * 4])
    assertNobodyInAWall(w, 'after the round trip')
})
