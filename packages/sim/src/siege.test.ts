import assert from 'node:assert/strict'
import { test } from 'node:test'

import { AGENT_WALKING } from './agents.ts'
import { FlowSolver, UNREACHED } from './flow-field.ts'
import { cellIndex } from './grid.ts'
import {
    SIEGE_DEFAULT,
    autoBuild,
    buildTower,
    canBuild,
    createSiege,
    pathSteps,
    sellTower,
    sendWave,
    setTowersBlock,
    tickSiege,
    towerPrice,
} from './siege.ts'
import type { Siege } from './siege.ts'

const DT = 1 / 60

interface Played {
    readonly siege: Siege
    readonly ticks: number
    readonly peakAlive: number
}

/** Play a whole game with the hands-free player, checking the rules' promises as it goes. */
function play(options: { maxTowers?: number; block?: boolean; seed?: number; check?: boolean } = {}): Played {
    const siege = createSiege({ ...SIEGE_DEFAULT, seed: options.seed ?? 1 })
    const scratch = new FlowSolver(siege.grid)
    if (options.block === false) {
        setTowersBlock(siege, false)
    }
    let ticks = 0
    let peakAlive = 0
    while (siege.phase !== 'won' && siege.phase !== 'lost' && ticks < 60 * 600) {
        if (siege.towerCount < (options.maxTowers ?? Infinity) && ticks % 6 === 0) {
            autoBuild(siege, scratch)
        }
        tickSiege(siege, DT)
        ticks += 1
        peakAlive = Math.max(peakAlive, siege.alive)
        if (options.check === true && ticks % 20 === 0) {
            checkPromises(siege, ticks)
        }
    }
    return { siege, ticks, peakAlive }
}

function checkPromises(siege: Siege, tick: number): void {
    const { grid, agents } = siege
    let walking = 0
    for (let i = 0; i < agents.capacity; i++) {
        if (agents.state[i] !== AGENT_WALKING) {
            continue
        }
        walking += 1
        const cx = Math.floor((agents.x[i] ?? -1) / grid.cellM)
        const cy = Math.floor((agents.y[i] ?? -1) / grid.cellM)
        assert.ok(cx >= 0 && cy >= 0 && cx < grid.width && cy < grid.height, `tick ${tick}: agent ${i} off the board`)
        assert.equal(grid.walls[cellIndex(grid, cx, cy)], 0, `tick ${tick}: agent ${i} inside a tower`)
    }
    // Everyone who came in is on the board, dead, or through the gate.
    assert.equal(walking, siege.alive, `tick ${tick}`)
    assert.equal(siege.spawned, siege.alive + siege.kills + siege.leaked, `tick ${tick}`)
    assert.ok(siege.money >= 0, `tick ${tick}: money ${siege.money}`)
    // The gate is never sealed: the entrance always has a way through.
    assert.notEqual(siege.solver.field.dist[siege.entrance], UNREACHED, `tick ${tick}`)
}

test('doing nothing loses in the first wave', () => {
    const { siege } = play({ maxTowers: 0 })
    assert.equal(siege.phase, 'lost')
    assert.equal(siege.wave, 0)
    assert.equal(siege.kills, 0)
    assert.equal(siege.leaked, SIEGE_DEFAULT.startLives)
})

test('a maze of towers wins all five waves in a couple of minutes, with every promise kept', () => {
    const { siege, ticks, peakAlive } = play({ check: true })
    assert.equal(siege.phase, 'won')
    assert.equal(siege.wave, SIEGE_DEFAULT.waves.length - 1)
    assert.equal(siege.spawned, 10_000)
    assert.equal(siege.kills + siege.leaked, 10_000)
    assert.ok(siege.lives >= 20 && siege.lives < SIEGE_DEFAULT.startLives, `${siege.lives} lives left`)
    assert.ok(ticks > 60 * 90 && ticks < 60 * 200, `${(ticks / 60).toFixed(0)} seconds`)
    assert.ok(peakAlive > 1000, `at most ${peakAlive} on the board at once`)
    // The maze more than doubled the walk from the entrance to the gate.
    assert.ok(pathSteps(siege) > 23 * 2, `path of ${pathSteps(siege)} steps`)
})

test('the same towers lose when they are not walls: the detour was doing the work', () => {
    const blocked = play()
    const open = play({ block: false })
    assert.equal(open.siege.phase, 'lost')
    assert.equal(pathSteps(open.siege), 23)
    assert.ok(open.siege.kills < blocked.siege.kills)
})

test('half a maze is not enough', () => {
    const { siege } = play({ maxTowers: 12 })
    assert.equal(siege.phase, 'lost')
    assert.ok(siege.wave >= 1, 'it holds the first wave')
})

