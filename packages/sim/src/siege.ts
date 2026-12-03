/**
 * Siege: the rules of a small tower defense, with no picture attached. A crowd pours from the left edge of a
 * grid to a gate on the right; towers stand in its way and shoot it.
 *
 * The design idea is that a tower is two things at once. It is a weapon, and it is a wall: building one
 * re-solves the flow field (`flow-field.ts`), the crowd's path bends round it, and a longer path is more
 * time spent in range. The one thing a player may not do is seal the gate off, which `wouldSeal` checks
 * before any tower is built.
 *
 * Everything here advances by `tickSiege` in fixed steps and asks no clock and no random source but the
 * seed, so a game is a function of its seed and the cells the player tapped, on which ticks.
 */
import { hashCell, hashToFloat, nextHash } from '@cutaway/core'

import {
    AGENT_FREE,
    AGENT_WALKING,
    countDensity,
    createAgents,
    evictFromCell,
    placeAgent,
    stepAgents,
} from './agents.ts'
import type { Agents } from './agents.ts'
import { FlowSolver, UNREACHED, wouldSeal } from './flow-field.ts'
import { cellIndex, createGrid, inGrid } from './grid.ts'
import type { SimGrid } from './grid.ts'

export interface SiegeWave {
    readonly count: number
    /** Hits an agent of this wave takes. */
    readonly hp: number
    readonly speedMPerS: number
    /** Seconds over which the wave comes through the entrance. */
    readonly overS: number
    /** Money for each kill. */
    readonly reward: number
}

export interface SiegeConfig {
    readonly seed: number
    readonly width: number
    readonly height: number
    readonly cellM: number
    readonly waves: readonly SiegeWave[]
    readonly startMoney: number
    readonly startLives: number
    /** The first tower's price, and how much dearer each further one is. */
    readonly towerCost: number
    readonly towerCostStep: number
    /** Part of a tower's price that selling it returns. */
    readonly refund: number
    readonly towerRangeCells: number
    /** Ticks between a tower's shots. */
    readonly towerCooldownTicks: number
    /** Seconds of quiet before the first wave and between waves. */
    readonly pauseS: number
}

/** The game the exhibit plays: one screen, five waves, a couple of minutes. */
export const SIEGE_DEFAULT: SiegeConfig = {
    seed: 1,
    // Two chunks of the streamed world by one (D45), in cells a finger can hit.
    width: 24,
    height: 12,
    cellM: 2,
    // Ten thousand in all. Balanced by playing whole games headless (siege.test.ts): the hands-free player
    // wins with about half its lives, loses if it stops at twelve towers, and loses if towers are not walls.
    waves: [
        { count: 500, hp: 4, speedMPerS: 2.4, overS: 9, reward: 0.2 },
        { count: 1000, hp: 8, speedMPerS: 2.5, overS: 11, reward: 0.16 },
        { count: 1750, hp: 12, speedMPerS: 2.6, overS: 13, reward: 0.16 },
        { count: 2750, hp: 16, speedMPerS: 2.7, overS: 15, reward: 0.16 },
        { count: 4000, hp: 24, speedMPerS: 2.8, overS: 17, reward: 0.16 },
    ],
    startMoney: 340,
    startLives: 100,
    towerCost: 20,
    towerCostStep: 2,
    refund: 0.75,
    towerRangeCells: 2.5,
    towerCooldownTicks: 36,
    pauseS: 7,
}

export type SiegePhase = 'waiting' | 'wave' | 'won' | 'lost'
export type BuildVerdict = 'ok' | 'occupied' | 'edge' | 'seals' | 'money' | 'over'

export interface Siege {
    readonly config: SiegeConfig
    readonly grid: SimGrid
    readonly solver: FlowSolver
    readonly agents: Agents
    /** Hits each agent has left. */
    readonly hp: Float32Array
    /** Agents per cell, and the agents of each cell listed together: `bucket[bucketStart[c] .. bucketStart[c + 1])`. */
    readonly density: Uint16Array
    readonly bucketStart: Uint32Array
    readonly bucket: Uint32Array
    readonly goals: readonly number[]
    /** Agents enter by any cell of column 0. This one, in the middle, is where the path is measured from. */
    readonly entrance: number
    /** Towers, `towerCount` of them: the cell each stands on and the ticks until it may shoot again. */
    readonly towerCell: Int32Array
    readonly towerCooldown: Int32Array
    towerCount: number
    /** False is the break-it switch: towers still shoot, and the crowd walks straight through them. */
    towersBlock: boolean
    phase: SiegePhase
    /** The wave in progress or about to start, from 0. */
    wave: number
    /** Agents of this wave still to come through the entrance, and the fraction of one owed. */
    toSpawn: number
    spawnOwed: number
    /** Ticks left of the quiet before the next wave. */
    pauseTicks: number
    money: number
    lives: number
    tick: number
    spawned: number
    kills: number
    leaked: number
    alive: number
    /** What happened in the last tick, for whoever draws it. */
    readonly shotTower: Int32Array
    readonly shotCell: Int32Array
    shotCount: number
    readonly died: Uint32Array
    diedCount: number
}

