/** The whole game without a picture: a fixed step, a seed, and hands. The bots in tools/lowlamp play this same file. */
import { Flood, STEPS } from './paths.ts'
import {
    BAG_SIZE,
    BALLOONS,
    BLAST_REACH,
    BOMBS,
    HELPERS,
    LAMP_REACH,
    LAMP_S,
    NEW_LEVELS,
    ORE_VALUE,
    PICK_POWER,
    RICH_TIMES,
    ROCK_DIMS,
    nextTier,
} from './shop.ts'
import type { Levels, Line } from './shop.ts'
import {
    BOULDER,
    CAMP_X,
    FULL_WATER,
    GAS,
    GREAT_LAMP,
    HEIGHT,
    OPEN,
    ORE,
    RICH,
    SAND,
    SEAL,
    WALL,
    WIDTH,
    cell,
    createWorld,
    inside,
    kindAt,
    layerAt,
    oreAt,
    waterAt,
} from './world.ts'
import type { World } from './world.ts'

export const STEP_S = 1 / 60
const BLOW_S = 0.32
/** How many blows of the first pick a tile takes, by layer. */
const TOUGHNESS = [2, 5, 14, 50, 240] as const
const WALK = 6
const RUN = 9.5
const DROP = 11
const CLIMB = 4.2
const ROPE_CLIMB = 9
const WINCH = 24
/** Seconds of lamp for every tile up, on top of the time: with nothing in the bag, and what a full one adds. */
const HAUL_EMPTY_S = 0.03
const HAUL_FULL_S = 0.25
/** The share of your speed that a full bag takes from you when you climb by yourself. */
const HEAVY_SLOWS = 0.3
/** The first two trips stay kind: what they pay for the weight. */
const FIRST_HAULS = [0, 0.5] as const
/** One piece in this many comes home in your hands when the lamp goes out. */
const HANDFUL = 4
/** This many rows down there is light from above, and a lamp that fails there does no harm. */
const DAYLIGHT_ROWS = 5
const FALL_S = 0.07
const WATER_S = 0.08
export const GAS_FUSE_S = 1.2
const GAS_REACH = 2.4
export const BOMB_FUSE_S = 1.3
const WATER_BURN = 2.2
const WATER_SLOWS = 0.55
const BLAST_COST_S = 9
/** How long you can stand on one hot tile before it bites. */
export const HOT_AFTER_S = 0.9
const OUT_S = 2.4

export interface Hands {
    dx: number
    dy: number
    /** Pressed since the last step, not held. */
    bomb: boolean
    home: boolean
    /** Throw the least valuable piece off. */
    shed: boolean
    /** Send the bag home as it is. A full one goes by itself. */
    balloon: boolean
}

export interface Fuse {
    x: number
    y: number
    left: number
    gas: boolean
}

export interface Helper {
    x: number
    y: number
    /** Where it was, and how far it has come from there, 0 to 1. */
    fromX: number
    fromY: number
    p: number
    carry: number
    pieces: number
    /** Tiles still to go, the next one last. */
    path: number[]
    digging: boolean
    restS: number
}

export type Happening =
    | { type: 'blow' | 'break' | 'pocket' | 'full' | 'blocked'; x: number; y: number; n: number }
    | { type: 'sold' | 'balloon' | 'helper-sold'; x: number; y: number; n: number }
    | { type: 'fuse' | 'blast' | 'hurt'; x: number; y: number; n: number }
    | {
          type: 'shed' | 'over' | 'safe'
          x: number
          y: number
          n: number
      }
    | {
          type: 'out' | 'woke' | 'lamp-lit' | 'seal' | 'found' | 'layer' | 'bought' | 'fetched'
          x: number
          y: number
          n: number
      }

export type HappeningType = Happening['type']

export interface Bag {
    /** One number for each piece: see `pieceOf`. */
    pieces: number[]
    count: number
    value: number
}

/** What was thrown off. It falls as far as it can and waits there. */
export interface Shed {
    x: number
    y: number
    piece: number
}

export interface Purchase {
    line: Line
    level: number
    price: number
    atS: number
    trip: number
    depth: number
}

export type Mode = 'free' | 'ride' | 'out' | 'end'

export interface Game {
    world: World
    timeS: number
    x: number
    y: number
    fromX: number
    fromY: number
    /** How far from the last tile into this one, 0 to 1. */
    p: number
    face: number
    aimX: number
    aimY: number
    digging: boolean
    blowS: number
    mode: Mode
    modeS: number
    path: number[]
    lampS: number
    bag: Bag
    lost: (Bag & { x: number; y: number }) | null
    shed: Shed[]
    shedS: number
    /** After throwing something off, nothing jumps into the bag by itself until you break ore again. */
    shy: boolean
    coins: number
    earned: number
    helped: number
    levels: Levels
    bombs: number
    balloons: number
    trip: number
    /** Trips that went out of the daylight and are over. */
    hauls: number
    tripS: number
    /** The longest and the last trip, in seconds. */
    trips: number[]
    deepest: number
    tripDeepest: number
    /** Where the lift lets you off. */
    landing: number
    dug: number
    stillS: number
    layersMet: number
    fuses: Fuse[]
    pulls: number[]
    pullS: number
    fallS: number
    waterS: number
    /** Ticks for which sand, loose ore and water are still looked at. */
    stir: number
    /** The rows where something changed lately. Only these are looked at. */
    stirTop: number
    stirEnd: number
    sandWait: Uint8Array
    helpers: Helper[]
    purchases: Purchase[]
    happenings: Happening[]
    /** The light of the lamp on every tile near, 0 to 1. */
    light: Float32Array
    lightAt: number
    /** Set when a tile changed, so that pictures and paths are made again. */
    changed: number[]
    foundS: number
}