test('a game is a function of its seed: the same twice, different for another', () => {
    const a = play({ seed: 3 })
    const b = play({ seed: 3 })
    assert.equal(a.ticks, b.ticks)
    assert.equal(a.siege.lives, b.siege.lives)
    assert.equal(a.siege.money, b.siege.money)
    assert.deepEqual(a.siege.agents.x, b.siege.agents.x)
    const c = play({ seed: 4 })
    assert.ok(c.ticks !== a.ticks || c.siege.money !== a.siege.money || c.siege.lives !== a.siege.lives)
})

test('building: the edges, an occupied cell, an empty purse and the last gap are all refused', () => {
    const siege = createSiege()
    const scratch = new FlowSolver(siege.grid)
    assert.equal(canBuild(siege, scratch, 0, 5), 'edge')
    assert.equal(canBuild(siege, scratch, SIEGE_DEFAULT.width - 1, 5), 'edge')
    assert.equal(canBuild(siege, scratch, 5, -1), 'edge')
    assert.equal(buildTower(siege, scratch, 5, 5), 'ok')
    assert.equal(canBuild(siege, scratch, 5, 5), 'occupied')
    assert.equal(siege.money, SIEGE_DEFAULT.startMoney - SIEGE_DEFAULT.towerCost)
    assert.equal(towerPrice(siege), SIEGE_DEFAULT.towerCost + SIEGE_DEFAULT.towerCostStep)

    // A fence down column 10 with one gap left: the tower that would close it is refused, whatever the purse.
    siege.money = 1e6
    for (let cy = 0; cy < SIEGE_DEFAULT.height - 1; cy++) {
        assert.equal(buildTower(siege, scratch, 10, cy), 'ok')
    }
    assert.equal(canBuild(siege, scratch, 10, SIEGE_DEFAULT.height - 1), 'seals')
    assert.equal(buildTower(siege, scratch, 10, SIEGE_DEFAULT.height - 1), 'seals')
    assert.notEqual(siege.solver.field.dist[siege.entrance], UNREACHED)

    siege.money = 0
    assert.equal(canBuild(siege, scratch, 15, 5), 'money')
})

test('a fence of towers lengthens the path; selling one gives the path and most of the price back', () => {
    const siege = createSiege()
    const scratch = new FlowSolver(siege.grid)
    const straight = pathSteps(siege)
    assert.equal(straight, SIEGE_DEFAULT.width - 1)
    siege.money = 1e6
    for (let cy = 0; cy < SIEGE_DEFAULT.height - 1; cy++) {
        buildTower(siege, scratch, 12, cy)
    }
    assert.ok(pathSteps(siege) > straight, `${pathSteps(siege)} steps`)
    const before = siege.money
    const priceOfNext = towerPrice(siege)
    assert.equal(sellTower(siege, 12, 6), true)
    assert.equal(pathSteps(siege), straight)
    // What the tower just sold would cost to build again, less a quarter.
    assert.equal(siege.money - before, Math.floor((priceOfNext - SIEGE_DEFAULT.towerCostStep) * SIEGE_DEFAULT.refund))
    assert.equal(sellTower(siege, 12, 6), false)
    assert.equal(siege.grid.walls[cellIndex(siege.grid, 12, 6)], 0)
})

test('waves wait their turn, and can be sent early', () => {
    const siege = createSiege()
    for (let t = 0; t < 60; t++) {
        tickSiege(siege, DT)
    }
    assert.equal(siege.phase, 'waiting')
    const spawned = (): number => siege.spawned
    assert.equal(spawned(), 0)
    sendWave(siege)
    tickSiege(siege, DT)
    assert.equal(siege.phase, 'wave')
    for (let t = 0; t < 60; t++) {
        tickSiege(siege, DT)
    }
    // A second of a wave of 500 over nine seconds.
    assert.ok(spawned() >= 54 && spawned() <= 57, `${spawned()} through the entrance`)
})

test('a tower aims at the fullest cell in range and reports its shot', () => {
    const siege = createSiege({ ...SIEGE_DEFAULT, pauseS: 0 })
    const scratch = new FlowSolver(siege.grid)
    buildTower(siege, scratch, 3, 6)
    let shots = 0
    let firstKillTick = -1
    for (let t = 0; t < 600; t++) {
        tickSiege(siege, DT)
        for (let s = 0; s < siege.shotCount; s++) {
            shots += 1
            const cell = siege.shotCell[s] ?? 0
            const dx = (cell % siege.grid.width) - 3
            const dy = Math.floor(cell / siege.grid.width) - 6
            assert.ok(dx * dx + dy * dy <= SIEGE_DEFAULT.towerRangeCells ** 2, 'a shot out of range')
            assert.equal(siege.shotTower[s], 0)
        }
        if (siege.diedCount > 0 && firstKillTick < 0) {
            firstKillTick = t
        }
    }
    // Ten seconds at a shot every 36 ticks, once there is something to shoot.
    assert.ok(shots >= 12 && shots <= 17, `${shots} shots`)
    assert.ok(firstKillTick > 0 && siege.kills > 0)
    assert.ok(siege.money > SIEGE_DEFAULT.startMoney - SIEGE_DEFAULT.towerCost, 'kills pay')
})
