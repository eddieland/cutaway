/**
 * E24 Let It Settle: a kinetic sand table, and the trick that makes it cheap.
 *
 * The bed is a grid of cells. Each cell holds a whole number of grains, stacked: its height. Two rules move
 * grains, and neither ever makes or destroys one.
 *
 * 1. The ball. Where the steel ball sits, sand higher than the ball's underside is pushed out, to just
 *    beyond the ball's edge. That cuts a groove and heaps a ridge.
 * 2. Repose. Sand stands at a slope up to its angle of repose and no steeper. A cell that stands more than
 *    that above a neighbour sends grains down to it: an avalanche, one cell per tick.
 *
 * The lesson is which cells we look at. Nearly all of the table is still: a cell that is stable now stays
 * stable until its own height or a neighbour's changes. So each tick we check only the cells that changed in
 * the last one, and their neighbours: the awake cells. Everything else is asleep and costs nothing. Physics
 * engines do the same with resting bodies. Turn sleeping off and every cell is checked every tick; the sand
 * comes out the same, grain for grain, and the work is two hundred times larger.
 *
 * Same answer either way needs one property: within a tick, what a cell does depends only on the heights at
 * the start of the tick, never on the order cells are visited in. So a tick decides every move first, and
 * applies them after.
 */

import { hashCell, hashToFloat } from '@cutaway/core'

/** Cells across the grid. The round table fits inside, with a solid border. */
export const GRID = 384
/** A cell is 2.5 mm across, so the table is about 0.95 m wide, the size of a real one. */
export const CELL_M = 0.0025
/** A grain of height is a quarter of a millimetre. Ten grains of height make one cell of width. */
export const GRAIN_M = 0.00025
export const GRAINS_PER_CELL = CELL_M / GRAIN_M
/** The table's sand, in cells from the centre. */
export const TABLE_RADIUS_CELLS = GRID / 2 - 2
/** A 30 mm steel ball. */
export const BALL_RADIUS_CELLS = 6
/** The bed is 6 mm deep before the ball touches it. */
export const BED_GRAINS = 24

/** The eight neighbours: four sides, then four corners. */
const OFFSETS = [-1, 1, -GRID, GRID, -GRID - 1, -GRID + 1, GRID - 1, GRID + 1] as const

export interface SandTable {
    /** Grains in each cell. Cells outside the table are solid and always 0. */
    readonly heights: Uint16Array
    readonly solid: Uint8Array
    /** Cells inside the table: the most a tick can check. */
    readonly tableCells: number
    /** The steepest step to a side neighbour that sand will hold, in grains. A corner gets √2 times as much. */
    reposeSide: number
    reposeCorner: number

    /** The ball's centre in cells, and the way it last moved. */
    ballX: number
    ballY: number
    headingX: number
    headingY: number
    /** Where the ball was when it last pushed sand. */
    plowX: number
    plowY: number

    /** The awake cells: this tick's list, and the next tick's, which this tick fills. */
    awake: Int32Array
    awakeCount: number
    nextAwake: Int32Array
    nextAwakeCount: number
    /** The tick a cell was last put on a list, so it goes on each list once. */
    readonly listedTick: Uint32Array
    /** The tick a cell's height last changed. For drawing: these are the grains in motion. */
    readonly movedTick: Uint32Array
    /** The tick the ball last stood over a cell. Sand cannot slide into a cell the ball fills. */
    readonly coveredTick: Uint32Array

    /** Scratch for one tick's moves: who sends, where, how much, and which sender each receiver accepts. */
    readonly sendFrom: Int32Array
    readonly sendTo: Int32Array
    readonly sendGrains: Int32Array
    readonly bestOffer: Int32Array
    readonly bestFrom: Int32Array

    /** Ticks run so far. Starts at 1, so 0 in a stamp means never. */
    tick: number
    /** What the last tick did: cells checked, cells that sent grains, grains the ball pushed. */
    checked: number
    toppled: number
    plowed: number
}

/** The slope in grains per cell for an angle of repose, at least one. */
export function reposeGrains(angleDeg: number): number {
    return Math.max(1, Math.round(Math.tan((angleDeg * Math.PI) / 180) * GRAINS_PER_CELL))
}

/**
 * A fresh table, raked in a spiral by some earlier pattern: ripples four grains high, gentle enough to be
 * stable at any angle of repose of 20° or more, with a grain of seeded noise so it reads as sand.
 */