/** Agents alive at once never exceed this: the largest two waves overlap at most. */
function capacityOf(config: SiegeConfig): number {
    const counts = config.waves.map((wave) => wave.count).toSorted((a, b) => b - a)
    return (counts[0] ?? 0) + (counts[1] ?? 0)
}

export function createSiege(config: SiegeConfig = SIEGE_DEFAULT): Siege {
    const grid = createGrid(config.width, config.height, config.cellM)
    const cells = config.width * config.height
    // The gate: the middle third of the right-hand edge.
    const goals: number[] = []
    const gateTop = Math.floor(config.height / 3)
    for (let cy = gateTop; cy < config.height - gateTop; cy++) {
        goals.push(cellIndex(grid, config.width - 1, cy))
    }
    const solver = new FlowSolver(grid)
    solver.solve(goals)
    const capacity = capacityOf(config)
    return {
        config,
        grid,
        solver,
        agents: createAgents(capacity),
        hp: new Float32Array(capacity),
        density: new Uint16Array(cells),
        bucketStart: new Uint32Array(cells + 1),
        bucket: new Uint32Array(capacity),
        goals,
        entrance: cellIndex(grid, 0, config.height >> 1),
        towerCell: new Int32Array(cells),
        towerCooldown: new Int32Array(cells),
        towerCount: 0,
        towersBlock: true,
        phase: 'waiting',
        wave: 0,
        toSpawn: 0,
        spawnOwed: 0,
        pauseTicks: Math.round(config.pauseS * 60),
        money: config.startMoney,
        lives: config.startLives,
        tick: 0,
        spawned: 0,
        kills: 0,
        leaked: 0,
        alive: 0,
        shotTower: new Int32Array(cells),
        shotCell: new Int32Array(cells),
        shotCount: 0,
        died: new Uint32Array(capacity),
        diedCount: 0,
    }
}

/** What the next tower costs. */
export function towerPrice(siege: Siege): number {
    return siege.config.towerCost + siege.config.towerCostStep * siege.towerCount
}

/** Steps from the entrance to the gate along the field: the number a maze makes bigger. */
export function pathSteps(siege: Siege): number {
    const steps = siege.solver.field.dist[siege.entrance] ?? UNREACHED
    return steps === UNREACHED ? 0 : steps
}

function towerAt(siege: Siege, cell: number): number {
    for (let t = 0; t < siege.towerCount; t++) {
        if (siege.towerCell[t] === cell) {
            return t
        }
    }
    return -1
}

/** May a tower be built on this cell, and if not, why not? */
export function canBuild(siege: Siege, scratch: FlowSolver, cx: number, cy: number): BuildVerdict {
    const { grid, config } = siege
    if (siege.phase === 'won' || siege.phase === 'lost') {
        return 'over'
    }
    // The first and last columns are the entrance and the gate.
    if (!inGrid(grid, cx, cy) || cx === 0 || cx >= config.width - 1) {
        return 'edge'
    }
    const cell = cellIndex(grid, cx, cy)
    if (towerAt(siege, cell) >= 0 || grid.walls[cell] === 1) {
        return 'occupied'
    }
    if (siege.money < towerPrice(siege)) {
        return 'money'
    }
    // The rule that keeps it a game: there must always be a way through.
    return siege.towersBlock && wouldSeal(scratch, siege.goals, cell) ? 'seals' : 'ok'
}

/** Build a tower if the rules allow. `scratch` is a second solver over the same grid, for the sealing check. */
export function buildTower(siege: Siege, scratch: FlowSolver, cx: number, cy: number): BuildVerdict {
    const verdict = canBuild(siege, scratch, cx, cy)
    if (verdict !== 'ok') {
        return verdict
    }
    const cell = cellIndex(siege.grid, cx, cy)
    siege.money -= towerPrice(siege)
    siege.towerCell[siege.towerCount] = cell
    siege.towerCooldown[siege.towerCount] = 0
    siege.towerCount += 1
    if (siege.towersBlock) {
        siege.grid.walls[cell] = 1
        evictFromCell(siege.agents, siege.grid, cx, cy)
        // The whole map again, at once: a board this size is a thousand cells.
        siege.solver.solve(siege.goals)
    }
    return 'ok'
}

