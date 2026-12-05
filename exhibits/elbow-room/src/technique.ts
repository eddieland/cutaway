/**
 * E6.10 Elbow Room: scatter that keeps its distance, and is still a function of position.
 *
 * E6.1 put an object in a cell when the cell's hash fell under a bar. Nothing stops two neighbors both falling
 * under it, so that world has clumps and bare patches. Real woods and parks are not like that: no two trees
 * stand closer than some distance.
 *
 * The textbook cure is to throw darts: pick a random point, keep it if nothing kept so far is too close, and go
 * on until the place is full. It works, and it breaks E6.1's promise, because whether a point is kept depends on
 * every point thrown before it. Fill the same place in a different order and it comes out different.
 *
 * The cure that keeps the promise is a contest with no order in it:
 *
 *   1. Every cell proposes one candidate: a point somewhere in the cell, and a rank. Both come from its hash.
 *   2. A candidate is kept if it outranks every rival within the radius.
 *
 * Two kept points cannot be closer than the radius, since one of them would have outranked the other. And to
 * decide one candidate you only read the hashes of the cells within the radius of it, in any order, so any part
 * of the world can be made alone, and made again.
 *
 * One pass leaves gaps: a candidate that lost to a rival which itself lost to someone else is thrown out for
 * nothing. So the losers try again:
 *
 *   3. Strike out every candidate within the radius of a kept point. Among those left, repeat step 2.
 *
 * Each pass fills gaps, and each makes a point depend on cells further away: one radius for the first pass, three
 * for the second, five for the third.
 */
import { createRng, hashCell, hashToFloat, nextHash } from '@cutaway/core'

/**
 * The width of a cell, in meters. One candidate a cell, so this sets how many rivals a candidate has: at a
 * radius of 2 m about five, and a third pass then keeps half of what the tightest packing could hold.
 */
export const CELL_M = Math.SQRT2
/** Cells along one side of a tile. The world is made a tile at a time. */
export const TILE = 16
export const TILE_CELLS = TILE * TILE
/** The radius slider's steps, in meters, and the most passes. */
export const RADIUS_STEPS = [1.5, 2, 2.5, 3] as const
export const MAX_PASSES = 3
const MAX_REACH = Math.ceil(Math.max(...RADIUS_STEPS) / CELL_M)
/** The most cells a tile reads beyond each of its edges: see `marginFor`. */
const MAX_MARGIN = 2 * MAX_PASSES * MAX_REACH
const MAX_SIDE = TILE + 2 * MAX_MARGIN

const OPEN = 0
const KEPT = 1
const STRUCK = 2

export type Method = 'ranked' | 'threshold' | 'darts'

export interface ParkSettings {
    readonly seed: number
    readonly radiusM: number
    readonly passes: number
}

/** One tile's cells, as the scene and the X-ray read them. Made once and reused. */
export interface Tile {
    /** Each cell's candidate: where it is, and whether it was kept. */
    readonly x: Float32Array
    readonly z: Float32Array
    readonly kept: Uint8Array
    /** For a candidate that lost in the first pass: the rival that outranked it. NaN for one that was kept. */
    readonly rivalX: Float32Array
    readonly rivalZ: Float32Array
    /** Which model and which way it faces, as fractions in [0, 1). */
    readonly pick: Float32Array
    readonly turn: Float32Array
    /** How many were kept, the closest pair among them (to any kept point, in this tile or beside it), and how
     * many have a neighbor inside the radius. */
    count: number
    closestM: number
    crowded: number
}

export function createTile(): Tile {
    return {
        x: new Float32Array(TILE_CELLS),
        z: new Float32Array(TILE_CELLS),
        kept: new Uint8Array(TILE_CELLS),
        rivalX: new Float32Array(TILE_CELLS),
        rivalZ: new Float32Array(TILE_CELLS),
        pick: new Float32Array(TILE_CELLS),
        turn: new Float32Array(TILE_CELLS),
        count: 0,
        closestM: Infinity,
        crowded: 0,
    }
}

// Scratch for one tile and the cells round it that it has to read. Nothing is allocated per tile.
const px = new Float32Array(MAX_SIDE * MAX_SIDE)
const pz = new Float32Array(MAX_SIDE * MAX_SIDE)
const rank = new Float32Array(MAX_SIDE * MAX_SIDE)
const state = new Uint8Array(MAX_SIDE * MAX_SIDE)
const winner = new Uint8Array(MAX_SIDE * MAX_SIDE)

/** How many cells away a point within `radiusM` can be: candidates sit anywhere inside their cell. */
function reachOf(radiusM: number): number {
    return Math.ceil(radiusM / CELL_M)
}

/**
 * How far beyond its own edge a tile must read to get its own cells right, in cells. A kept point after pass p is
 * right if everything within (2p - 1) reaches of it was read; one more reach lets a tile also see the kept
 * points just outside it, which its closest-pair count needs.
 */
export function marginFor(radiusM: number, passes: number): number {
    return 2 * passes * reachOf(radiusM)
}