const emptyBag = (): Bag => ({ pieces: [], count: 0, value: 0 })

export function createGame(seed: number): Game {
    const game: Game = {
        world: createWorld(seed),
        timeS: 0,
        x: CAMP_X,
        y: 0,
        fromX: CAMP_X,
        fromY: 0,
        p: 1,
        face: 1,
        aimX: 0,
        aimY: 1,
        digging: false,
        blowS: 0,
        mode: 'free',
        modeS: 0,
        path: [],
        lampS: LAMP_S[0],
        bag: emptyBag(),
        lost: null,
        shed: [],
        shedS: 0,
        shy: false,
        coins: 0,
        earned: 0,
        helped: 0,
        levels: { ...NEW_LEVELS },
        bombs: 0,
        balloons: 0,
        trip: 0,
        hauls: 0,
        tripS: 0,
        trips: [],
        deepest: 0,
        tripDeepest: 0,
        landing: -1,
        dug: 0,
        stillS: 0,
        layersMet: 0,
        fuses: [],
        pulls: [],
        pullS: 0,
        fallS: 0,
        waterS: 0,
        stir: 40,
        stirTop: 0,
        stirEnd: HEIGHT,
        sandWait: new Uint8Array(WIDTH * HEIGHT),
        helpers: [],
        purchases: [],
        happenings: [],
        light: new Float32Array(WIDTH * HEIGHT),
        lightAt: -1,
        changed: [],
        foundS: 0,
    }
    shine(game)
    return game
}

export const bagSize = (game: Game): number => BAG_SIZE[game.levels.bag] ?? 8
export const lampFull = (game: Game): number => LAMP_S[game.levels.lamp] ?? 30
export const lampReach = (game: Game): number => LAMP_REACH[game.levels.lamp] ?? 3
export const helpersOwned = (game: Game): number => HELPERS[game.levels.help] ?? 0
export const isHome = (game: Game): boolean => game.y === 0 && game.mode === 'free'

function tell(game: Game, type: HappeningType, x: number, y: number, n = 0): void {
    // Nobody may be listening, a bot for example.
    if (game.happenings.length < 200) {
        game.happenings.push({ type, x, y, n })
    }
}

function stirRow(game: Game, y: number): void {
    game.stirTop = Math.min(game.stirTop, y - 2)
    game.stirEnd = Math.max(game.stirEnd, y + 2)
}

function touch(game: Game, i: number): void {
    game.changed.push(i)
    game.stir = 60
    stirRow(game, Math.floor(i / WIDTH))
    game.lightAt = -1
}

// ---- light ----------------------------------------------------------------------------------------------------------

const lightQueue = new Int32Array(WIDTH * HEIGHT * 2)
const DIAGONALS = [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
] as const

/**
 * Light from one tile, going around corners and a little way into rock: `into` keeps the brighter of what it had and
 * what this light gives. A tile may be visited again when a shorter way to it is found.
 */
export function spreadLight(
    world: World,
    into: Float32Array,
    x: number,
    y: number,
    reach: number,
    rockDims: number,
    strength = 1,
): void {
    const start = cell(x, y)
    let head = 0
    let tail = 0
    if (strength <= (into[start] ?? 0)) {
        return
    }
    into[start] = strength
    lightQueue[tail++] = start
    const fade = strength / reach
    while (head < tail && tail < lightQueue.length - 8) {
        const i = lightQueue[head++] ?? 0
        const cx = i % WIDTH
        const cy = (i - cx) / WIDTH
        const here = into[i] ?? 0
        const solid = (world.kind[i] ?? OPEN) !== OPEN
        for (const [set, length] of [
            [STEPS, 1],
            [DIAGONALS, 1.41],
        ] as const) {
            for (const [dx, dy] of set) {
                const nx = cx + dx
                const ny = cy + dy
                if (!inside(nx, ny)) {
                    continue
                }
                const n = cell(nx, ny)
                const dim = solid || (world.kind[n] ?? OPEN) !== OPEN ? rockDims : 1
                const next = here - fade * length * dim
                if (next > (into[n] ?? 0) + 0.001) {
                    into[n] = next
                    lightQueue[tail++] = n
                }
            }
        }
    }
}

function shine(game: Game): void {
    const at = cell(game.x, game.y)
    if (game.lightAt === at) {
        return
    }
    game.lightAt = at
    game.light.fill(0)
    spreadLight(game.world, game.light, game.x, game.y, lampReach(game), ROCK_DIMS[game.levels.lamp] ?? 2)
    const { seen } = game.world
    for (let i = 0; i < seen.length; i++) {
        if ((game.light[i] ?? 0) > 0.08) {
            seen[i] = 1
        }
    }
}

// ---- ore and coins --------------------------------------------------------------------------------------------------

export const oreWorth = (layer: number, ore: number): number =>
    (ORE_VALUE[layer] ?? 0) * (ore === RICH ? RICH_TIMES : 1)

