/**
 * A player without eyes for beauty: it digs, watches its lamp, comes home and buys. It sets the prices in
 * apps/lab/src/lowlamp/shop.ts. It only knows what its lamp has shown it.
 *
 * Run: node tools/lowlamp/src/bot.ts [seeds] [tastes, with semicolons between: 'cheap; greedy, careful']
 */
import { execFile } from 'node:child_process'
import { availableParallelism } from 'node:os'
import { promisify } from 'node:util'

import { Flood } from '../../../apps/lab/src/lowlamp/paths.ts'
import { LINES, PICK_POWER, nextTier } from '../../../apps/lab/src/lowlamp/shop.ts'
import type { Line } from '../../../apps/lab/src/lowlamp/shop.ts'
import {
    STEP_S,
    bagSize,
    buy,
    createGame,
    digTime,
    floodHome,
    homeCost,
    isHome,
    lampFull,
    loadOf,
    oreWorth,
    speed,
    step,
    upCost,
} from '../../../apps/lab/src/lowlamp/sim.ts'
import type { Game, Hands } from '../../../apps/lab/src/lowlamp/sim.ts'
import {
    GAS,
    GREAT_LAMP,
    HEIGHT,
    LAYER_ROWS,
    OPEN,
    SEAL,
    WALL,
    WIDTH,
    cell,
    kindAt,
    layerAt,
    oreAt,
    waterAt,
} from '../../../apps/lab/src/lowlamp/world.ts'

/** Which of the things on sale to take now, or nothing: save up. */
export type Taste = (game: Game) => Line | undefined

const onSale = (game: Game): { line: Line; price: number }[] =>
    LINES.flatMap((line) => {
        const tier = nextTier(game.levels, line)
        return tier === undefined ? [] : [{ line, price: tier.price }]
    }).toSorted((a, b) => a.price - b.price)

/** Always the cheapest thing there is. */
export const cheap: Taste = (game) => {
    const first = onSale(game)[0]
    return first !== undefined && first.price <= game.coins ? first.line : undefined
}

/** Always the dearest thing the purse can pay for. */
export const greedy: Taste = (game) => onSale(game).findLast((one) => one.price <= game.coins)?.line

/** One line first, as far as `level`, and after that the cheapest. */
export const firstly =
    (line: Line, level = 1): Taste =>
    (game) => {
        if (game.levels[line] < level) {
            return (nextTier(game.levels, line)?.price ?? Infinity) <= game.coins ? line : undefined
        }
        return cheap(game)
    }

/** Everything but one line, as cheap as can be: what a tool is worth shows when it is missing. */
export const without =
    (line: Line): Taste =>
    (game) => {
        const first = onSale(game).find((one) => one.line !== line)
        return first !== undefined && first.price <= game.coins ? first.line : undefined
    }

/** Everything, as cheap as can be, but one line only as far as `level`. */
const upTo =
    (line: Line, level: number): Taste =>
    (game) => {
        const first = onSale(game).find((one) => one.line !== line || game.levels[line] < level)
        return first !== undefined && first.price <= game.coins ? first.line : undefined
    }

export interface Person {
    /** Seconds at the shop on each visit. */
    shopS: number
    /** The share of every second below that goes by without a move. */
    dawdle: number
}

const QUICK: Person = { shopS: 6, dawdle: 0.1 }
const STEADY: Person = { shopS: 10, dawdle: 0.25 }

/** When someone turns for home. */
export interface Nerve {
    /** Goes once the lamp is down to this many times the mark, */
    marks: number
    /** or once this share of the bag is full. */
    bag: number
    /** Sheds weight, by hand or by balloon, once over the mark. */
    sheds: boolean
}

export const NERVES = {
    /** Digs until the mark, and throws off what an accident makes too heavy. */
    judge: { marks: 1.05, bag: 1, sheds: true },
    /** Turns with half a bag, or with twice the lamp that the way takes. */
    careful: { marks: 2, bag: 0.5, sheds: true },
    /** Always one more vein, and never lets go of anything. */
    greedy: { marks: 0.85, bag: 1, sheds: false },
    /** Never looks at the mark: home with a full bag, or dark. */
    blind: { marks: 0, bag: 1, sheds: false },
    /** One more vein too, but pays for it by throwing off the worst. */
    'greedy who sheds': { marks: 0.85, bag: 1, sheds: true },
} as const satisfies Record<string, Nerve>