/** Step 1. A cell's candidate: a point in the cell and a rank, each a fraction from the cell's hash. */
function propose(seed: number, cx: number, cz: number, at: number): void {
    let h = hashCell(seed, cx, cz)
    rank[at] = hashToFloat(h)
    h = nextHash(h)
    px[at] = (cx + hashToFloat(h)) * CELL_M
    h = nextHash(h)
    pz[at] = (cz + hashToFloat(h)) * CELL_M
}

/**
 * Steps 2 and 3 for the square of cells in scratch, `side` across. Run one pass: every open candidate that
 * outranks each open rival within the radius is kept, and then every open candidate within the radius of a kept
 * one is struck out. On the first pass, `rivalOf` is told who beat each loser.
 */
function runPass(side: number, radiusM: number, firstPass: boolean, rivalOf: Int32Array | null): void {
    const reach = reachOf(radiusM)
    const r2 = radiusM * radiusM
    winner.fill(0, 0, side * side)
    for (let z = 0; z < side; z++) {
        for (let x = 0; x < side; x++) {
            const me = z * side + x
            if (state[me] !== OPEN) {
                continue
            }
            const best = strongestRival(side, x, z, reach, r2)
            winner[me] = best === -1 ? 1 : 0
            if (firstPass && rivalOf !== null) {
                rivalOf[me] = best
            }
        }
    }
    for (let me = 0; me < side * side; me++) {
        if (winner[me] === 1) {
            state[me] = KEPT
        }
    }
    for (let z = 0; z < side; z++) {
        for (let x = 0; x < side; x++) {
            const me = z * side + x
            if (state[me] === OPEN && nearestKept(side, x, z, reach) < r2) {
                state[me] = STRUCK
            }
        }
    }
}

/** The open candidate within the radius that outranks this cell's by most, or -1 if none outranks it. */
function strongestRival(side: number, x: number, z: number, reach: number, r2: number): number {
    const me = z * side + x
    let best = -1
    let bestRank = rank[me] ?? 0
    for (let nz = Math.max(0, z - reach); nz <= Math.min(side - 1, z + reach); nz++) {
        for (let nx = Math.max(0, x - reach); nx <= Math.min(side - 1, x + reach); nx++) {
            const other = nz * side + nx
            const dx = (px[other] ?? 0) - (px[me] ?? 0)
            const dz = (pz[other] ?? 0) - (pz[me] ?? 0)
            if (state[other] === OPEN && (rank[other] ?? 0) > bestRank && dx * dx + dz * dz < r2) {
                best = other
                bestRank = rank[other] ?? 0
            }
        }
    }
    return best
}

/** The squared distance from a cell's candidate to the nearest kept candidate that is not itself. */
function nearestKept(side: number, x: number, z: number, reach: number): number {
    const me = z * side + x
    let nearest = Infinity
    for (let nz = Math.max(0, z - reach); nz <= Math.min(side - 1, z + reach); nz++) {
        for (let nx = Math.max(0, x - reach); nx <= Math.min(side - 1, x + reach); nx++) {
            const other = nz * side + nx
            if (other !== me && state[other] === KEPT) {
                const dx = (px[other] ?? 0) - (px[me] ?? 0)
                const dz = (pz[other] ?? 0) - (pz[me] ?? 0)
                nearest = Math.min(nearest, dx * dx + dz * dz)
            }
        }
    }
    return nearest
}

const rivalScratch = new Int32Array(MAX_SIDE * MAX_SIDE)

/**
 * The whole function: tile (tx, tz) of the park, from nothing but the settings and its own position. It reads the
 * hashes of its own cells and of a margin round them, and nothing that any other tile made.
 */
export function rankedTile(settings: ParkSettings, tx: number, tz: number, out: Tile): Tile {
    const { seed, radiusM, passes } = settings
    const margin = marginFor(radiusM, passes)
    const side = TILE + 2 * margin
    for (let z = 0; z < side; z++) {
        for (let x = 0; x < side; x++) {
            propose(seed, tx * TILE - margin + x, tz * TILE - margin + z, z * side + x)
        }
    }
    state.fill(OPEN, 0, side * side)
    for (let pass = 0; pass < passes; pass++) {
        runPass(side, radiusM, pass === 0, rivalScratch)
    }
    return readTile(settings, tx, tz, side, margin, rivalScratch, out)
}

/**
 * Break it: E6.1's plain threshold on the same candidates. A candidate is kept when its rank is over a bar, whoever
 * its neighbors are. `share` is the fraction to keep, so the two parks can be compared at the same count.
 */
export function thresholdTile(settings: ParkSettings, share: number, tx: number, tz: number, out: Tile): Tile {
    const reach = reachOf(settings.radiusM)
    const side = TILE + 2 * reach
    for (let z = 0; z < side; z++) {
        for (let x = 0; x < side; x++) {
            const at = z * side + x
            propose(settings.seed, tx * TILE - reach + x, tz * TILE - reach + z, at)
            state[at] = (rank[at] ?? 0) >= 1 - share ? KEPT : STRUCK
        }
    }
    return readTile(settings, tx, tz, side, reach, null, out)
}