/** A piece of ore as one number: where it comes from and whether it is rich. */
export const pieceOf = (layer: number, ore: number): number => layer * 2 + (ore === RICH ? 1 : 0)
export const pieceLayer = (piece: number): number => piece >> 1
export const pieceWorth = (piece: number): number => oreWorth(piece >> 1, (piece & 1) === 1 ? RICH : ORE)

function putIn(bag: Bag, piece: number): void {
    bag.pieces.push(piece)
    bag.count += 1
    bag.value += pieceWorth(piece)
}

/** The place in the bag of the piece that is worth least, or -1. */
export function leastOf(bag: Bag): number {
    let least = -1
    for (const [n, piece] of bag.pieces.entries()) {
        if (least < 0 || pieceWorth(piece) < pieceWorth(bag.pieces[least] ?? 0)) {
            least = n
        }
    }
    return least
}

function sendBalloon(game: Game): void {
    const { bag } = game
    if (game.balloons === 0 || bag.count === 0 || game.y === 0) {
        return
    }
    game.balloons -= 1
    game.coins += bag.value
    game.earned += bag.value
    tell(game, 'balloon', game.x, game.y, bag.value)
    game.bag = emptyBag()
    game.shy = false
}

function throwOff(game: Game): void {
    const { bag } = game
    const least = leastOf(bag)
    if (least < 0 || game.y === 0) {
        return
    }
    const piece = bag.pieces[least] ?? 0
    bag.pieces.splice(least, 1)
    bag.count -= 1
    bag.value -= pieceWorth(piece)
    // It falls behind you, not into your next step.
    const behind = game.p < 1 && game.fromY > 0
    const x = behind ? game.fromX : game.x
    const y = behind ? game.fromY : game.y
    game.shed.push({ x, y, piece })
    game.shy = true
    game.pulls = []
    tell(game, 'shed', x, y, pieceWorth(piece))
}

function stepShed(game: Game): void {
    game.shedS -= STEP_S
    if (game.shedS > 0) {
        return
    }
    game.shedS = FALL_S
    for (const one of game.shed) {
        if (kindAt(game.world, one.x, one.y + 1) === OPEN) {
            one.y += 1
        }
    }
}

/** Whoever walks over something thrown off takes it up again. */
function pickUpShed(game: Game): void {
    if (game.shed.length === 0) {
        return
    }
    const left: Shed[] = []
    for (const one of game.shed) {
        if (one.x === game.x && one.y === game.y && game.bag.count < bagSize(game)) {
            putIn(game.bag, one.piece)
            tell(game, 'pocket', one.x, one.y, pieceWorth(one.piece))
        } else {
            left.push(one)
        }
    }
    game.shed = left
}

/** Takes the ore out of a tile if the bag has room. The tile itself stays as it is. */
function pocket(game: Game, x: number, y: number): boolean {
    const ore = oreAt(game.world, x, y)
    if (ore === 0) {
        return false
    }
    const { bag } = game
    if (bag.count >= bagSize(game)) {
        return false
    }
    const layer = layerAt(game.world, x, y)
    game.world.ore[cell(x, y)] = 0
    touch(game, cell(x, y))
    putIn(bag, pieceOf(layer, ore))
    tell(game, 'pocket', x, y, oreWorth(layer, ore))
    if (game.levels.bag >= 2 && !game.shy) {
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                if (oreAt(game.world, x + dx, y + dy) !== 0) {
                    game.pulls.push(cell(x + dx, y + dy))
                }
            }
        }
    }
    if (bag.count >= bagSize(game)) {
        if (game.balloons > 0) {
            sendBalloon(game)
        } else {
            tell(game, 'full', game.x, game.y)
        }
    }
    return true
}

function reachForOre(game: Game): void {
    if (oreAt(game.world, game.x, game.y) !== 0) {
        pocket(game, game.x, game.y)
    }
    if (game.levels.bag >= 1 && !game.shy) {
        const arm = game.levels.bag >= 3 ? 2 : 1
        for (let dy = -arm; dy <= arm; dy++) {
            for (let dx = -arm; dx <= arm; dx++) {
                if (Math.abs(dx) + Math.abs(dy) <= arm && oreAt(game.world, game.x + dx, game.y + dy) !== 0) {
                    game.pulls.push(cell(game.x + dx, game.y + dy))
                }
            }
        }
    }
    const { lost } = game
    if (lost !== null && Math.abs(lost.x - game.x) + Math.abs(lost.y - game.y) <= 1) {
        // What fits, the best of it first. The rest stays where it is.
        lost.pieces.sort((one, other) => pieceWorth(other) - pieceWorth(one))
        const took = lost.pieces.splice(0, bagSize(game) - game.bag.count)
        let worth = 0
        for (const piece of took) {
            putIn(game.bag, piece)
            worth += pieceWorth(piece)
        }
        lost.count -= took.length
        lost.value -= worth
        if (lost.count === 0) {
            game.lost = null
        }
        if (took.length > 0) {
            tell(game, 'fetched', game.x, game.y, worth)
        }
    }
}

function stepPulls(game: Game): void {
    game.pullS -= STEP_S
    if (game.pullS > 0) {
        return
    }
    while (game.pulls.length > 0) {
        const i = game.pulls.shift() ?? 0
        const x = i % WIDTH
        const y = (i - x) / WIDTH
        // A vein comes only as far as an arm is long.
        if (Math.hypot(x - game.x, y - game.y) < 5 && pocket(game, x, y)) {
            game.pullS = 0.07
            return
        }
    }
}

