// Field samples only. This file stays out of the page and does not set live carrying limits.
import { dice } from '../mesh.ts'
import { bout, flareCharge, rollHealth, styles, timer, until } from './bout.ts'
import type { Bout, Build, Order, Rival, Style } from './bout.ts'

// One lot of each ammunition type. A dry fighter draws the knife on the next order.
const packet = 6
export const quarry: Rival[] = ['Malt rook', 'Kiln ram', 'Fen latch', 'Prize bout']
function hunt(game: Bout): Order {
    const { left: a, right: b, beat } = game
    const danger = until(b, a, beat) === 1
    const canRing = a.bells > 0 && !a.muted && a.weapon === a.home
    if (danger) {
        if (b.weapon === 'Crush' && a.tile) {
            return 'back'
        }
        if (b.weapon === 'Hoof' && a.tile && b.hp > 14) {
            return 'back'
        }
        if (canRing) {
            return 'answer'
        }
    }
    if (a.charge === flareCharge && !a.armed) {
        return 'flare'
    }
    if (a.food && a.hp <= a.max - rollHealth) {
        return 'eat'
    }
    return 'wait'
}
function trial(name: Rival, style: Style, build: Build, seed: number, active: boolean, capped = false) {
    const game = bout(style, build, name, seed)
    const { left, right } = game
    let flares = 0
    while (left.hp && right.hp && game.beat < 120) {
        const dry =
            capped &&
            ((left.weapon === 'Bow' && left.used.Bow === packet) ||
                (left.weapon === 'Spark' && left.used.Spark === packet))
        const result = game.step(dry ? 'Blade' : active ? hunt(game) : 'wait', 'wait')
        if (result.a.flare) {
            flares++
        }
    }
    if (game.beat >= 120) {
        throw new Error('Unresolved hunt')
    }
    return {
        win: Number(left.hp > 0 && game.points < right.max / 2),
        dead: Number(!left.hp),
        beats: game.beat,
        food: 2 - left.food,
        hp: left.hp,
        cuts: left.used.Blade,
        shafts: left.used.Bow,
        chips: left.used.Spark,
        bells: (build === 'Pure' ? 2 : build === 'Half' ? 1 : 0) - left.bells,
        flares,
    }
}
function ambush(style: Style, build: Build, rival: Rival, seed: number, spent?: ReturnType<typeof trial>) {
    const game = bout(style, build, rival, seed)
    const { left, right } = game
    left.hp = spent?.hp ?? left.max
    left.food -= spent?.food ?? 0
    const rolls = left.food
    const shafts = packet - (spent?.shafts ?? 0)
    const chips = packet - (spent?.chips ?? 0)
    while (left.hp && right.hp && game.beat < 120) {
        const plan = timer(left, right, game.beat)
        const arm = plan === 'Blade' || plan === 'Bow' || plan === 'Spark' ? plan : left.weapon
        const dry = (arm === 'Bow' && left.used.Bow === shafts) || (arm === 'Spark' && left.used.Spark === chips)
        game.step(dry ? 'Blade' : plan, timer(right, left, game.beat))
    }
    if (game.beat >= 120 || left.used.Bow > shafts || left.used.Spark > chips) {
        throw new Error('Check road packet or turn limit')
    }
    return {
        win: Number(left.hp > 0),
        dead: Number(!left.hp),
        beats: game.beat,
        food: rolls - left.food,
        cuts: left.used.Blade,
        shafts: left.used.Bow,
        chips: left.used.Spark,
    }
}
export function* loads(name: Rival) {
    const rand = dice(7962)
    const enemy = dice(68543)
    const rivals: Rival[] = ['MrsKnife', 'SirSock', 'teaTax', 'oldMoss']
    for (let i = 0; i < 9000; i++) {
        const build: Build = i % 9 < 3 ? 'Pure' : i % 9 < 6 ? 'Half' : 'Round'
        const style = styles[i % 3] ?? 'Blade'
        const seed = Math.floor(rand() * 2 ** 32)
        const other = Math.floor(enemy() * 2 ** 32)
        const rival = rivals[i % 4] ?? 'MrsKnife'
        const auto = trial(name, style, build, seed, false).win
        const yard = trial(name, style, build, seed, true)
        const short = yard.shafts >= packet || yard.chips >= packet
        const first = short ? trial(name, style, build, seed, true, true) : yard
        const second = first.win ? ambush(style, build, rival, other, first) : undefined
        const fresh = first.win ? ambush(style, build, rival, other).win : undefined
        yield { name, build, style, seed, other, rival, auto, yard, first, second, fresh }
    }
}
