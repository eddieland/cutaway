import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'

import { BAG_SIZE, LINES, SHOP, nextTier } from '../../../apps/lab/src/lowlamp/shop.ts'
import { STEP_S, bagSize, buy, createGame, step } from '../../../apps/lab/src/lowlamp/sim.ts'
import type { Game, Hands } from '../../../apps/lab/src/lowlamp/sim.ts'
import { SPRITES } from '../../../apps/lab/src/lowlamp/sprites.ts'
import { fromText, toText } from '../../../apps/lab/src/lowlamp/store.ts'
import { CAMP_X, GROUND, OPEN, SAND, cell, createWorld, kindAt, waterAt } from '../../../apps/lab/src/lowlamp/world.ts'
import { cheap, greedy, play } from './bot.ts'

const ART = new URL('../../../apps/lab/src/lowlamp/', import.meta.url)
const still = (): Hands => ({ dx: 0, dy: 0, bomb: false, home: false })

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

test('a lamp that burns out below costs the bag but not the coins', () => {
    const game = createGame(1)
    shaft(game, 12)
    game.coins = 9
    game.y = 10
    game.fromY = 10
    game.bag = { pieces: [3, 0, 0, 0, 0], count: 3, value: 6 }
    run(game, 45)
    assert.equal(game.y, 0)
    assert.equal(game.coins, 9)
    assert.equal(game.bag.count, 0)
    assert.equal(game.lost?.count, 3)
})

test('the winch pulls home from below with one tap, and the bag is sold', () => {
    const game = createGame(1)
    shaft(game, 30)
    game.levels.way = 2
    game.y = 30
    game.fromY = 30
    game.bag = { pieces: [3, 0, 0, 0, 0], count: 3, value: 6 }
    step(game, { ...still(), home: true })
    run(game, 5)
    assert.equal(game.y, 0)
    assert.equal(game.coins, 6)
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