// ---- digging --------------------------------------------------------------------------------------------------------

export function toughness(world: World, x: number, y: number): number {
    const kind = kindAt(world, x, y)
    const base = TOUGHNESS[layerAt(world, x, y)] ?? 2
    switch (kind) {
        case OPEN: {
            return 0
        }
        case SAND: {
            return 1
        }
        case BOULDER: {
            return base * 5
        }
        case WALL:
        case SEAL: {
            return Infinity
        }
        default: {
            return base
        }
    }
}

/** Seconds to break a tile that nobody has touched yet. */
export function digTime(world: World, x: number, y: number, pick: number): number {
    const power = PICK_POWER[pick] ?? 1
    const tough = toughness(world, x, y)
    return pick >= 3 ? (tough / power) * BLOW_S : Math.ceil(tough / power) * BLOW_S
}

function open(game: Game, x: number, y: number, blasted: boolean): void {
    const { world } = game
    const i = cell(x, y)
    const kind = kindAt(world, x, y)
    if (kind === OPEN || kind === WALL || kind === SEAL) {
        return
    }
    world.kind[i] = OPEN
    world.worn[i] = 0
    game.dug += 1
    touch(game, i)
    tell(game, 'break', x, y, kind)
    if (kind === GAS) {
        game.fuses.push({ x, y, left: blasted ? 0.2 : GAS_FUSE_S, gas: true })
        tell(game, 'fuse', x, y)
    }
}

function wear(game: Game, x: number, y: number, power: number): void {
    const { world } = game
    const tough = toughness(world, x, y)
    if (tough === 0 || !Number.isFinite(tough)) {
        return
    }
    const i = cell(x, y)
    world.worn[i] = (world.worn[i] ?? 0) + power
    if ((world.worn[i] ?? 0) >= tough - 1e-6) {
        open(game, x, y, false)
        if (oreAt(world, x, y) !== 0) {
            game.shy = false
        }
        pocket(game, x, y)
    }
}

function dig(game: Game, dx: number, dy: number): void {
    const { pick } = game.levels
    const drill = pick >= 3
    const x = game.x + dx
    const y = game.y + dy
    if (kindAt(game.world, x, y) === WALL || kindAt(game.world, x, y) === SEAL) {
        game.digging = false
        return
    }
    if (!game.digging) {
        game.digging = true
        // The first blow lands soon after the thumb asks for it.
        game.blowS = BLOW_S * 0.6
    }
    const slow = waterAt(game.world, game.x, game.y) > 3 && game.levels.feet < 2 ? 0.6 : 1
    let power = PICK_POWER[pick] ?? 1
    if (drill) {
        power *= (STEP_S / BLOW_S) * slow
        game.blowS += STEP_S
        if (game.blowS > 0.09) {
            game.blowS = 0
            tell(game, 'blow', x, y, 1)
        }
    } else {
        game.blowS += STEP_S * slow
        if (game.blowS < BLOW_S) {
            return
        }
        game.blowS = 0
        tell(game, 'blow', x, y, 0)
    }
    wear(game, x, y, power)
    if (pick >= 2 && pick < 4) {
        wear(game, x + dx, y + dy, power)
    }
    if (pick >= 4) {
        wear(game, x + dy, y + dx, power)
        wear(game, x - dy, y - dx, power)
    }
}

function blast(game: Game, fuse: Fuse): void {
    const reach = fuse.gas ? GAS_REACH : (BLAST_REACH[game.levels.bomb] ?? 2)
    tell(game, 'blast', fuse.x, fuse.y, reach)
    const r = Math.ceil(reach)
    for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
            if (Math.hypot(dx, dy) <= reach && fuse.y + dy > 0) {
                open(game, fuse.x + dx, fuse.y + dy, true)
            }
        }
    }
    if (game.y > 0 && Math.hypot(game.x - fuse.x, game.y - fuse.y) <= reach + 0.3) {
        game.lampS -= BLAST_COST_S
        tell(game, 'hurt', game.x, game.y)
    }
}

function stepFuses(game: Game): void {
    const lit = game.fuses
    if (lit.length === 0) {
        return
    }
    game.fuses = []
    for (const fuse of lit) {
        fuse.left -= STEP_S
        if (fuse.left > 0) {
            game.fuses.push(fuse)
        } else {
            blast(game, fuse)
        }
    }
}

// ---- what falls and what flows --------------------------------------------------------------------------------------

function holdsHero(game: Game, x: number, y: number): boolean {
    return (x === game.x && y === game.y) || (game.p < 1 && x === game.fromX && y === game.fromY)
}

