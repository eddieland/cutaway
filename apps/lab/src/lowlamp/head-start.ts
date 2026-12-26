/** `?from=2` to `?from=5`: a look at a later layer, at the foot of a shaft, with what one owns by then. */
import { createRng } from '@cutaway/core'

import type { Levels } from './shop.ts'
import { refill } from './sim.ts'
import type { Game } from './sim.ts'
import { CAMP_X, GROUND, LAYER_ROWS, OPEN, SAND, WIDTH, cell } from './world.ts'

const KITS: readonly (Levels & { coins: number })[] = [
    { pick: 0, bag: 0, lamp: 0, feet: 0, way: 0, bomb: 0, help: 0, coins: 0 },
    { pick: 1, bag: 1, lamp: 1, feet: 1, way: 1, bomb: 0, help: 0, coins: 60 },
    { pick: 2, bag: 2, lamp: 2, feet: 2, way: 1, bomb: 1, help: 0, coins: 500 },
    { pick: 3, bag: 4, lamp: 3, feet: 2, way: 2, bomb: 1, help: 0, coins: 6000 },
    { pick: 4, bag: 5, lamp: 4, feet: 3, way: 3, bomb: 2, help: 2, coins: 9000 },
]

export function startLower(game: Game, layer: number): void {
    const n = Math.max(0, Math.min(KITS.length - 1, Math.floor(layer) - 1))
    const kit = KITS[n]
    if (kit === undefined || n === 0) {
        return
    }
    const { coins, ...levels } = kit
    game.levels = levels
    game.coins = coins
    game.earned = coins
    game.trip = 6 * n
    game.hauls = 6 * n
    game.layersMet = n
    refill(game)
    const rng = createRng(game.world.seed).fork('head start')
    let x = CAMP_X + 1
    const bottom = n * LAYER_ROWS
    const dig = (cx: number, cy: number): void => {
        const i = cell(cx, cy)
        game.world.kind[i] = OPEN
        game.world.ore[i] = 0
        game.world.seen[i] = 1
        game.dug += 1
        // Nothing may fall into this one before it was ever used.
        for (const near of [i - WIDTH, i - 1, i + 1]) {
            if (game.world.kind[near] === SAND) {
                game.world.kind[near] = GROUND
            }
        }
    }
    for (let y = 1; y <= bottom; y++) {
        dig(x, y)
        if (rng.chance(0.16)) {
            const side = rng.chance(0.5) ? 1 : -1
            const far = 2 + rng.int(7)
            for (let k = 1; k <= far; k++) {
                dig(Math.max(2, Math.min(57, x + side * k)), y)
            }
            if (rng.chance(0.5)) {
                x = Math.max(4, Math.min(55, x + side * Math.min(far, 3)))
            }
        }
    }
    game.landing = cell(x, bottom)
    game.deepest = bottom
    game.x = x
    game.fromX = x
    game.y = bottom
    game.fromY = bottom
}
