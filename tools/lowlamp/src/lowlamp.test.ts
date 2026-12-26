import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'

import { Mark } from '../../../apps/lab/src/lowlamp/mark.ts'
import { BAG_SIZE, LINES, SHOP, nextTier } from '../../../apps/lab/src/lowlamp/shop.ts'
import {
    STEP_S,
    bagSize,
    buy,
    createGame,
    homeCost,
    pieceOf,
    pieceWorth,
    step,
} from '../../../apps/lab/src/lowlamp/sim.ts'
import type { Game, Hands } from '../../../apps/lab/src/lowlamp/sim.ts'
import { SPRITES } from '../../../apps/lab/src/lowlamp/sprites.ts'
import { DEAD_STEPS, Stick, USUAL_STEP } from '../../../apps/lab/src/lowlamp/stick.ts'
import { fromText, toText } from '../../../apps/lab/src/lowlamp/store.ts'
import {
    CAMP_X,
    GROUND,
    OPEN,
    ORE,
    RICH,
    SAND,
    cell,
    createWorld,
    kindAt,
    waterAt,
} from '../../../apps/lab/src/lowlamp/world.ts'
import { NERVES, cheap, greedy, play } from './bot.ts'

const ART = new URL('../../../apps/lab/src/lowlamp/', import.meta.url)
const still = (): Hands => ({ dx: 0, dy: 0, bomb: false, home: false, shed: false, balloon: false })

function run(game: Game, seconds: number, hands: Partial<Hands> = {}): void {
    for (let n = 0; n < seconds / STEP_S; n++) {
        step(game, { ...still(), ...hands })
    }
}

/** A column of open tiles under the camp, `depth` deep, in plain ground. */
function shaft(game: Game, depth: number): void {
    for (let y = 1; y <= depth; y++) {
        for (let x = CAMP_X - 2; x <= CAMP_X + 2; x++) {
            game.world.kind[cell(x, y)] = x === CAMP_X ? OPEN : GROUND
            game.world.ore[cell(x, y)] = 0
            game.world.water[cell(x, y)] = 0
        }
    }
}

/** Stands `depth` down the shaft on a later trip, with `count` pieces of copper in the bag. */
function below(game: Game, depth: number, count: number): void {
    game.hauls = 9
    game.y = depth
    game.fromY = depth
    const pieces = Array.from({ length: count }, () => pieceOf(0, ORE))
    game.bag = { pieces, count, value: count * pieceWorth(pieceOf(0, ORE)) }
}

for (const [name, taste] of Object.entries({ cheap, greedy })) {
    test(`a ${name} bot reaches the end, buys within a minute and never waits three`, () => {
        const { game, done, waits } = play(1, taste)
        assert.ok(done, `stopped ${game.y} deep after ${game.timeS} s`)
        assert.ok((waits[0] ?? Infinity) <= 60, `first purchase after ${waits[0]} s`)
        assert.ok(Math.max(...waits) <= 180, `longest wait ${Math.max(...waits)} s`)
        assert.ok(game.purchases.length >= 15, `${game.purchases.length} purchases`)
    })
}

test('a seed gives one world, and another seed another', () => {
    assert.deepEqual(createWorld(5), createWorld(5))
    assert.notDeepEqual(createWorld(5).ore, createWorld(6).ore)
})

test('a saved game comes back with everything dug still dug', () => {
    const { game } = play(2, cheap, undefined, 240)
    const back = fromText(toText(game))
    assert.deepEqual(back.world.kind, game.world.kind)
    assert.deepEqual(back.world.ore, game.world.ore)
    assert.deepEqual(back.levels, game.levels)
    assert.equal(back.coins, game.coins)
    assert.ok(game.dug > 50, `${game.dug} dug`)
})

test('sand falls once there is nothing under it', () => {
    const game = createGame(1)
    shaft(game, 12)
    game.world.kind[cell(CAMP_X, 3)] = SAND
    game.y = 1
    game.fromY = 1
    game.changed.push(cell(CAMP_X, 4))
    game.stir = 600
    game.stirTop = 1
    game.stirEnd = 14
    run(game, 6)
    assert.equal(kindAt(game.world, CAMP_X, 3), OPEN)
    assert.equal(kindAt(game.world, CAMP_X, 12), SAND)
})

test('water runs down a shaft', () => {
    const game = createGame(1)
    shaft(game, 12)
    game.world.water[cell(CAMP_X, 3)] = 8
    game.stir = 600
    game.stirTop = 1
    game.stirEnd = 14
    run(game, 6)
    assert.equal(waterAt(game.world, CAMP_X, 3), 0)
    assert.ok(waterAt(game.world, CAMP_X, 12) > 0)
})

