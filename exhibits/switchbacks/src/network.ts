/**
 * The road network: villages, and a road for every pair of them, built one at a time by the search in
 * technique.ts. A new village asks for a road to each village already there, in the order they were founded.
 * With the discount on, the second road it asks for mostly runs along the first, and the network grows like a
 * tree. All of it is a function of the ground, the villages and the prices, so its counts can be checked with no
 * screen.
 */
import { NO_RECEIVER, hashCell } from '@cutaway/core'
import type { Drainage } from '@cutaway/core'

import { LAND, RoadSearch, SEA, WET } from './technique.ts'
import type { RoadPrices } from './technique.ts'

export const MAX_VILLAGES = 8
/** The headline measures grade over this many steps of road: about five meters, the length of a cart and team. */
export const STRETCH_STEPS = 5
/** Villages the island opens with, and how far apart they are chosen. */
export const STARTING_VILLAGES = 5
const VILLAGE_SPACING_M = 30
/** A tap founds a village no nearer than this to another. */
const TAP_SPACING_M = 8

/** What a road can and cannot stand on: sea, the rivers and lakes E6.11 found, and land. */
export function markKinds(
    heights: Float32Array,
    drainage: Drainage,
    seaLevelM: number,
    riverAt: number,
    out: Uint8Array,
): void {
    for (let cell = 0; cell < out.length; cell++) {
        const height = heights[cell] ?? 0
        const wet = (drainage.count[cell] ?? 0) >= riverAt || (drainage.filled[cell] ?? 0) > height
        // A river's last cell hands on to the sea; that one is not a ford.
        const mouth = drainage.receiver[cell] === NO_RECEIVER
        out[cell] = height < seaLevelM ? SEA : wet && !mouth ? WET : LAND
    }
}

function metersBetween(side: number, a: number, b: number): number {
    return Math.hypot((a % side) - (b % side), Math.floor(a / side) - Math.floor(b / side))
}

/** True where the ground is level enough to build on: under 8% to each of the four cells beside it. */
function isLevel(ground: Float32Array, side: number, cell: number): boolean {
    const here = ground[cell] ?? 0
    return [1, -1, side, -side].every((step) => Math.abs((ground[cell + step] ?? here) - here) < 0.08)
}

/**
 * The villages an island opens with: level, dry land inside the diorama's rim, chosen by hash so that the same
 * seed founds the same villages, each at least `VILLAGE_SPACING_M` from the others. Returns how many were found.
 */
export function startingVillages(
    seed: number,
    ground: Float32Array,
    kinds: Uint8Array,
    side: number,
    rimM: number,
    out: Int32Array,
): number {
    let found = 0
    while (found < STARTING_VILLAGES) {
        let best = -1
        let bestHash = Infinity
        for (let cell = 0; cell < kinds.length; cell++) {
            const hash = hashCell(seed + 8200, cell, 0)
            const fromCenterM = Math.hypot((cell % side) - (side - 1) / 2, Math.floor(cell / side) - (side - 1) / 2)
            if (hash >= bestHash || kinds[cell] !== LAND || fromCenterM > rimM || !isLevel(ground, side, cell)) {
                continue
            }
            let clear = true
            for (let n = 0; n < found; n++) {
                clear &&= metersBetween(side, cell, out[n] ?? 0) >= VILLAGE_SPACING_M
            }
            if (clear) {
                best = cell
                bestHash = hash
            }
        }
        if (best === -1) {
            break
        }
        out[found++] = best
    }
    return found
}

export class RoadNetwork {
    readonly side: number
    readonly villages = new Int32Array(MAX_VILLAGES)
    villageCount = 0
    /** 1 on every cell a road runs over. */
    readonly roads: Uint8Array
    readonly search: RoadSearch
    /** Every stretch of road once, as pairs of cells: for the picture, and for the length. */
    readonly segments: Int32Array
    segmentCount = 0
    /** The road most lately built, start to goal. */
    readonly lastPath: Int32Array
    lastPathLength = 0
    lengthM = 0
    /** The steepest stretch of any road: rise over run across `STRETCH_STEPS` steps. */
    steepest = 0
    /** Times a road steps into a river or a lake. */
    crossings = 0
    /** Cells searched, over every road built. */
    searched = 0
    /** Pairs of villages with no way between them by land. */
    cutOff = 0

    readonly #seen = new Set<number>()
    /** Roads asked for and not yet searched: pairs of village numbers, first in, first out. */
    readonly #asked: number[] = []
    #goalVillage = -1

    constructor(side: number) {
        this.side = side
        this.roads = new Uint8Array(side * side)
        this.search = new RoadSearch(side)
        this.segments = new Int32Array(side * side * 2)
        this.lastPath = new Int32Array(side * side)
    }