/** Sell the tower on this cell for part of what the last one cost. Returns whether there was one. */
export function sellTower(siege: Siege, cx: number, cy: number): boolean {
    const cell = cellIndex(siege.grid, cx, cy)
    const t = towerAt(siege, cell)
    if (t < 0) {
        return false
    }
    siege.towerCount -= 1
    siege.towerCell[t] = siege.towerCell[siege.towerCount] ?? 0
    siege.towerCooldown[t] = siege.towerCooldown[siege.towerCount] ?? 0
    siege.money += Math.floor(towerPrice(siege) * siege.config.refund)
    if (siege.towersBlock) {
        siege.grid.walls[cell] = 0
        siege.solver.solve(siege.goals)
    }
    return true
}

/** The break-it switch: make towers walls, or stop them being walls, and solve the field again. */
export function setTowersBlock(siege: Siege, block: boolean): void {
    if (siege.towersBlock === block) {
        return
    }
    siege.towersBlock = block
    const { width } = siege.grid
    for (let t = 0; t < siege.towerCount; t++) {
        const cell = siege.towerCell[t] ?? 0
        siege.grid.walls[cell] = block ? 1 : 0
        if (block) {
            evictFromCell(siege.agents, siege.grid, cell % width, Math.floor(cell / width))
        }
    }
    siege.solver.solve(siege.goals)
}

/** Skip the quiet before a wave. */
export function sendWave(siege: Siege): void {
    if (siege.phase === 'waiting') {
        siege.pauseTicks = 0
    }
}

/** Bring one agent of the current wave through the entrance, if there is a place for it. */
function spawnOne(siege: Siege, wave: SiegeWave): void {
    const { agents, config } = siege
    for (let i = 0; i < agents.capacity; i++) {
        if (agents.state[i] !== AGENT_FREE) {
            continue
        }
        let h = hashCell(config.seed, siege.spawned, siege.wave)
        const x = hashToFloat(h) * 0.9 * config.cellM
        h = nextHash(h)
        const y = hashToFloat(h) * config.height * config.cellM
        h = nextHash(h)
        placeAgent(agents, i, x, y, wave.speedMPerS * (0.85 + 0.3 * hashToFloat(h)))
        siege.hp[i] = wave.hp
        siege.spawned += 1
        siege.alive += 1
        return
    }
}

/**
 * List every cell's agents together, by a counting sort on the cell each stands in. With this a tower asks
 * "who is in that cell?" by looking, instead of asking every agent where it is.
 */
function bucketAgents(siege: Siege): void {
    const { agents, grid, density, bucketStart, bucket } = siege
    const { width, cellM } = grid
    countDensity(agents, grid, density)
    let start = 0
    for (let cell = 0; cell < density.length; cell++) {
        bucketStart[cell] = start
        start += density[cell] ?? 0
    }
    bucketStart[density.length] = start
    // Fill each cell's stretch from its end backwards, so `bucketStart` is still its start afterwards.
    for (let cell = 0; cell < density.length; cell++) {
        bucketStart[cell] = (bucketStart[cell] ?? 0) + (density[cell] ?? 0)
    }
    for (let i = 0; i < agents.capacity; i++) {
        if (agents.state[i] !== AGENT_WALKING) {
            continue
        }
        const cell = Math.floor((agents.y[i] ?? 0) / cellM) * width + Math.floor((agents.x[i] ?? 0) / cellM)
        const at = (bucketStart[cell] ?? 0) - 1
        bucketStart[cell] = at
        bucket[at] = i
    }
}

/** One hit on every agent standing in a cell. */
function hitCell(siege: Siege, cell: number, reward: number): void {
    const { agents, hp, bucket, bucketStart } = siege
    for (let at = bucketStart[cell] ?? 0; at < (bucketStart[cell + 1] ?? 0); at++) {
        const i = bucket[at] ?? 0
        if (agents.state[i] !== AGENT_WALKING) {
            continue
        }
        hp[i] = (hp[i] ?? 0) - 1
        if ((hp[i] ?? 0) <= 0) {
            agents.state[i] = AGENT_FREE
            siege.died[siege.diedCount++] = i
            siege.kills += 1
            siege.alive -= 1
            siege.money += reward
        }
    }
}

/**
 * Every tower that is ready picks the fullest cell in range and hits it and the eight cells round it. The
 * fullest cell is found from the per-cell counts: a tower looks at the fifty-odd cells it can reach, never
 * at the crowd.
 */