export interface Run {
    game: Game
    done: boolean
    /** Seconds from the start to the first purchase, then from each to the next. */
    waits: number[]
    blackouts: number
    /** Minutes spent below, by layer. */
    minutesPerLayer: number[]
}

const flood = new Flood()

function planFrom(game: Game, limitS: number): void {
    const { world, levels } = game
    const walk = 1 / speed(game, 0)
    const down = 1 / speed(game, 1)
    const up = 1 / speed(game, -1)
    flood.run(
        [cell(game.x, game.y)],
        (x, y, dx, dy) => {
            const nx = x + dx
            const ny = y + dy
            const move = dy < 0 ? up : dy > 0 ? down : walk
            const kind = kindAt(world, nx, ny)
            if (kind === WALL || kind === SEAL) {
                return Infinity
            }
            const seen = (world.seen[cell(nx, ny)] ?? 0) === 1
            if (kind === OPEN) {
                return move + (waterAt(world, nx, ny) > 3 && seen && levels.feet < 2 ? 0.6 : 0)
            }
            if (kind === GAS && seen) {
                return 9
            }
            return move + digTime(world, nx, ny, levels.pick)
        },
        limitS,
    )
}

/** The deepest layer whose ground this pick breaks in reasonable time. */
function workingLayer(game: Game): number {
    const limit = [0.7, 1, 1, 1.2, 1.7]
    let best = 0
    for (let layer = 0; layer < 5; layer++) {
        const y = 4 + layer * LAYER_ROWS + 8
        const power = PICK_POWER[game.levels.pick] ?? 1
        const tough = [2, 5, 14, 50, 240][layer] ?? 2
        const seconds = (tough / power) * 0.32
        // Down, and up again with a bag that is mostly full.
        const reach = y / 11 + y * upCost(game, 0.7)
        if (seconds <= (limit[layer] ?? 1) && reach < lampFull(game) * 0.6) {
            best = layer
        }
    }
    return best
}

/** With nothing left to find where it can work well, it tries one layer deeper. */
function chooseTarget(game: Game, budgetS: number): number {
    const layer = workingLayer(game)
    const target = targetIn(game, budgetS, layer)
    return target < 0 && layer < 4 ? targetIn(game, budgetS, layer + 1) : target
}

function targetIn(game: Game, budgetS: number, layer: number): number {
    const { world } = game
    // A lamp in the halls may be a little farther than the oil says: it fills the lamp when it wakes.
    planFrom(game, budgetS * 1.6)
    let best = -1
    let bestRate = 0
    if (layer === 4 && game.levels.pick >= 3) {
        const goals = world.lamps.filter((lamp) => !lamp.lit).map((lamp) => ({ x: lamp.x, y: lamp.y }))
        for (const goal of goals.length > 0 ? goals : [GREAT_LAMP]) {
            const time = flood.timeTo(goal.x, goal.y)
            if (time < budgetS * 1.6 && 1 / (time + 1) > bestRate) {
                bestRate = 1 / (time + 1)
                best = cell(goal.x, goal.y)
            }
        }
        if (best >= 0) {
            return best
        }
    }
    const usual = oreWorth(layer, 1)
    const { lost } = game
    if (lost !== null) {
        const time = flood.timeTo(lost.x, lost.y)
        if (time <= budgetS) {
            best = cell(lost.x, lost.y)
            bestRate = lost.value / (time + 0.35)
        }
    }
    for (let y = 1; y < HEIGHT; y++) {
        for (let x = 1; x < WIDTH - 1; x++) {
            const time = flood.timeTo(x, y)
            if (time > budgetS) {
                continue
            }
            const i = cell(x, y)
            const seen = (world.seen[i] ?? 0) === 1
            let rate = 0
            if (seen && oreAt(world, x, y) !== 0) {
                rate = oreWorth(layerAt(world, x, y), oreAt(world, x, y)) / (time + 0.35)
            } else if (!seen && y > 3 && layerAt(world, x, y) <= layer) {
                // New ground promises something: more of it the closer it is to the layer worth working in.
                const deeper = layerAt(world, x, y) === layer ? 1 : 0.15 + (0.3 * y) / HEIGHT
                rate = (usual * (y > game.y ? 0.65 : 0.45) * deeper) / (time + 1.6)
            }
            if (rate > bestRate) {
                bestRate = rate
                best = i
            }
        }
    }
    return best
}