export function createSandTable(seed: number, reposeAngleDeg: number): SandTable {
    const cells = GRID * GRID
    const heights = new Uint16Array(cells)
    const solid = new Uint8Array(cells)
    const centre = (GRID - 1) / 2
    const ripple = BALL_RADIUS_CELLS * 2
    let tableCells = 0
    for (let y = 0; y < GRID; y++) {
        for (let x = 0; x < GRID; x++) {
            const c = y * GRID + x
            const r = Math.hypot(x - centre, y - centre)
            if (r > TABLE_RADIUS_CELLS) {
                solid[c] = 1
                continue
            }
            const turn = Math.atan2(y - centre, x - centre)
            const raked = 4 * Math.cos((2 * Math.PI * r) / ripple - turn)
            const grain = Math.floor(hashToFloat(hashCell(seed, x, y)) * 2)
            heights[c] = BED_GRAINS + Math.round(raked) + grain
            tableCells += 1
        }
    }
    const table: SandTable = {
        heights,
        solid,
        tableCells,
        reposeSide: 1,
        reposeCorner: 1,
        ballX: centre,
        ballY: centre,
        headingX: 1,
        headingY: 0,
        plowX: centre,
        plowY: centre,
        awake: new Int32Array(cells),
        awakeCount: 0,
        nextAwake: new Int32Array(cells),
        nextAwakeCount: 0,
        listedTick: new Uint32Array(cells),
        movedTick: new Uint32Array(cells),
        coveredTick: new Uint32Array(cells),
        sendFrom: new Int32Array(cells),
        sendTo: new Int32Array(cells),
        sendGrains: new Int32Array(cells),
        bestOffer: new Int32Array(cells),
        bestFrom: new Int32Array(cells).fill(-1),
        tick: 1,
        checked: 0,
        toppled: 0,
        plowed: 0,
    }
    setRepose(table, reposeAngleDeg)
    return table
}

/** Change the angle of repose. Every cell's stability may have changed, so every cell wakes. */
export function setRepose(table: SandTable, angleDeg: number): void {
    table.reposeSide = reposeGrains(angleDeg)
    table.reposeCorner = Math.round(table.reposeSide * Math.SQRT2)
    wakeAll(table)
}

/** Put every table cell on this tick's list. */
export function wakeAll(table: SandTable): void {
    for (let c = 0; c < table.solid.length; c++) {
        if (table.solid[c] === 0 && table.listedTick[c] !== table.tick) {
            table.listedTick[c] = table.tick
            table.awake[table.awakeCount++] = c
        }
    }
}

/** Move the ball. It is a magnet's job to follow a track; see tracks.ts. */
export function moveBall(table: SandTable, x: number, y: number): void {
    const dx = x - table.ballX
    const dy = y - table.ballY
    const d = Math.hypot(dx, dy)
    if (d > 1e-6) {
        table.headingX = dx / d
        table.headingY = dy / d
    }
    table.ballX = x
    table.ballY = y
}

/** Wake a cell and its neighbours, on the list for tick `onTick`. */
function wake(table: SandTable, c: number, onTick: number): void {
    const now = onTick === table.tick
    for (let k = -1; k < OFFSETS.length; k++) {
        const n = k < 0 ? c : c + OFFSETS[k]!
        if (table.solid[n] === 1 || table.listedTick[n] === onTick) {
            continue
        }
        table.listedTick[n] = onTick
        if (now) {
            table.awake[table.awakeCount++] = n
        } else {
            table.nextAwake[table.nextAwakeCount++] = n
        }
    }
}

/**
 * Rule 1. The ball's underside, at a distance d from its centre, is r - √(r² - d²) above the table floor. Sand
 * above that is pushed out to a cell just past the ball's edge, straight away from its centre. A cell under
 * the middle has no "away", so it goes the way the ball is heading.
 */