function stepFalling(game: Game): void {
    const { world, sandWait } = game
    for (let y = Math.min(HEIGHT - 3, game.stirEnd); y > Math.max(0, game.stirTop); y--) {
        for (let x = 1; x < WIDTH - 1; x++) {
            const i = cell(x, y)
            const kind = world.kind[i] ?? WALL
            const loose = kind === OPEN && (world.ore[i] ?? 0) !== 0
            if (kind !== SAND && !loose) {
                continue
            }
            const below = i + WIDTH
            const free = (world.kind[below] ?? WALL) === OPEN && (world.ore[below] ?? 0) === 0
            if (!free || (kind === SAND && holdsHero(game, x, y + 1))) {
                sandWait[i] = 0
                continue
            }
            // Sand trembles before it goes, so that there is time to step aside.
            const wait = sandWait[i] ?? 0
            if (kind === SAND && wait < 5) {
                sandWait[i] = wait + 1
                game.stir = 60
                continue
            }
            if (loose) {
                world.ore[below] = world.ore[i] ?? 0
                world.ore[i] = 0
                // The ore keeps its worth when it falls into the next layer.
                world.layer[below] = Math.min(world.layer[below] ?? 0, world.layer[i] ?? 0)
            } else {
                world.kind[below] = SAND
                world.kind[i] = OPEN
                world.worn[below] = 0
                const water = world.water[below] ?? 0
                world.water[below] = 0
                world.water[i] = water
                sandWait[i] = 0
                sandWait[below] = 5
            }
            touch(game, i)
            touch(game, below)
        }
    }
}

function stepWater(game: Game): void {
    const { world } = game
    const { water } = world
    const leftFirst = Math.floor(game.timeS / WATER_S) % 2 === 0
    let moved = false
    const flow = (from: number, to: number, most: number): number => {
        if ((world.kind[to] ?? WALL) !== OPEN) {
            return 0
        }
        const amount = Math.min(water[from] ?? 0, FULL_WATER - (water[to] ?? 0), most)
        if (amount > 0) {
            water[from] = (water[from] ?? 0) - amount
            water[to] = (water[to] ?? 0) + amount
            moved = true
        }
        return amount
    }
    for (let y = Math.min(HEIGHT - 3, game.stirEnd); y > Math.max(0, game.stirTop); y--) {
        for (let n = 1; n < WIDTH - 1; n++) {
            const x = leftFirst ? n : WIDTH - 1 - n
            const i = cell(x, y)
            if ((water[i] ?? 0) === 0) {
                continue
            }
            if (flow(i, i + WIDTH, FULL_WATER) > 0) {
                stirRow(game, y)
            }
            const left = water[i] ?? 0
            if (left === 0) {
                continue
            }
            for (const side of leftFirst ? [-1, 1] : [1, -1]) {
                const gap = (water[i] ?? 0) - (water[i + side] ?? 0)
                if (gap > 1) {
                    flow(i, i + side, gap >> 1)
                    stirRow(game, y)
                }
            }
            // A last film of water dries, or it would creep about for ever.
            if (water[i] === 1 && (water[i + WIDTH] ?? 0) === 0 && (i + Math.floor(game.timeS * 3)) % 7 === 0) {
                water[i] = 0
                moved = true
            }
        }
    }
    if (moved) {
        game.stir = Math.max(game.stir, 12)
    }
}

function stepNature(game: Game): void {
    if (game.stir <= 0) {
        game.stirTop = HEIGHT
        game.stirEnd = 0
        return
    }
    game.fallS += STEP_S
    if (game.fallS >= FALL_S) {
        game.fallS -= FALL_S
        game.stir -= 1
        stepFalling(game)
    }
    game.waterS += STEP_S
    if (game.waterS >= WATER_S) {
        game.waterS -= WATER_S
        stepWater(game)
    }
}

// ---- ways home ------------------------------------------------------------------------------------------------------

/** How full the bag is, 0 to 1. A bigger bag carries the same piece more easily. */
export const loadOf = (game: Game): number => game.bag.count / bagSize(game)

/** Tiles a second up a shaft by hand and rope. */
function climbing(game: Game, load: number): number {
    return (game.levels.way >= 1 ? ROPE_CLIMB : CLIMB) * (1 - HEAVY_SLOWS * load)
}

/** Seconds of lamp that the weight takes for one tile up. The last pieces weigh the most. */
function haul(game: Game, load: number): number {
    return (HAUL_EMPTY_S + HAUL_FULL_S * load * load) * (FIRST_HAULS[game.hauls] ?? 1)
}

/**
 * Seconds of lamp for one tile up. The winch and the lift pay what the rope would: they save time and danger, and
 * not the price.
 */
export function upCost(game: Game, load = loadOf(game)): number {
    return 1 / climbing(game, load) + haul(game, load)
}

export function speed(game: Game, dy: number): number {
    const dry = dy < 0 ? climbing(game, loadOf(game)) : dy > 0 ? DROP : game.levels.feet >= 1 ? RUN : WALK
    return inWater(game, game.x, game.y) ? dry * WATER_SLOWS : dry
}

/** In water that slows you and eats the lamp. */
const inWater = (game: Game, x: number, y: number): boolean => game.levels.feet < 2 && waterAt(game.world, x, y) > 3

const homeFlood = new Flood()