/** Someone at the game: what they are about to do, and how long they take over it. */
export class Player {
    readonly game: Game
    readonly hands: Hands = { dx: 0, dy: 0, bomb: false, home: false, shed: false, balloon: false }
    stuckS = 0
    readonly #taste: Taste
    readonly #person: Person
    #path: number[] = []
    #going = false
    #shopS: number
    #planS = 0
    #clock = 0
    #lookS = 0
    #shedS = 0
    readonly #nerve: Nerve

    constructor(seed: number, taste: Taste, person: Person, nerve: Nerve = NERVES.judge) {
        this.game = createGame(seed)
        this.#nerve = nerve
        this.#taste = taste
        this.#person = person
        this.#shopS = person.shopS - 3
    }

    cameHome(): void {
        this.#shopS = this.#person.shopS
        this.#path = []
    }

    think(): void {
        const { game, hands } = this
        hands.dx = 0
        hands.dy = 0
        hands.home = false
        hands.shed = false
        hands.balloon = false
        this.#clock += STEP_S
        this.#planS -= STEP_S
        this.#letGo()
        if (game.mode !== 'free' || game.p < 1) {
            return
        }
        if (isHome(game) && this.#shopS > 0) {
            this.#browse()
        } else if (this.#clock % 1 > this.#person.dawdle) {
            this.#move()
        }
    }

    #browse(): void {
        const { game } = this
        this.#shopS -= STEP_S
        if (this.#shopS > 0) {
            return
        }
        for (let line = this.#taste(game); line !== undefined; line = this.#taste(game)) {
            buy(game, line)
        }
        this.#path = []
        this.#going = false
        this.hands.home = game.levels.way >= 3 && game.landing >= 0
    }

    #move(): void {
        const { game, hands } = this
        this.#look()
        if (this.#path.at(-1) === cell(game.x, game.y)) {
            this.#path.pop()
        }
        if (this.#path.length === 0 || this.#planS <= 0) {
            this.#planS = this.#going ? 0.6 : 1.5
            this.#path = this.#going ? this.#wayHome() : this.#wayOut()
            this.#path.pop()
        }
        const next = this.#path.at(-1)
        if (next !== undefined && !hands.home) {
            const dx = (next % WIDTH) - game.x
            const dy = Math.floor(next / WIDTH) - game.y
            if (Math.abs(dx) + Math.abs(dy) === 1) {
                hands.dx = dx
                hands.dy = dy
            } else {
                this.#path = []
            }
        }
        this.stuckS = this.#path.length === 0 ? this.stuckS + STEP_S : 0
    }

    #mark(): number {
        const { game } = this
        return homeCost(game) / (1 - (game.levels.way >= 2 ? 0 : 0.6 * this.#person.dawdle))
    }

    /** On the way up, by hand or on the winch: a piece goes, as long as the lamp does not reach. */
    #letGo(): void {
        const { game } = this
        if (!this.#nerve.sheds || !this.#going || game.y === 0 || game.mode === 'out') {
            return
        }
        this.#shedS -= STEP_S
        if (this.#shedS <= 0) {
            this.#shedS = 0.3
            this.hands.shed = game.bag.count > 0 && game.lampS < this.#mark()
        }
    }

    /** A look at the lamp, the bag and the mark, a few times a second: is it time to go? */
    #look(): void {
        const { game, hands } = this
        this.#lookS -= STEP_S
        if (this.#lookS > 0 || game.y === 0) {
            return
        }
        this.#lookS = 0.25
        const { marks, bag, sheds } = this.#nerve
        const mark = this.#mark()
        const full = game.bag.count >= bagSize(game) * bag
        const late = game.lampS < mark * marks + (marks > 1 ? 1 : 0)
        if (!this.#going && sheds && game.balloons > 0 && (full || (late && loadOf(game) > 0.3))) {
            hands.balloon = true
        } else if (!this.#going && (full || late)) {
            this.#going = true
            this.#path = []
        }
    }

    #wayHome(): number[] {
        const { game } = this
        this.hands.home = game.levels.way >= 2
        const home = floodHome(game)
        if (Number.isFinite(home.timeTo(game.x, game.y))) {
            return home.trace(game.x, game.y).toReversed()
        }
        // Sand has closed the way: dig back up.
        planFrom(game, 90)
        let up = game.x
        for (let x = 1; x < WIDTH - 1; x++) {
            up = flood.timeTo(x, 0) < flood.timeTo(up, 0) ? x : up
        }
        return flood.trace(up, 0)
    }

    #wayOut(): number[] {
        const target = chooseTarget(this.game, Math.max(6, this.game.lampS * 0.7))
        if (target < 0) {
            this.#going = this.game.y > 0
            return []
        }
        return flood.trace(target % WIDTH, Math.floor(target / WIDTH))
    }
}

