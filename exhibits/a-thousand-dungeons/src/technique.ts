/**
 * E6.14 A Thousand Dungeons: a generator is tuned by looking at everything it makes.
 *
 * One dungeon tells you almost nothing about the generator that made it. It might be the best it ever makes or
 * the worst. So make a thousand, and for each one write down a few numbers that a player would feel:
 *
 *   dead ends   rooms with one corridor: walk in, walk back out
 *   farthest    corridors between the entrance and the farthest room: how long the level is
 *   loops       corridors the spanning tree did not need: ways round
 *   locks       how many of E6.13's three locks found a corridor to stand on
 *
 * Laid out as a chart, the numbers are the generator's shape: where most levels fall, and how odd the odd ones
 * are. A slider moves the whole cloud, and that is tuning.
 *
 * The second half is the test. Decide what a level must have, here that its farthest room is far enough, and
 * check every one. A level that fails is not repaired: it is thrown away and made again from another seed, as
 * many times as it takes. Players only ever see levels that passed, and "made again" is what that costs.
 */
import { ENTRANCE, designLevel, generateDungeon, walkRooms } from '@cutaway/core'
import type { Dungeon } from '@cutaway/core'

/** Plans on the floor: 32 rows of 32, seeds 1 to 1,024. */
export const FLOOR_SIDE = 32
export const PLANS = FLOOR_SIDE * FLOOR_SIDE
/** Every plan is a dungeon this many tiles square: E6.5's. */
export const PLAN_TILES = 48
/** A plan that fails is made again at most this many times. After that it is left unfit, and counted. */
export const MAX_TRIES = 12

export interface Measures {
    deadEnds: number
    farthest: number
    loops: number
    locks: number
}

/** Read the four numbers off a dungeon's graph. `steps` is scratch, one entry a room. */
export function measure(
    dungeon: Dungeon,
    seed: number,
    steps: Int32Array,
    closed: Uint8Array,
    out: Measures,
): Measures {
    // Dead ends: count the corridors at each room.
    const doors = steps.fill(0, 0, dungeon.rooms.length)
    out.loops = 0
    for (const corridor of dungeon.corridors) {
        doors[corridor.a] = (doors[corridor.a] ?? 0) + 1
        doors[corridor.b] = (doors[corridor.b] ?? 0) + 1
        out.loops += corridor.tree ? 0 : 1
    }
    out.deadEnds = 0
    for (let room = 0; room < dungeon.rooms.length; room++) {
        out.deadEnds += doors[room] === 1 ? 1 : 0
    }
    // Farthest: E6.13's walk over the graph, with every corridor open.
    walkRooms(dungeon, ENTRANCE, closed.fill(0), steps)
    out.farthest = 0
    for (let room = 0; room < dungeon.rooms.length; room++) {
        out.farthest = Math.max(out.farthest, steps[room] ?? 0)
    }
    out.locks = designLevel(dungeon, { seed, locks: 3, keysInOrder: true, locksOnBridges: true }).lockCount
    return out
}

export interface FloorSettings {
    /** E6.5's design choices, the same for every plan. */
    readonly depth: number
    readonly roomSize: number
    readonly loopChance: number
    /** The test: a level's farthest room must be at least this many corridors from its entrance. */
    readonly minFarthest: number
    /** The break-it switch. Off, plans that fail the test stay on the floor. */
    readonly test: boolean
}

/** Plan `index`'s seed on its `tries`-th making. The first is seeds 1 to 1,024; each making again is 1,024 on. */
export function seedOf(index: number, tries: number): number {
    return index + 1 + tries * PLANS
}

/** The floor: every plan's numbers, kept in flat arrays, and filled a slice of plans at a time. */
export class Floor {
    readonly deadEnds = new Uint8Array(PLANS)
    readonly farthest = new Uint8Array(PLANS)
    readonly loops = new Uint8Array(PLANS)
    readonly locks = new Uint8Array(PLANS)
    /** How many times each plan was made again. */
    readonly tries = new Uint8Array(PLANS)
    /** 1 for a plan on the floor that fails the test. */
    readonly unfit = new Uint8Array(PLANS)
    /** Plans made so far, of `PLANS`. */
    made = 0
    unfitCount = 0
    /** Plans that failed their first making, whatever happened next. */
    failedFirst = 0
    /** Dungeons generated beyond the first of each plan: what the test costs. */
    madeAgain = 0