/** Floods every open tile from the surface. What it counts is the lamp that the way back takes, in seconds. */
export function floodHome(game: Game, flood: Flood = homeFlood): Flood {
    const surface: number[] = []
    for (let x = 1; x < WIDTH - 1; x++) {
        surface.push(cell(x, 0))
    }
    const pulled = game.levels.way >= 2
    const weight = haul(game, loadOf(game))
    const up = upCost(game) - weight
    const walk = 1 / (pulled ? WINCH : game.levels.feet >= 1 ? RUN : WALK)
    const drop = 1 / (pulled ? WINCH : DROP)
    const wet = pulled ? 1 : WATER_BURN / WATER_SLOWS
    flood.run(surface, (x, y, dx, dy) => {
        const kind = kindAt(game.world, x + dx, y + dy)
        // Sand that fell into the shaft can be dug, and the winch pulls you through it.
        if (kind !== OPEN && kind !== SAND) {
            return Infinity
        }
        const sand = kind === SAND && !pulled ? 1.5 * BLOW_S : 0
        // The flood runs away from home, so a step down in it is a step up for whoever comes back.
        const time = dy > 0 ? up : dy < 0 ? drop : walk
        return time * (inWater(game, x, y) ? wet : 1) + sand + (dy > 0 ? weight : 0)
    })
    return flood
}

/** What the way home takes from here with this bag, in seconds of lamp, out of a flood that is still good. */
export function homeCostIn(game: Game, flood: Flood): number {
    // Half into the next tile up, half of its price is still to pay.
    // The winch takes the weight's part as each tile begins.
    const price = game.mode === 'ride' ? 1 / WINCH : upCost(game)
    const rest = game.y < game.fromY ? (1 - Math.min(1, game.p)) * price : 0
    return game.y === 0 ? rest : flood.timeTo(game.x, game.y) + rest
}

export function homeCost(game: Game): number {
    return game.y === 0 ? 0 : homeCostIn(game, floodHome(game))
}

function ride(game: Game, path: number[]): void {
    game.mode = 'ride'
    game.path = path
    game.digging = false
}

function pressHome(game: Game): void {
    if (game.y > 0 && game.levels.way >= 2) {
        const path = floodHome(game).trace(game.x, game.y).toReversed()
        path.pop()
        if (path.length === 0) {
            tell(game, 'blocked', game.x, game.y)
            return
        }
        game.landing = cell(game.x, game.y)
        ride(game, path)
    } else if (game.y === 0 && game.levels.way >= 3 && game.landing >= 0) {
        const x = game.landing % WIDTH
        const path = floodHome(game).trace(x, (game.landing - x) / WIDTH)
        if (path.length === 0) {
            tell(game, 'blocked', game.x, game.y)
            return
        }
        // Out of the camp and along the surface to the shaft.
        const mouth = (path.at(-1) ?? 0) % WIDTH
        for (let at = mouth; at !== game.x; at += Math.sign(game.x - at)) {
            if (at !== mouth) {
                path.push(cell(at, 0))
            }
        }
        ride(game, path)
    }
}

function arrive(game: Game): void {
    const { bag } = game
    if (bag.count > 0) {
        game.coins += bag.value
        game.earned += bag.value
        tell(game, 'sold', game.x, game.y, bag.value)
        game.bag = emptyBag()
    }
    game.shy = false
    if (game.tripDeepest > DAYLIGHT_ROWS) {
        game.hauls += 1
        game.tripDeepest = 0
    }
    if (game.tripS > 0) {
        game.trips.push(game.tripS)
        game.tripS = 0
    }
    refill(game)
}

/** Lamp, bombs and balloons for the next trip, and a place at the camp for every helper there is. */
export function refill(game: Game): void {
    game.lampS = lampFull(game)
    game.bombs = BOMBS[game.levels.bomb] ?? 0
    game.balloons = BALLOONS[game.levels.bag] ?? 0
    game.pulls = []
    while (game.helpers.length < helpersOwned(game)) {
        const x = CAMP_X - 3 + (game.helpers.length % 3)
        const restS = game.helpers.length * 0.7
        game.helpers.push({
            x,
            y: 0,
            fromX: x,
            fromY: 0,
            p: 1,
            carry: 0,
            pieces: 0,
            path: [],
            digging: false,
            restS,
        })
    }
}

export function buy(game: Game, line: Line): boolean {
    const tier = nextTier(game.levels, line)
    if (!isHome(game) || tier === undefined || game.coins < tier.price) {
        return false
    }
    game.coins -= tier.price
    game.levels[line] += 1
    game.purchases.push({
        line,
        level: game.levels[line],
        price: tier.price,
        atS: game.timeS,
        trip: game.trip,
        depth: game.deepest,
    })
    refill(game)
    game.lightAt = -1
    tell(game, 'bought', game.x, game.y, tier.price)
    return true
}

// ---- helpers --------------------------------------------------------------------------------------------------------

const helperFlood = new Flood()
const HELPER_POWER = 3
const HELPER_SPEED = 5
const HELPER_BAG = 5