function plow(table: SandTable): void {
    const { heights, solid, ballX, ballY } = table
    const r = BALL_RADIUS_CELLS
    const rGrains = r * GRAINS_PER_CELL
    let pushed = 0
    for (let y = Math.floor(ballY - r); y <= Math.ceil(ballY + r); y++) {
        for (let x = Math.floor(ballX - r); x <= Math.ceil(ballX + r); x++) {
            const dx = x - ballX
            const dy = y - ballY
            const d2 = dx * dx + dy * dy
            const c = y * GRID + x
            if (d2 >= r * r || solid[c] === 1) {
                continue
            }
            table.coveredTick[c] = table.tick
            const underside = Math.floor(rGrains - Math.sqrt(rGrains * rGrains - d2 * GRAINS_PER_CELL ** 2))
            const excess = heights[c]! - underside
            if (excess <= 0) {
                continue
            }
            const d = Math.sqrt(d2)
            const awayX = d < 0.5 ? table.headingX : dx / d
            const awayY = d < 0.5 ? table.headingY : dy / d
            const to = Math.round(ballY + awayY * (r + 1)) * GRID + Math.round(ballX + awayX * (r + 1))
            // Against the table's rim there is nowhere to push to; the sand stays under the ball.
            if (solid[to] === 1) {
                continue
            }
            heights[c] = underside
            heights[to] = heights[to]! + excess
            pushed += excess
            table.movedTick[c] = table.tick
            table.movedTick[to] = table.tick
            // Woken for this very tick: the slopes the ball just made must be checked now, as they would be
            // if every cell were checked.
            wake(table, c, table.tick)
            wake(table, to, table.tick)
        }
    }
    table.plowed = pushed

    // Cells the ball has just rolled off. A neighbour that was leaning on the ball may now slide into one,
    // though no height changed, so they and their neighbours are checked this tick.
    const was = table.tick - 1
    for (let y = Math.floor(table.plowY - r); y <= Math.ceil(table.plowY + r); y++) {
        for (let x = Math.floor(table.plowX - r); x <= Math.ceil(table.plowX + r); x++) {
            const c = y * GRID + x
            if (solid[c] === 0 && table.coveredTick[c] === was) {
                wake(table, c, table.tick)
            }
        }
    }
    table.plowX = ballX
    table.plowY = ballY
}

/**
 * Rule 2, the decision for one cell: find the neighbour it stands furthest above, beyond the angle of repose,
 * and offer it half the excess. Half, so the pair ends at the angle of repose and does not swap places. A cell
 * under the ball is not a neighbour: the ball is in the way.
 *
 * A receiver accepts one offer a tick, the largest (the lowest cell number on a tie). With one move in and
 * one out per cell, the table's total of height squared falls with every tick that moves sand, so every
 * avalanche ends.
 */
function offer(table: SandTable, c: number, sends: number): number {
    const { heights, solid } = table
    const h = heights[c]!
    let best = -1
    let bestExcess = 0
    for (let k = 0; k < OFFSETS.length; k++) {
        const n = c + OFFSETS[k]!
        if (solid[n] === 1 || table.coveredTick[n] === table.tick) {
            continue
        }
        const excess = h - heights[n]! - (k < 4 ? table.reposeSide : table.reposeCorner)
        if (excess > bestExcess) {
            bestExcess = excess
            best = n
        }
    }
    if (best < 0) {
        return sends
    }
    const grains = (bestExcess + 1) >> 1
    table.sendFrom[sends] = c
    table.sendTo[sends] = best
    table.sendGrains[sends] = grains
    const held = table.bestOffer[best]!
    if (grains > held || (grains === held && c < table.bestFrom[best]!)) {
        table.bestOffer[best] = grains
        table.bestFrom[best] = c
    }
    return sends + 1
}

/** One tick: the ball pushes, then every cell that might slide is checked, and the slides happen together. */
export function tick(table: SandTable, sleeping: boolean): void {
    plow(table)

    // Decide. Heights are only read here, so the order cells are visited in cannot matter.
    let sends = 0
    if (sleeping) {
        for (let i = 0; i < table.awakeCount; i++) {
            sends = offer(table, table.awake[i]!, sends)
        }
        table.checked = table.awakeCount
    } else {
        for (let c = 0; c < table.solid.length; c++) {
            if (table.solid[c] === 0) {
                sends = offer(table, c, sends)
            }
        }
        table.checked = table.tableCells
    }

    // Apply. A sender whose offer was turned down is still unstable: it stays awake to try again.
    const next = table.tick + 1
    let toppled = 0
    for (let i = 0; i < sends; i++) {
        const from = table.sendFrom[i]!
        const to = table.sendTo[i]!
        if (table.bestFrom[to] !== from) {
            wake(table, from, next)
            continue
        }
        const grains = table.sendGrains[i]!
        table.heights[from] = table.heights[from]! - grains
        table.heights[to] = table.heights[to]! + grains
        table.bestOffer[to] = 0
        table.bestFrom[to] = -1
        table.movedTick[from] = table.tick
        table.movedTick[to] = table.tick
        wake(table, from, next)
        wake(table, to, next)
        toppled += 1
    }
    table.toppled = toppled

    // Next tick's list becomes the current one. Nothing on it? The whole table is asleep.
    const spent = table.awake
    table.awake = table.nextAwake
    table.awakeCount = table.nextAwakeCount
    table.nextAwake = spent
    table.nextAwakeCount = 0
    table.tick = next
}

/** Every grain on the table. Neither rule changes it. */
export function totalGrains(table: SandTable): number {
    let sum = 0
    for (const grains of table.heights) {
        sum += grains
    }
    return sum
}