/** Copy a tile's own cells out of scratch, with what the scene and the counters want to know about each. */
function readTile(
    settings: ParkSettings,
    tx: number,
    tz: number,
    side: number,
    margin: number,
    rivalOf: Int32Array | null,
    out: Tile,
): Tile {
    const reach = reachOf(settings.radiusM)
    const r2 = settings.radiusM * settings.radiusM
    out.count = 0
    out.crowded = 0
    let closest2 = Infinity
    for (let z = 0; z < TILE; z++) {
        for (let x = 0; x < TILE; x++) {
            const from = (z + margin) * side + x + margin
            const to = z * TILE + x
            out.x[to] = px[from] ?? 0
            out.z[to] = pz[from] ?? 0
            out.kept[to] = state[from] === KEPT ? 1 : 0
            const rival = rivalOf === null || state[from] === KEPT ? -1 : (rivalOf[from] ?? -1)
            out.rivalX[to] = rival === -1 ? Number.NaN : (px[rival] ?? 0)
            out.rivalZ[to] = rival === -1 ? Number.NaN : (pz[rival] ?? 0)
            decorate(settings.seed, tx * TILE + x, tz * TILE + z, to, out)
            if (state[from] === KEPT) {
                const nearest2 = nearestKept(side, x + margin, z + margin, reach)
                out.count += 1
                out.crowded += nearest2 < r2 ? 1 : 0
                closest2 = Math.min(closest2, nearest2)
            }
        }
    }
    out.closestM = Math.sqrt(closest2)
    return out
}

/** What stands on a kept point and which way it faces: two more fractions from the cell's hash. */
function decorate(seed: number, cx: number, cz: number, to: number, out: Tile): void {
    let h = nextHash(nextHash(nextHash(hashCell(seed, cx, cz))))
    out.pick[to] = hashToFloat(h)
    h = nextHash(h)
    out.turn[to] = hashToFloat(h)
}

/**
 * Break it, the second way: the textbook cure. Darts are thrown into the tile one at a time, each kept if no
 * point kept so far is within the radius: in this tile, or in `others`, the tiles round it that exist at this
 * moment (some entries may be null). The spacing holds. But which darts land depends on which neighbors were
 * there first, so the same tile reached from another direction comes out different. A tile's darts come from
 * its own seeded stream: the only thing that varies is the order of arrival.
 */
export function dartTile(
    settings: ParkSettings,
    tx: number,
    tz: number,
    others: readonly (Tile | null)[],
    out: Tile,
): Tile {
    const { seed, radiusM } = settings
    const r2 = radiusM * radiusM
    const rng = createRng(hashCell(seed + 77, tx, tz))
    out.kept.fill(0)
    out.rivalX.fill(Number.NaN)
    out.rivalZ.fill(Number.NaN)
    out.count = 0
    out.crowded = 0
    let closest2 = Infinity
    // Four throws a cell, until the tile is nearly full; a slot holds a kept dart, in the order they landed.
    for (let throwN = 0; throwN < TILE_CELLS * 4 && out.count < TILE_CELLS; throwN++) {
        const x = (tx + rng.next()) * TILE * CELL_M
        const z = (tz + rng.next()) * TILE * CELL_M
        let nearest2 = nearestIn(out, out.count, x, z)
        for (const other of others) {
            if (other !== null) {
                nearest2 = Math.min(nearest2, nearestIn(other, TILE_CELLS, x, z))
            }
        }
        if (nearest2 >= r2) {
            const to = out.count
            out.x[to] = x
            out.z[to] = z
            out.kept[to] = 1
            out.pick[to] = rng.next()
            out.turn[to] = rng.next()
            out.count += 1
            closest2 = Math.min(closest2, nearest2)
        }
    }
    out.closestM = Math.sqrt(closest2)
    return out
}

/** The squared distance from (x, z) to the nearest kept point among a tile's first `slots` slots. */
function nearestIn(tile: Tile, slots: number, x: number, z: number): number {
    let nearest = Infinity
    for (let n = 0; n < slots; n++) {
        if (tile.kept[n] === 1) {
            const dx = (tile.x[n] ?? 0) - x
            const dz = (tile.z[n] ?? 0) - z
            nearest = Math.min(nearest, dx * dx + dz * dz)
        }
    }
    return nearest
}

/**
 * What share of candidates the ranked park keeps at these settings, for the threshold park to match: counted
 * over four tiles.
 */
export function keptShare(settings: ParkSettings, scratch: Tile): number {
    let kept = 0
    for (let t = 0; t < 4; t++) {
        kept += rankedTile(settings, t % 2, t >> 1, scratch).count
    }
    return kept / (4 * TILE_CELLS)
}

/** A tile's kept points squeezed into one number, so two makings of the same tile can be compared. Never 0. */
export function fingerprint(tile: Tile): number {
    let h = 2166136261
    for (let n = 0; n < TILE_CELLS; n++) {
        if (tile.kept[n] === 1) {
            h = Math.imul(h ^ Math.floor((tile.x[n] ?? 0) * 1024), 16777619)
            h = Math.imul(h ^ Math.floor((tile.z[n] ?? 0) * 1024), 16777619)
        }
    }
    return h >>> 0 === 0 ? 1 : h >>> 0
}