test('a lamp that burns out below leaves the bag there but for a handful, and takes no coins', () => {
    const game = createGame(1)
    shaft(game, 12)
    game.coins = 9
    below(game, 10, 4)
    run(game, 45)
    assert.equal(game.y, 0)
    assert.equal(game.coins, 9 + 2)
    assert.equal(game.bag.count, 0)
    assert.equal(game.lost?.count, 3)
    assert.equal(game.lost.value, 6)
})

test('the winch pulls home from below with one tap, and the bag is sold', () => {
    const game = createGame(1)
    shaft(game, 30)
    game.levels.way = 2
    below(game, 30, 3)
    step(game, { ...still(), home: true })
    run(game, 5)
    assert.equal(game.y, 0)
    assert.equal(game.coins, 6)
})

test('the mark is what the climb really takes, with an empty bag and a full one, by hand, rope and winch', () => {
    for (const way of [0, 1, 2]) {
        for (const count of [0, 4, 8]) {
            const game = createGame(1)
            shaft(game, 30)
            game.levels.way = way
            game.levels.lamp = 4
            game.lampS = 120
            below(game, 30, count)
            const mark = homeCost(game)
            step(game, { ...still(), home: way >= 2, dy: -1 })
            while (game.y > 1) {
                step(game, { ...still(), dy: -1 })
            }
            const rest = homeCost(game)
            assert.ok(Math.abs(120 - game.lampS + rest - mark) < 0.1, `way ${way}, ${count} pieces: ${mark}`)
        }
    }
})

/** What the way home from 30 deep takes. */
function trip(way: number, count: number): { mark: number; seconds: number } {
    const game = createGame(1)
    shaft(game, 30)
    game.levels.way = way
    below(game, 30, count)
    const mark = homeCost(game)
    const from = game.timeS
    step(game, { ...still(), home: way >= 2, dy: -1 })
    while (game.y > 0) {
        step(game, { ...still(), dy: -1 })
    }
    return { mark, seconds: game.timeS - from }
}

test('a full bag makes the way home dearer and slower, and the winch saves the time but not the price', () => {
    assert.ok(trip(1, 8).mark > 2.5 * trip(1, 0).mark)
    assert.ok(trip(1, 8).seconds > 1.2 * trip(1, 0).seconds)
    assert.ok(Math.abs(trip(2, 8).mark - trip(1, 8).mark) < 0.1)
    assert.ok(trip(2, 8).seconds < 0.5 * trip(1, 8).seconds)
})

test('the first trip pays nothing for the weight', () => {
    const game = createGame(1)
    shaft(game, 20)
    below(game, 20, 8)
    const later = homeCost(game)
    game.hauls = 0
    assert.ok(homeCost(game) < later * 0.7)
})

test('stepping in and out of the daylight does not use up the kind trips', () => {
    const game = createGame(1)
    shaft(game, 12)
    for (let n = 0; n < 4; n++) {
        run(game, 0.3, { dy: 1 })
        run(game, 1.5, { dy: -1 })
    }
    assert.ok(game.trip >= 3)
    assert.equal(game.hauls, 0)
    run(game, 1, { dy: 1 })
    run(game, 4, { dy: -1 })
    assert.equal(game.hauls, 1)
})

test('one touch throws off the least valuable piece, which lies where it fell until you walk over it', () => {
    const game = createGame(1)
    shaft(game, 12)
    below(game, 6, 0)
    const pieces = [pieceOf(1, ORE), pieceOf(0, ORE), pieceOf(0, RICH)]
    game.bag = { pieces, count: 3, value: 18 }
    const before = homeCost(game)
    step(game, { ...still(), shed: true })
    assert.deepEqual(game.bag, { pieces: [pieceOf(1, ORE), pieceOf(0, RICH)], count: 2, value: 16 })
    assert.ok(homeCost(game) < before)
    run(game, 2)
    assert.deepEqual(game.shed, [{ x: CAMP_X, y: 12, piece: pieceOf(0, ORE) }])
    assert.equal(game.bag.count, 2)
    run(game, 1, { dy: 1 })
    assert.equal(game.bag.count, 3)
    assert.equal(game.shed.length, 0)
})

test('the mark is passed once, and one throw or more brings it back', () => {
    const game = createGame(1)
    shaft(game, 40)
    below(game, 40, 8)
    game.lampS = homeCost(game) + 0.5
    const mark = new Mark()
    const heard: string[] = []
    const watch = (seconds: number, hands = still()): void => {
        for (let n = 0; n < seconds / STEP_S; n++) {
            step(game, hands)
            const said = mark.update(game, STEP_S)
            if (said !== null) {
                heard.push(said)
            }
        }
    }
    watch(1)
    assert.deepEqual(heard, ['over'])
    watch(STEP_S, { ...still(), shed: true })
    assert.deepEqual(heard, ['over', 'safe'])
})