function sendHelper(game: Game, helper: Helper): void {
    const { world } = game
    const flood = helperFlood
    const home = helper.pieces >= HELPER_BAG
    flood.run([cell(helper.x, helper.y)], (x, y, dx, dy) => {
        const nx = x + dx
        const ny = y + dy
        const kind = kindAt(world, nx, ny)
        if (kind === OPEN) {
            return waterAt(world, nx, ny) > 3 ? 2 : 1 / HELPER_SPEED
        }
        // They know gas when they smell it, and leave the old walls alone.
        if (kind === GAS || kind === WALL || kind === SEAL || kind === BOULDER || layerAt(world, nx, ny) > 3) {
            return Infinity
        }
        return (toughness(world, nx, ny) / HELPER_POWER) * BLOW_S + 1 / HELPER_SPEED
    })
    let best = -1
    let bestRate = 0
    for (let y = 0; y < HEIGHT; y++) {
        for (let x = 1; x < WIDTH - 1; x++) {
            const time = flood.timeTo(x, y)
            if (!Number.isFinite(time)) {
                continue
            }
            const taken = game.helpers.some((other) => other !== helper && other.path[0] === cell(x, y))
            const ore = oreAt(world, x, y)
            const worth = home ? Number(y === 0) : ore === 0 || taken ? 0 : oreWorth(layerAt(world, x, y), ore)
            const rate = worth / (time + (home ? 1 : 4 + y * 0.12))
            if (rate > bestRate) {
                bestRate = rate
                best = cell(x, y)
            }
        }
    }
    if (best < 0) {
        helper.restS = 5
        return
    }
    const x = best % WIDTH
    helper.path = flood.trace(x, (best - x) / WIDTH)
    helper.path.pop()
}

function stepHelper(game: Game, helper: Helper): void {
    const { world } = game
    if (helper.restS > 0) {
        helper.restS -= STEP_S
        return
    }
    if (helper.p < 1) {
        helper.p = Math.min(1, helper.p + HELPER_SPEED * STEP_S)
        return
    }
    if (helper.y === 0 && helper.pieces > 0) {
        game.coins += helper.carry
        game.earned += helper.carry
        game.helped += helper.carry
        tell(game, 'helper-sold', helper.x, helper.y, helper.carry)
        helper.carry = 0
        helper.pieces = 0
        helper.restS = 1.2
        return
    }
    const here = oreAt(world, helper.x, helper.y)
    if (here !== 0 && helper.pieces < HELPER_BAG) {
        helper.carry += oreWorth(layerAt(world, helper.x, helper.y), here)
        helper.pieces += 1
        world.ore[cell(helper.x, helper.y)] = 0
        touch(game, cell(helper.x, helper.y))
    }
    const next = helper.path.at(-1)
    if (next === undefined) {
        sendHelper(game, helper)
        return
    }
    const x = next % WIDTH
    const y = (next - x) / WIDTH
    if (kindAt(world, x, y) === OPEN) {
        helper.digging = false
        helper.path.pop()
        helper.fromX = helper.x
        helper.fromY = helper.y
        helper.x = x
        helper.y = y
        helper.p = 0
        return
    }
    helper.digging = true
    world.worn[next] = (world.worn[next] ?? 0) + (HELPER_POWER * STEP_S) / BLOW_S
    if ((world.worn[next] ?? 0) >= toughness(world, x, y)) {
        open(game, x, y, false)
    }
}

// ---- the one who digs -----------------------------------------------------------------------------------------------

function enter(game: Game, x: number, y: number, p: number): void {
    game.fromX = game.x
    game.fromY = game.y
    game.x = x
    game.y = y
    game.p = p
    game.stillS = 0
    if (x !== game.fromX) {
        game.face = Math.sign(x - game.fromX)
    }
}

function openSeal(game: Game): void {
    const { kind } = game.world
    for (let i = 0; i < kind.length; i++) {
        if (kind[i] === SEAL) {
            kind[i] = OPEN
            touch(game, i)
        }
    }
    tell(game, 'seal', GREAT_LAMP.x, GREAT_LAMP.y)
}

function settle(game: Game): void {
    if (game.y > game.deepest) {
        game.deepest = game.y
    }
    game.tripDeepest = Math.max(game.tripDeepest, game.y)
    if (game.y === 0) {
        if (game.fromY > 0) {
            arrive(game)
        }
        return
    }
    const layer = layerAt(game.world, game.x, game.y)
    if (layer >= game.layersMet && game.y > 0) {
        game.layersMet = layer + 1
        tell(game, 'layer', game.x, game.y, layer)
    }
    pickUpShed(game)
    reachForOre(game)
    for (const lamp of game.world.lamps) {
        if (!lamp.lit && Math.hypot(lamp.x - game.x, lamp.y - game.y) < 2.3) {
            lamp.lit = true
            tell(game, 'lamp-lit', lamp.x, lamp.y, game.world.lamps.filter((one) => one.lit).length)
            if (game.world.lamps.every((one) => one.lit)) {
                openSeal(game)
            }
        }
    }
    if (game.foundS === 0 && Math.abs(GREAT_LAMP.x - game.x) <= 2 && Math.abs(GREAT_LAMP.y - game.y) <= 2) {
        game.mode = 'end'
        game.modeS = 0
        game.foundS = game.timeS
        tell(game, 'found', GREAT_LAMP.x, GREAT_LAMP.y)
    }
}