/** Plays one whole game, or gives up after `limitS`. */
export function play(
    seed: number,
    taste: Taste,
    person: Person = QUICK,
    limitS = 6000,
    nerve: Nerve = NERVES.judge,
): Run {
    const player = new Player(seed, taste, person, nerve)
    const { game, hands } = player
    let blackouts = 0
    const minutesPerLayer = [0, 0, 0, 0, 0]
    while (game.timeS < limitS && game.mode !== 'end' && player.stuckS < 20) {
        player.think()
        const before = game.mode
        const wasBelow = game.y > 0
        step(game, hands)
        game.happenings.length = 0
        game.changed.length = 0
        blackouts += before !== 'out' && game.mode === 'out' ? 1 : 0
        if (game.y > 0) {
            const layer = layerAt(game.world, game.x, game.y)
            minutesPerLayer[layer] = (minutesPerLayer[layer] ?? 0) + STEP_S / 60
        } else if (wasBelow || before === 'out') {
            player.cameHome()
        }
    }
    const waits = game.purchases.map((one, i) => one.atS - (game.purchases[i - 1]?.atS ?? 0))
    return { game, done: game.mode === 'end', waits, blackouts, minutesPerLayer }
}

/** The ways to buy that are compared: does one first purchase beat the others, and what is a line worth? */
const TASTES: Readonly<Record<string, Taste>> = {
    cheap,
    greedy,
    'pick first': firstly('pick'),
    'bag first': firstly('bag'),
    'lamp first': firstly('lamp'),
    'rope first': firstly('way'),
    'no long pick': upTo('pick', 1),
    'no bag': without('bag'),
    'no lamp': without('lamp'),
    'no feet': without('feet'),
    'no rope or winch': without('way'),
    'no bombs': without('bomb'),
    'no helpers': without('help'),
}

/** What one game says, small enough to send from one process to another. */
interface Summary {
    taste: string
    seed: number
    done: boolean
    timeS: number
    deepest: number
    firstS: number
    longestS: number
    longestFor: string
    thirdS: number
    tenthS: number
    trips: number[]
    bought: number
    blackouts: number
    layers: number[]
    earned: number
    helped: number
    log: string[]
}

const clockText = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function playOne(taste: string, seed: number): Summary {
    const steady = taste.endsWith(' (steady)')
    const [what = '', nerve = 'judge'] = taste.replace(' (steady)', '').split(', ')
    const run = play(
        seed,
        TASTES[what] ?? cheap,
        steady ? STEADY : QUICK,
        6000,
        Object.entries(NERVES).find(([name]) => name === nerve)?.[1],
    )
    const { game } = run
    const longestS = Math.max(...run.waits)
    const last = game.purchases[run.waits.indexOf(longestS)]
    return {
        taste,
        seed,
        done: run.done,
        timeS: game.timeS,
        deepest: game.deepest,
        firstS: run.waits[0] ?? 0,
        longestS,
        longestFor: `${last?.line} ${last?.level}`,
        thirdS: game.purchases[2]?.atS ?? Infinity,
        tenthS: game.purchases[9]?.atS ?? Infinity,
        trips: game.trips,
        bought: game.purchases.length,
        blackouts: run.blackouts,
        layers: run.minutesPerLayer,
        earned: game.earned,
        helped: game.helped,
        log: game.purchases.map(
            (bought, i) =>
                `${clockText(bought.atS)} +${clockText(run.waits[i] ?? 0)} ${bought.line} ${bought.level} ` +
                `for ${bought.price}, trip ${bought.trip}, ${bought.depth} deep`,
        ),
    }
}