function fireTowers(siege: Siege, reward: number): void {
    const { grid, density, config } = siege
    const { width, height } = grid
    const reach = Math.floor(config.towerRangeCells)
    const rangeSq = config.towerRangeCells * config.towerRangeCells
    const { dist } = siege.solver.field
    for (let t = 0; t < siege.towerCount; t++) {
        if ((siege.towerCooldown[t] ?? 0) > 0) {
            siege.towerCooldown[t] = (siege.towerCooldown[t] ?? 0) - 1
            continue
        }
        const cell = siege.towerCell[t] ?? 0
        const tx = cell % width
        const ty = (cell - tx) / width
        let best = -1
        let bestCount = 0
        let bestDist = UNREACHED
        for (let dy = -reach; dy <= reach; dy++) {
            for (let dx = -reach; dx <= reach; dx++) {
                const cx = tx + dx
                const cy = ty + dy
                if (dx * dx + dy * dy > rangeSq || cx < 0 || cy < 0 || cx >= width || cy >= height) {
                    continue
                }
                const target = cy * width + cx
                const count = density[target] ?? 0
                const d = dist[target] ?? UNREACHED
                // Most agents first; between equals, whoever is nearest the gate.
                if (count > bestCount || (count === bestCount && count > 0 && d < bestDist)) {
                    best = target
                    bestCount = count
                    bestDist = d
                }
            }
        }
        if (best < 0) {
            continue
        }
        siege.towerCooldown[t] = config.towerCooldownTicks
        siege.shotTower[siege.shotCount] = t
        siege.shotCell[siege.shotCount] = best
        siege.shotCount += 1
        const bx = best % width
        const by = (best - bx) / width
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                if (bx + dx >= 0 && by + dy >= 0 && bx + dx < width && by + dy < height) {
                    hitCell(siege, (by + dy) * width + bx + dx, reward)
                }
            }
        }
    }
}

/** One fixed step of the game. */
export function tickSiege(siege: Siege, dtS: number): void {
    const { config, agents } = siege
    siege.shotCount = 0
    siege.diedCount = 0
    if (siege.phase === 'won' || siege.phase === 'lost') {
        return
    }
    siege.tick += 1
    const wave = config.waves[siege.wave]
    if (wave === undefined) {
        return
    }

    // ----- Waves: a quiet, then the wave through the entrance at a steady rate -----
    if (siege.phase === 'waiting') {
        siege.pauseTicks -= 1
        if (siege.pauseTicks <= 0) {
            siege.phase = 'wave'
            siege.toSpawn = wave.count
            siege.spawnOwed = 0
        }
    } else if (siege.toSpawn > 0) {
        siege.spawnOwed += (wave.count / wave.overS) * dtS
        while (siege.spawnOwed >= 1 && siege.toSpawn > 0) {
            siege.spawnOwed -= 1
            siege.toSpawn -= 1
            spawnOne(siege, wave)
        }
    }

    // ----- The crowd walks the field -----
    bucketAgents(siege)
    stepAgents(agents, siege.grid, siege.solver.field, dtS, 0, agents.capacity, siege.density, 0.3)
    for (let a = 0; a < agents.arrivedCount; a++) {
        agents.state[agents.arrived[a] ?? 0] = AGENT_FREE
        siege.leaked += 1
        siege.alive -= 1
        siege.lives -= 1
    }

    // ----- The towers shoot it -----
    fireTowers(siege, wave.reward)

    // ----- How it ends -----
    if (siege.lives <= 0) {
        siege.lives = 0
        siege.phase = 'lost'
    } else if (siege.phase === 'wave' && siege.toSpawn === 0 && siege.alive === 0) {
        if (siege.wave + 1 >= config.waves.length) {
            siege.phase = 'won'
        } else {
            siege.wave += 1
            siege.phase = 'waiting'
            siege.pauseTicks = Math.round(config.pauseS * 60)
        }
    }
}

/**
 * A player that needs no hands: it builds a fence of towers across the board with one gap, then another
 * further on with its gap at the other end, and so on, whenever it can afford the next tower. The crowd has
 * to weave between the fences. The exhibit plays this on the front page and in captures, and the tests use
 * it as the "sensible strategy" that should win.
 */
export function autoBuild(siege: Siege, scratch: FlowSolver): boolean {
    const { config } = siege
    const fences = Math.floor((config.width - 4) / 4)
    for (let f = 0; f < fences; f++) {
        const cx = 3 + f * 4
        // Even fences leave their gap at the bottom, odd ones at the top. Each is built from its gap outwards,
        // so the towers that will have most to shoot at go up first.
        for (let k = config.height - 2; k >= 0; k--) {
            const cy = f % 2 === 0 ? k : config.height - 1 - k
            const cell = cellIndex(siege.grid, cx, cy)
            if (towerAt(siege, cell) >= 0) {
                continue
            }
            return buildTower(siege, scratch, cx, cy) === 'ok'
        }
    }
    return false
}