    #settings: FloorSettings = { depth: 4, roomSize: 0.7, loopChance: 0.25, minFarthest: 6, test: true }
    readonly #measures: Measures = { deadEnds: 0, farthest: 0, loops: 0, locks: 0 }
    readonly #steps = new Int32Array(64)
    readonly #closed = new Uint8Array(256)

    /** Start the floor again with new settings. */
    begin(settings: FloorSettings): void {
        this.#settings = settings
        this.made = 0
        this.unfitCount = 0
        this.failedFirst = 0
        this.madeAgain = 0
    }

    get done(): boolean {
        return this.made === PLANS
    }

    /**
     * Make up to `count` more plans. Each is generated, measured and tested; one that fails is made again from
     * its next seed until one passes. `onPlan` is handed each plan that goes on the floor, to be drawn.
     */
    step(count: number, onPlan: (index: number, dungeon: Dungeon) => void): void {
        const settings = this.#settings
        for (let n = 0; n < count && this.made < PLANS; n++) {
            const index = this.made++
            let tries = 0
            let dungeon = this.#generate(index, tries)
            let fit = this.#measures.farthest >= settings.minFarthest
            this.failedFirst += fit ? 0 : 1
            while (!fit && settings.test && tries < MAX_TRIES) {
                tries += 1
                this.madeAgain += 1
                dungeon = this.#generate(index, tries)
                fit = this.#measures.farthest >= settings.minFarthest
            }
            this.deadEnds[index] = this.#measures.deadEnds
            this.farthest[index] = this.#measures.farthest
            this.loops[index] = this.#measures.loops
            this.locks[index] = this.#measures.locks
            this.tries[index] = tries
            this.unfit[index] = fit ? 0 : 1
            this.unfitCount += fit ? 0 : 1
            onPlan(index, dungeon)
        }
    }

    #generate(index: number, tries: number): Dungeon {
        const seed = seedOf(index, tries)
        const dungeon = generateDungeon({
            seed,
            width: PLAN_TILES,
            height: PLAN_TILES,
            depth: this.#settings.depth,
            roomSize: this.#settings.roomSize,
            loopChance: this.#settings.loopChance,
            connect: true,
        })
        measure(dungeon, seed, this.#steps, this.#closed, this.#measures)
        return dungeon
    }
}

/** The chart's bins: dead ends across, 0 to 8 and more; the farthest room up, 2 and fewer to 12 and more. */
export const BINS_ACROSS = 9
export const BINS_UP = 11
const FARTHEST_FLOOR = 2

export const binAcross = (deadEnds: number): number => Math.min(BINS_ACROSS - 1, deadEnds)
export const binUp = (farthest: number): number => Math.min(BINS_UP - 1, Math.max(0, farthest - FARTHEST_FLOOR))
/** The farthest-room count a row of the chart stands for. */
export const farthestOfBin = (bin: number): number => bin + FARTHEST_FLOOR

/**
 * Sort the floor into the chart: each plan gets its bin, and its place in the bin's stack, lowest seed at the
 * front. Writes three numbers a plan into `out` (bin across, bin up, place in the stack) and returns the tallest
 * stack. `counts` is scratch, one entry a bin.
 */
export function sortIntoBins(floor: Floor, counts: Uint16Array, out: Uint16Array): number {
    counts.fill(0)
    let tallest = 0
    for (let index = 0; index < floor.made; index++) {
        const across = binAcross(floor.deadEnds[index] ?? 0)
        const up = binUp(floor.farthest[index] ?? 0)
        const bin = up * BINS_ACROSS + across
        const place = counts[bin] ?? 0
        counts[bin] = place + 1
        out[index * 3] = across
        out[index * 3 + 1] = up
        out[index * 3 + 2] = place
        tallest = Math.max(tallest, place + 1)
    }
    return tallest
}