/** One game to a process, as many at once as there are cores. */
async function all(jobs: readonly (readonly [string, number])[]): Promise<Summary[]> {
    // oxlint-disable-next-line typescript/strict-void-return -- how node's own types say promisify(execFile)
    const run = promisify(execFile)
    const out: Summary[] = []
    const queue = [...jobs]
    const work = async (): Promise<void> => {
        for (let job = queue.shift(); job !== undefined; job = queue.shift()) {
            // oxlint-disable-next-line no-await-in-loop -- one worker takes one job after another
            const { stdout } = await run(process.execPath, [import.meta.filename, '--one', job[0], String(job[1])])
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- this same file wrote it
            out.push(JSON.parse(stdout) as Summary)
        }
    }
    await Promise.all(Array.from({ length: availableParallelism() }, () => work()))
    return out.toSorted((a, b) => a.seed - b.seed)
}

const mean = (list: readonly number[]): number => list.reduce((sum, n) => sum + n, 0) / list.length
const middle = (list: readonly number[]): number => list.toSorted((a, b) => a - b)[list.length >> 1] ?? 0

function report(taste: string, runs: readonly Summary[]): void {
    const mine = runs.filter((run) => run.taste === taste)
    const done = mine.filter((run) => run.done)
    const early = mine.flatMap((run) => run.trips.slice(0, 4))
    const late = mine.flatMap((run) => run.trips.slice(-6))
    const mid = (of: (run: Summary) => number): number => middle(mine.map((run) => of(run)))
    const layers = [0, 1, 2, 3, 4].map((n) => mid((run) => run.layers[n] ?? 0).toFixed(0))
    const ends = done.map((run) => run.timeS)
    const dark = mean(mine.map((run) => run.blackouts))
    const trips = mean(mine.map((run) => run.trips.length))
    const worst = mine.toSorted((a, b) => b.longestS - a.longestS)[0]
    console.log(
        `${taste.padEnd(18)} ends ${done.length}/${mine.length} at ${clockText(middle(ends))} ` +
            `(${clockText(Math.min(...ends))} to ${clockText(Math.max(...ends))}) | ` +
            `first ${clockText(Math.max(...mine.map((run) => run.firstS)))} at the latest | ` +
            `longest wait ${clockText(worst?.longestS ?? 0)} (${worst?.longestFor}), ` +
            `usual longest ${clockText(mid((run) => run.longestS))} | ` +
            `3rd buy ${clockText(mid((run) => run.thirdS))}, 10th ${clockText(mid((run) => run.tenthS))} | ` +
            `${mid((run) => run.trips.length)} trips, ${clockText(middle(early))} early, ` +
            `${clockText(middle(late))} late | bought ${mid((run) => run.bought)} | ` +
            `dark ${dark.toFixed(1)} a game, ${Math.round((100 * dark) / trips)} % of trips | ` +
            `helpers ${Math.round((100 * mid((run) => run.helped)) / mid((run) => run.earned))} % | ` +
            `layers ${layers.join('/')} min`,
    )
}

if (import.meta.main) {
    const [first, taste, seed] = process.argv.slice(2)
    if (first === '--one') {
        console.log(JSON.stringify(playOne(taste ?? 'cheap', Number(seed))))
    } else {
        const seeds = Number(first ?? 4)
        const names = taste?.split(';') ?? [...Object.keys(TASTES), 'cheap (steady)', 'greedy (steady)']
        const runs = await all(names.flatMap((name) => Array.from({ length: seeds }, (_, i) => [name, i + 1] as const)))
        for (const name of names) {
            report(name, runs)
        }
        for (const name of ['cheap', 'greedy']) {
            const run = runs.find((it) => it.taste === name)
            if (run !== undefined) {
                console.log(`\n${name}, seed ${run.seed}\n  ${run.log.join('\n  ')}`)
            }
        }
    }
}