function stepFree(game: Game, hands: Hands): void {
    let leftS = STEP_S
    if (game.p < 1) {
        const rate = speed(game, game.y - game.fromY)
        const p = game.p + rate * STEP_S
        game.p = Math.min(1, p)
        if (p < 1) {
            return
        }
        // What is left of this step goes into the next tile, so that a climb takes just what the mark says.
        leftS = (p - 1) / rate
        settle(game)
        // `settle` may have ended the game.
        if (game.mode !== 'free') {
            return
        }
    }
    // Loose ore may have dropped on the head of someone who stands still.
    if (oreAt(game.world, game.x, game.y) !== 0) {
        pocket(game, game.x, game.y)
    }
    if (hands.home) {
        pressHome(game)
        return
    }
    if (hands.bomb && game.bombs > 0 && game.y > 0) {
        game.bombs -= 1
        game.fuses.push({ x: game.x, y: game.y, left: BOMB_FUSE_S, gas: false })
        tell(game, 'fuse', game.x, game.y, 1)
    }
    const dx = Math.sign(hands.dx)
    const dy = dx === 0 ? Math.sign(hands.dy) : 0
    if ((dx === 0 && dy === 0) || game.y + dy < 0) {
        game.digging = false
        return
    }
    if (dx !== 0) {
        game.face = dx
    }
    game.aimX = dx
    game.aimY = dy
    const x = game.x + dx
    const y = game.y + dy
    if (kindAt(game.world, x, y) !== OPEN) {
        dig(game, dx, dy)
        return
    }
    if (game.levels.pick < 3) {
        game.digging = false
    }
    if (game.y === 0 && y === 1) {
        game.trip += 1
        game.tripDeepest = 0
    }
    enter(game, x, y, 0)
    game.p = speed(game, dy) * leftS
}

function stepRide(game: Game): void {
    // Several tiles may pass within one step's worth of rope.
    game.p += WINCH * STEP_S
    while (game.p >= 1) {
        const next = game.path.pop()
        if (next === undefined) {
            game.p = 1
            game.mode = 'free'
            settle(game)
            return
        }
        const x = next % WIDTH
        const y = (next - x) / WIDTH
        if (kindAt(game.world, x, y) === SAND) {
            open(game, x, y, false)
        }
        if (kindAt(game.world, x, y) !== OPEN) {
            game.p = 1
            game.mode = 'free'
            settle(game)
            return
        }
        if (game.y === 0 && y === 1) {
            game.trip += 1
            game.tripDeepest = 0
        }
        const over = game.p - 1
        if (y < game.y) {
            game.lampS -= upCost(game) - 1 / WINCH
        }
        enter(game, x, y, over)
    }
}

/**
 * The lamp is out. The bag falls and waits there until you come for it, or until the next lamp fails: only a handful
 * comes home with you. The coins and all you bought are safe.
 */
function goOut(game: Game): void {
    const kept = emptyBag()
    const fallen = emptyBag()
    for (const [n, piece] of game.bag.pieces.entries()) {
        putIn(n % HANDFUL === HANDFUL - 1 ? kept : fallen, piece)
    }
    if (fallen.count > 0) {
        game.lost = { ...fallen, x: game.x, y: game.y }
    }
    game.bag = kept
    game.mode = 'out'
    game.modeS = 0
    game.lampS = 0
    game.digging = false
    tell(game, 'out', game.x, game.y, fallen.value)
}

function stepLamp(game: Game): void {
    if (game.y === 0) {
        return
    }
    game.tripS += STEP_S
    game.stillS += STEP_S
    const { world } = game
    let burn = 1
    const pulled = game.mode === 'ride'
    if (!pulled && inWater(game, game.x, game.y)) {
        burn = WATER_BURN
    }
    if (isHot(game)) {
        burn = 4
    }
    if (!pulled && game.p < 1 && game.y < game.fromY) {
        burn += haul(game, loadOf(game)) * speed(game, -1)
    }
    game.lampS -= burn * STEP_S
    for (const lamp of world.lamps) {
        if (lamp.lit && Math.hypot(lamp.x - game.x, lamp.y - game.y) < 2.3) {
            game.lampS = lampFull(game)
        }
    }
    if (game.lampS <= 0) {
        game.lampS = 0
        if (game.y > DAYLIGHT_ROWS) {
            goOut(game)
        }
    }
}

/** The basalt keeps the heat of where you stand. Move, and it lets go. */
export function isHot(game: Game): boolean {
    return (
        game.levels.feet < 3 &&
        game.stillS > HOT_AFTER_S &&
        game.y > 0 &&
        layerAt(game.world, game.x, game.y) === 3 &&
        waterAt(game.world, game.x, game.y) === 0
    )
}

function wakeUp(game: Game): void {
    game.mode = 'free'
    game.x = CAMP_X
    game.y = 0
    game.fromX = CAMP_X
    game.fromY = 0
    game.p = 1
    arrive(game)
    tell(game, 'woke', game.x, game.y)
}

export function step(game: Game, hands: Hands): void {
    game.timeS += STEP_S
    if (game.mode === 'free' || game.mode === 'ride') {
        if (hands.shed) {
            throwOff(game)
        }
        if (hands.balloon) {
            sendBalloon(game)
        }
    }
    switch (game.mode) {
        case 'free': {
            stepFree(game, hands)
            break
        }
        case 'ride': {
            stepRide(game)
            break
        }
        case 'out': {
            game.modeS += STEP_S
            if (game.modeS >= OUT_S) {
                wakeUp(game)
            }
            break
        }
        case 'end': {
            game.modeS += STEP_S
            break
        }
    }
    if (game.mode === 'free' || game.mode === 'ride') {
        stepLamp(game)
        stepPulls(game)
    }
    if (game.mode !== 'end') {
        for (const helper of game.helpers) {
            stepHelper(game, helper)
        }
        stepFuses(game)
        stepShed(game)
    }
    stepNature(game)
    shine(game)
}

/** Loose ore, and ore in the rock that a glint lamp makes out from afar. */
export const glints = (game: Game): boolean => game.levels.lamp >= 2