    /** Forget every road, and every village too unless `keepVillages`: then each asks for its roads again. */
    reset(keepVillages: boolean): void {
        const count = keepVillages ? this.villageCount : 0
        this.villageCount = 0
        this.roads.fill(0)
        this.segmentCount = 0
        this.lastPathLength = 0
        this.lengthM = 0
        this.steepest = 0
        this.crossings = 0
        this.searched = 0
        this.cutOff = 0
        this.#seen.clear()
        this.#asked.length = 0
        this.search.running = false
        for (let n = 0; n < count; n++) {
            this.#add(this.villages[n] ?? 0)
        }
    }

    /** Found a village. False if there is no room for one there: sea, water, another village, or eight already. */
    found(kinds: Uint8Array, cell: number): boolean {
        if (this.villageCount === MAX_VILLAGES || kinds[cell] !== LAND) {
            return false
        }
        for (let n = 0; n < this.villageCount; n++) {
            if (metersBetween(this.side, cell, this.villages[n] ?? 0) < TAP_SPACING_M) {
                return false
            }
        }
        this.#add(cell)
        return true
    }

    #add(cell: number): void {
        const number = this.villageCount++
        this.villages[number] = cell
        for (let other = 0; other < number; other++) {
            this.#asked.push(number, other)
        }
    }

    /** True while a road is being searched for or is waiting to be. */
    get busy(): boolean {
        return this.search.running || this.#asked.length > 0
    }

    /**
     * Run the search on by up to `budget` cells. When it reaches its goal the road is built, and the next road
     * asked for starts on the next call. Returns true while there is still work.
     */
    tick(ground: Float32Array, kinds: Uint8Array, prices: RoadPrices, budget: number): boolean {
        if (!this.search.running) {
            const from = this.#asked.shift()
            const to = this.#asked.shift()
            if (from === undefined || to === undefined) {
                return false
            }
            this.#goalVillage = to
            this.search.begin(this.villages[from] ?? 0, this.villages[to] ?? 0)
        }
        if (!this.search.step(ground, kinds, this.roads, prices, budget)) {
            this.searched += this.search.searched
            this.#build(ground, kinds)
        }
        return this.busy
    }

    /** Build every road asked for, at once. */
    settle(ground: Float32Array, kinds: Uint8Array, prices: RoadPrices): void {
        while (this.tick(ground, kinds, prices, Infinity)) {
            // Each call builds one road.
        }
    }

    /** Which village the search under way is heading for, or -1. */
    get goalVillage(): number {
        return this.search.running ? this.#goalVillage : -1
    }

    /** Lay the road the search found: mark its cells, and add the stretches nobody had built before. */
    #build(ground: Float32Array, kinds: Uint8Array): void {
        const path = this.lastPath
        const length = this.search.path(path)
        this.lastPathLength = length
        if (length === 0) {
            this.cutOff += 1
            return
        }
        const cells = this.side * this.side
        for (let n = 0; n + 1 < length; n++) {
            const a = path[n] ?? 0
            const b = path[n + 1] ?? 0
            this.roads[a] = 1
            this.roads[b] = 1
            const key = Math.min(a, b) * cells + Math.max(a, b)
            if (this.#seen.has(key)) {
                continue
            }
            this.#seen.add(key)
            this.segments[this.segmentCount * 2] = a
            this.segments[this.segmentCount * 2 + 1] = b
            this.segmentCount += 1
            this.lengthM += metersBetween(this.side, a, b)
            this.crossings += kinds[b] === WET && kinds[a] !== WET ? 1 : 0
        }
        this.steepest = Math.max(this.steepest, steepestStretch(ground, this.side, path, length))
    }
}

/** The steepest stretch of a path: the most the ground rises or falls across `STRETCH_STEPS` steps, over the run. */
export function steepestStretch(ground: Float32Array, side: number, path: Int32Array, length: number): number {
    let steepest = 0
    let runM = 0
    for (let n = 0; n + 1 < length; n++) {
        runM += metersBetween(side, path[n] ?? 0, path[n + 1] ?? 0)
        if (n + 1 > STRETCH_STEPS) {
            runM -= metersBetween(side, path[n - STRETCH_STEPS] ?? 0, path[n + 1 - STRETCH_STEPS] ?? 0)
        }
        const from = path[Math.max(0, n + 1 - STRETCH_STEPS)] ?? 0
        const rise = Math.abs((ground[path[n + 1] ?? 0] ?? 0) - (ground[from] ?? 0))
        // A road shorter than a stretch is measured over what there is of it.
        steepest = Math.max(steepest, rise / runM)
    }
    return steepest
}
