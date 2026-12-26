/** The game, as text in the browser and back. */
import { createGame, pieceOf, pieceWorth } from './sim.ts'
import type { Bag, Game } from './sim.ts'
import { DEAD_STEPS, USUAL_STEP } from './stick.ts'
import { ORE, RICH } from './world.ts'

const KEY = 'lowlamp.2'
const MUTE = 'lowlamp.quiet'
const STICK = 'lowlamp.stick'

/** The size of the stick for as long as the page is open, if the browser stores nothing. */
let step = USUAL_STEP

/** Runs of the same number: `value,count` pairs. The ground is mostly runs. */
function pack(list: Uint8Array): string {
    const out: number[] = []
    let value = list[0] ?? 0
    let count = 0
    for (const next of list) {
        if (next === value) {
            count += 1
        } else {
            out.push(value, count)
            value = next
            count = 1
        }
    }
    out.push(value, count)
    return out.join(',')
}

function unpack(text: string, into: Uint8Array): void {
    const pairs = text.split(',').map(Number)
    let at = 0
    for (let n = 0; n < pairs.length; n += 2) {
        into.fill(pairs[n] ?? 0, at, at + (pairs[n + 1] ?? 0))
        at += pairs[n + 1] ?? 0
    }
    if (at !== into.length) {
        throw new Error('a saved game of another size')
    }
}

const LAYERS = ['kind', 'ore', 'layer', 'water', 'seen'] as const

type Saved = Omit<Game, 'world' | 'light' | 'sandWait' | 'happenings' | 'changed'> & {
    seed: number
    lamps: Game['world']['lamps']
    ground: Record<(typeof LAYERS)[number], string>
}

export function toText(game: Game): string {
    const { world, light: _light, sandWait: _wait, happenings: _told, changed: _changed, ...rest } = game
    const saved: Saved = {
        ...rest,
        seed: world.seed,
        lamps: world.lamps,
        ground: {
            kind: pack(world.kind),
            ore: pack(world.ore),
            layer: pack(world.layer),
            water: pack(world.water),
            seen: pack(world.seen),
        },
    }
    return JSON.stringify(saved)
}

/** Before anything could be thrown off, a bag knew only how many pieces came from each layer, and their worth. */
function fromOldBag({ pieces, value }: Bag): Bag {
    const each = pieces.flatMap((count, layer) => Array.from({ length: count }, () => pieceOf(layer, ORE)))
    let missing = value - each.reduce((sum, piece) => sum + pieceWorth(piece), 0)
    const out = each.toReversed().map((piece) => {
        const rich = pieceOf(piece >> 1, RICH)
        const more = pieceWorth(rich) - pieceWorth(piece)
        if (more > missing) {
            return piece
        }
        missing -= more
        return rich
    })
    return { pieces: out, count: out.length, value: out.reduce((sum, piece) => sum + pieceWorth(piece), 0) }
}

export function fromText(text: string): Game {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `toText` wrote it, under a key with a version
    const { seed, lamps, ground, ...rest } = JSON.parse(text) as Saved
    const game = createGame(seed)
    for (const name of LAYERS) {
        unpack(ground[name], game.world[name])
    }
    game.world.lamps = lamps
    Object.assign(game, rest)
    if (!('shed' in rest)) {
        game.hauls = game.trip
        game.bag = fromOldBag(game.bag)
        game.lost = game.lost === null ? null : { ...fromOldBag(game.lost), x: game.lost.x, y: game.lost.y }
    }
    game.lightAt = -1
    game.stir = 60
    game.stirTop = 0
    game.stirEnd = game.world.kind.length
    return game
}

/** A browser may refuse to store anything, in a private window for example. The game plays on. */
export function save(game: Game): boolean {
    try {
        localStorage.setItem(KEY, toText(game))
        return true
    } catch {
        return false
    }
}

export function load(): Game | null {
    try {
        const text = localStorage.getItem(KEY)
        return text === null ? null : fromText(text)
    } catch (error) {
        console.warn('Lowlamp: the saved game could not be read, so a new one starts.', error)
        return null
    }
}

export function forget(): void {
    try {
        localStorage.removeItem(KEY)
    } catch {
        // Nothing was stored, so there is nothing to forget.
    }
}

export function isQuiet(): boolean {
    try {
        return localStorage.getItem(MUTE) === '1'
    } catch {
        return false
    }
}

export function setQuiet(quiet: boolean): void {
    try {
        localStorage.setItem(MUTE, quiet ? '1' : '0')
    } catch {
        // It holds until the page is closed.
    }
}

export function stickStep(): number {
    try {
        const kept = localStorage.getItem(STICK)
        const n = kept === null ? step : Number(kept)
        return DEAD_STEPS[n] === undefined ? USUAL_STEP : n
    } catch {
        return step
    }
}

export function setStickStep(next: number): void {
    step = next
    try {
        localStorage.setItem(STICK, String(next))
    } catch {
        // It holds until the page is closed.
    }
}