test('a balloon takes the bag as it is, and with it the weight', () => {
    const game = createGame(1)
    shaft(game, 30)
    game.levels.bag = 4
    game.balloons = 1
    below(game, 30, 20)
    const heavy = homeCost(game)
    step(game, { ...still(), balloon: true })
    assert.equal(game.coins, 40)
    assert.equal(game.balloons, 0)
    assert.ok(homeCost(game) < heavy * 0.8)
})

test('a lamp that fails within sight of the surface does no harm', () => {
    const game = createGame(1)
    shaft(game, 12)
    below(game, 4, 4)
    game.lampS = 0.1
    run(game, 3, { dy: -1 })
    assert.equal(game.lost, null)
    assert.equal(game.coins, 8)
})

/** Seconds for three whole games. */
function playedBy(nerve: keyof typeof NERVES): number {
    const times = [1, 2, 3].map((seed) => play(seed, cheap, undefined, undefined, NERVES[nerve]).game.timeS)
    return times.reduce((sum, time) => sum + time, 0)
}

test('who judges well ends sooner than the careful one, the greedy one and the one who never looks', () => {
    const judge = playedBy('judge')
    assert.ok(playedBy('careful') > judge * 1.1)
    assert.ok(playedBy('greedy') > judge * 1.1)
    assert.ok(playedBy('blind') > judge * 1.05)
})

test('a game saved before anything could be thrown off still opens, with its bag', () => {
    const game = createGame(1)
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `toText` just wrote it
    const old = JSON.parse(toText(game)) as Record<string, unknown>
    delete old['shed']
    old['bag'] = { pieces: [2, 1, 0, 0, 0], count: 3, value: 18 }
    old['lost'] = { pieces: [0, 1, 0, 0, 0], count: 1, value: 8, x: 30, y: 9 }
    const back = fromText(JSON.stringify(old))
    assert.equal(back.bag.count, 3)
    assert.equal(back.bag.value, 18)
    assert.deepEqual(back.lost, { pieces: [pieceOf(1, ORE)], count: 1, value: 8, x: 30, y: 9 })
})

test('the shop sells only what the purse can pay for, and only at the camp', () => {
    const game = createGame(1)
    assert.equal(buy(game, 'bag'), false)
    game.coins = SHOP.bag[0]?.price ?? 0
    assert.equal(buy(game, 'bag'), true)
    assert.equal(game.coins, 0)
    assert.equal(bagSize(game), BAG_SIZE[1])
    for (const line of LINES) {
        assert.ok((nextTier(game.levels, line)?.price ?? 0) > 0)
    }
})

test('the stick starts at its edge, stops only well inside it, and a shaking thumb keeps its way', () => {
    for (const dead of DEAD_STEPS) {
        const stick = new Stick(dead)
        const way = (x: number, y: number): [number, number] => {
            stick.move(x, y)
            return [stick.dx, stick.dy]
        }
        stick.down(0, 0)
        assert.deepEqual(way(0, dead - 1), [0, 0])
        assert.deepEqual(way(0, dead + 1), [0, 1])
        assert.deepEqual(way(0, dead - 3), [0, 1])
        // A little past the diagonal is a shake. Well past it is a turn.
        assert.deepEqual(way(dead * 1.2, dead), [0, 1])
        assert.deepEqual(way(dead * 1.3, dead * 0.6), [1, 0])
        assert.deepEqual(way(dead * 0.4, 0), [0, 0])
        // A push far past the leash drags the foot along, and a full push is as deep at every size.
        way(400, 0)
        assert.equal(400 - stick.footX, dead + 32)
        stick.up()
        assert.deepEqual([stick.dx, stick.dy], [0, 0])
    }
    assert.equal(DEAD_STEPS[USUAL_STEP], 20)
})

test('SPRITES.md lists every picture with its size', () => {
    const list = readFileSync(new URL('SPRITES.md', ART), 'utf8')
    for (const [name, { w, h, frames }] of Object.entries(SPRITES)) {
        const row = new RegExp(`\\| \`${name}\` +\\| ${w} × ${h} +\\| ${frames} +\\| ${w * frames} × ${h} +\\|`, 'u')
        assert.match(list, row)
    }
})

test('a PNG that replaces a picture has a known name and the right size', () => {
    const folder = new URL('sprites/', ART)
    const sizes = new Map(Object.entries(SPRITES).map(([name, { w, h, frames }]) => [name, [w * frames, h]]))
    for (const file of existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith('.png')) : []) {
        const png = readFileSync(new URL(file, folder))
        assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], sizes.get(file.slice(0, -4)), file)
    }
})
